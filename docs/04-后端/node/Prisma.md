# Prisma

> Node / TypeScript 的 ORM：写一份 `schema.prisma`，既管**建表与迁移**，又自动生成**带完整类型的客户端**——查库有自动补全，字段拼错在写代码时就报错。
>
> 下面以 Prisma 6 常见写法（PostgreSQL + `prisma-client-js`）为例；Prisma 7+ 拆出了 `prisma.config.ts` 与驱动适配器，按[官方文档](https://www.prisma.io/docs)初始化即可，CRUD 用法基本一致。

```bash
npm i @prisma/client
npm i -D prisma
npx prisma init
```

核心工作流就三步：

```text
改 prisma/schema.prisma
  → npx prisma migrate dev --name xxx   （生成 SQL 迁移并更新数据库）
  → npx prisma generate                 （生成 TS 客户端；migrate dev 通常会自动跑）
  → 代码里用 prisma.user.findMany(...)
```

---

## 1. 连接数据库

`npx prisma init` 会生成 `.env` 和 `prisma/schema.prisma`。在 `.env` 里填 `DATABASE_URL`：

```env
DATABASE_URL="postgresql://user:password@localhost:5432/mydb?schema=public"
```

本地练手也可以换 SQLite（不用装数据库）：把 `provider` 改成 `"sqlite"`，`DATABASE_URL="file:./dev.db"`。

---

## 2. 定义 Schema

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
  name         String?
  passwordHash String
  posts        Post[]
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt
}

model Post {
  id        String   @id @default(cuid())
  title     String
  content   String?
  published Boolean  @default(false)
  authorId  String
  author    User     @relation(fields: [authorId], references: [id], onDelete: Cascade)
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([authorId])
}
```

常用语法：

| 写法 | 含义 |
| --- | --- |
| `@id` | 主键 |
| `@default(cuid())` / `uuid()` / `autoincrement()` | 默认主键策略 |
| `@unique` | 唯一约束（自动建唯一索引） |
| `String?` | 可为 `null`（不加 `?` 就是必填） |
| `@default(now())` / `@updatedAt` | 创建时间 / 更新时自动刷新 |
| `@relation(...)` | 外键关联；`onDelete: Cascade` 表示删用户时连带删文章 |
| `@@index([col])` | 普通索引，加速查询 |
| `@@map("users")` | 指定数据库里的实际表名 |

---

## 3. 迁移与常用 CLI

改完 schema 后执行：

```bash
npx prisma migrate dev --name init
```

会在 `prisma/migrations/` 下生成 SQL 文件并应用到库。**迁移文件要提交进 Git**，团队和生产才能重放。

| 命令 | 作用 | 使用时机 |
| --- | --- | --- |
| `npx prisma migrate dev --name xxx` | 生成迁移 + 改库 + generate | 开发环境改表 |
| `npx prisma migrate deploy` | 只执行已有迁移 | 生产 / CI 部署 |
| `npx prisma db push` | 直接把 schema 同步到库（不留迁移记录） | 快速原型 / 练手 |
| `npx prisma generate` | 根据 schema 重新生成客户端类型 | 装包后、改 schema 后 |
| `npx prisma studio` | 打开浏览器可视化看表改数据 | 本地调试 |
| `npx prisma migrate reset` | **清空并重建库** + 重跑迁移 | 仅限本地开发 |

---

## 4. Client 单例

一个应用只创建一个 `PrismaClient`（它内部自带连接池）。`src/db.ts`：

```ts
import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma
}
```

挂在 `globalThis` 是为了防止开发热重载（`tsx watch`、Next.js 等）反复 `new` 把数据库连接数打满。进程退出时可调用 `await prisma.$disconnect()`。

---

## 5. 常用 CRUD

```ts
import { prisma } from './db.js'

// 增
const user = await prisma.user.create({
  data: { email: 'a@test.com', name: 'Alice', passwordHash: '...' },
})

// 查单条（只能用 @id 或 @unique 字段；找不到返回 null）
const one = await prisma.user.findUnique({
  where: { email: 'a@test.com' },
})

// 查第一条（支持任意条件；找不到返回 null）
const first = await prisma.post.findFirst({
  where: { published: true, title: { contains: 'Prisma' } },
})

// 查列表（过滤 + 排序 + 分页）
const posts = await prisma.post.findMany({
  where: { published: true },
  orderBy: { createdAt: 'desc' },
  skip: 0,
  take: 20,
})

// 改（找不到会抛错）
const updated = await prisma.post.update({
  where: { id: 'post-id' },
  data: { published: true },
})

// 有则改、无则建
const upserted = await prisma.user.upsert({
  where: { email: 'a@test.com' },
  update: { name: 'Alice 2' },
  create: { email: 'a@test.com', name: 'Alice', passwordHash: '...' },
})

// 删（找不到会抛错）
await prisma.post.delete({
  where: { id: 'post-id' },
})
```

---

## 6. 关联查询与字段筛选

- `include`：在主表字段基础上，**顺带查出**关联表  
- `select`：**只返回**指定的字段（返回用户信息时用来排除 `passwordHash`）

```ts
// include：查文章并带上作者
const post = await prisma.post.findUnique({
  where: { id: 'post-id' },
  include: { author: true },
})

