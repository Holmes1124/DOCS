# Nginx

Nginx 对外打开 80 / 443，按域名和路径决定：直接返回磁盘上的文件，或把请求转给后面的 Node / Python / 容器进程。下面按底层逻辑、语法配置、常见故障三块讲。

## nginx能做甚么，对比apache的优势是什么

### Nginx 能做什么

| 能力            | 典型用法                                                                |
| --------------- | ----------------------------------------------------------------------- |
| 静态资源        | 托管前端构建产物：`index.html`、JS、CSS、图片。配合 `expires` 做缓存    |
| 反向代理        | 把 `/api` 转到本机 `127.0.0.1:3000`。应用只听内网端口，公网只暴露 Nginx |
| HTTPS 终止      | 证书挂在 Nginx 上，浏览器走 TLS，后面的进程继续 HTTP                    |
| 负载均衡        | `upstream` 把请求分到多台后端，可配权重、备份节点、健康检查             |
| 虚拟主机        | 同一台机器、同一个 80 端口，按 `server_name` 拆成多个站点               |
| 动静分离        | `/` 走静态文件，`/api/` 走反代，一个域名同时提供页面和接口              |
| 限流限连        | `limit_req` 限制每秒请求数，`limit_conn` 限制同一 IP 的连接数           |
| 压缩与缓存      | `gzip` 缩小文本体积；`proxy_cache` 把后端响应缓存在本地                 |
| 重写与跳转      | `return 301` 把 HTTP 跳到 HTTPS，`rewrite` 改路径                       |
| WebSocket / TCP | `Upgrade` 头转发 WebSocket；`stream` 模块还能代理 MySQL、Redis 这类 TCP |

### 和 Apache 比，优势在哪

两者都能当 Web 服务器、都能反代、都能挂 HTTPS。差别主要在处理连接的方式和配置模型。

Apache 的经典模型是：一条连接占用一个进程或一条线程（prefork / worker）。连接一多，进程和内存跟着涨。后来的 `event` MPM 改善了空闲 keepalive 连接的占用，高并发场景里 Nginx 仍更常见。

Nginx 用少量 worker 进程，每个 worker 一条事件循环，靠 `epoll` 同时挂住大量连接。一条连接大部分时间在等网络，worker 可以先去处理别的连接。

|                | Nginx                                              | Apache                                                  |
| -------------- | -------------------------------------------------- | ------------------------------------------------------- |
| 并发模型       | 少量 worker + 事件循环，一条连接占用很少内存       | 进程 / 线程跟连接走，连接多时内存涨得快                 |
| 静态文件、反代 | 这是它的主场，配置直接，转发开销小                 | 能做，高并发时通常更吃资源                              |
| 配置生效       | 改集中配置，`nginx -t` 后 `reload`，旧连接做完再退 | 同样能 reload；另外支持目录里的 `.htaccess`，请求时再读 |
| `.htaccess`    | 所有规则写在站点配置里，改完要 reload              | 虚拟主机用户可以自己改目录规则，适合共享主机            |
| 动态内容       | 交给 PHP-FPM 或后面的应用进程                      | 同样常配 PHP-FPM；历史上 `mod_php` 把解释器嵌在进程里   |
| 常见位置       | 网站入口、API 网关前的那一层、Ingress              | 传统 LAMP、需要 `.htaccess` 的老站点                    |

Apache 仍然合适的场合：机器上已经是 LAMP，业务依赖 `.htaccess`，或者团队只熟 Apache 的重写规则。也可以让 Nginx 站在前面做静态资源和反代，Apache 只处理后面的动态请求。

新项目如果是「前端静态文件 + 后端 API」，入口用 Nginx 即可。

## 底层逻辑

### Master / Worker 进程模型

Nginx 启动后通常是一个 **master 进程** 加若干 **worker 进程**。两者都是操作系统里的独立进程。master 用 `fork` 拉起 worker，worker 是 master 的子进程。

```text
master 进程   读配置、绑端口、拉起 / 回收 worker、处理 reload
  ├── worker 进程  真正收连接、读请求、回响应
  ├── worker 进程
  └── worker 进程
```

```bash
ps aux | grep nginx
# nginx: master process /usr/sbin/nginx
# nginx: worker process
```

`worker_processes auto` 时，worker 进程数量等于 CPU 核数。每个 worker 内部是**单线程**事件循环，靠非阻塞 I/O 同时挂住大量连接。一个 worker 能挂多少连接，由 `events` 里的 `worker_connections` 决定。

