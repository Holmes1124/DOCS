# express-rate-limit

> Express **限流**中间件：同一客户端在时间窗口内超过次数就返回 `429 Too Many Requests`。常挂在登录、注册、公开搜索等易被刷的接口上。

```bash
npm i express-rate-limit
```

```ts
import rateLimit from 'express-rate-limit'

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000, // 15 分钟
    max: 100, // 窗口内最多 100 次
    standardHeaders: true, // 返回 RateLimit-* 头
    legacyHeaders: false, // 关掉旧的 X-RateLimit-*
  }),
)
```

全局挂会限制**整站**；更常见的是只限敏感路径。

---

## 只限登录等接口

```ts
const loginLimiter = rateLimit({
  windowMs: 60_000, // 1 分钟
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too many requests, try later' },
})

app.use('/auth/login', loginLimiter)
app.post('/auth/login', loginHandler)

// 或直接挂在路由上
app.post('/auth/register', rateLimit({ windowMs: 60_000, max: 10 }), registerHandler)
```

---

## 常用选项

| 选项 | 说明 |
| --- | --- |
| `windowMs` | 时间窗口（毫秒） |
| `max` | 窗口内允许的最大请求数 |
| `message` | 超限时的响应体（字符串或对象） |
| `statusCode` | 默认 `429` |
| `standardHeaders` | 是否发草案标准头（剩余次数等） |
| `legacyHeaders` | 旧版 `X-RateLimit-*`，一般关 |
| `skip` | `(req, res) => boolean`，返回 true 则不计数 |
| `keyGenerator` | 自定义「按谁计数」，默认按 IP |

```ts
rateLimit({
  windowMs: 60_000,
  max: 30,
  skip: (req) => req.ip === '127.0.0.1',
  keyGenerator: (req) => req.headers['x-api-key']?.toString() ?? req.ip ?? 'unknown',
})
```

---

## 代理后面的 IP

前面有 Nginx / 云负载均衡时，默认 `req.ip` 可能是代理地址，所有人会被当成同一个 key。

```ts
app.set('trust proxy', 1) // 信任一层代理；按实际层数调
app.use(rateLimit({ windowMs: 60_000, max: 100, standardHeaders: true, legacyHeaders: false }))
```

`trust proxy` 配错会导致限流失效或误伤；层数与部署一致。

---

## 多进程 / 多机

默认把计数存在**当前进程内存**。`cluster`、多副本、Serverless 下各进程各算各的，限流会变松。

生产多实例用共享存储，例如官方配套的 Redis store（包名随大版本看文档），或把限流放到 API 网关 / Nginx。

---

## 验证

```bash
# 连续打，超限后应 429
for i in $(seq 1 25); do
  curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:3000/auth/login \
    -H 'content-type: application/json' \
    -d '{"email":"a@test.com","password":"x"}'
done
```

成功响应里可看 `RateLimit-Remaining` 等头（需 `standardHeaders: true`）。

---

## 易踩坑

1. **全局限太死**：静态资源、健康检查也被限；用路径级 limiter 或 `skip`。  
2. **没配 `trust proxy`**：云上所有用户共用一个 IP 计数。  
3. **只靠 Node 限流**：挡不住分布式大流量；网关 / WAF / Cloudflare 更合适做第一层。  
4. **登录按 IP**：公共出口 NAT 下多人共享 IP，可能误伤；可再按账号维度（成功解析 email 后）做第二层限制。
