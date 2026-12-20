# Node.js

> 前提：JS/TS、前端工程化、用 Node 跑过构建。目标：把 Node 从构建工具变成可上线的 API 服务。
>
> 本文按周给出 **可跟做的教程**（命令、代码、验收）。

## 总表

| 周期 | 重点 | 交付物 | 教程 |
| --- | --- | --- | --- |
| 1～2 周 | HTTP、Node 核心、异步 | 原生 Node API | 下文 §1 |
| 3～4 周 | Express、REST、鉴权 | 带登录的任务 API | 下文 §2 |
| 5～6 周 | 数据库、ORM、数据建模 | 博客后端 | 下文 §3 |
| 7 周 | Redis、安全、文件上传 | 缓存与权限完善 | 下文 §4 |
| 8 周 | 测试、日志、Git 规范 | 测试覆盖核心接口 | 下文 §5 |
| 9～10 周 | Docker、CI/CD、上线 | 可访问的全栈项目 | 下文 §6 |

一条仓库贯穿全程，不要每周新建玩具项目。

---

## §1 第 1～2 周：原生 HTTP API

### 1.0 本周要做成什么

内存版「便签」API：不装 Express，只用不带框架的 `node:http`。

| 方法 | 路径 | 行为 |
| --- | --- | --- |
| GET | `/health` | `{ ok: true }` |
| GET | `/notes` | 列表 |
| GET | `/notes/:id` | 单条 / 404 |
| POST | `/notes` | body `{ title, body? }` → 201 |
| DELETE | `/notes/:id` | 204 / 404 |

### 1.1 初始化

```bash
mkdir notes-api && cd notes-api
npm init -y
npm pkg set type=module
npm i -D typescript tsx @types/node
npx tsc --init --rootDir src --outDir dist --module NodeNext --moduleResolution NodeNext --target ES2022 --strict --skipLibCheck
```

`package.json` scripts：

```json
{
  "scripts": {
    "dev": "tsx watch src/main.ts",
    "build": "tsc",
    "start": "node dist/main.js"
  }
}
```

### 1.2 工具：读 body、写 JSON、错误类型

`src/lib/http.ts`：

```ts
import type { IncomingMessage, ServerResponse } from 'node:http'
import { randomUUID } from 'node:crypto'

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

export function requestId(req: IncomingMessage): string {
  const fromHeader = req.headers['x-request-id']
  return typeof fromHeader === 'string' && fromHeader ? fromHeader : randomUUID()
}

export function sendJson(
  res: ServerResponse,
  status: number,
  data: unknown,
  headers?: Record<string, string>,
): void {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    ...headers,
  })
  res.end(body)
}

export function sendError(res: ServerResponse, err: unknown, rid: string): void {
  if (err instanceof HttpError) {
    sendJson(res, err.status, {
      error: { code: err.code, message: err.message },
      requestId: rid,
    })
    return
  }
  console.error({ requestId: rid, err })
  sendJson(res, 500, {
    error: { code: 'INTERNAL', message: 'internal error' },
    requestId: rid,
  })
}

export async function readJson<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw) throw new HttpError(400, 'EMPTY_BODY', 'body required')
  try {
    return JSON.parse(raw) as T
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'invalid json')
  }
}
```

要点：`req` 是异步可迭代的 Readable；非法 JSON 要变成 400，不要丢给进程级异常。

### 1.3 内存仓储

`src/notes/store.ts`：

```ts
import { randomUUID } from 'node:crypto'
import { HttpError } from '../lib/http.js'

export type Note = {
  id: string
  title: string
  body: string
  createdAt: string
}

const notes = new Map<string, Note>()

export function listNotes(): Note[] {
  return [...notes.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function getNote(id: string): Note {
  const n = notes.get(id)
  if (!n) throw new HttpError(404, 'NOT_FOUND', 'note not found')
  return n
}

export function createNote(input: { title: string; body?: string }): Note {
  const title = input.title?.trim()
  if (!title) throw new HttpError(400, 'VALIDATION', 'title required')
  const note: Note = {
    id: randomUUID(),
    title,
    body: input.body?.trim() ?? '',
    createdAt: new Date().toISOString(),
  }
  notes.set(note.id, note)
  return note
}

export function deleteNote(id: string): void {
  if (!notes.delete(id)) throw new HttpError(404, 'NOT_FOUND', 'note not found')
}
```

ESM + TS：本地导入写 `../lib/http.js`（指向编译后扩展名）。

### 1.4 路由与启动

