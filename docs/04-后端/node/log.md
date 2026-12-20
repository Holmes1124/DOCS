# 日志

> 线上排障靠日志：谁访问了哪个接口、这次请求的 id 是什么、业务里发生了什么。开发时用彩色一行日志就够；生产打 **JSON 一行一条**，方便按字段检索。  
> 常见组合：**Morgan** 记访问，**pino** 记业务；本地用 **pino-pretty** 把 JSON 变好看。

两层日志不要混：

| 层 | 记什么 | 常用工具 |
| --- | --- | --- |
| 访问日志 | 方法、路径、状态码、耗时、IP | Morgan / `pino-http` |
| 业务日志 | 下单成功、鉴权失败、依赖报错 | `console`（小项目）或 pino |

密码、`Authorization`、Cookie 全文都不要写进日志。

---

## 1. 先用 console

小服务、本地脚本直接打即可。带上上下文，比只打一句话好查：

```ts
console.info('listening', { port: 3000 })
console.error('create post failed', { userId, err })
```

请求进来时生成 `requestId`，后面每条业务日志都带上它。前端报错时把这个 id 给你，就能在日志里把同一次请求串起来。

```ts
import type { Request, Response, NextFunction } from 'express'
import { randomUUID } from 'node:crypto'

export function requestId(req: Request, res: Response, next: NextFunction) {
  const incoming = req.headers['x-request-id']
  const id = typeof incoming === 'string' && incoming ? incoming : randomUUID()
  res.setHeader('x-request-id', id)
  ;(req as Request & { requestId: string }).requestId = id
  next()
}
```

`app.use(requestId)` 挂在最前面。

---

## 2. morgan

Express **访问日志**中间件：每个请求结束打一行。开发排障够用。

```bash
npm i morgan
npm i -D @types/morgan
```

```ts
import morgan from 'morgan'

app.use(morgan('dev'))
```

挂在路由前面，和 `helmet`、`cors`、`express.json` 一起用。

| 格式 | 适合 |
| --- | --- |
| `dev` | 开发，彩色、带耗时 |
| `tiny` | 更短一行 |
| `combined` | 生产落盘，接近 Apache 日志 |

`dev` 大致长这样：

```text
GET /health 200 1.234 ms - 11
POST /tasks 401 0.456 ms - 33
```

跳过成功的健康检查，避免刷屏：

```ts
app.use(
  morgan('dev', {
    skip: (req, res) => req.url === '/health' && res.statusCode < 400,
  }),
)
```

前面有 Nginx 时配 `app.set('trust proxy', 1)`，`:remote-addr` 才是真实客户端 IP。

Morgan **只记 HTTP**。业务错误、SQL 失败用下面的 pino（或 `console.error`）另记。

---

## 3. pino

