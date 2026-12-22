# Express

> Node 上最常用的 HTTP 框架：用**中间件管道**处理请求，再配路由返回响应。核心就两件事——**怎么挂中间件**、**中间件按什么顺序跑**。

| 特性           | Express                            | Koa                                  |
| :------------- | :--------------------------------- | :----------------------------------- |
| **核心语法**   | 基于回调函数 (Callback)            | 基于 Async/Await                     |
| **中间件模型** | 线性执行，难以进行后置处理         | **洋葱模型**，支持层层嵌套和逆向执行 |
| **错误处理**   | 手动调用 `next(err)`，异步捕获困难 | 支持 `try/catch`，易于全局捕获       |
| **上下文**     | `req`, `res` 分离                  | 统一的 `ctx` 对象                    |
| **生态成熟度** | 极高，中间件极其丰富               | 较活跃，但数量少于 Express           |

---

## 1. 最小服务

```ts
import express from "express";

const app = express();

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.listen(3000, () => {
  console.info("http://localhost:3000");
});
```

`app` 是请求处理函数的集合；`listen` 才真正开端口。业务里常拆成 `createApp()` + `main.ts` 里 `listen`，方便测试时只拿 `app`、不开端口。

---

## 2. 路由怎么用

```ts
app.get('/tasks', (req, res) => { /* 列表 */ })
app.post('/tasks', (req, res) => { /* 新建 */ })
app.get('/tasks/:id', (req, res) => {
  const id = req.params.id       // 路径参数
  const q = req.query.page       // ?page=1 → 字符串 | 字符串[]
  res.json({ id, q })
})
app.patch('/tasks/:id', ...)
app.put('/tasks/:id', ...)
app.delete('/tasks/:id', ...)
```

| 来源     | 写法                        | 说明                                 |
| -------- | --------------------------- | ------------------------------------ |
| 路径参数 | `req.params.id`             | `/tasks/:id`                         |
| 查询串   | `req.query.x`               | `?x=1`，值多是 string                |
| 请求体   | `req.body`                  | 要先挂 `express.json()` 等解析中间件 |
| 请求头   | `req.headers.authorization` | 键名小写                             |

### Router：按模块拆

```ts
import { Router } from "express";

export const tasksRouter = Router();
tasksRouter.get("/", (_req, res) => res.json({ items: [] }));
tasksRouter.post("/", (req, res) => res.status(201).json(req.body));

app.use("/tasks", tasksRouter); // 实际路径：/tasks、/tasks/...
```

`Router` 自己也可以 `use` 中间件，只作用于该前缀下的路由。

### 响应常用

```ts
res.status(201).json({ id: "1" });
res.status(204).end();
res.send("ok"); // 文本
res.redirect("/login");
res.download("/path/to/file"); // 触发下载
```

---

## 3. 中间件原理（必懂）

中间件就是函数：`(req, res, next) => void`。

```text
请求进来
  → 中间件 1
  → 中间件 2
  → ...
  → 路由 handler
  → 响应出去
```

- 调用 `next()`：把控制权交给**下一个**中间件
- **不**调用 `next()` 也不 `res` 结束：请求会挂住
- 已经 `res.json` / `res.end` 后就不要再 `next()` 写第二次响应
- `next(err)`：跳进**错误中间件**（四参数那种）

顺序 = 注册顺序。`app.use` / `app.get` 谁先写谁先执行。

```ts
app.use((req, _res, next) => {
  console.log(req.method, req.url);
  next(); // 忘记这行 → 后面路由永远进不去
});

app.use(express.json()); // 必须在读 req.body 的路由之前

app.get("/tasks", (req, res) => {
  res.json(req.body); // 没有 json() 中间件时 body 是 undefined
});
```

### 三种挂法

```ts
// 1) 应用级：所有请求
app.use(cors());
app.use(express.json());

// 2) 路径前缀：只匹配 /api 开头
app.use("/api", apiRouter);

// 3) 路由级：某个 router 或某条路由
tasksRouter.use(requireAuth);
app.get("/admin", requireAuth, handler);
```

同一路径可挂多个函数，从左到右执行：

```ts
app.post("/tasks", requireAuth, validateBody, createTask);
```

### 错误中间件

**必须是 4 个参数** `(err, req, res, next)`，Express 靠参数个数识别。挂在**所有路由之后**。

```ts
app.use("/tasks", tasksRouter);

app.use((err: unknown, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "internal error" });
});
```

异步 handler 里抛错**不会**自动进错误中间件，要自己接：

```ts
app.get("/tasks", async (req, res, next) => {
  try {
    const items = await db.list();
    res.json({ items });
  } catch (e) {
    next(e);
  }
});
```

或包一层：

```ts
const wrap =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };

app.get(
  "/tasks",
  wrap(async (req, res) => {
    res.json(await db.list());
  }),
);
```

### 执行顺序示意