`src/app.ts`（不 listen，方便以后单测）：

```ts
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  HttpError,
  readJson,
  requestId,
  sendError,
  sendJson,
} from './lib/http.js'
import * as store from './notes/store.js'

export async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const rid = requestId(req)
  res.setHeader('x-request-id', rid)

  try {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const { pathname } = url
    const method = req.method ?? 'GET'

    if (method === 'GET' && pathname === '/health') {
      sendJson(res, 200, { ok: true })
      return
    }

    if (method === 'GET' && pathname === '/notes') {
      sendJson(res, 200, { items: store.listNotes() })
      return
    }

    const noteMatch = pathname.match(/^\/notes\/([^/]+)$/)
    if (noteMatch) {
      const id = decodeURIComponent(noteMatch[1]!)
      if (method === 'GET') {
        sendJson(res, 200, store.getNote(id))
        return
      }
      if (method === 'DELETE') {
        store.deleteNote(id)
        res.writeHead(204)
        res.end()
        return
      }
    }

    if (method === 'POST' && pathname === '/notes') {
      // req（IncomingMessage）是一个 Readable 流，它实现了异步可迭代协议
      const body = await readJson<{ title: string; body?: string }>(req)
      const note = store.createNote(body)
      sendJson(res, 201, note)
      return
    }

    throw new HttpError(404, 'NOT_FOUND', 'route not found')
  } catch (err) {
    sendError(res, err, rid)
  }
}
```

`src/main.ts`：

```ts
import http from 'node:http'
import { handler } from './app.js'

const port = Number(process.env.PORT ?? 3000)
const server = http.createServer((req, res) => {
  void handler(req, res)
})

server.listen(port, () => {
  console.info(`listening on http://localhost:${port}`)
})

function shutdown(signal: string) {
  console.info('shutdown', signal)
  server.close(() => process.exit(0)) // 正常退出
  setTimeout(() => process.exit(1), 10_000).unref() // 异常/强制退出
}