**事件循环**是 worker 里那段不停转的逻辑：等事件 → 处理已经就绪的连接 → 再回去等。**`epoll` 是 Linux 内核提供的 I/O 多路复用接口**，事件循环用它来问「我盯着的这一大堆连接里，现在哪些可读、哪些可写」。`epoll` 本身不处理 HTTP，只负责通知。macOS / BSD 上对应的是 `kqueue`。

worker 的一轮大致是：

```text
1. 把要关心的连接登记进 epoll（监听 80/443 的 socket、已接入的客户端、连后端的 socket）
2. 调用 epoll_wait，没有事件就睡着，不空转
3. 内核返回一批就绪的连接
4. worker 逐个处理：accept 新连接、读请求、写响应、读后端回包
5. 回到第 2 步
```

### 一次请求怎么走完

```mermaid
flowchart TD
  accept["worker 接受 TCP 连接"] --> tls{"443 ?"}
  tls -->|是| handshake["TLS 握手，用 server 上的证书"]
  tls -->|否| parse["解析 HTTP 请求行和头"]
  handshake --> parse
  parse --> server["按 listen + Host 选出 server"]
  server --> location["按 URI 选出 location"]
  location --> handle{"location 里写了什么"}
  handle -->|root / try_files| file["读磁盘文件返回"]
  handle -->|proxy_pass| upstream["连后端，转发请求，把响应传回浏览器"]
  handle -->|return| direct["直接回状态码和正文"]
  file --> log["写 access_log"]
  upstream --> log
  direct --> log
```

选 `server`：先看 `listen` 的地址和端口，再拿请求头里的 `Host` 去对 `server_name`。对不上任何名字时，落到这个端口上的 `default_server`（没写的话就是该端口第一个 `server`）。

选 `location`：在已经选定的 `server` 里，用 URI 匹配。匹配规则见下一节。

同一条 TCP 连接上可以连续跑多个请求（HTTP keepalive）。`keepalive_timeout` 决定空闲多久关掉。反向代理时，Nginx 和后端之间也可以复用连接，对应 `upstream` 里的 `keepalive`。

### location 怎么选

`server` 选定之后，Nginx 拿这条请求的 **URI** 去对 `location`。URI 不含域名、不含 `?` 后面的查询串：

```text
https://example.com/api/users?id=1
                      └──── URI = /api/users
```

#### 先认五种写法

| 写法                       | 名字             | 怎么算命中                                         | 例子                                          |
| -------------------------- | ---------------- | -------------------------------------------------- | --------------------------------------------- |
| `location = /health`       | 精确匹配         | URI 必须一模一样                                   | 只吃 `/health`，`/health/`、`/healthz` 都不算 |
| `location /api/`           | 普通前缀         | URI **以这段字符串开头**即可                       | `/api/`、`/api/users` 命中；`/apix` 不命中    |
| `location ^~ /assets/`     | 前缀 + 跳过正则  | 先按前缀命中；一旦它是最长前缀，后面的正则全部不看 | `/assets/app.js` 走这里，即使下面还有 `\.js$` |
| `location ~ \.php$`        | 正则，区分大小写 | URI 能被这条正则匹配                               | `/index.php` 命中，`/index.PHP` 不命中        |
| `location ~* \.(js\|css)$` | 正则，忽略大小写 | 同上，大小写无所谓                                 | `/app.js`、`/app.JS` 都命中                   |

前缀比的是字符串开头。`location /api` 会连 `/apixxx` 一起吃进去，接口路径写成 `location /api/`。

#### 选择步骤

```mermaid
flowchart TD
  start["拿到 URI"] --> exact{"有 location = URI<br/>完全相等？"}
  exact -->|有| useExact["用这条，结束"]
  exact -->|没有| prefix["在所有前缀 location 里<br/>找出匹配且最长的一条<br/>先记下来，叫它 A"]
  prefix --> caret{"A 带了 ^~ ？"}
  caret -->|是| useA["用 A，正则全部跳过，结束"]
  caret -->|否| regex["按配置文件从上到下<br/>逐条试 ~ 和 ~*"]
  regex --> hit{"有一条正则命中？"}
  hit -->|有| useRegex["用这条正则，结束<br/>后面的正则不再试"]
  hit -->|全部未中| useA2["用刚才记下的 A，结束"]
```