```text
请求
  → cors
  → express.json
  → 日志 / 鉴权（若全局）
  → 路由匹配 → 路由上的中间件 → handler
  → next(err) → 错误中间件
```

---

## 4. 自己写中间件

```ts
import type { Request, Response, NextFunction } from "express";

export function requestId(req: Request, res: Response, next: NextFunction) {
  const id = req.headers["x-request-id"] ?? crypto.randomUUID();
  res.setHeader("x-request-id", String(id));
  (req as Request & { requestId: string }).requestId = String(id);
  next();
}

app.use(requestId);
```

鉴权也是中间件：校验失败就 `res.status(401).json(...)` 且**不** `next()`；成功则挂上 `req.userId` 再 `next()`。

---

## 5. 内置中间件

Express 自带解析与静态文件（无需再装包）：

| 中间件                                   | 作用                                               |
| ---------------------------------------- | -------------------------------------------------- |
| `express.json()`                         | 解析 `Content-Type: application/json` → `req.body` |
| `express.urlencoded({ extended: true })` | 解析表单 `application/x-www-form-urlencoded`       |
| `express.static('public')`               | 托管静态目录                                       |
| `express.text()`                         | 解析纯文本 body                                    |
| `express.raw()`                          | 解析成 `Buffer`（验签 webhook 常用）               |

```ts
app.use(express.json({ limit: "100kb" })); // 限制体积，防超大 JSON
app.use(express.urlencoded({ extended: true }));
app.use("/assets", express.static("public"));
```

`extended: true` 用 qs 库，支持嵌套对象；`false` 用 querystring，更简单。

---

## 6. 常用第三方中间件

| 包                     | 作用                        | 备注                          |
| ---------------------- | --------------------------- | ----------------------------- |
| `cors`                 | 跨域响应头                  | 前后端分离几乎必挂            |
| `helmet`               | 一组安全相关响应头          | 生产建议开                    |
| `morgan` / `pino-http` | 访问日志                    | 开发用 `dev` 格式即可         |
| `compression`          | gzip / deflate              | 降低响应体积                  |
| `cookie-parser`        | 解析 Cookie → `req.cookies` | Session 方案常用              |
| `express-rate-limit`   | 限流                        | 登录、公开 API 防刷           |
| `multer`               | `multipart` 文件上传        | 不要对上传走 `express.json()` |

安装示例：

```bash
npm i cors helmet morgan compression
npm i -D @types/cors @types/morgan @types/compression
```

典型组装：

```ts
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { tasksRouter } from "./routes/tasks.js";
import { errorHandler } from "./middleware/error.js";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(morgan("dev"));
  app.use(cors({ origin: "http://localhost:5173" }));
  app.use(express.json({ limit: "100kb" }));

  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.use("/tasks", tasksRouter);

  app.use(errorHandler); // 最后
  return app;
}
```

业务校验（Zod）、密码（bcrypt）、Token（JWT）一般自己写成中间件或在 handler 里调，不一定有「官方 Express 中间件」形态。

---

## 7. 404

没命中任何路由时，可在错误中间件**之前**加一个兜底：

```ts
app.use((_req, res) => {
  res.status(404).json({ error: "not found" });
});
```

注意：这会吃掉后面的中间件，所以要写在业务路由之后、错误中间件之前。

---

## 8. 和原生 `http` 的关系

Express 包在 Node `http` 外面：最终还是 `(req, res) => ...`。差别是：

- 路由、参数解析写起来短
- 中间件生态统一（`app.use(fn)`）
- `res.json` 等便捷方法

理解中间件管道后，Koa（`await next()` 洋葱模型）更好对照；API 细节不同，**「顺序 + next」** 这个心智模型是通的。

---

## 9. 易踩坑

1. **`express.json()` 写在路由后面**：`req.body` 一直是 `undefined`。
2. **错误中间件不是四参数 / 没挂在最后**：`next(err)` 进不去。
3. **async 里 `throw` 不 `next(e)`**：进程可能 `unhandledRejection`，客户端一直转圈。
4. **中间件里既 `res.json` 又 `next()`**：可能 `Cannot set headers after they are sent`。
5. **全局 `cors()` 乱放开生产源**：开发图省事可以，上线要收紧 `origin`。
6. **静态目录挂在 API 路由前面且路径冲突**：请求被 `express.static` 先吃掉。

## 常见面试题

### Express 是什么？和原生 `http` 比多了什么？

基于 Node `http` 的 Web 框架。多了路由、统一中间件机制、`res.json` 等便捷 API，以及庞大的中间件生态。底层仍是请求进来 → 一串函数处理 → 写回响应。

### 中间件是什么？执行顺序？

本质是 `(req, res, next) => {}`。按 **`app.use` / 路由注册的先后顺序**执行；调用 `next()` 进入下一个，不调用且不结束响应则请求挂起。`next(err)` 跳到错误中间件。