// select：只取安全字段
const safeUser = await prisma.user.findUnique({
  where: { id: 'user-id' },
  select: {
    id: true,
    email: true,
    name: true,
    posts: { select: { id: true, title: true } },
  },
})
```

嵌套写入（建用户时顺便建文章，自动在同一个事务里）：

```ts
await prisma.user.create({
  data: {
    email: 'b@test.com',
    passwordHash: '...',
    posts: {
      create: [{ title: '第一篇' }, { title: '第二篇' }],
    },
  },
})
```

---

## 7. 事务

要么全成功，要么全回滚。

```ts
// 1) 数组写法：几条独立操作打包
const [posts, total] = await prisma.$transaction([
  prisma.post.findMany({ take: 10 }),
  prisma.post.count(),
])

// 2) 回调写法：后一步依赖前一步结果（内部一定要用 tx，别用外面的 prisma）
await prisma.$transaction(async (tx) => {
  await tx.account.update({
    where: { id: fromId },
    data: { balance: { decrement: 100 } },
  })
  await tx.account.update({
    where: { id: toId },
    data: { balance: { increment: 100 } },
  })
})
```

---

## 8. 常见错误码

```ts
import { Prisma } from '@prisma/client'

try {
  await prisma.user.create({ data: { email: 'a@test.com', passwordHash: '...' } })
} catch (e) {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === 'P2002') {
      // 唯一约束冲突（如邮箱已注册）→ 409
    }
    if (e.code === 'P2025') {
      // update / delete 时记录不存在 → 404
    }
  }
  throw e
}
```

---

## 9. 易踩坑

1. **改完 schema 忘 `generate`**：TS 类型还是旧的，提示对不上；重新跑 `npx prisma generate`。  
2. **生产别跑 `migrate dev` 或 `db push`**：它们可能清空/重写数据；生产一律 `npx prisma migrate deploy`。  
3. **到处 `new PrismaClient()`**：会迅速耗尽数据库连接；全局共享一个单例。  
4. **`findUnique` 只能查 `@id` / `@unique`**：按普通字段查用 `findFirst` 或 `findMany`。  
5. **`update` / `delete` 找不到会抛错**：不像 `findUnique` 返回 `null`；先查或捕获 `P2025`。  
6. **直接把 `user` 吐给前端**：会把 `passwordHash` 一起返回；用 `select` 或手动剥掉。  
7. **事务里误用外层 `prisma`**：回调里用错了 `prisma` 而不是 `tx`，该语句不会随事务回滚。

---

## 对比 Alembic

先对齐定位：**Prisma 是 ORM + 迁移二合一**；Python 里的 **Alembic 只负责迁移**，ORM 要另配 SQLAlchemy（或 SQLModel）。

```text
Prisma          ≈  SQLAlchemy + Alembic
Prisma Migrate  ≈  Alembic
```

### 核心差异

| 维度 | Prisma Migrate | Alembic |
| --- | --- | --- |
| 定位 | ORM 内置迁移 | 独立迁移工具（配 SQLAlchemy） |
| 表结构来源 | `prisma/schema.prisma` | Python ORM Model 类 |
| 迁移文件 | 纯 `.sql`（`prisma/migrations/`） | `.py` 脚本（`alembic/versions/`） |
| 回滚 | **无内置 `down`**，推崇写新迁移向前修 | 每个版本自带 `upgrade()` / `downgrade()` |
| 数据迁移 | 改 `.sql` 或另写脚本 | 可直接在 `.py` 里写 SQL + Python 逻辑 |
| 版本记录表 | `_prisma_migrations` | `alembic_version` |
| 客户端生成 | 需要 `prisma generate` 生成 TS 类型 | 不需要，Python Model 本身就能用 |

### 命令对应

| 场景 | Prisma | Alembic |
| --- | --- | --- |
| 初始化 | `npx prisma init` | `alembic init alembic` |
| 生成并执行迁移（开发） | `npx prisma migrate dev --name xxx` | `alembic revision --autogenerate -m "xxx"` 后 `alembic upgrade head` |
| 仅生成迁移（不执行） | `npx prisma migrate dev --create-only` | `alembic revision --autogenerate -m "xxx"` |
| 执行迁移（生产） | `npx prisma migrate deploy` | `alembic upgrade head` |
| 回滚 | 无直接命令（写新迁移覆盖） | `alembic downgrade -1` |
| 查看状态 / 历史 | `npx prisma migrate status` | `alembic current` / `alembic history` |
| 仅标记已执行 | `npx prisma migrate resolve --applied xxx` | `alembic stamp head` |

体感上：Prisma Migrate **上手更省事**，生成的 SQL 一眼能看懂，但没有自动回滚；Alembic **控制力更强**，支持 `downgrade` 和复杂 Python 迁移逻辑，代价是配置和心智负担稍多一点。