// SIGTERM（signal terminate）是操作系统发给进程的
process.on('SIGTERM', () => shutdown('SIGTERM'))
// SIGINT（signal interrupt）是「中断」信号，终端里按 Ctrl+C 时发给前台进程
process.on('SIGINT', () => shutdown('SIGINT'))
```

### 1.5 跑起来自测

```bash
npm run dev
curl -s localhost:3000/health
curl -s -X POST localhost:3000/notes -H 'content-type: application/json' -d '{"title":"hi"}'
curl -s localhost:3000/notes
```

### 1.6 本周必懂（读完对照代码）

| 概念 | 含义 |
| --- | --- |
| 常驻进程 | `listen` 挂住事件循环；构建脚本没有这一步 |
| `req`/`res` | Readable / Writable；body 要自己拼 |
| 错误边界 | 业务用 `HttpError`；未知错误 500 + 日志，别把 stack 回给客户端 |
| 优雅退出 | `SIGTERM` → `server.close()`；Docker/K8s 靠这个排空 |

同步重 CPU、无超时的下游 await，会拖死整进程——后面接 DB 时再强化。

**本周完成标志**：上面验收表全勾；仓库可进 Git，作为后续周的起点。

---

## §2 第 3～4 周：Express + 登录任务 API

### 2.0 交付物

| 能力 | 说明 |
| --- | --- |
| 注册 / 登录 | 密码 `bcrypt` 哈希；登录发 JWT |
| `Authorization: Bearer` | 中间件校验；未登录 401 |
| `/tasks` CRUD | 只能操作自己的任务 |
| Zod 校验 | 非法 body → 400 |
| CORS | 能对上你的前端 Vite 端口 |

### 2.1 从原生迁到 Express 的改法

1. `npm i express zod bcryptjsonwebtoken cors`（及对应 `@types/*`）
2. 用 `express.json()` 替换手写 `readJson`
3. `app.ts` 改为 `Router`；`main.ts` 仍负责 `listen` + shutdown
4. 内存 `Map` 可暂时保留，第 5 周再换 DB

按本节目标做完后，用前端或 REST Client 跑通：注册 → 登录拿 token → CRUD 任务 → 无 token 被拒。

---

## §3 第 5～6 周：Postgres + ORM → 博客后端

### 3.0 交付物

把「任务 API」演进（或新建同仓模块）为博客：

- `User` / `Post`（可选 `Comment`）
- 注册登录沿用 JWT
- 文章：作者可写改删；列表/详情公开或按你的产品决定
- Prisma（或 Drizzle）+ 迁移；连接池由 ORM 管理

下面用 **Prisma + PostgreSQL** 演示；Drizzle 等价替换即可。

### 3.1 起数据库

```bash
docker run -d --name blog-pg \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=blog \
  -p 5432:5432 \
  postgres:16
```

`.env`（勿提交）：

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/blog
JWT_SECRET=dev-only-change-me
PORT=3000
```

`.env.example` 提交空值模板。

### 3.2 安装 Prisma

```bash
npm i @prisma/client
npm i -D prisma
npx prisma init
```

`prisma/schema.prisma`：

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id           String   @id @default(cuid())
  email        String   @unique
  passwordHash String
  name         String?
  posts        Post[]
  createdAt    DateTime @default(now())
}

model Post {
  id        String   @id @default(cuid())
  title     String
  slug      String   @unique
  content   String
  published Boolean  @default(false)
  authorId  String
  author    User     @relation(fields: [authorId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([authorId])
}
```

```bash
npx prisma migrate dev --name init
npx prisma generate
```

### 3.3 Prisma Client 单例

`src/db.ts`：

```ts
import { PrismaClient } from '@prisma/client'

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
})
```

开发热重载时注意别创建多个 client（tsx watch 通常可接受；若遇连接打满，用 globalThis 缓存单例——Prisma 文档有标准写法）。

关闭时在 `shutdown` 里 `await prisma.$disconnect()`。

### 3.4 文章路由要点（Express 伪代码级完整示例）

`src/routes/posts.ts`：

```ts
import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'
import { HttpError } from '../lib/http.js'

export const postsRouter = Router()

const createSchema = z.object({
  title: z.string().min(1).max(200),
  content: z.string().min(1),
  published: z.boolean().optional(),
  slug: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[a-z0-9-]+$/),
})

postsRouter.get('/', async (_req, res, next) => {
  try {
    const items = await prisma.post.findMany({
      where: { published: true },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        slug: true,
        createdAt: true,
        author: { select: { id: true, name: true } },
      },
    })
    res.json({ items })
  } catch (e) {
    next(e)
  }
})

postsRouter.get('/:slug', async (req, res, next) => {
  try {
    const post = await prisma.post.findUnique({
      where: { slug: req.params.slug },
      include: { author: { select: { id: true, name: true, email: true } } },
    })
    if (!post || !post.published) throw new HttpError(404, 'NOT_FOUND', 'post not found')
    res.json(post)
  } catch (e) {
    next(e)
  }
})

postsRouter.post('/', requireAuth, async (req, res, next) => {
  try {
    const userId = (req as AuthedRequest).userId
    const data = createSchema.parse(req.body)
    const post = await prisma.post.create({
      data: { ...data, authorId: userId },
    })
    res.status(201).json(post)
  } catch (e) {
    next(e)
  }
})

postsRouter.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    const userId = (req as AuthedRequest).userId
    const post = await prisma.post.findUnique({ where: { id: req.params.id } })
    if (!post) throw new HttpError(404, 'NOT_FOUND', 'post not found')
    if (post.authorId !== userId) throw new HttpError(403, 'FORBIDDEN', 'not your post')
    await prisma.post.delete({ where: { id: post.id } })
    res.status(204).end()
  } catch (e) {
    next(e)
  }
})
```

用户注册时把密码写成 `passwordHash`（`bcrypt.hash`），逻辑与第 3～4 周任务 API 相同，只是表换成 Prisma。

### 3.5 事务示例

删用户并级联已在 schema `onDelete: Cascade`；若要多表手写：

```ts
await prisma.$transaction(async (tx) => {
  await tx.comment.deleteMany({ where: { postId } })
  await tx.post.delete({ where: { id: postId } })
})
```

### 3.6 避坑

| 坑 | 处理 |
| --- | --- |
| N+1 | `include` / `select` 一次取齐，别循环 `findUnique` |
| 泄漏连接 | 进程退出 ` $disconnect`；热重载用单例 |
| 迁移 | 只走 `migrate`；生产用 `prisma migrate deploy` |
| 密码进 JSON | `select` 永远排除 `passwordHash` |

**本周完成标志**：公开列表 + 登录发文 + 只能删自己的文章；`prisma migrate` 可在空库重放。

---

## §4 第 7 周：Redis、安全、上传

### 4.0 交付物

- 文章详情 Redis 缓存；更新/删除时删 key  
- 管理端或 `role` 字段；非作者且非管理员不能改  
- 封面图上传（本周可先落本地 `uploads/` + 静态托管）  
- Helmet + 登录限流  

### 4.1 Redis

```bash
docker run -d --name blog-redis -p 6379:6379 redis:7
npm i ioredis
```

`src/redis.ts`：

```ts
import Redis from 'ioredis'

export const redis = new Redis(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379')

export async function cacheGet<T>(key: string): Promise<T | null> {
  const raw = await redis.get(key)
  return raw ? (JSON.parse(raw) as T) : null
}

export async function cacheSet(key: string, value: unknown, ttlSec = 60): Promise<void> {
  await redis.set(key, JSON.stringify(value), 'EX', ttlSec)
}

export async function cacheDel(...keys: string[]): Promise<void> {
  if (keys.length) await redis.del(...keys)
}
```

详情路由：

```ts
const key = `post:slug:${slug}`
const cached = await cacheGet<Post>(key)
if (cached) return res.json(cached)

const post = await prisma.post.findUnique({ where: { slug } /* ... */ })
if (!post?.published) throw new HttpError(404, 'NOT_FOUND', 'post not found')
await cacheSet(key, post, 60)
res.json(post)
```

更新/删除后：`await cacheDel(`post:slug:${post.slug}`)`。

shutdown：`redis.disconnect()`。

### 4.2 角色

Schema 加 `role String @default("USER")` // USER | ADMIN，再 migrate。鉴权后：

```ts
if (post.authorId !== userId && req.userRole !== 'ADMIN') {
  throw new HttpError(403, 'FORBIDDEN', 'forbidden')
}
```

### 4.3 上传（本地版，上线再换 OSS）

```bash
npm i multer
npm i -D @types/multer
mkdir -p uploads
```

```ts
import multer from 'multer'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const storage = multer.diskStorage({
  destination: 'uploads/',
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    cb(null, `${randomUUID()}${ext}`)
  },
})