### `app.use` 和 `app.get` 有什么区别？

- `use`：不限定方法，常挂中间件或挂 `Router` 前缀
- `get` / `post` 等：匹配指定方法和路径的 handler

两者都能挂多个函数；`use('/api', router)` 是前缀匹配。

### 为什么 `req.body` 是 `undefined`？

没挂解析中间件，或挂在了读 `body` 的路由**后面**。JSON 接口需要在路由前：`app.use(express.json())`。

### 错误中间件怎么写？为什么必须四个参数？

```ts
app.use((err, req, res, next) => { ... })
```

Express 靠**参数个数 === 4**识别错误中间件。挂在所有路由之后。异步里要 `try/catch` 后 `next(e)`，否则错误进不去。

### 鉴权一般怎么做？

写成中间件：校验 Cookie / JWT，失败 `401` 且不 `next()`；成功把 `userId` 挂到 `req` 再 `next()`。可 `app.use` 全局，或 `router.use(requireAuth)` / 单条路由上挂。

### Express 和 Koa 中间件模型有何不同？

- Express：线性管道，靠 `next()` 回调往下传；错误靠四参中间件
- Koa：洋葱模型，`await next()`，下游跑完还会回到上游；更原生支持 async

心智上都是「顺序 + 把控制权交给下一个」。

### 如何做 404？

业务路由都挂完后、错误中间件之前：

```ts
app.use((req, res) => res.status(404).json({ error: "not found" }));
```

### 常用安全 / 工程中间件有哪些？

| 包                   | 作用       |
| -------------------- | ---------- |
| `helmet`             | 安全响应头 |
| `cors`               | 跨域       |
| `express-rate-limit` | 限流       |
| `morgan`             | 访问日志   |
| `compression`        | 响应压缩   |

### 生产环境还要注意什么？

`express.json({ limit })` 限制体积；错误信息不把 `stack` 返回客户端；`trust proxy` 与限流/真实 IP；敏感路由限流；密钥走环境变量；进程要处理未捕获异常与优雅退出。

---

## 简单伪代码实现

把 Express 的核心（`stack` + `next` + 四参错误中间件）压成几十行：

```js
import http from "node:http";

function createExpress() {
  const stack = []; // { method, path, handler }

  const app = (req, res) => {
    // 挂几个常用辅助方法
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.json = (data) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(data));
    };

    let idx = 0;
    const next = (err) => {
      const layer = stack[idx++];
      if (!layer) {
        if (err) res.status(500).end(err.message || "Internal Server Error");
        else res.status(404).end(`Cannot ${req.method} ${req.url}`);
        return;
      }

      const { method, path, handler } = layer;
      const urlPath = (req.url || "/").split("?")[0];

      // use 是前缀匹配，get/post 等是精确匹配
      const isMatch =
        method === "ALL"
          ? path === "/" || urlPath === path || urlPath.startsWith(path + "/")
          : method === req.method && urlPath === path;

      if (!isMatch) return next(err);

      const isErrorHandler = handler.length === 4;
      try {
        if (err && isErrorHandler) {
          handler(err, req, res, next);
        } else if (!err && !isErrorHandler) {
          handler(req, res, next);
        } else {
          next(err); // 有错跳过普通中间件；没错跳过错误中间件
        }
      } catch (e) {
        next(e); // 仅捕获同步异常；async 抛错需手动 next(e)（Express 5 起自动捕获）
      }
    };

    next();
  };

  app.use = (path, ...handlers) => {
    if (typeof path === "function") {
      handlers = [path, ...handlers];
      path = "/";
    }
    for (const handler of handlers) {
      stack.push({ method: "ALL", path, handler });
    }
  };

  for (const m of ["get", "post", "put", "patch", "delete"]) {
    app[m] = (path, ...handlers) => {
      for (const handler of handlers) {
        stack.push({ method: m.toUpperCase(), path, handler });
      }
    };
  }

  app.listen = (...args) => http.createServer(app).listen(...args);
  return app;
}
```

用起来和 Express 一样：

```js
const app = createExpress();

app.use((req, _res, next) => {
  console.log(req.method, req.url);
  next();
});

app.get("/health", (_req, res) => res.json({ ok: true }));
app.get("/boom", () => {
  throw new Error("oops");
});

app.use((err, _req, res, _next) => {
  res.status(500).json({ error: err.message });
});

app.listen(3000);
```

真实 Express 相比上面额外处理了：

- **动态路由与参数**：`/tasks/:id`、正则匹配、解析 `req.params` / `req.query`
- **子路由 `Router`**：本质是把另一个 `stack` 嵌套进外层，并在匹配前缀时临时剥掉 `req.url` 前缀
- **更多 `req`/`res` 封装**：`res.send`、`res.redirect`、`res.download`、`app.set` 等
- **Express 5**：路由/中间件返回被 reject 的 Promise 时会自动调用 `next(err)`
