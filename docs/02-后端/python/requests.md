# requests

requests 发 HTTP 请求，把响应收成一个对象。`get`、`post` 这些函数发完就返回。连接复用、Cookie、默认请求头放在 `Session` 里。

下面按 Python 3.12、requests 2.32 写。超时要自己传，不传会一直等。

## 安装

```bash
uv add requests
```

```python
import requests
```

## 发一次请求

```python
r = requests.get("https://httpbin.org/get", timeout=5)
print(r.status_code)   # 200
```

`get` `post` `put` `patch` `delete` `options` 各有一个函数，参数相同，差别只在方法。也可以直接写方法名：

```python
r = requests.request("GET", "https://httpbin.org/get", timeout=5)
```

`head` 默认不跟随重定向，其余方法默认跟随。见后面「重定向」。

顶层函数每次新建一个 `Session`，响应返回后连接就关了。对同一主机连续请求时，自己建一个 `Session`，连接才能复用。见后面「Session」。

## 读响应

```python
r.status_code    # 200
r.ok             # 小于 400 为 True
r.reason         # 'OK'
r.url            # 最终地址，跟随重定向之后的那个
r.encoding       # 从头里的 charset 得到，没有就是 None
r.headers["content-type"]
r.text           # 按 encoding 解码成 str
r.content        # 原始 bytes
r.json()         # 把正文当 JSON 解析
r.elapsed        # 从发出到收到响应头的耗时，timedelta
```

响应头的键不区分大小写，`r.headers["Content-Type"]` 和 `r.headers["content-type"]` 是同一个值。

`r.text` 用 `r.encoding` 解码。头里没有 charset 时，`encoding` 是 `None`，读 `text` 才会去猜编码，结果在 `r.apparent_encoding`。已经知道编码就先赋值，再读正文：

```python
r.encoding = "utf-8"
print(r.text)
```

`r.json()` 在能从正文开头判断出 UTF-8、UTF-16、UTF-32 时按那个解码，判断不了再走 `r.text`。正文不是 JSON 时抛 `requests.exceptions.JSONDecodeError`。

`r.content` 和 `r.text` 会把正文一次读进内存。大文件用后面的「下载大文件」。

## 查询参数

参数交给 `params`，requests 负责转义和拼接。值是 `None` 的键会被丢掉。

```python
r = requests.get(
    "https://httpbin.org/get",
    params={"q": "python requests", "page": 1, "empty": None},
    timeout=5,
)
print(r.url)
# https://httpbin.org/get?q=python+requests&page=1
```

同一个键要出现多次，值用列表，或者传元组列表来保住顺序：

```python
params={"tag": ["web", "python"]}
# tag=web&tag=python

params=[("tag", "web"), ("tag", "python")]
```

## 请求头

```python
r = requests.get(
    "https://httpbin.org/headers",
    headers={
        "User-Agent": "demo/1.0",
        "Accept": "application/json",
    },
    timeout=5,
)
```

`User-Agent` 不传时，requests 会带自己的，形如 `python-requests/2.32.x`。很多站点会拦这个默认值，调用别人的接口时换成自己的。

用了 `json=` 或 `files=` 时，`Content-Type` 由 requests 填，里面带边界或字符集。这两种情况别自己再写 `Content-Type`。

## JSON 和表单

`json=` 把对象编成 JSON 正文，并带上 `Content-Type: application/json`：

```python
r = requests.post(
    "https://httpbin.org/post",
    json={"name": "张三", "age": 18},
    timeout=5,
)
print(r.json()["json"])   # {'name': '张三', 'age': 18}
```

`data=` 传字典，正文是 `application/x-www-form-urlencoded`：

```python
r = requests.post(
    "https://httpbin.org/post",
    data={"name": "张三", "age": 18},
    timeout=5,
)
print(r.json()["form"])   # {'name': '张三', 'age': '18'}
```

表单里的值都会变成字符串。数字要在服务端再转。重复键同样用列表或元组列表。

`data=` 传 `str` 或 `bytes` 时，原样放进正文，不再做表单编码。`Content-Type` 需要自己写：