1. **精确优先。** 存在 `location = /foo` 且 URI 就是 `/foo`，立刻用它。
2. **前缀先赛一轮，只记冠军。** 普通前缀和 `^~` 一起比，匹配且字符串最长的是候选 A。这一步不看书写顺序。
3. **冠军带 `^~` 就收工。** 正则整段跳过。某段路径不许被 `.js$` 这类正则抢走时，给前缀加上 `^~`。
4. **否则再扫正则。** 从上到下试，第一条命中的正则胜出。一条都没中，回头用候选 A。

前缀是最长的赢；正则是先写的赢，而且普通前缀默认能被正则压过。`/api/app.js` 若同时能配上 `location /api/` 和 `location ~* \.js$`，没有 `^~` 时走正则。

### 静态文件怎么找

`root` 是网站根目录。请求 `/logo.png`、`root /var/www/myapp` 时，去找 `/var/www/myapp/logo.png`。路径是 `root` + URI。

`alias` 则是用 `location` 后面的路径替换 URI 前缀。`location /img/` + `alias /data/images/` 时，`/img/a.png` 对应 `/data/images/a.png`。`alias` 和正则、`try_files` 混用容易拼错路径，静态站优先用 `root`。

`try_files` 按顺序试，谁先存在用谁：

1. `$uri`：路径对应的文件
2. `$uri/`：同名目录（再找里面的 `index`）
3. 最后一项：内部重定向到这个 URI，或直接 `=404`

SPA 把最后一项写成 `/index.html`：磁盘上没有 `/about` 这个文件，就把入口 HTML 还给浏览器，由前端路由接手。`index` 只在请求落到目录时生效，例如 `/` 或 `/docs/`。

### 反向代理时发生了什么

`proxy_pass` 让 Nginx 自己再当一次 HTTP 客户端：连后端、把请求转过去、把响应传回浏览器。对浏览器来说，始终只跟 Nginx 说话。

转发前通常改几条头，否则后端看到的是 Nginx 的地址和协议：

| Header              | 后端用它做什么                   |
| ------------------- | -------------------------------- |
| `Host`              | 原始域名，生成链接、校验虚拟主机 |
| `X-Real-IP`         | 真实客户端 IP                    |
| `X-Forwarded-For`   | 多层代理时的 IP 链               |
| `X-Forwarded-Proto` | 用户走的是 http 还是 https       |

Node 要信任这一层代理，`req.ip` 才会取 `X-Forwarded-For`：

```js
app.set("trust proxy", 1);
```

`proxy_pass` 末尾有没有路径，决定后端看到的 URI：

- 只写主机端口、不写路径：URI 原样转过去。`location /api/` + `proxy_pass http://127.0.0.1:3000;` → 后端收到 `/api/users`
- 写了路径（哪怕只是一个 `/`）：`location` 前缀被这段路径替换。`proxy_pass http://127.0.0.1:3000/;` → 后端收到 `/users`

后端路由如果本来就是 `/api/users`，用第一种。后端没起来，Nginx 回 **502**；连上了但在 `proxy_read_timeout` 内等不到响应，回 **504**。

### reload 为什么能不断连接

`nginx -s reload`（以及 `systemctl reload nginx`）给 master 发信号。master 先按新配置做语法检查：

- 检查失败：新配置丢掉，旧 worker 继续用旧配置干活
- 检查通过：拉起一批用新配置的 worker，再通知旧 worker 停止接受新连接，把手上已有请求做完后退出

改完配置用 `reload`。`restart` 是先停再启，中间会断连。

### 日志记在哪

- `access.log`：每次请求一行，含状态码、耗时、字节数
- `error.log`：启动失败、配置问题、连不上后端、权限不够

默认在 `/var/log/nginx/`。请求已经进了 Nginx，`access.log` 里能看到状态码；进程没起来、端口没放行，日志里什么都没有，要先查进程和防火墙。

## 语法配置

```bash
nginx -v                 # 版本
nginx -t                 # 检查配置语法，改完必跑
nginx -s reload          # 热加载，不中断已有连接
nginx -T                 # 打出 include 拼好之后的完整配置
nginx -s stop            # 停止
```

用系统服务管理时：

```bash
sudo systemctl status nginx
sudo systemctl reload nginx
sudo systemctl restart nginx
```

### 生产上文件怎么分配

对 Nginx 来说始终是一份完整配置：主配置加上所有被 `include` 进来的文件。三个域名写在同一个文件里，或拆成三个文件，运行结果一样。对人来说，习惯**一个域名（或一组相关域名）一份文件**。`example.com` 和 `www.example.com` 算同一组，放在同一份里。

