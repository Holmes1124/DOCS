# Nginx

Nginx 是一台机器上的门卫：打开 80 / 443 端口，看请求路径，决定是直接返回静态文件，还是转给后面的 Node / Python / 容器进程。

这份教程够你完成三件事：装起来、托管前端、把 `/api` 反代到本机端口。

## 1. 它在请求链路上做什么

```mermaid
flowchart LR
  browser["浏览器"] --> nginx["Nginx :80 / :443"]
  nginx --> static["静态文件<br/>HTML / JS / CSS"]
  nginx --> api["后端进程<br/>:3000 / :8000"]
```

常见分工：

| 谁 | 干什么 |
| --- | --- |
| Nginx | 对外端口、HTTPS 证书、静态资源、按路径转发 |
| 应用进程 | 业务逻辑、查库、返回 JSON |

应用进程听内网端口即可，例如 `127.0.0.1:3000`。公网只开放 Nginx 的 80 / 443。

## 2. 安装和日常命令

macOS：

```bash
brew install nginx
brew services start nginx
```

Ubuntu / Debian：

```bash
sudo apt update
sudo apt install nginx
sudo systemctl enable --now nginx
```

装好后浏览器打开 `http://localhost`，看到欢迎页就说明服务在跑。

```bash
nginx -v                 # 版本
nginx -t                 # 检查配置语法，改完必跑
nginx -s reload          # 热加载，不中断已有连接
nginx -s stop            # 停止
```

用系统服务管理时：

```bash
sudo systemctl status nginx
sudo systemctl reload nginx
sudo systemctl restart nginx
```

`reload` 先读新配置，确认能用再切换。语法错了会拒绝加载，旧配置继续干活。`restart` 会先停再启，短暂断连。日常改配置用 `reload`。

## 3. 配置文件长什么样

默认主配置：

| 系统 | 主配置 | 站点配置 |
| --- | --- | --- |
| Ubuntu / Debian | `/etc/nginx/nginx.conf` | `/etc/nginx/sites-available/`，软链到 `sites-enabled/` |
| macOS Homebrew | `/opt/homebrew/etc/nginx/nginx.conf`（Intel 常见 `/usr/local/etc/nginx/`） | 同一目录下的 `servers/` |
| 自己编译 / 容器 | `/etc/nginx/nginx.conf` | `/etc/nginx/conf.d/*.conf` |

结构是层层嵌套：

```nginx
# 全局：worker 数量、错误日志
worker_processes auto;

events {
    worker_connections 1024;
}

http {
    # HTTP 层：gzip、日志格式、超时
    include       mime.types;
    default_type  application/octet-stream;

    server {
        # 一个虚拟主机：监听端口、域名、证书
        listen 80;
        server_name example.com;

        location / {
            # 匹配到某段路径之后怎么处理
        }
    }
}
```

改完永远先 `nginx -t`，通过再 `reload`。

Ubuntu 上新建一个站点的常规步骤：

```bash
sudo vim /etc/nginx/sites-available/myapp
sudo ln -s /etc/nginx/sites-available/myapp /etc/nginx/sites-enabled/myapp
sudo nginx -t
sudo systemctl reload nginx
```

默认站点 `sites-enabled/default` 会占 80 端口。自己的站点要接管时，先把它的软链去掉。

## 4. 托管静态网站

假设前端构建产物在 `/var/www/myapp`，里面有 `index.html`。

```nginx
server {
    listen 80;
    server_name example.com;

    root /var/www/myapp;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }
}
```

`root` 是网站根目录。请求 `/logo.png` 时，Nginx 去找 `/var/www/myapp/logo.png`。

`try_files` 按顺序试：

1. `$uri`：路径对应的文件
2. `$uri/`：同名目录
3. 都没有就 404

### SPA（Vue / React 前端路由）

`/about` 在磁盘上没有这个文件，需要回退到 `index.html`，让前端路由接手：

```nginx
location / {
    try_files $uri $uri/ /index.html;
}
```

### 给静态资源加缓存

带 hash 的 JS / CSS 可以长期缓存；`index.html` 每次都重新验证，避免发版后用户还拿旧入口。

```nginx
location /assets/ {
    expires 30d;
    add_header Cache-Control "public, immutable";
}

location = /index.html {
    add_header Cache-Control "no-cache";
}
```

## 5. 反向代理

后端跑在本机 3000 端口。浏览器只访问 Nginx，Nginx 再把请求转过去：

