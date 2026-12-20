# bcryptjs

> 密码不能明文存库。用 [`bcryptjs`](https://github.com/dcodeIO/bcrypt.js) 把明文哈希成不可逆字符串；登录时用 `compare` 比对。纯 JS 实现，装起来比原生 `bcrypt` 省事（性能略慢，一般够用）。

```bash
npm i bcryptjs
npm i -D @types/bcryptjs
```

```ts
import bcrypt from 'bcryptjs'
```

---

## 核心就两个 API

```ts
const hash = await bcrypt.hash('plain-password', 10) // 注册时
const ok = await bcrypt.compare('plain-password', hash) // 登录时
```

| API | 作用 |
| --- | --- |
| `bcrypt.hash(password, rounds)` | 生成哈希（内含随机 salt） |
| `bcrypt.compare(password, hash)` | 明文 vs 已存哈希，返回 `boolean` |

第二个参数 `rounds`（cost）越大越慢、越抗暴力破解。常用 **10～12**；开发可用 10，生产可 12。同一次 `hash` 结果每次都不同（salt 随机），所以**只能 `compare`，不能直接 `===`**。

同步版也有：`hashSync` / `compareSync`。在请求路径里优先用异步，避免堵事件循环。

---

## 注册 / 登录

```ts
type User = {
  id: string
  email: string
  passwordHash: string // 只存这个，不存明文
}

// 注册
async function register(email: string, password: string): Promise<User> {
  const passwordHash = await bcrypt.hash(password, 10)
  return { id: crypto.randomUUID(), email, passwordHash }
}

// 登录
async function login(email: string, password: string, user: User | undefined) {
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new Error('invalid email or password') // 统一文案，别暴露「用户不存在」
  }
  return user
}
```

返回给前端的用户对象要去掉 `passwordHash`：

```ts
function publicUser(u: User) {
  return { id: u.id, email: u.email }
}
```

---

## 哈希长什么样

```text
$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy
 │  │  └─ salt + hash
 │  └─ rounds = 10
 └─ 算法标识
```

salt 已嵌在字符串里，`compare` 时不用单独存 salt。库升级或改 rounds 后，旧哈希仍可用原串校验；需要时可登录成功后再用新 rounds 重 `hash` 写回。

---

## 和 MD5 / SHA 的差别

| | MD5/SHA | bcrypt |
| --- | --- | --- |
| 设计目标 | 快校验 / 指纹 | 故意算得慢 |
| salt | 要自己加 | 内置 |
| 彩虹表 | 无 salt 时易中招 | 难 |
| 存密码 | **不要用** | 适合 |

密码场景用 bcrypt / argon2 / scrypt；不要 `md5(password)`。

---

## 易踩坑

1. **只存 hash**：日志、响应、JWT payload 里都不要出现明文或 hash。
2. **`rounds` 别太大**：15+ 可能让每次注册/登录卡几百毫秒甚至更久。
3. **失败信息统一**：邮箱不存在和密码错误都回同一句，减少枚举账号。
4. **截断**：bcrypt 实际只用密码前 72 字节；超长密码先自己规范长度，或换 argon2。
5. **`bcrypt` vs `bcryptjs`**：API 几乎一样；前者绑原生，更快；环境装不上原生编译时用 `bcryptjs`。