```python
requests.post(
    url,
    data="name=张三&age=18",
    headers={"Content-Type": "application/x-www-form-urlencoded"},
    timeout=5,
)
```

一次请求里用 `json` 或 `data` 其中一个。`data` 非空时，requests 用 `data` 做正文。

## 上传文件

`files` 让请求变成 `multipart/form-data`。文件用二进制打开。

```python
with open("a.png", "rb") as f:
    r = requests.post(
        url,
        files={"file": ("a.png", f, "image/png")},
        timeout=30,
    )
```

三元组是 `(文件名, 文件对象或字节, MIME 类型)`。只传文件对象也可以，文件名会从 `.name` 取，类型按 `application/octet-stream`：

```python
files={"file": open("a.png", "rb")}
```

这样打开的文件要自己关。上面的 `with` 会在请求返回后关掉它，请求进行中文件还开着。

表单字段和文件一起传时，字段放 `data`，文件放 `files`，整份请求都是 multipart：

```python
with open("a.png", "rb") as f:
    requests.post(
        url,
        data={"title": "封面"},
        files={"file": ("a.png", f, "image/png")},
        timeout=30,
    )
```

同一个字段名传多个文件，用元组列表：

```python
files=[
    ("images", ("a.png", a, "image/png")),
    ("images", ("b.png", b, "image/png")),
]
```

## 超时

`timeout` 不传等于一直等。对方不回、连接挂住，这个调用就不会返回。每次请求都带上。

一个数字同时限制「建立连接」和「两次收到数据的间隔」：

```python
requests.get(url, timeout=5)
```

分开写是 `(连接超时, 读取超时)`，单位秒：

```python
requests.get(url, timeout=(3, 10))
```

读取超时看的是套接字上多久没有新字节，整次下载可以长过这个数。大文件只要数据还在持续到来，就不会因为 `timeout=10` 被掐断。

超时抛 `requests.exceptions.Timeout`。连接阶段是它的子类 `ConnectTimeout`，等待响应字节时是 `ReadTimeout`。

重定向的每一跳各自计时。`timeout=5` 管的是单跳，整条重定向链可以更久。

## 状态码

2xx、3xx 不会自动抛错。4xx、5xx 也一样，要自己看 `status_code`，或调用 `raise_for_status()`：

```python
r = requests.get(url, timeout=5)
r.raise_for_status()
data = r.json()
```

`raise_for_status()` 在状态码大于等于 400 时抛 `requests.exceptions.HTTPError`。异常对象上的 `response` 就是这份响应，正文还在：

```python
try:
    r.raise_for_status()
except requests.exceptions.HTTPError as exc:
    print(exc.response.status_code)
    print(exc.response.text)
```

常用状态码有常量，`requests.codes.not_found` 是 404，`requests.codes.ok` 是 200。

## 异常

网络失败、超时、重定向过多，都继承 `requests.exceptions.RequestException`。调用外部接口时在这一层接住：

```python
try:
    r = requests.get(url, timeout=5)
    r.raise_for_status()
    data = r.json()
except requests.exceptions.Timeout:
    print("超时")
except requests.exceptions.HTTPError as exc:
    print("状态码", exc.response.status_code)
except requests.exceptions.RequestException as exc:
    print("请求失败", exc)
```

`Timeout` 和 `HTTPError` 写在前面，它们也是 `RequestException`。`JSONDecodeError` 同样是 `RequestException`，会被最后一条接住。

常见的几类：

| 异常 | 什么时候 |
| --- | --- |
| `Timeout` | 连接或读取超过 `timeout` |
| `ConnectionError` | 连不上、连接被断开。证书问题是它的子类 `SSLError` |
| `HTTPError` | 调用了 `raise_for_status()`，状态码 ≥ 400 |
| `TooManyRedirects` | 重定向次数超过 `max_redirects`，默认 30 |
| `JSONDecodeError` | `r.json()` 解析失败 |
| `MissingSchema` | URL 没写 `http://` 或 `https://` |

## Session

`Session` 保住连接池，并把请求头、查询参数、认证、Cookie 带到之后的请求。同一台主机上的多次调用用它。

