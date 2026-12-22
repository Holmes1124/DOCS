# Node.js

Node 用 V8 跑 JavaScript，再加上 `libuv` 做文件、网络、定时器这些系统调用。前端工程里它负责装依赖、跑构建；后端里它是一个**常驻进程**：打开端口，接请求，查库，把 JSON 写回去。

浏览器里的语言还是那套 `async` / `await`。多出来的是进程、流、端口、信号、以及「一个进程同时伺候很多连接」。

## 一个 Node 服务内部

业务代码不要和 `listen` 写在同一个文件里。测试时只拿组装好的应用，不开端口。

```mermaid
flowchart TB
  main["main.ts<br/>读配置、listen、优雅退出"] --> app["app.ts<br/>挂中间件和路由"]
  app --> mw["中间件<br/>日志、跨域、解析 body、鉴权"]
  mw --> route["路由<br/>取参数、调业务"]
  route --> svc["业务函数<br/>规则、事务"]
  svc --> repo["数据访问<br/>ORM / SQL / Redis"]
```

## 关于js以外，转后端，要掌握的Node知识

前端已经会的：语法、Promise、模块导入、npm、TypeScript。下面这些是服务端才天天碰到的。

### 常驻进程、libuv 和线程池

构建脚本跑完就退出。HTTP 服务在 `listen` 之后被事件循环挂住，有连接、有定时器、有未完成的 I/O，进程就继续活着。

```ts
import http from "node:http";

const server = http.createServer((req, res) => {
  res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ ok: true }));
});

server.listen(3000);
```

JavaScript 执行仍然是单线程。等磁盘、等网络的时候，主线程去处理别的请求，结果回来再继续。所以 Node 适合 **I/O 多、单次计算少** 的接口。高并发靠三层一起干活：

- **JS 主线程**：执行 JS 代码，维护调用栈
- **libuv 线程池**：默认 4 个线程，处理文件 I/O、DNS 查询、部分 `crypto`
- **OS 内核**：用 epoll（Linux）、kqueue（macOS）或 IOCP（Windows）处理网络 I/O

### Event Loop

- 浏览器关注"渲染体验"，而 Node 关注"系统调度"
- Node.js 的事件循环由底层的 C 语言库 libuv 驱动，它的结构比浏览器复杂得多，被明确划分为了 6 个阶段

| 阶段  | 名称                  | 执行内容                                                             |
| :---- | :-------------------- | :------------------------------------------------------------------- |
| **1** | **timers**            | 执行到期的 `setTimeout` 和 `setInterval` 回调。                      |
| **2** | **pending callbacks** | 执行上一轮延迟的系统回调（如 TCP 错误）。                            |
| **3** | **idle, prepare**     | 仅供 libuv 内部使用，开发者无法干预。                                |
| **4** | **poll**              | **核心阶段**。检索新的 I/O 事件，执行 I/O 回调（如 `fs.readFile`）。 |
| **5** | **check**             | 执行 `setImmediate` 回调。                                           |
| **6** | **close callbacks**   | 执行关闭事件回调（如 `socket.on('close')`）。                        |

在 Node 中，每个阶段执行完毕后，都会立即清空两个队列：

1. process.nextTick 队列：优先级最高，甚至高于 Promise
2. Promise 微任务队列：then/catch/finally 等

执行顺序总结：

> 同步代码 → process.nextTick → Promise 微任务 → 下一个阶段...

| 对比项           | 浏览器                         | Node.js                   |
| :--------------- | :----------------------------- | :------------------------ |
| **驱动核心**     | 浏览器引擎（V8 + Web APIs）    | **libuv** 库              |
| **阶段划分**     | 简单（宏任务 → 微任务 → 渲染） | **6 个明确阶段**          |
| **微任务时机**   | 每个**宏任务**执行完后         | 每个**阶段**执行完后      |
| **nextTick**     | 无                             | 有，**优先级最高**        |
| **setImmediate** | 无                             | 有，在 **check 阶段**执行 |
| **渲染**         | 有渲染阶段                     | 无渲染                    |

