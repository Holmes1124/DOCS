# Zod

> TypeScript 的运行时校验库：写一份 schema，既能校验数据，又能推出类型。Python 里类似的角色是 **Pydantic**。

```bash
npm i zod
```

```ts
import { z } from 'zod'
```

---

## 和 Pydantic 的对应关系

| 概念 | Zod (TS) | Pydantic (Python) |
| --- | --- | --- |
| 定义模型 | `z.object({...})` | `class Model(BaseModel)` |
| 字段类型 | `z.string()` / `z.number()` | `str` / `int` |
| 可选 | `.optional()` | `x: str \| None = None` |
| 默认值 | `.default(v)` | `x: str = "v"` |
| 约束 | `.min(1).email()` | `Field(min_length=1)` / `EmailStr` |
| 校验 | `schema.parse(data)` | `Model.model_validate(data)` |
| 不抛错 | `schema.safeParse(data)` | `try/except ValidationError` |
| 推出类型 | `z.infer<typeof schema>` | 类本身就是类型 |
| 转成普通对象 | `parse` 的返回值本身就是 | `model.model_dump()` |
| 转成 JSON 字符串 | `JSON.stringify(data)` | `model.model_dump_json()` |
| 转换 | `.transform()` / `z.coerce` | `field_validator` / 类型强制 |
| 自定义规则 | `.refine()` | `@field_validator` / `@model_validator` |

两边都是：**一份声明 → 运行时校验 + 静态类型**。差别主要在语法：Zod 是链式 schema，Pydantic 是带注解的类。

序列化也不对称：Pydantic `parse` 后得到的是**模型实例**（`user.email`），要再 `model_dump()` / `model_dump_json()` 导回字典或 JSON；Zod `parse` 后已经是**普通对象**，直接用，要字符串就 `JSON.stringify`。

```ts
// Zod
const User = z.object({
  email: z.string().email(),
  age: z.number().int().min(0).optional(),
})
type User = z.infer<typeof User>

const u = User.parse({ email: 'a@b.com' }) // 已是普通对象
u                                          // { email: 'a@b.com' }
JSON.stringify(u)                          // '{"email":"a@b.com"}'
```

```python
# Pydantic
class User(BaseModel):
    email: EmailStr
    age: int | None = None

u = User.model_validate({"email": "a@b.com"})  # 模型实例
u.model_dump()                                 # {'email': 'a@b.com', 'age': None}
u.model_dump_json()                            # '{"email":"a@b.com","age":null}'
```

---

## 基本类型

```ts
z.string().min(1).max(200).email().trim()
z.number().int().positive().min(0).max(100)
z.boolean()
z.date()
z.literal('admin')
z.enum(['draft', 'published'])
```

可选 / 可空 / 默认：

```ts
z.string().optional()   // string | undefined
z.string().nullable()   // string | null
z.string().default('x') // 缺了就用 'x'
```

---

## 对象与组合

```ts
const schema = z.object({
  title: z.string().min(1),
  done: z.boolean().optional(),
})

z.array(z.string())
z.union([z.string(), z.number()])
z.record(z.string()) // Record<string, string>

schema.partial()              // 全可选
schema.pick({ title: true })  // 只留 title
schema.omit({ done: true })   // 去掉 done
schema.extend({ id: z.string() })
schema.strict()               // 多余字段报错（默认会丢掉）
```

---

## 解析

```ts
// 失败抛 ZodError
const data = schema.parse(input)

// 不抛错
const result = schema.safeParse(input)
if (!result.success) {
  console.log(result.error.flatten()) // { formErrors, fieldErrors }
  return
}
use(result.data)
```

推出类型：

```ts
type Data = z.infer<typeof schema>
```

---

## 转换

```ts
z.coerce.number()                          // "42" → 42
z.string().transform((s) => s.trim().toLowerCase())
z.preprocess((v) => String(v).trim(), z.string().min(1))
```

读环境变量常用 coerce：

```ts
z.object({
  PORT: z.coerce.number().default(3000),
  JWT_SECRET: z.string().min(16),
}).parse(process.env)
```

---

## 自定义规则

```ts
z.object({
  password: z.string().min(8),
  confirm: z.string(),
}).refine((d) => d.password === d.confirm, {
  message: '两次密码不一致',
  path: ['confirm'],
})
```

---

## 错误

```ts
import { ZodError } from 'zod'

try {
  schema.parse(input)
} catch (e) {
  if (e instanceof ZodError) {
    e.issues   // [{ path, message, code }]
    e.flatten() // 按字段归组，适合回给前端
  }
}
```

自定义文案：

```ts
z.string({ required_error: '必填' }).min(1, { message: '不能为空' })
```

---

## 速查

| 场景 | 写法 |
| --- | --- |
| 非空字符串 | `z.string().min(1)` |
| 邮箱 | `z.string().email()` |
| 可选布尔 | `z.boolean().optional()` |
| 字符串当数字 | `z.coerce.number()` |
| 枚举 | `z.enum(['a', 'b'])` |
| 推 TS 类型 | `z.infer<typeof schema>` |
| 安全校验 | `schema.safeParse(x)` |