```python
with requests.Session() as s:
    s.headers.update({
        "User-Agent": "demo/1.0",
        "Accept": "application/json",
    })
    s.params = {"format": "json"}

    user = s.get("https://httpbin.org/get", timeout=5)
    other = s.get(
        "https://httpbin.org/get",
        params={"page": 1},
        headers={"Accept": "text/plain"},
        timeout=5,
    )
```

`with` 结束时关闭连接池。长时间跑的程序在退出前关掉，或者一直放在 `with` 里。

这一次调用里写出的项覆盖 Session 上的同名项。上面第二次请求的 `Accept` 是 `text/plain`，`User-Agent` 仍是 Session 里的。`params` 会合并，第二次实际带上 `format=json&page=1`。

Cookie 存在 `s.cookies` 里。响应里的 `Set-Cookie` 会留下来，下次同域请求自动带上。

Session 上还可以放这些，之后的请求都会用：

```python
s.auth = ("user", "pass")
s.trust_env = True          # 读环境变量里的代理，默认就是 True
s.max_redirects = 10
s.verify = True             # 校验 TLS 证书，默认 True
```

`requests.get` 内部也是建一个 Session，发完就关，所以它不会把 Cookie 留到下一次，也不会复用连接。

## 认证

`auth=("用户名", "密码")` 是 HTTP Basic，requests 会编码进 `Authorization` 头：

```python
requests.get(url, auth=("user", "pass"), timeout=5)
```

等价于 `auth=requests.auth.HTTPBasicAuth("user", "pass")`。摘要认证用 `HTTPDigestAuth`。

Bearer 令牌就是一个请求头：

```python
headers={"Authorization": f"Bearer {token}"}
```

自定义认证写一个函数，改 `PreparedRequest` 再把它返回。Session 的 `s.auth` 设成这个函数后，每次请求都会过一遍：

```python
def bearer(req):
    req.headers["Authorization"] = f"Bearer {token}"
    return req

s.auth = bearer
```

## Cookie

单次请求直接传字典：

```python
requests.get(url, cookies={"session": "abc"}, timeout=5)
```

这个字典只对这一次有效，响应里新下发的 Cookie 不会记下来。

要自动保存和回传，用 Session：

```python
with requests.Session() as s:
    s.get("https://httpbin.org/cookies/set/token/abc", timeout=5)
    r = s.get("https://httpbin.org/cookies", timeout=5)
    print(r.json()["cookies"])   # {'token': 'abc'}
```

手动放进罐子里时写上域名，否则可能不会被带出去：

```python
s.cookies.set("session", "abc", domain="httpbin.org")
```

## 重定向

除 `head` 以外，默认跟随重定向，最多 30 次。`r.url` 是最后一跳的地址。`r.history` 是中间每一跳的响应，按时间从早到晚，最后一跳不在里面。没有重定向时 `history` 是空列表。

```python
r = requests.get("https://httpbin.org/redirect/2", timeout=5)
print(r.status_code)          # 200
print(len(r.history))         # 2
print(r.history[0].status_code)  # 302
```

关掉跟随时，拿到的是第一份 3xx，`Location` 在头里：

```python
r = requests.get(url, allow_redirects=False, timeout=5)
print(r.headers["Location"])
```

`head` 要跟随就显式打开：`requests.head(url, allow_redirects=True, timeout=5)`。

301、302、303 会把方法改成 GET，并丢掉正文，和浏览器一致。307、308 保持原来的方法和正文。

次数上限在 Session 上改：`s.max_redirects = 5`。超过抛 `TooManyRedirects`。

## 下载大文件

`stream=True` 先返回响应头，正文留在连接上，等你来读。读完或离开 `with` 都会把连接还回去。

```python
with requests.get(url, stream=True, timeout=30) as r:
    r.raise_for_status()
    with open("out.bin", "wb") as f:
        for chunk in r.iter_content(chunk_size=64 * 1024):
            f.write(chunk)
```

`chunk_size` 是每次最多读多少字节。访问 `r.content` 或 `r.text` 仍会把剩下的正文一次读完。

按行读文本用 `iter_lines`。空行会被丢掉：

