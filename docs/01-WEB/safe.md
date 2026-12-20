# 前端安全

> 浏览器里的页面会执行别人的 JS、自动带 Cookie、能被嵌进 iframe。前端安全的核心是：**别让不可信数据当代码跑**，以及 **别让别人的站点借你的登录态办事**。

| 攻击         | 一句话               | 前端侧关键                                |
| ------------ | -------------------- | ----------------------------------------- |
| XSS          | 往页面注入脚本       | 转义 / 勿 `innerHTML` 拼用户输入；CSP     |
| CSRF         | 借你的 Cookie 发请求 | SameSite Cookie；不用 Cookie 则影响小     |
| 点击劫持     | 透明 iframe 骗你点   | `X-Frame-Options` / CSP `frame-ancestors` |
| 开放重定向   | 登录后跳到钓鱼站     | 校验 redirect 白名单                      |
| 敏感信息泄露 | Token 乱存、打进日志 | 少存、HttpOnly、别上 CDN 明文密钥         |

---

## XSS

**Cross-Site Scripting**：攻击者把恶意脚本塞进页面，在**受害者浏览器**里执行，可读 Cookie / localStorage、改 DOM、冒充用户调 API。

### 常见类型

| 类型   | 怎么进                         | 例                                |
| ------ | ------------------------------ | --------------------------------- |
| 存储型 | 写入服务端，别人打开页面就中招 | 评论里塞 `<script>`               |
| 反射型 | 参数立刻反射进 HTML            | `?q=<script>...` 搜索结果原样输出 |
| DOM 型 | 纯前端把不可信数据写进 DOM     | `el.innerHTML = location.hash`    |

### 危险写法

```js
// 危险：用户输入当 HTML
el.innerHTML = userComment
document.write(location.search)
eval(userInput)

// React 也危险
<div dangerouslySetInnerHTML={{ __html: userComment }} />
```

### 防范

1. **默认当文本**：用 `textContent` / 框架默认转义（React `{userComment}` 会转义）。
2. **必须渲染 HTML 时**：服务端或可信库做白名单消毒（如 DOMPurify），不要手写正则「过滤 script」。
3. **Cookie 带会话时**：设 `HttpOnly`（JS 读不到），降低 XSS 偷会话的价值；Token 若放 `localStorage`，XSS 仍能偷——XSS 防住更重要。
4. **CSP（Content-Security-Policy）**：限制脚本只从自己的源加载，挡内联/陌生脚本（Helmet 可配）。
5. **富文本 / Markdown**：只允许安全标签；链接用 `https:`，注意 `javascript:` URL。

---

## CSRF

**Cross-Site Request Forgery**：你已登录站点 A，再打开恶意站 B；B 诱导浏览器**带着 A 的 Cookie** 向 A 发请求（改密码、转账、删数据）。浏览器自动带同站 Cookie，B 读不到 Cookie，但可以「借刀」。

```text
你已登录 bank.com（Cookie 在）
  → 打开 evil.com
  → evil 里 <form action="https://bank.com/transfer"> 自动提交
  → 浏览器带上 bank.com 的 Cookie → 银行以为是你点的
```

### 何时更危险

- 认证靠 **Cookie**，且接口是「改数据」的 POST/状态变更
- Cookie 未设 `SameSite`，或设了 `None`（跨站也会带）

前后端分离 + **`Authorization: Bearer`（Token 不在 Cookie）**：经典 CSRF 难打中——恶意站一般加不上你的自定义头。Token 在 Cookie 里则仍要防。

### 防范

1. **`SameSite=Lax` 或 `Strict`**（现代默认常是 Lax）：跨站导航带 Cookie 受限，多数 CSRF 失效。
2. **CSRF Token**：表单/请求头带服务端下发的随机 Token，服务端校验；恶意站读不到（同源策略）。
3. **关键操作再认证**：改密码、绑卡要求输入当前密码 / 二次验证。
4. **不要用 GET 改数据**：`<img src="https://a.com/delete?id=1">` 也能触发。
5. **检查 `Origin` / `Referer`**（辅助，不能单靠）。