```nginx
server {
    listen 80;
    server_name api.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

这几行 header 的作用：

| Header | 后端用它做什么 |
| --- | --- |
| `Host` | 知道原始域名，生成链接、校验虚拟主机 |
| `X-Real-IP` | 拿到真实客户端 IP |
| `X-Forwarded-For` | 经过多层代理时保留 IP 链 |
| `X-Forwarded-Proto` | 知道用户走的是 http 还是 https |

Node 里要信任这一层代理，否则 `req.ip` 会变成 Nginx 的地址：

```js
app.set('trust proxy', 1)
```

### `proxy_pass` 末尾有没有 `/`

这是最容易配错的地方。

```nginx
# 后端收到 /api/users
location /api/ {
    proxy_pass http://127.0.0.1:3000;
}

# 后端收到 /users   （location 的 /api/ 被剥掉）
location /api/ {
    proxy_pass http://127.0.0.1:3000/;
}
```

`proxy_pass` 只写主机端口、不写路径时，URI 原样转过去。写了路径（哪怕只是一个 `/`），`location` 匹配到的前缀会被替换掉。

后端路由如果本来就是 `/api/users`，用第一种。

## 6. 前端静态 + 后端 API 同域

一个站点同时提供页面和接口，这是最常见的部署方式：

```nginx
server {
    listen 80;
    server_name example.com;

    root /var/www/myapp;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

匹配顺序里，更具体的前缀先走。`/api/users` 命中 `/api/`，不会落到 SPA 的 `try_files`。

同域之后，浏览器请求 `/api` 不再跨域，前端也不用写死后端域名。

## 7. location 怎么选

同一条请求可能命中多条 `location`，Nginx 按规则挑一条：

1. `=` 精确匹配，命中立刻用
2. `^~` 前缀匹配，命中后不再看正则
3. `~` / `~*` 正则，按配置文件里出现的顺序，先命中先用
4. 普通前缀匹配，取最长的那条

```nginx
location = /health {
    return 200 "ok\n";
}

location /api/ {
    proxy_pass http://127.0.0.1:3000;
}

location ~* \.(js|css|png|jpg|svg|woff2)$ {
    expires 7d;
}

location / {
    try_files $uri $uri/ /index.html;
}
```

日常写配置，优先用精确匹配和前缀匹配。正则留给静态后缀这类场景。

## 8. HTTPS

证书由 Let's Encrypt 签发，Ubuntu 上用 certbot 最省事：

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d example.com -d www.example.com
```

certbot 会改你的 server 块，加上证书路径，并把 80 跳到 443。改完手动核对一遍，结构大致是：

```nginx
server {
    listen 80;
    server_name example.com www.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name example.com www.example.com;

    ssl_certificate     /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    root /var/www/myapp;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

证书会过期。certbot 装好后一般自带定时续期，可用下面命令确认：

```bash
sudo certbot renew --dry-run
```

本地开发用自签证书即可，生产必须用受信任 CA 签发的证书。

## 9. 日志

默认位置：

```text
/var/log/nginx/access.log    # 每次请求
/var/log/nginx/error.log     # 启动失败、反代失败、配置问题
```

按站点拆开，排查时不用在总日志里翻：

```nginx
access_log /var/log/nginx/myapp.access.log;
error_log  /var/log/nginx/myapp.error.log;
```

看最近错误：

```bash
sudo tail -f /var/log/nginx/error.log
sudo tail -f /var/log/nginx/access.log
```

## 10. 常见故障

| 现象 | 先查什么 |
| --- | --- |
| `nginx -t` 失败 | 少分号、括号没闭合、路径写错。按提示的行号改 |
| 浏览器连不上 | 进程是否在跑、安全组 / 防火墙是否放行 80 / 443、`listen` 端口对不对 |
| 403 | 目录没有执行权限，或 `root` 指错。Nginx 运行用户（常见 `www-data` / `nginx`）要能走进每一级目录 |
| 404 | `root` + URI 拼出来的文件不存在。SPA 漏了 `try_files ... /index.html` |
| 502 Bad Gateway | 后端没起来、端口写错、进程只听了别的地址。`curl http://127.0.0.1:3000` 先确认后端自己通 |
| 504 Gateway Timeout | 后端太慢，或 `proxy_read_timeout` 太短 |
| 改了配置没生效 | 改的是没被 `include` 的文件，或忘了 `reload` |

排查顺序固定：`nginx -t` → 看 `error.log` → `curl` 本机 Nginx → `curl` 后端端口。

本机快速验证：

```bash
curl -I http://127.0.0.1
curl -I http://127.0.0.1/api/health
```

## 11. 一份能直接改着用的配置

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

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

流程就是：写文件 → `nginx -t` → `reload` → `curl` 验证页面和 `/api`。

再往下会碰到负载均衡（`upstream`）、限流（`limit_req`）、WebSocket 升级头、gzip。日常把静态托管、反代、HTTPS 这三件事配稳，已经能撑起多数个人站点和中小服务。