[pino](https://getpino.io/) 默认打 JSON，速度快，适合生产采集（Loki、ELK、云日志）。

```bash
npm i pino
```

`src/logger.ts`：

```ts
import pino from 'pino'

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact: ['req.headers.authorization', 'req.headers.cookie', 'password'],
})
```

用法：第一个参数是**对象字段**，第二个是一句话。

```ts
logger.info({ port: 3000 }, 'listening')
logger.warn({ userId }, 'login failed')
logger.error({ err, requestId }, 'db query failed')
```

打出来类似：

```json
{"level":30,"time":1734660000000,"port":3000,"msg":"listening"}
```

| level | 数字 | 何时用 |
| --- | --- | --- |
| `debug` | 20 | 开发细节，生产常关 |
| `info` | 30 | 正常事件：启动、下单成功 |
| `warn` | 40 | 客户端错误、可恢复问题 |
| `error` | 50 | 服务端失败，需要看 |

`LOG_LEVEL=debug` 能打出更细的日志。`redact` 会把指定字段换成 `[Redacted]`。

同一请求里想每条都带 `requestId`，用子 logger：

```ts
const log = logger.child({ requestId: req.requestId })
log.info({ postId }, 'post created')
```

---

## 4. pino-pretty

pino 的 JSON 给人看很累。**pino-pretty** 把它收成彩色短行，只给本地开发用。生产继续输出原始 JSON，采集工具才能按字段搜。

```bash
npm i -D pino-pretty
```

最省事：进程仍打 JSON，开发时管道过去：

```json
{
  "scripts": {
    "dev": "tsx watch src/main.ts | pino-pretty -c -t 'SYS:HH:MM:ss' -i pid,hostname"
  }
}
```

```bash
npm run dev
```

`-c` 上色，`-t` 格式化时间，`-i pid,hostname` 藏掉这两列。效果类似：

```text
[11:22:01] INFO: listening
    port: 3000
[11:22:03] INFO: request completed
    req.method: "GET"
    req.url: "/health"
    res.statusCode: 200
    responseTime: 2
```

也可以写进 pino 配置，仅 `development` 打开：

```ts
import pino from 'pino'

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  transport:
    process.env.NODE_ENV === 'development'
      ? {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname' },
        }
      : undefined,
})
```

生产镜像用 `npm ci --omit=dev` 时不会装 `pino-pretty`，所以 **transport 里不要在生产引用它**。管道方式更不容易配错。

---

## 5. 接到 Express：pino-http

不想同时挂 Morgan 和 pino 时，用 [`pino-http`](https://github.com/pinojs/pino-http)：每个请求自动打访问日志，并在 `req.log` 上挂好带 request id 的 logger。

```bash
npm i pino pino-http
```

```ts
import { randomUUID } from 'node:crypto'
import express from 'express'
import pinoHttp from 'pino-http'
import { logger } from './logger.js'

const app = express()

app.use(
  pinoHttp({
    logger,
    quietReqLogger: true,
    genReqId(req, res) {
      const incoming = req.headers['x-request-id']
      const id = typeof incoming === 'string' && incoming ? incoming : randomUUID()
      res.setHeader('x-request-id', id)
      return id
    },
    customLogLevel(_req, res, err) {
      if (err || res.statusCode >= 500) return 'error'
      if (res.statusCode >= 400) return 'warn'
      return 'info'
    },
  }),
)

app.get('/posts/:id', (req, res) => {
  req.log.info({ postId: req.params.id }, 'loading post')
  res.json({ id: req.params.id })
})
```

`quietReqLogger: true` 之后，业务日志只带 `reqId`，不会每行重复整份请求头。开发时再 `| pino-pretty`。

和 Morgan 二选一即可，避免同一个请求打两行访问日志。

---

## 6. 怎么选

| 场景 | 用什么 |
| --- | --- |
| 本地 Express，先跑起来 | `morgan('dev')` + `console` |
| 要 `requestId`、给采集系统 | pino + `pino-http` |
| 本地看 pino 的 JSON | 管道给 `pino-pretty` |
| 生产 | JSON 打 stdout，交给平台收集；进程里少自己写文件 |

容器里优先打 **stdout / stderr**，由 Docker / K8s / 云平台收走。自己 `createWriteStream` 落盘要考虑滚动切割，一般交给外面做。

---

## 7. 易踩坑

1. **日志里出现密码、token**：登录接口不要 `logger.info(req.body)`；pino 用 `redact`，Morgan 自定义格式也别拼 `Authorization`。  
2. **生产开着 pino-pretty**：采集端拿到的是彩色文本，字段搜不到。pretty 只留在开发。  
3. **Morgan 和 pino-http 叠着挂**：一次请求两行访问日志，对账困难。留一个。  
4. **没有 requestId**：报错对不上是哪一次请求。中间件生成，响应头带回给前端。  
5. **该 error 却打成 info**：5xx、未捕获异常用 `error`，否则告警规则捞不到。  
6. **同步狂写磁盘**：高流量时拖慢接口。打 stdout，或用 pino 的异步写入。  
7. **健康检查刷屏**：成功的 `/health` 用 Morgan `skip`，或 `pino-http` 的 `autoLogging.ignore`。