`include` 扫哪个目录，取决于安装方式：

| 环境                         | 主配置                     | 站点文件通常放哪                                                                   |
| ---------------------------- | -------------------------- | ---------------------------------------------------------------------------------- |
| Ubuntu / Debian              | `/etc/nginx/nginx.conf`    | 先写 `sites-available/`，软链到 `sites-enabled/`；另外还会 include `conf.d/*.conf` |
| 官方包 / 自己编译 / 多数容器 | `/etc/nginx/nginx.conf`    | `/etc/nginx/conf.d/*.conf`                                                         |
| macOS Homebrew               | `.../etc/nginx/nginx.conf` | 同目录下的 `servers/*`                                                             |

没被任何 `include` 扫到的文件不会生效。Ubuntu 默认站点 `sites-enabled/default` 会占 80 端口，自己的站点要接管时，先把它的软链去掉。

```text
/etc/nginx/nginx.conf                      # worker、events、include
/etc/nginx/conf.d/00-default.conf          # default_server，接住未知域名
/etc/nginx/conf.d/www.example.com.conf     # 官网：静态 + 同域 /api
/etc/nginx/conf.d/api.example.com.conf     # 独立 API 域名
/etc/nginx/snippets/proxy-headers.conf     # 各站点共用的反代头
/var/www/www.example.com/                  # 该域名的前端构建产物
/var/log/nginx/www.example.com.access.log
/etc/letsencrypt/live/www.example.com/
```

Ubuntu 上把 `conf.d/xxx.conf` 换成 `sites-available/xxx`，再软链到 `sites-enabled/`。

| 文件              | 放什么                                                                            |
| ----------------- | --------------------------------------------------------------------------------- |
| `nginx.conf`      | `worker_processes`、`events`、gzip、共用日志格式、`include`。尽量不写具体业务域名 |
| `00-default.conf` | `listen 80 default_server`，`server_name _`，对陌生 Host 直接断开                 |
| `域名.conf`       | 两段 `server`：80 做 `301` 到 HTTPS，443 挂证书、写 `root` / `proxy_pass`         |
| `snippets/*.conf` | 重复片段，站点里 `include` 进去                                                   |
| `/var/www/域名/`  | 只放构建产物                                                                      |

多个域名都解析到这台机器的公网 IP，Nginx 靠 `Host` 分流。

### 主配置骨架

指令以分号结束，块用花括号。结构层层嵌套：`http` → `server` → `location`。

```nginx
worker_processes auto;

# 事件模块：worker 怎么接连接、一个 worker 最多挂多少连接
events {
    worker_connections 1024;
}

http {
    include       mime.types;
    default_type  application/octet-stream;

    server {
        listen 80;
        server_name example.com;

        location / {
        }
    }
}
```

`events` 和 `http` 平级，整份配置里只能有一个 `events` 块。它管 worker 的连接处理，和具体域名、路径无关。

| 指令                      | 作用                                                              |
| ------------------------- | ----------------------------------------------------------------- |
| `worker_connections 1024` | **一个 worker** 能同时打开的连接上限                              |
| `use epoll`               | 指定事件模型。一般不写，Nginx 自己选                              |
| `multi_accept on`         | 一次通知里尽量把已经排队的新连接都接进来。默认一次接一条          |
| `accept_mutex`            | 多个 worker 抢同一监听端口时轮流 accept。较新版本默认交给内核分配 |

总并发大约是 `worker_processes × worker_connections`。反向代理时，客户端连接和连后端的连接都算进这个上限。调大 `worker_connections` 时，要把 worker 用户的 `nofile` 一起加大。日志出现 `worker_connections are not enough` 时再往上加，例如 4096。

`http` 里的设置对所有站点生效；`server` 覆盖本站点；`location` 覆盖本路径。改完先 `nginx -t`，通过再 `reload`。

### 常用指令

