# compression

> Express **响应压缩**中间件：按客户端 `Accept-Encoding` 用 gzip / deflate（等）压响应体，减小传输体积。JSON、HTML、JS/CSS 等文本收益大；已是图片/视频等二进制时通常跳过。

```bash
npm i compression
npm i -D @types/compression
```

```ts
import compression from 'compression'

app.use(compression())
```

建议靠前挂（在路由之前）；和 `helmet`、`cors`、`morgan`、`express.json` 一起用即可。

---

## 怎么确认生效

```bash
curl -i localhost:3000/tasks -H 'Accept-Encoding: gzip'
```

响应头里应有类似：

```text
Content-Encoding: gzip
Vary: Accept-Encoding
```

Body 在 curl 里可能是乱码（已压缩）；浏览器 / `curl --compressed` 会自动解压。

---

## 常用选项

```ts
app.use(
  compression({
    threshold: 1024, // 小于 1KB 不压（默认约 1kb）
    level: 6, // zlib 压缩级别 0～9，越高越慢、越小
    filter: (req, res) => {
      // 默认会跳过已有 Content-Encoding、或像图片这类类型
      if (req.headers['x-no-compression']) return false
      return compression.filter(req, res)
    },
  }),
)
```

| 选项 | 说明 |
| --- | --- |
| `threshold` | 响应体小于该字节数不压缩 |
| `level` | 压缩强度；默认一般够用 |
| `filter` | 返回 `false` 则不压该请求 |

---

## 注意点

1. **CPU 换带宽**：流量大、机器弱时要盯 CPU；很多场景前面 Nginx/`cdn` 已经在压，Node 层可不再挂。  
2. **别压已压缩内容**：`.png` / `.jpg` / `.zip` 等再压几乎无收益还浪费 CPU；默认 `filter` 会处理大部分情况。  
3. **流式 / SSE**：长连接、事件流有时不宜压；按需在 `filter` 里排除。  
4. **和反向代理重复**：Nginx `gzip on` + Express `compression()` 叠两层通常没必要，留一层即可。  
5. **小 JSON**：几十字节的响应压完可能更大，靠 `threshold` 跳过。

---

## 典型组装

```ts
import express from 'express'
import compression from 'compression'
import helmet from 'helmet'
import morgan from 'morgan'

const app = express()
app.use(helmet())
app.use(compression())
app.use(morgan('dev'))
app.use(express.json())
```