- 经典陷阱：setTimeout vs setImmediate:
  - 在主模块顶层调用时，setTimeout(fn, 0) 和 setImmediate(fn) 的顺序是不确定的，因为 setTimeout 的 0ms 会被内部强制转为 1ms，谁先执行取决于系统当时的性能
  - 但在 I/O 回调中，顺序是固定的：immediate → timeout; fs.readFile 的回调在 poll 阶段执行。poll 阶段的下一个阶段就是 check（执行 setImmediate），而 setTimeout 要等到下一轮的 timers 阶段

### 热路径别堵住事件循环

热路径里这些会卡住整个进程，所有连接一起停：

- `readFileSync`、`crypto.pbkdf2Sync` 这类 `Sync` API
- 很大的 `JSON.parse`、同步加密、图片处理
- 没有超时的下游请求，把事件循环上的工作堆满

线程池被占满时，看起来像「异步」的 `fs`、`dns.lookup` 也会排队。需要更多线程时设 `UV_THREADPOOL_SIZE`，CPU 重活放到 `worker_threads`。

想用满多核，开多个进程：`cluster`、容器副本，或进程管理器。每个进程有自己的内存。

### HTTP：请求和响应都是流

`req` 是可读流，`res` 是可写流。JSON body 要自己把字节拼起来再 `JSON.parse`。框架里的 `express.json()` 做的就是这件事。

```ts
import type { IncomingMessage } from "node:http";

export async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : null;
}
```

几条硬习惯：

- 限制 body 大小，避免一条请求把内存打满
- `JSON.parse` 失败回 400，不要让它变成进程级异常
- 每个请求都要走到 `res.end()`，漏掉客户端会一直挂着
- 状态码表示结果：200 / 201 成功，400 参数错，401 未登录，403 没权限，404 没有，500 服务器出错

Node 18 之后全局有 `fetch`。服务端调下游也用它，并带上超时：

```ts
const res = await fetch("https://example.com/pay", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ orderId }),
  signal: AbortSignal.timeout(3000),
});
```

没有超时的 `await fetch`，下游一慢，本服务的连接和内存一起涨。

### Buffer 和 Stream

`Buffer` 是原始字节。文件、TCP、上传上来的内容，进来时都还不是字符串。

```ts
import { Buffer } from "node:buffer";

Buffer.from("你好", "utf8");
Buffer.byteLength("你好", "utf8"); // 6
```

大文件用流，边读边写，内存里只留一小块：

```ts
import { createReadStream } from "node:fs";
import type { ServerResponse } from "node:http";

export function sendFile(res: ServerResponse, filePath: string) {
  res.writeHead(200, { "content-type": "application/octet-stream" });
  createReadStream(filePath).pipe(res);
}
```

可写端消化不过来时，可读端要停下来等，这叫背压。`pipe` 会处理背压。自己在循环里 `write` 时，要看返回值，返回 `false` 就等 `drain`。

上传、下载、日志切割、压缩，都走 Stream。把整个文件 `readFile` 进内存，只适合很小的配置文件。

### 进程、环境变量、信号

`process` 代表当前这个 Node 进程。

```ts
const port = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === "production";

console.log(process.argv); // 命令行参数
console.log(process.pid);
console.log(process.cwd()); // 启动时的工作目录，不等于源码目录
```

配置放环境变量。本地可以用 `.env`，文件本身不进 Git。仓库里留一份 `.env.example`，只写键名和说明。

编排系统停容器时先发 `SIGTERM`，让进程把已接的请求做完再退出。终端里 Ctrl+C 发的是 `SIGINT`。

```ts
function shutdown(signal: string) {
  console.info("shutdown", signal);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
```

`server.close()` 停止接新连接，等现有连接结束。超时后强制退出，避免卡死。关进程前断开数据库连接池和 Redis。

Docker 里启动命令写成 `node dist/main.js`。PID 1 如果是 `npm start`，信号常常传不进真正的 Node 进程，优雅退出就失效。

未捕获的异常和未处理的 Promise 拒绝，默认会让进程退出。每个请求自己 `try/catch`，未知错误记日志、回 500，响应里不带 `stack`。

### 模块：ESM 和 CommonJS

新项目用 ESM。`package.json` 写 `"type": "module"`，源码用 `import` / `export`。