export const uploadImage = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(new Error('only jpeg/png/webp'))
      return
    }
    cb(null, true)
  },
}).single('file')
```

```ts
app.use('/uploads', express.static('uploads'))
app.post('/posts/:id/cover', requireAuth, uploadImage, async (req, res, next) => {
  try {
    if (!req.file) throw new HttpError(400, 'VALIDATION', 'file required')
    // 校验作者后：prisma.post.update({ data: { coverUrl: `/uploads/${req.file.filename}` } })
    res.json({ coverUrl: `/uploads/${req.file.filename}` })
  } catch (e) {
    next(e)
  }
})
```

容器里 `uploads/` 要挂 volume；生产改为 S3/OSS 预签名直传。

### 4.4 安全加固

```bash
npm i helmet express-rate-limit
```

```ts
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'

app.use(helmet())
app.use(
  '/auth/login',
  rateLimit({ windowMs: 60_000, max: 20, standardHeaders: true, legacyHeaders: false }),
)
```

生产错误中间件：`NODE_ENV === 'production'` 时不把 `err.stack` 返回客户端。

**本周完成标志**：改文章后详情缓存会变；越权 403；能上传封面并在 GET 里看到 URL。

---

## §5 第 8 周：测试与日志

### 5.0 交付物

- 集成测：注册、登录、发文、越权、校验失败  
- 结构化日志 + `requestId`  
- CI 跑 `lint` + `test`（Git 规范按你现有前端约定即可）  

### 5.1 测试工具

```bash
npm i -D vitest supertest @types/supertest
```

`package.json`：

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

导出不 listen 的 `app`（Express 实例）。`main.ts` 才 `listen`。

`src/app.test.ts` 示意：

```ts
import request from 'supertest'
import { describe, it, expect, beforeAll } from 'vitest'
import { app } from './app.js'
import { prisma } from './db.js'

describe('auth + posts', () => {
  const email = `u_${Date.now()}@test.com`
  const password = 'Password1!'
  let token = ''

  beforeAll(async () => {
    // 可用独立 TEST_DATABASE_URL；或每测前清理
  })

  it('registers and logs in', async () => {
    await request(app).post('/auth/register').send({ email, password }).expect(201)
    const res = await request(app).post('/auth/login').send({ email, password }).expect(200)
    token = res.body.token
    expect(token).toBeTruthy()
  })

  it('creates post when authed', async () => {
    const res = await request(app)
      .post('/posts')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Hello',
        slug: `hello-${Date.now()}`,
        content: 'world',
        published: true,
      })
      .expect(201)
    expect(res.body.title).toBe('Hello')
  })

  it('rejects unauthenticated create', async () => {
    await request(app)
      .post('/posts')
      .send({ title: 'x', slug: 'x', content: 'y' })
      .expect(401)
  })
})
```

测完 `await prisma.$disconnect()`（在 `afterAll`）。CI 里先起 Postgres 再 `prisma migrate deploy` 再 `npm test`。

### 5.2 请求日志中间件

```ts
import type { Request, Response, NextFunction } from 'express'
import { randomUUID } from 'node:crypto'