---

## 点击劫持（Clickjacking）

恶意页用透明 iframe 叠在你的按钮上，你以为点的是「领奖」，实际点的是「授权 / 转账」。

**防范**（多在服务端响应头）：

- `X-Frame-Options: DENY`（或 `SAMEORIGIN`）， 告诉浏览器
  DENY：谁都不能嵌，包括你自己的站点
  SAMEORIGIN：只有同一来源的页面可以嵌，别的域名不行
- CSP：`frame-ancestors 'none'` / `'self'`
- 敏感页可用 JS 检测 `window.top !== window.self` 作辅助（头更可靠）

---

## 其它前端相关坑

### 开放重定向

```text
/login?next=https://evil.com  → 登录成功后跳到钓鱼站
```

只允许相对路径或白名单域名，禁止任意外部 URL。

### 前端存储

| 位置                              | 注意                                            |
| --------------------------------- | ----------------------------------------------- |
| `localStorage` / `sessionStorage` | XSS 可读；别放长期高权限密钥                    |
| Cookie                            | 会话用 `HttpOnly` + `Secure` + `SameSite`       |
| 内存                              | 相对更安全，刷新即没；可配合短 access + refresh |

### 依赖与供应链

`npm` 包被投毒、恶意浏览器扩展、拷贝来的「一键脚本」都可能变成 XSS。锁版本、审依赖、别随便贴控制台代码。

### HTTPS 与中间人

公网 Wi‑Fi 下 HTTP 可被改包注入脚本。全站 HTTPS；HSTS 减少降级（Helmet 的 HSTS）。

### Cookie 属性和作用

服务端用 `Set-Cookie` 下发。属性决定 Cookie 存在哪、谁能读、哪些请求会自动带上。会话 Cookie 建议：`HttpOnly` + `Secure` + `SameSite=Lax`（或 `Strict`）。

| 属性 | 作用 |
| --- | --- |
| `Name=Value` | Cookie 本身的名字和内容，例如 `sid=abc`。会话 ID 放这里，不要放明文密码 |
| `Domain` | 哪些域名会收到。不写则只给当前主机；写成 `.example.com` 时子域也会带上，范围越大泄露面越大 |
| `Path` | 哪些路径会带上。`Path=/` 表示全站；写成 `/admin` 则只有该路径及子路径会带 |
| `Expires` | 过期的绝对时间。过了这个点浏览器删除 |
| `Max-Age` | 从现在起再活多少秒。和 `Expires` 同时出现时以 `Max-Age` 为准。两个都不写，就是会话 Cookie，一般关掉浏览器后清除 |
| `HttpOnly` | 禁止 JS 通过 `document.cookie` 读取。XSS 偷不走这份 Cookie；浏览器发请求时仍会自动带上 |
| `Secure` | 只在 HTTPS 请求里发送，避免明文 HTTP 被中间人看到。设 `SameSite=None` 时必须同时带 `Secure` |
| `SameSite` | 跨站请求要不要带。`Strict`：跨站一律不带。`Lax`（现代默认常见）：跨站顶级 GET 导航会带，跨站 POST、图片、`fetch` 不带。`None`：跨站也带，CSRF 风险更高 |

```http
Set-Cookie: sid=abc; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800
```

`HttpOnly` 挡的是脚本读 Cookie，挡不住浏览器自动携带，所以它降低 XSS 偷会话的价值，替代不了 CSRF 防护。

---

## 前端自检清单

- [ ] 用户可控内容不进 `innerHTML` / `dangerouslySetInnerHTML` / `eval`
- [ ] 会话 Cookie：`HttpOnly` + `Secure` + `SameSite`
- [ ] 状态变更接口不靠「纯 Cookie + 无 CSRF 防护」
- [ ] 敏感页禁止被随意 iframe
- [ ] 登录后跳转地址有白名单
- [ ] 生产开 CSP（按页面逐步收紧）
- [ ] Token / 密钥不进仓库、不打进前端公开配置里的「真密钥」
