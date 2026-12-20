# curl

> 命令行发 HTTP 请求。调本地 API、看状态码和响应体，比开浏览器快。macOS / Linux 一般自带。

```bash
curl --version
```

---

## 最常用写法

```bash
# GET（默认就是 GET）
curl -s localhost:3000/health

# 看响应头 + 状态行
curl -i localhost:3000/health

# 只要状态码
curl -s -o /dev/null -w '%{http_code}\n' localhost:3000/tasks
```

| 选项 | 作用 |
| --- | --- |
| `-s` | 安静模式，不显示进度条 |
| `-i` | 输出响应头 |
| `-X METHOD` | 指定方法：`POST` / `PUT` / `PATCH` / `DELETE` / `OPTIONS` |
| `-H 'Name: value'` | 请求头 |
| `-d '...'` | 请求体（默认会变成 POST） |
| `-o file` | 响应体写到文件 |
| `-w '...'` | 额外打印格式化信息（如状态码） |
| `-L` | 跟随重定向 |
| `-v` | 详细：请求/响应头都打印，排障用 |

没写 `http://` 时，很多环境会默认补上；写全更稳：`http://localhost:3000/health`。

---

## JSON 接口

```bash
curl -s -X POST localhost:3000/auth/register \
  -H 'content-type: application/json' \
  -d '{"email":"a@test.com","password":"password1"}'
```

`-d` 传 JSON 时务必带 `content-type: application/json`，否则服务端可能当表单解析失败。

从文件读 body：

```bash
curl -s -X POST localhost:3000/tasks \
  -H 'content-type: application/json' \
  -d @body.json
```

---

## 带 Token（Bearer）

```bash
export TOKEN=粘贴登录返回的token

curl -s localhost:3000/tasks \
  -H "Authorization: Bearer $TOKEN"

curl -s -X POST localhost:3000/tasks \
  -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"title":"写文档"}'

curl -s -X PATCH localhost:3000/tasks/任务id \
  -H "Authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' \
  -d '{"done":true}'

curl -s -X DELETE localhost:3000/tasks/任务id \
  -H "Authorization: Bearer $TOKEN"
```

双引号里才能展开 `$TOKEN`；单引号不会展开变量。

---

## 查 CORS 预检

```bash
curl -i -X OPTIONS localhost:3000/tasks \
  -H 'Origin: http://localhost:5173' \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: authorization'
```

看有没有 `Access-Control-Allow-Origin` 等头。

---

## 实用小组合

```bash
# 登录 → 抽出 token（响应是 {"token":"..."} 时）
TOKEN=$(curl -s -X POST localhost:3000/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"a@test.com","password":"password1"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")

# 失败时也显示 body + 状态码
curl -s -w '\nhttp_code=%{http_code}\n' localhost:3000/tasks \
  -H "Authorization: Bearer $TOKEN"

# 表单（少见；多数 API 用 JSON）
curl -s -X POST localhost:3000/login \
  -d 'email=a@test.com&password=password1'
```

美化 JSON（已装 `jq` 时）：

```bash
curl -s localhost:3000/tasks -H "Authorization: Bearer $TOKEN" | jq .
```

---

## 易踩坑

1. **忘了 `-H content-type`**：JSON body 发出去了，服务端当纯文本/表单。
2. **`-X GET` 还带 `-d`**：有的环境行为怪异；GET 别带 body。
3. **shell 引号**：JSON 里的双引号要用 `'` 包住整段 `-d '...'`，或转义。
4. **HTTPS 自签证书**：开发可加 `-k` 跳过校验，生产别依赖这个。
5. **只看 body 不知道失败**：加上 `-i` 或 `-w '%{http_code}\n'`。