export function requestLog(req: Request, res: Response, next: NextFunction) {
  const requestId =
    typeof req.headers['x-request-id'] === 'string'
      ? req.headers['x-request-id']
      : randomUUID()
  res.setHeader('x-request-id', requestId)
  const start = Date.now()
  res.on('finish', () => {
    console.log(
      JSON.stringify({
        level: 'info',
        requestId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        ms: Date.now() - start,
      }),
    )
  })
  next()
}
```

禁止 log `authorization`、密码、cookie 全文。

**本周完成标志**：`npm test` 绿；故意改坏越权逻辑时测试会红。

---

## §6 第 9～10 周：Docker、CI、上线

### 6.0 交付物

- `docker compose up` 起 api + postgres + redis（+ 前端可选）  
- CI：测试 → 构建镜像 → 部署到你的机器/平台  
- 公网或局域网可访问；README 写清 env  

### 6.1 Dockerfile

```dockerfile
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
COPY . .
RUN npx prisma generate && npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
RUN useradd -r -u 1001 nodeapp
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/node_modules/@prisma ./node_modules/@prisma
COPY prisma ./prisma
USER nodeapp
EXPOSE 3000
CMD ["node", "dist/main.js"]
```

**PID 1 必须是 `node`**，不要用 `npm start`，否则 SIGTERM 常常进不了进程，优雅退出失效。

### 6.2 compose

`docker-compose.yml`：

```yaml
services:
  db:
    image: postgres:16
    environment:
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: blog
    volumes:
      - pgdata:/var/lib/postgresql/data
    ports:
      - '5432:5432'

  redis:
    image: redis:7
    ports:
      - '6379:6379'

  api:
    build: .
    environment:
      DATABASE_URL: postgresql://postgres:postgres@db:5432/blog
      REDIS_URL: redis://redis:6379
      JWT_SECRET: change-me-in-real-deploy
      PORT: '3000'
      NODE_ENV: production
    ports:
      - '3000:3000'
    depends_on:
      - db
      - redis
    # 入口可先：sh -c "npx prisma migrate deploy && node dist/main.js"
    # 若用上面 CMD，另做 migrate job / 改 entrypoint

volumes:
  pgdata:
```

本地验证：

```bash
docker compose up --build
curl -s localhost:3000/health
```

加 `/ready`：里面对 `prisma.$queryRaw` / `redis.ping`；编排用 ready 探活，liveness 仍用轻量 `/health`。

### 6.3 CI 草图（GitHub Actions）

```yaml
name: api
on:
  push:
    branches: [main]
jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: blog
        ports: ['5432:5432']
      redis:
        image: redis:7
        ports: ['6379:6379']
    env:
      DATABASE_URL: postgresql://postgres:postgres@localhost:5432/blog
      REDIS_URL: redis://localhost:6379
      JWT_SECRET: ci-secret
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: npm
      - run: npm ci
      - run: npx prisma migrate deploy
      - run: npm test
      - run: npm run build
```

部署步按你现有前端发布习惯接：SSH + compose pull、或容器平台。密钥用 Actions secrets。

### 6.4 上线检查清单

- [ ] `JWT_SECRET` / DB 密码不是仓库里的默认值  
- [ ] CORS `origin` 指向真实前端域  
- [ ] 上传目录有 volume 或已改 OSS  
- [ ] 滚动重启时进程能吃到 SIGTERM  
- [ ] `replicas × pool` 不会打满 Postgres  
- [ ] README：env 表、migrate、compose、健康检查 URL  

**全程完成标志**：浏览器打开你的前端，能注册登录、读写文章；API 在独立域名或路径下稳定服务。

---

## 附录：速查

| 场景 | 做法 |
| --- | --- |
| 堵事件循环 | 热路径禁 Sync |
| 池子 / Redis | 退出时 disconnect；多实例不进进程内存会话 |
| 发布卡死 | PID 1 = `node`；SIGTERM；ready ≠ live |
| SQL 注入 | Prisma / 参数化 |
| 模块路径 | TS 相对导入带 `.js` |