| 指令                       | 放哪                  | 作用                          |
| -------------------------- | --------------------- | ----------------------------- |
| `listen`                   | `server`              | 监听端口，HTTPS 加 `ssl`      |
| `server_name`              | `server`              | 域名，多个用空格分开          |
| `root`                     | `server` / `location` | 静态根目录                    |
| `index`                    | `server` / `location` | 目录默认文件                  |
| `try_files`                | `location`            | 按顺序找文件，最后可回退      |
| `proxy_pass`               | `location`            | 反代到上游                    |
| `proxy_set_header`         | `location`            | 改转发给后端的请求头          |
| `return`                   | `server` / `location` | 直接回状态码，常用于 80 → 443 |
| `expires` / `add_header`   | `location`            | 缓存                          |
| `client_max_body_size`     | `http` / `server`     | 上传体积上限，默认 1m         |
| `access_log` / `error_log` | `http` / `server`     | 日志路径                      |
| `include`                  | 任意                  | 引入别的配置文件              |

变量以 `$` 开头，常用：`$host`、`$uri`、`$request_uri`、`$scheme`、`$remote_addr`、`$proxy_add_x_forwarded_for`。

按站点拆日志，排查时不用在总日志里翻：

```nginx
access_log /var/log/nginx/myapp.access.log;
error_log  /var/log/nginx/myapp.error.log;
```

### 一份能直接改着用的配置

把域名、目录、后端端口换成自己的：

```nginx
server {
    listen 80;
    server_name example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    root /var/www/myapp;
    index index.html;

    access_log /var/log/nginx/myapp.access.log;
    error_log  /var/log/nginx/myapp.error.log;

    client_max_body_size 20m;

    location = /health {
        access_log off;
        return 200 "ok\n";
    }

    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }

    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    location = /index.html {
        add_header Cache-Control "no-cache";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

证书用 Let’s Encrypt 时，Ubuntu 上可以：

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d example.com -d www.example.com
sudo certbot renew --dry-run
```

带 hash 的 `/assets/` 长期缓存；`index.html` 每次重新验证，发版后用户能拿到新入口。

## 常见故障

排查顺序固定：`nginx -t` → 看 `error.log` → `curl` 本机 Nginx → `curl` 后端端口。

```bash
sudo nginx -t
sudo tail -f /var/log/nginx/error.log
sudo tail -f /var/log/nginx/access.log
curl -I http://127.0.0.1
curl -I http://127.0.0.1/api/health
curl -I http://127.0.0.1:3000/api/health
```

| 现象                          | 原因和查法                                                                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `nginx -t` 失败               | 少分号、括号没闭合、路径写错。按提示的行号改。失败时继续沿用旧配置                                                     |
| 浏览器连不上                  | 进程是否在跑、安全组 / 防火墙是否放行 80 / 443、`listen` 端口对不对。此时 `access.log` 通常是空的                      |
| 打开的是默认欢迎页            | 请求没进你的 `server`：`server_name` 和浏览器 Host 不一致，或 `sites-enabled` 没链上，被 `default_server` 接走         |
| 403                           | 目录没有执行权限，或 `root` 指错。worker 用户要能走进每一级目录。`namei -l /var/www/myapp/index.html` 可列出每一级权限 |
| 404                           | `root` + URI 拼出来的文件不存在。SPA 漏了 `try_files ... /index.html`，刷新 `/about` 就会 404                          |
| 静态资源 404、页面却正常      | `root` 指到了源码目录，构建产物其实在 `dist/`                                                                          |
| 502 Bad Gateway               | 后端没起来、端口写错。先 `curl` 后端自己的端口。`error.log` 里常见 `connect() failed (111: Connection refused)`        |
| 504 Gateway Timeout           | 后端太慢，或 `proxy_read_timeout` 太短。`error.log` 里常见 `upstream timed out`                                        |
| 413                           | 上传超过 `client_max_body_size`（默认 1m）                                                                             |
| 接口 404，页面正常            | `/api` 没配 `location`，被 SPA 的 `try_files` 收成了 `index.html`。或 `proxy_pass` 末尾多写 / 少写了 `/`               |
| 后端拿到的 IP 是 127.0.0.1    | 没传 `X-Real-IP` / `X-Forwarded-For`，或应用没开 `trust proxy`                                                         |
| HTTPS 证书报错                | 证书路径不对、没配完整链、域名和 `server_name` 不一致、证书过期                                                        |
| 改了配置没生效                | 改的是没被 `include` 的文件、改完没 `reload`、或浏览器仍拿着旧的 `index.html`                                          |
| `bind() to 0.0.0.0:80 failed` | 80 已被占用。`sudo ss -lntp \| grep :80` 看是谁在听                                                                    |

反代核对：本机后端通，经 Nginx 的 `/api` 也要通。经 Nginx 若返回 HTML，说明请求落到了静态 `location /`。
