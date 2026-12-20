# CORS

> 浏览器的跨域限制：前端 `localhost:5173` 调后端 `localhost:3000` 会被拦，除非后端在响应里带上允许的 CORS 头。Node 里常用 [`cors`](https://github.com/expressjs/cors) 中间件。

```bash
npm i cors
npm i -D @types/cors
```

```ts
import cors from 'cors'
```

---

## 为什么需要

同源策略：协议 + 域名 + 端口任一不同就算跨域。浏览器发跨域请求前会看响应头：

| 头 | 作用 |
| --- | --- |
| `Access-Control-Allow-Origin` | 允许哪个前端源 |
| `Access-Control-Allow-Credentials` | 是否允许带 Cookie |
| `Access-Control-Allow-Methods` | 允许的方法（预检用） |
| `Access-Control-Allow-Headers` | 允许的请求头（预检用） |

简单请求（GET/POST + 常见头）直接发；带自定义头、`PUT`/`DELETE`、或 `Content-Type: application/json` 等时，浏览器会先发 **OPTIONS 预检**，通过后再发真正请求。`cors` 中间件两边都会处理。

---

## Express 基本用法

```ts
import express from 'express'
import cors from 'cors'

const app = express()

// 开发：放开所有源（别上生产）
app.use(cors())

// 指定前端源（推荐）
app.use(
  cors({
    origin: 'http://localhost:5173',
  }),
)

app.use(express.json())
```

`cors()` 要放在路由前面，否则 OPTIONS / 跨域头来不及挂上。

从环境变量读：

```ts
app.use(
  cors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
    credentials: false, // Bearer JWT 一般不用 Cookie，保持 false
  }),
)
```

---

## 常用选项

```ts
cors({
  origin: 'http://localhost:5173', // 字符串 | 数组 | 函数 | true | false
  methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: false, // true 时 origin 不能是 '*'
  maxAge: 86400,      // 预检结果缓存秒数
})
```

| 选项 | 说明 |
| --- | --- |
| `origin` | 允许的前端源；`true` ≈ 反射请求的 `Origin`；`false` 禁用 |
| `credentials` | 允许前端 `fetch(..., { credentials: 'include' })` 带 Cookie |
| `methods` | 预检允许的方法 |
| `allowedHeaders` | 预检允许的请求头；不写则反射客户端要的头 |
| `exposedHeaders` | 前端 JS 能读到的响应头（如 `X-Total-Count`） |
| `maxAge` | `Access-Control-Max-Age`，减少重复预检 |

---

## 多前端 / 动态 origin

```ts
const allowlist = new Set([
  'http://localhost:5173',
  'https://app.example.com',
])

app.use(
  cors({
    origin(origin, cb) {
      // 同机 curl、服务端请求没有 Origin，一般放行
      if (!origin || allowlist.has(origin)) {
        cb(null, true)
        return
      }
      cb(new Error(`CORS blocked: ${origin}`))
    },
  }),
)
```

或直接数组（`cors` 会按请求 `Origin` 匹配）：

```ts
cors({ origin: ['http://localhost:5173', 'https://app.example.com'] })
```

---

## 带 Cookie 时

前端要带 Cookie 时两边都要配合：

```ts
// 后端：credentials: true，且 origin 必须是具体域名，不能 '*'
app.use(
  cors({
    origin: 'http://localhost:5173',
    credentials: true,
  }),
)
```

```ts
// 前端
fetch('http://localhost:3000/api/me', {
  credentials: 'include',
})
```

前后端分离常用 **Bearer JWT**（`Authorization` 头），不依赖 Cookie，`credentials: false` 即可。Session + Cookie 时还要处理 `SameSite`，更绕。

---

## 只给某条路由开 CORS

```ts
const corsMw = cors({ origin: 'http://localhost:5173' })

app.get('/public', corsMw, (_req, res) => {
  res.json({ ok: true })
})
```

预检也要挂上：`app.options('/public', corsMw)`，或全局 `app.use(cors(...))` 一次搞定。

---

## 手工看头

```bash
# 预检
curl -i -X OPTIONS localhost:3000/tasks \
  -H 'Origin: http://localhost:5173' \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: authorization'

# 真正请求
curl -i localhost:3000/health \
  -H 'Origin: http://localhost:5173'
```

应看到 `Access-Control-Allow-Origin: http://localhost:5173`。Origin 不在白名单时，中间件不会带上该头，浏览器会报 CORS error（网络面板里请求可能是红的，但服务器其实已应答）。

---

## 易踩坑

1. **`origin: '*'` + `credentials: true`**：规范禁止，浏览器直接拒。
2. **漏端口**：`http://localhost:5173` 和 `http://localhost:3000` 是不同源；写 origin 时端口要对。
3. **中间件顺序**：`cors` 在 `express.json` / 路由之前。
4. **前端代理**：Vite `server.proxy` 把 API 转到同域后，浏览器不再跨域，后端可不配 CORS——二选一即可。
5. **报错信息在浏览器**：服务端日志往往正常；看 DevTools → Network → 失败请求的 Response Headers。
