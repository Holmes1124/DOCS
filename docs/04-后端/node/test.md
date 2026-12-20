# 单测

> 改代码之后，用自动化用例确认行为还对。Node 后端里最常见的两层：**纯函数单测**（校验、算价格、拼 token）和 **接口测试**（拿 Express `app` 发假请求）。本仓库示例用 [Vitest](https://vitest.dev/) + [Supertest](https://github.com/ladjs/supertest)。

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

Vitest 默认就是 Node 环境，后端项目一般不用再配 `jsdom`。文件名带 `.test.ts` 或 `.spec.ts` 才会被收集。

---

## 1. 第一条用例

被测函数：

```ts
// src/lib/price.ts
export function total(price: number, count: number) {
  if (count < 1) throw new Error('count must be >= 1')
  return price * count
}
```

用例：

```ts
// src/lib/price.test.ts
import { describe, expect, it } from 'vitest'
import { total } from './price.js'

describe('total', () => {
  it('multiplies price and count', () => {
    expect(total(10, 3)).toBe(30)
  })

  it('rejects count < 1', () => {
    expect(() => total(10, 0)).toThrow('count must be >= 1')
  })
})
```

```bash
npm test              # 跑一遍就退出，CI 用这个
npm run test:watch    # 改文件就重跑，本地写用例时用
```

通过时大致是 `Tests  2 passed`。把期望改成 `31`，失败信息会打印实际值 `30`。

---

## 2. 常用断言

| 写法 | 含义 |
| --- | --- |
| `expect(x).toBe(1)` | 严格相等（`===`） |
| `expect(obj).toEqual({ a: 1 })` | 对象/数组深比较 |
| `expect(obj).toMatchObject({ id: '1' })` | 只核对列出的字段 |
| `expect(arr).toHaveLength(2)` | 长度 |
| `expect(fn).toThrow()` | 同步函数会抛错 |
| `await expect(p).rejects.toThrow()` | Promise 会失败 |
| `expect(x).toBeTruthy()` | 真值 |

异步函数直接 `await`：

```ts
it('loads user', async () => {
  const user = await findUser('1')
  expect(user?.email).toBe('a@test.com')
})
```

---

## 3. 测 Express 接口

关键一步：**导出不 `listen` 的 `app`**，Supertest 在进程内发请求，不用占端口。

`src/app.ts`：

```ts
import express from 'express'

export function createApp() {
  const app = express()
  app.use(express.json())

  app.get('/health', (_req, res) => {
    res.json({ ok: true })
  })

  app.post('/tasks', (req, res) => {
    const title = req.body?.title
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'title required' })
    }
    res.status(201).json({ id: '1', title })
  })

  return app
}
```

`src/main.ts` 才开端口：

```ts
import { createApp } from './app.js'
createApp().listen(3000)
```

`src/app.test.ts`：

```ts
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app.js'

const app = createApp()

describe('GET /health', () => {
  it('returns ok', async () => {
    const res = await request(app).get('/health')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ ok: true })
  })
})

describe('POST /tasks', () => {
  it('creates a task', async () => {
    const res = await request(app).post('/tasks').send({ title: '写测试' })
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ title: '写测试' })
  })

  it('rejects empty title', async () => {
    await request(app).post('/tasks').send({ title: '' }).expect(400)
  })
})
```

带登录态时加头：

```ts
await request(app)
  .post('/tasks')
  .set('Authorization', `Bearer ${token}`)
  .send({ title: '写测试' })
  .expect(201)
```

`.expect(201)` 是 Supertest 自己的断言，失败会直接让用例红掉，也可以改用 `expect(res.status)`。

每个接口至少测两条：**成功**，以及 **一种失败**（没登录 401、校验失败 400、别人的资源 403）。

---

## 4. Mock：把慢的、外部的换掉

单测里不要真的发邮件、打第三方 HTTP。Vitest 用 `vi`：

```ts
import { expect, it, vi } from 'vitest'

it('sends welcome mail', async () => {
  const sendMail = vi.fn().mockResolvedValue(undefined)
  await register({ email: 'a@test.com' }, { sendMail })
  expect(sendMail).toHaveBeenCalledOnce()
  expect(sendMail).toHaveBeenCalledWith(
    expect.objectContaining({ to: 'a@test.com' }),
  )
})
```

模块级替换：

```ts
import { vi } from 'vitest'

vi.mock('./mail.js', () => ({
  sendMail: vi.fn().mockResolvedValue(undefined),
}))
```

`vi.mock` 会提升到文件顶部，被测代码 `import` 到的已经是假实现。每条用例之间若要清空调用记录，在 `beforeEach` 里 `vi.clearAllMocks()`。

数据库有两种做法：

| 做法 | 适合 | 注意 |
| --- | --- | --- |
| 测真实库（独立 `TEST_DATABASE_URL`） | 接口集成测 | 测前 migrate，测后清表或换库 |
| 把仓储换成内存对象 | 纯业务逻辑 | 快，但 SQL 写错测不出来 |

接口层至少留几条打真实测试库的用例；算钱、鉴权规则尽量抽成纯函数来测。

---

## 5. 生命周期

```ts
import { afterAll, beforeAll, beforeEach } from 'vitest'

beforeAll(async () => {
  // 连测试库、migrate
})

beforeEach(async () => {
  // 清空表，避免用例互相污染
})

afterAll(async () => {
  await prisma.$disconnect()
})
```

同一文件里的用例默认按顺序跑。并行文件之间不要共用同一份可变内存数据。

---

## 6. 覆盖率（可选）

```bash
npm i -D @vitest/coverage-v8
npx vitest run --coverage
```

看终端里的百分比即可。先保证核心路径：注册登录、鉴权、校验失败、越权。数字本身代替不了「改坏逻辑时测试会红」。

---

## 7. 易踩坑

1. **测试里 `listen(3000)`**：端口冲突、用例结束进程不退。导出 `app`，交给 Supertest。  
2. **用例互相依赖**：后一条用前一条创建的 `token` 可以，但不要假设执行顺序跨文件。能在本用例里准备的数据就自己准备。  
3. **打到开发库**：测试会清数据。用单独的 `TEST_DATABASE_URL`。  
4. **只测成功路径**：校验、401、403 往往才是回归高发区。  
5. **mock 过度**：所有依赖都假掉，线上 SQL / 中间件顺序照样会炸。纯函数 mock，关键接口走真链路。  
6. **异步没 `await`**：请求还没回来用例就结束了，表现为偶发通过。`request(app)...` 前面加 `await`。  
7. **CI 用了 watch**：`vitest` 不带 `run` 会挂起等文件变化。流水线脚本用 `vitest run`。

内置替代方案：Node 自带 [`node:test`](https://nodejs.org/api/test.html)，零依赖，API 是 `test()` / `assert`。新项目继续用 Vitest 即可，断言和 mock 更省事。