```python
with requests.get(url, stream=True, timeout=30) as r:
    r.raise_for_status()
    for line in r.iter_lines(decode_unicode=True):
        if line:
            print(line)
```

## TLS

默认校验服务端证书，用的是 certifi 那套 CA。校验失败抛 `requests.exceptions.SSLError`。

内网或自签证书时，把 CA 文件指给 `verify`：

```python
requests.get(url, verify="/path/to/ca.pem", timeout=5)
```

客户端证书用 `cert`。证书和私钥在两个文件里时传元组：

```python
requests.get(url, cert=("/path/client.crt", "/path/client.key"), timeout=5)
```

`verify=False` 会跳过校验。连接仍是加密的，但对方是谁不再确认。urllib3 会打一条警告。

## 代理

```python
proxies={
    "http": "http://10.10.1.10:3128",
    "https": "http://10.10.1.10:1080",
}

requests.get(url, proxies=proxies, timeout=5)
```

键是目标 URL 的协议。`https` 的值仍可以是 `http://代理地址`，表示用 HTTP 去连代理，再由代理连目标。

默认 `trust_env=True`，会读 `HTTP_PROXY`、`HTTPS_PROXY`、`ALL_PROXY`、`NO_PROXY`。代码里的 `proxies` 优先。不走环境变量里的代理：

```python
with requests.Session() as s:
    s.trust_env = False
    s.get(url, timeout=5)
```

`NO_PROXY` 是逗号分隔的域名或 IP，这些主机直连。

## 重试

重试在传输适配器上，不在 `get` 的参数里。`Session.mount` 按 URL 前缀挂上去，`https://` 要单独挂一次。

```python
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

retry = Retry(
    total=3,
    backoff_factor=0.5,
    status_forcelist=(429, 500, 502, 503, 504),
    allowed_methods=frozenset({"GET", "HEAD", "OPTIONS"}),
)
adapter = HTTPAdapter(max_retries=retry)

with requests.Session() as s:
    s.mount("https://", adapter)
    s.mount("http://", adapter)
    r = s.get(url, timeout=5)
    r.raise_for_status()
```

会重试的情况：连接失败、读到一半断开，以及状态码落在 `status_forcelist` 里。次数用尽后，连接类错误抛 `requests.exceptions.RetryError`。状态码类的重试用尽后，最后一次响应会返回给你，所以后面仍要 `raise_for_status()`。

`backoff_factor=0.5` 时，两次尝试之间大约等 0.5 秒、1 秒、2 秒，依次加倍。

`allowed_methods` 里没有的方法不会因为上面这些原因重试。默认名单里没有 POST。POST 重放可能把同一次操作做两遍，确认接口可以重放再加进去。

`timeout` 仍然要传。重试改变的是失败之后再试几次，每一试自己还有超时。

## 看实际发出去的请求

响应上的 `r.request` 是已经编码好的那一份：

```python
r = requests.post(url, json={"a": 1}, timeout=5)
req = r.request
print(req.method)          # POST
print(req.url)
print(req.headers)
print(req.body)            # b'{"a": 1}'
```

还没想发、只想看编码结果时，用 `Request` 准备一份：

```python
req = requests.Request(
    "GET",
    "https://httpbin.org/get",
    params={"q": "python"},
)
prepared = s.prepare_request(req)
print(prepared.url)
```

`s.send(prepared, timeout=5)` 再把它发出去。`prepare_request` 会把 Session 上的头、Cookie、认证合并进来。

## 一次调用的习惯写法

对外的 HTTP 调用把 Session、超时、状态码放在一起。Session 在外层建一次，每个请求都带超时，2xx 之外立刻失败：

```python
with requests.Session() as s:
    s.headers["User-Agent"] = "demo/1.0"
    try:
        r = s.get(url, params={"page": 1}, timeout=(3, 10))
        r.raise_for_status()
        data = r.json()
    except requests.exceptions.RequestException as exc:
        raise RuntimeError(f"拉取失败: {url}") from exc
```

上传和下载把超时放宽，下载再加 `stream=True`。同一台主机上的后续请求继续用这个 `s`。
