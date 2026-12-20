# Helmet

> Express 安全中间件：自动给响应加上一组 **HTTP 安全头**，降低 XSS、点击劫持、MIME 嗅探等常见风险。不能替代鉴权或输入校验，只是便宜的默认加固。

```bash
npm i helmet
```

```ts
import helmet from 'helmet'

app.use(helmet())
```

建议挂在靠前位置（在路由之前）；和 `cors`、`express.json` 一起用即可。

---

## 默认会做什么

`helmet()` 相当于启用一组子中间件。常见效果：

| 响应头 | 作用（简化） |
| --- | --- |
| `Content-Security-Policy` | 限制页面能加载哪些脚本/资源（防 XSS） |
| `X-Content-Type-Options: nosniff` | 禁止浏览器猜 MIME |
| `X-Frame-Options` / frame-ancestors | 限制被嵌进 iframe（防点击劫持） |
| `Strict-Transport-Security` | 强制后续用 HTTPS（HSTS；仅 HTTPS 站点有意义） |
| `Referrer-Policy` | 控制跳转时带多少 Referer |
| `Cross-Origin-*` | 跨源隔离相关策略 |

具体默认集合随 Helmet 大版本会变，以[官方文档](https://helmetjs.github.io/)为准。用 `curl -i` 看自己的响应头最直观：

```bash
curl -i localhost:3000/health
```

---

## 常用配置

纯 JSON API（不返回 HTML）时，CSP 往往用处不大，可以关小一点：

```ts
app.use(
  helmet({
    contentSecurityPolicy: false, // 不做页面 CSP
    crossOriginEmbedderPolicy: false, // 避免和某些前端资源策略冲突
  }),
)
```

需要自定义 CSP（自己有前端页面由 Express 托管时）：

```ts
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        styleSrc: ["'self'", "'unsafe-inline'"],
      },
    },
  }),
)
```

只要 HSTS，或单独调某一项：

```ts
app.use(
  helmet({
    hsts: { maxAge: 60 * 60 * 24 * 365, includeSubDomains: true },
  }),
)
```

也可以只启用某一个子功能（一般直接 `helmet()` 更省事）：

```ts
app.use(helmet.frameguard({ action: 'deny' }))
app.use(helmet.noSniff())
```

---

## 和 CORS 的关系

- **Helmet**：管「安全相关响应头」  
- **CORS**：管「谁可以跨域读你的 API」  

两者不互相替代。前后端分离时通常两个都挂：`helmet()` + `cors({ origin: ... })`。若开了很严的 Cross-Origin 头，偶发和前端加载字体/图片冲突，再按需关掉对应选项。

---

## 易踩坑

1. **以为装了就防住一切**：SQL 注入、弱口令、越权仍要业务层处理。  
2. **本地 HTTP 看 HSTS**：HSTS 主要对 HTTPS 生效；开发环境别被这个误导。  
3. **CSP 配太严**：内联脚本、CDN、开发热更新可能被拦；先 `false` 或放宽再收。  
4. **挂太晚**：在已 `res.json` 的路由后面再 `helmet()`，头加不上。