|              | ESM                                     | CommonJS                       |
| ------------ | --------------------------------------- | ------------------------------ |
| 语法         | `import` / `export`                     | `require` / `module.exports`   |
| 文件         | `.js`（且 `"type": "module"`）或 `.mjs` | `.cjs`，或未声明 type 的 `.js` |
| 当前文件路径 | `import.meta.url`                       | `__dirname`、`__filename`      |
| 加载         | 静态分析，可 `await import()`           | 运行时同步加载                 |

ESM 里没有 `__dirname`，这样取：

```ts
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const configPath = join(dir, "config.json");
```

内置模块写成 `node:http`、`node:fs/promises`、`node:crypto`，和 npm 包区分开。

TypeScript 编译成 ESM 时，相对导入按编译后的扩展名写 `./app.js`。若直接 `node app.ts`，导入写 `./app.ts`。`tsconfig` 里 `module` 和 `moduleResolution` 用 `NodeNext`。

Node 22 起，部分 ESM 可以被 `require()`。新代码继续用 `import` 即可。

### 文件系统和路径

```ts
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const file = path.join("data", "notes.json");
await mkdir("data", { recursive: true });
await writeFile(file, JSON.stringify({ items: [] }));
const text = await readFile(file, "utf8");
```

路径用 `path.join`，按当前系统选分隔符。用户传来的文件名要先消毒：只取 `path.basename`，拒绝 `..`，否则可以读到上传目录以外的文件。

`process.cwd()` 是谁在哪个目录启动的进程。定位项目里的文件，用模块自己的目录，或者启动时传入的绝对路径。

### 错误、超时、取消

请求处理函数里的错误要收口到一个地方，统一变成状态码和 JSON。

```ts
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
```

业务里 `throw new HttpError(404, 'NOT_FOUND', 'note not found')`。最外层认出它就按 `status` 返回；认不出的记日志并回 500。

三件一起做：

1. 入参校验失败 → 400
2. 下游调用带超时和 `AbortSignal`
3. 进程级只做日志，不把异常细节回给客户端

Express 5 会把 async 处理函数里 reject 的 Promise 交给错误中间件。更早的代码要自己 `catch` 再 `next(err)`。

### 内存里的状态留不住

一个进程里的 `Map`、全局变量，重启就没，多开几个副本也互不可见。

| 数据                             | 放哪                             |
| -------------------------------- | -------------------------------- |
| 要持久、要查询、要事务           | PostgreSQL / MySQL               |
| 缓存、验证码、限流计数、分布式锁 | Redis                            |
| 登录会话（多实例）               | Redis，或改成无状态 JWT          |
| 用户上传的文件                   | 对象存储；本地磁盘只适合单机练习 |
| 耗时任务：发信、导出、转码       | 队列，接口先返回「已受理」       |

数据库用连接池。副本数乘以每个进程的池大小，不要超过数据库允许的连接数。

### 后端安全底线

客户端传来的任何字段都不可信，包括「前端已经校验过」的。

- SQL 用参数化查询或 ORM，字符串拼接会注入
- 密码只存哈希，常用 `bcrypt` / `argon2`
- 鉴权放服务端：没带凭证 401，带了但不是自己的资源 403
- 密钥只放环境变量和密钥管理，不进仓库、不进前端包、不进日志
- 登录接口做限流；响应加安全头
- CORS 白名单写具体前端域名，生产环境不用 `*` 配凭证
- 上传校验类型和大小，文件名自己生成

HTTPS 通常在 Nginx 或负载均衡上终止。Node 进程听内网端口即可。

## 常见的Node框架

| 框架        | 模型                              | 适合                                |
| ----------- | --------------------------------- | ----------------------------------- |
| `node:http` | 自己解析路径和 body               | 理解底层；极小的内部探针            |
| Express     | `req` / `res` + 中间件链          | 存量项目、教程和中间件最多          |
| Koa         | 洋葱模型，中间件是 async 函数     | 喜欢自己组装的小服务                |
| Fastify     | 路由带 JSON Schema，插件封装      | 要校验、要吞吐的 JSON API           |
| Hono        | Web 标准的 `Request` / `Response` | 同一套代码跑 Node、边缘、Serverless |
| NestJS      | 模块、装饰器、依赖注入            | 多人长期维护的中大型后端            |
| AdonisJS    | 约定式全栈，自带 ORM、校验、鉴权  | 想要接近 Laravel 的完整套件         |
