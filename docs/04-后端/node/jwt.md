# JWT

> JSON Web Token：服务端登录成功后签发一串签名字符串，前端每次请求带上；服务端验签通过即认你是谁。常见库是 [`jsonwebtoken`](https://github.com/auth0/node-jsonwebtoken)。

```bash
npm i jsonwebtoken
npm i -D @types/jsonwebtoken
```

```ts
import jwt from 'jsonwebtoken'
```

---

## 结构

一段 JWT 长这样（用 `.` 分成三段）：

```text
header.payload.signature
```

| 段 | 内容 | 注意 |
| --- | --- | --- |
| header | 算法、类型，如 `{"alg":"HS256","typ":"JWT"}` | Base64URL，可读 |
| payload | 声明（claims），如 `sub`、`exp` | Base64URL，**可读、可伪造，别塞秘密** |
| signature | 用密钥对前两段做 HMAC/RSA 签名 | 改 payload 后验签会失败 |

Payload 谁都能解开看，所以密码、隐私字段不要放进去。防篡改靠签名；防泄露靠 HTTPS + 短过期。

常用 claims：

| claim | 含义 |
| --- | --- |
| `sub` | 主体，一般是 userId |
| `iat` | 签发时间（库可自动加） |
| `exp` | 过期时间 |
| 自定义 | 如 `role: 'admin'`，按需，保持精简 |

---

## 签发与校验

密钥放环境变量，长度够、别提交仓库：

```env
JWT_SECRET=dev-secret-at-least-16-chars
```

```ts
const secret = process.env.JWT_SECRET!
if (!secret || secret.length < 16) {
  throw new Error('JWT_SECRET missing or too short')
}

// 登录成功后签发
const token = jwt.sign(
  { sub: userId },           // payload
  secret,
  { expiresIn: '7d' },       // → 自动写 exp
)

// 保护接口时校验
const payload = jwt.verify(token, secret) as { sub: string }
console.log(payload.sub)     // userId
```

`sign` 把 payload + 过期时间签成字符串；`verify` 校验签名、检查 `exp`，通过则返回 payload，失败抛错（过期、篡改、密钥不对等）。

只想解 payload、不验签（调试用，生产别当鉴权）：

```ts
jwt.decode(token) // 或 jwt.decode(token, { complete: true })
```

---

## Express：登录发 Token + 中间件验 Token

```ts
import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'

const secret = process.env.JWT_SECRET!

type JwtPayload = { sub: string }
export type AuthedRequest = Request & { userId: string }

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, secret, { expiresIn: '7d' })
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'missing bearer token' })
    return
  }
  try {
    const token = header.slice('Bearer '.length)
    const payload = jwt.verify(token, secret) as JwtPayload
    if (!payload.sub) {
      res.status(401).json({ error: 'invalid token' })
      return
    }
    ;(req as AuthedRequest).userId = payload.sub
    next()
  } catch {
    res.status(401).json({ error: 'invalid token' })
  }
}
```

登录路由发 token：

```ts
// POST /auth/login 校验邮箱密码成功后
const token = signToken(user.id)
res.json({ token, user: { id: user.id, email: user.email } })
```

挂到需要登录的路由：

```ts
app.get('/tasks', requireAuth, (req, res) => {
  const { userId } = req as AuthedRequest
  res.json({ userId, tasks: [] })
})
```

---

## 前端怎么带

约定：`Authorization: Bearer <token>`。

```ts
// 登录后存起来（示例用 localStorage；更严可用内存 + 刷新策略）
localStorage.setItem('token', data.token)

fetch('http://localhost:3000/tasks', {
  headers: {
    Authorization: `Bearer ${localStorage.getItem('token')}`,
  },
})
```

```bash
curl -s localhost:3000/tasks \
  -H "Authorization: Bearer $TOKEN"
```

无 Token / 坏 Token → 401。不要把 Token 塞进 URL query。

---

## 选项速查

```ts
jwt.sign(payload, secret, {
  expiresIn: '7d',        // 或 60、'2h'、'7d'
  algorithm: 'HS256',     // 默认；非对称用 RS256 + 公私钥
  audience: 'my-api',     // 可选 aud
  issuer: 'my-app',       // 可选 iss
})

jwt.verify(token, secret, {
  algorithms: ['HS256'],  // 显式限定，防算法混淆
  audience: 'my-api',
  issuer: 'my-app',
})
```

| API | 作用 |
| --- | --- |
| `jwt.sign` | 签发 |
| `jwt.verify` | 验签 + 校验 exp 等，失败抛错 |
| `jwt.decode` | 只解码，不验签 |

对称密钥（HS256）用同一个 `JWT_SECRET`；生产用长随机串，例如 `openssl rand -base64 32`。

---

## 和 Session 的差别

| | JWT（无状态） | Session |
| --- | --- | --- |
| 存哪 | 客户端持有 Token | 服务端存 Session，客户端只拿 SessionId |
| 扩展 | 多机无需共享 Session 存储 | 要 Redis 等 |
| 注销 | 天然难（Token 到期才失效，或黑名单） | 删服务端 Session 即登出 |
| Cookie | 可不依赖 Cookie | 常靠 Cookie |
| 适用 | SPA / App / 多端共用 API；无状态扩容；能接受过期才失效 | 同域 SSR / 后台；要立刻踢人；登录态常变、服务端强管控 |

选能接受其代价的那一边：要无状态 + 可吊销时，常见折中是短 JWT + refresh，或 Session 放 Redis。

---

## 易踩坑

1. **Payload 不是加密**：谁拿到 Token 都能 Base64 解开看；别放密码、完整身份证号。
2. **密钥太弱 / 写死在代码里**：泄露等于谁都能伪造登录；`JWT_SECRET` 走 env，生产换强随机。
3. **`verify` 要用 try/catch**：过期、签名错都会抛，统一回 401。
4. **漏 `Bearer ` 前缀**：只传裸 Token，中间件 `startsWith('Bearer ')` 会对不上。
5. **过期太长且无法吊销**：被偷的 Token 长期有效；学完可再加 refresh token 或短 `expiresIn`。
6. **算法别交给客户端**：`verify` 时指定 `algorithms: ['HS256']`，避免 `alg: none` 一类攻击。
