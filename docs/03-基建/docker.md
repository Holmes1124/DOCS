# Docker

Docker 是目前最主流的容器化技术。它把应用和它依赖的运行环境一起打包成一个标准件，让"在我电脑上能跑"这句话真正变得可靠。本教程面向零基础开发者，按**概念 → 安装 → 命令 → 构建镜像 → 编排服务 → 最佳实践**的顺序推进，每节都配有可直接复制执行的命令。

---

## 一、为什么需要 Docker

在没有容器的时代，部署一个应用通常要面对这些问题：

- **环境不一致**：开发用 Python 3.11，服务器只有 3.8；本地依赖 A 库，线上被 B 库的版本冲突顶掉。
- **依赖冲突**：一台机器上部署多个项目，各自需要不同版本的 JDK、MySQL、Redis。
- **部署耗时**：新服务器上线要手动装一堆软件，步骤写在文档里，换个人就出错。
- **回滚困难**：环境改动没有版本记录，出问题很难回到"上一个能跑的状态"。

Docker 的解决思路是：**把应用连同它的整个用户态环境一起打包成镜像**，镜像在任何装了 Docker 的机器上运行结果都一致。

### 容器与虚拟机的区别

| 维度     | 虚拟机（VM）         | 容器（Container）          |
| -------- | -------------------- | -------------------------- |
| 隔离级别 | 完整操作系统级隔离   | 进程级隔离，共享宿主机内核 |
| 启动速度 | 分钟级               | 秒级甚至毫秒级             |
| 资源占用 | 每个 VM 需数 GB 内存 | 通常几十 MB 起             |
| 镜像体积 | GB 级                | MB 级                      |
| 安全性   | 更强（硬件虚拟化）   | 依赖内核，需注意权限配置   |

一句话总结：虚拟机虚拟化的是**硬件**，容器虚拟化的是**操作系统**。

---

## 二、五个核心概念

理解这五个词，Docker 就入门了一半。

| 概念       | 英文       | 说明                                | 类比                          |
| ---------- | ---------- | ----------------------------------- | ----------------------------- |
| 镜像       | Image      | 只读模板，包含应用及其全部依赖      | 软件安装包 / 面向对象里的"类" |
| 容器       | Container  | 镜像的运行实例，可启动、停止、删除  | 正在运行的程序 / "实例"       |
| Dockerfile | Dockerfile | 描述如何构建镜像的文本指令文件      | 菜谱                          |
| 仓库       | Registry   | 存放和分发镜像的服务，如 Docker Hub | 应用商店                      |
| 卷         | Volume     | 独立于容器生命周期的持久化存储      | 外接硬盘                      |

补充两个常遇到的概念：

- **标签（Tag）**：镜像的版本标识，写法为 `镜像名:标签`，例如 `nginx:1.27`。不写标签时默认是 `latest`，生产环境建议永远写明确版本号。
- **分层（Layer）**：镜像由多层只读文件系统叠加而成，Dockerfile 的每一条指令大致对应一层。层会被缓存复用，这也是镜像构建能加速的原因。

### 容器内部是如何隔离的

Docker 借助 Linux 内核的三项能力实现隔离（了解即可，日常使用不需要深究）：

1. **Namespaces**：让每个容器拥有独立的进程 ID、网络、挂载点、主机名视图，互不可见。
2. **cgroups**：限制并统计资源用量，例如限定"某容器最多用 1 核 CPU、512 MB 内存"。
3. **Union Filesystem**：把多个镜像层叠加成一个统一的文件系统视图，实现分层与缓存。

---

## 三、安装 Docker

### 3.1 Windows / macOS：Docker Desktop

1. 到官网 `docker.com/products/docker-desktop` 下载安装包，双击安装后重启。
2. 启动 Docker Desktop，等待左下角引擎状态变为绿色。
3. 打开终端验证：

```bash
docker --version
docker compose version
docker run hello-world
```

看到 `Hello from Docker!` 即表示安装成功。

从 Docker Desktop 4.101 起，Windows 与 Apple Silicon 机型可在 **Settings → General → Virtual Machine Options** 中选择新的虚拟化后端（Docker VMM），也可以继续使用 WSL 2、Hyper-V 或 Apple Virtualization framework。若发现容器文件读写很慢，优先把项目代码放到 WSL 文件系统内而不是 Windows 盘，这个改动带来的提速往往比切换后端更明显。

**Linux 上不需要 Docker Desktop**，直接安装 Docker Engine 即可。

### 3.2 Linux：Docker Engine（以 Ubuntu 为例）

```bash
# 1. 卸载可能冲突的旧版本
sudo apt-get remove docker docker-engine containerd runc

# 2. 添加 Docker 官方 GPG 密钥与软件源
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  | sudo tee /etc/apt/keyrings/docker.asc
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] \
  https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list

# 3. 安装引擎与命令行组件
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io \
  docker-buildx-plugin docker-compose-plugin

# 4. 验证
sudo systemctl status docker
sudo docker run hello-world
```

### 3.3 免 sudo 运行（推荐配置）

每次都要加 `sudo` 很麻烦，把当前用户加入 `docker` 组：

```bash
sudo usermod -aG docker $USER
newgrp docker          # 立即生效；或直接注销重新登录
docker ps              # 不再报权限错误即成功
```

> 安全提示：`docker` 组成员等价于拥有 root 权限，共享 socket 的方式不要在多租户服务器上使用。

### 3.4 配置镜像加速（国内网络环境）

直接拉取 Docker Hub 常常超时，配置国内镜像加速器：

```bash
sudo mkdir -p /etc/docker
sudo tee /etc/docker/daemon.json <<'EOF'
{
  "registry-mirrors": [
    "https://docker.m.daocloud.io",
    "https://your-id.mirror.aliyuncs.com"
  ],
  "log-driver": "json-file",
  "log-opts": { "max-size": "50m", "max-file": "3" }
}
EOF
sudo systemctl daemon-reload
sudo systemctl restart docker
docker info | grep -A 5 "Registry Mirrors"
```

阿里云、腾讯云、DaoCloud、南京大学等都提供公共加速地址，其中阿里云需要登录控制台获取个人专属前缀。同时把上面的日志轮转配置也加上，避免容器日志无限增长撑爆磁盘。

---

## 四、第一条命令：跑起一个现成镜像

以 Nginx 为例，体验完整流程。

```bash
# 拉取镜像（本地没有时会自动从仓库下载）
docker pull nginx:1.27

# 查看本地镜像
docker images

# 启动容器：-d 后台运行，-p 端口映射（宿主机:容器），--name 指定名字
docker run -d -p 8080:80 --name my-nginx nginx:1.27

# 查看运行中的容器
docker ps

# 浏览器访问 http://localhost:8080 即可看到 Nginx 欢迎页
```

继续体验容器的生命周期：

```bash
docker logs my-nginx            # 查看日志
docker logs -f --tail 100 my-nginx   # 实时跟踪最近 100 行
docker exec -it my-nginx /bin/bash    # 进入容器内部的 shell
exit                            # 退出 shell，容器仍在运行

docker stop my-nginx            # 优雅停止（发 SIGTERM，超时后 SIGKILL）
docker start my-nginx           # 重新启动同一个容器
docker rm my-nginx              # 删除已停止的容器
docker rmi nginx:1.27           # 删除镜像
```

`-p 8080:80` 的含义要理解清楚：冒号左边是**宿主机**端口，右边是**容器内**服务监听的端口。容器内部服务必须监听 `0.0.0.0` 而不是 `127.0.0.1`，否则端口映射不生效——这是新手最常见的踩坑点。

---

## 五、常用命令速查表

### 镜像相关

| 命令                          | 作用                              |
| ----------------------------- | --------------------------------- |
| `docker search <关键词>`      | 在仓库中搜索镜像                  |
| `docker pull <镜像>:<标签>`   | 下载镜像                          |
| `docker images`               | 列出本地镜像                      |
| `docker build -t name:tag .`  | 用当前目录 Dockerfile 构建镜像    |
| `docker rmi <镜像>`           | 删除镜像                          |
| `docker image inspect <镜像>` | 查看镜像元数据                    |
| `docker history <镜像>`       | 查看镜像各层构成                  |
| `docker tag src dst`          | 给镜像打新标签                    |
| `docker push <镜像>`          | 上传到仓库                        |
| `docker save / docker load`   | 镜像导出为 tar 包 / 从 tar 包导入 |

### 容器相关

| 命令                                | 作用                                             |
| ----------------------------------- | ------------------------------------------------ |
| `docker run`                        | 创建并启动容器                                   |
| `docker ps` / `docker ps -a`        | 查看运行中 / 全部容器                            |
| `docker start / stop / restart`     | 启动 / 停止 / 重启                               |
| `docker rm <容器>` / `docker rm -f` | 删除容器 / 强制删除运行中的容器                  |
| `docker exec -it <容器> <命令>`     | 在运行中的容器内执行命令                         |
| `docker logs <容器>`                | 查看日志                                         |
| `docker inspect <容器>`             | 查看容器详细信息（IP、挂载、环境变量）           |
| `docker stats`                      | 实时查看各容器资源占用                           |
| `docker top <容器>`                 | 查看容器内进程                                   |
| `docker diff <容器>`                | 查看容器相对镜像的文件改动                       |
| `docker cp <容器>:<路径> <本地>`    | 容器与宿主机之间拷贝文件                         |
| `docker rename <旧名> <新名>`       | 重命名容器                                       |
| `docker attach / detach`            | 附加到容器主进程（`Ctrl-P Ctrl-Q` 退出而不终止） |

### `docker run` 高频参数

```bash
docker run -d \                      # 后台运行
  -p 3000:3000 \                     # 端口映射
  --name my-app \                    # 容器名
  -e NODE_ENV=production \           # 环境变量
  -e PORT=3000 \
  -v $(pwd)/data:/app/data \         # 挂载数据卷
  --network my-net \                 # 加入指定网络
  --memory 512m --cpus 1 \           # 资源限制
  --restart unless-stopped \         # 重启策略
  --read-only \                      # 根文件系统只读，提升安全性
  registry.cn-hangzhou.aliyuncs.com/ns/app:1.0
```

### 清理命令（磁盘杀手）

```bash
docker system df                    # 查看 Docker 磁盘占用明细
docker container prune              # 清理已停止的容器
docker image prune                  # 清理悬空镜像（无 tag 的中间层）
docker volume prune               # 清理未使用的卷（谨慎，会删数据）
docker system prune -a --volumes  # 深度清理，一步到位
```

`docker system prune -a` 会把当前未被任何容器使用的镜像一并删除，下次运行需重新拉取。执行前务必确认没有依赖这些镜像的环境。

---

## 六、编写 Dockerfile 构建自己的镜像

用一个最小的 Flask 应用演示完整流程。

### 6.1 准备项目

```
hello-docker/
├── app.py
├── requirements.txt
├── .dockerignore
└── Dockerfile
```

`app.py`：

```python
from flask import Flask
import os

app = Flask(__name__)

@app.route("/")
def hello():
    return f"Hello Docker! 运行在容器 {os.uname().nodename} 中"

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)
```

`requirements.txt`：

```text
flask==3.0.3
```

`.dockerignore`（把不需要进镜像的文件排除，能显著减小体积、提高缓存命中率）：

```text
.git
__pycache__
*.pyc
.venv
.env
*.md
```

### 6.2 Dockerfile 指令详解

最常用的一组指令如下。指令必须大写，书写顺序就是执行顺序。

```dockerfile
# 1. 基础镜像：一切构建的起点
FROM python:3.12-slim

# 2. 元数据（可选）
LABEL maintainer="you@example.com" version="1.0"

# 3. 构建期与环境变量
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

# 4. 工作目录：之后的 RUN/COPY/CMD 都在此目录下执行
WORKDIR /app

# 5. 先只复制依赖清单并安装 —— 这样改业务代码时不会使依赖层缓存失效
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 6. 再复制业务代码
COPY . .

# 7. 声明服务端口（纯文档作用，真正的映射由 -p 决定）
EXPOSE 5000

# 8. 创建非 root 用户运行应用（安全最佳实践）
RUN useradd -m -u 10001 appuser && chown -R appuser:appuser /app
USER appuser

# 9. 容器健康检查
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5000/')" || exit 1

# 10. 启动命令（exec 形式，进程作为 PID 1，能正确接收信号）
CMD ["python", "app.py"]
```

其他常见指令：

- `RUN`：构建时执行命令并生成新层。尽量用 `&&` 合并多条命令并清理缓存，减少层数与体积。
- `COPY` vs `ADD`：优先用 `COPY`。`ADD` 额外支持自动解压本地 tar 与下载 URL，容易带来不可预期的行为。
- `CMD` vs `ENTRYPOINT`：`CMD` 提供默认参数、可被 `docker run` 后的命令覆盖；`ENTRYPOINT` 定义固定入口，`docker run` 追加的参数会作为参数传给它。需要"始终运行某程序，但允许传参"时用 `ENTRYPOINT + CMD` 组合。
- `ARG` vs `ENV`：`ARG` 只在构建期有效；`ENV` 会保留到运行期。
- 多阶段构建关键字：`FROM ... AS builder`、`COPY --from=builder`。

### 6.3 构建与运行

```bash
cd hello-docker

# 构建，末尾的 . 表示构建上下文为当前目录
docker build -t my-flask:1.0 .

# 查看层缓存情况下的构建过程（BuildKit 默认开启）
docker build --progress=plain -t my-flask:1.0 .

# 运行
docker run -d -p 5000:5000 --name flask-web my-flask:1.0

docker logs -f flask-web
```

访问 `http://localhost:5000` 看到欢迎语即成功。

### 6.4 多阶段构建（生产镜像推荐）

把"编译环境"和"运行环境"拆开，最终镜像只保留运行所需产物，体积常能缩小到原来的十分之一。以 Node.js 应用为例：

```dockerfile
# ---- 构建阶段：包含完整工具链 ----
FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- 运行阶段：干净的小镜像 ----
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./
RUN npm ci --omit=dev --ignore-scripts
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

构建命令不变：`docker build -t myapp:1.0 .`，最终镜像里不含 `node_modules` 的编译依赖与源码。

---

## 七、数据持久化：Volume 与 Bind Mount

容器被删除时，其内部写入的数据也随之消失。需要持久保存的数据必须挂载出来。

### 7.1 两种方式

| 方式                   | 写法                        | 特点                                                              | 适用场景             |
| ---------------------- | --------------------------- | ----------------------------------------------------------------- | -------------------- |
| Volume（命名卷）       | `-v my_data:/var/lib/mysql` | 由 Docker 管理，默认在 `/var/lib/docker/volumes/`，可在容器间共享 | 数据库、生产环境数据 |
| Bind Mount（绑定挂载） | `-v $(pwd)/src:/app/src`    | 直接映射宿主机路径，依赖宿主机目录结构                            | 本地开发热更新       |

### 7.2 实操

```bash
# 创建数据库容器，数据存进命名卷
docker run -d --name db \
  -e MYSQL_ROOT_PASSWORD=secret \
  -v mysql_data:/var/lib/mysql \
  mysql:8.4

docker rm -f db               # 删掉容器，数据仍在卷里

docker run -d --name db2 \
  -e MYSQL_ROOT_PASSWORD=secret \
  -v mysql_data:/var/lib/mysql \
  mysql:8.4                   # 新容器直接复用原有数据

# 卷管理
docker volume ls
docker volume inspect mysql_data
docker volume rm mysql_data   # 确认无用后再删，操作不可逆
```

开发阶段热重载示例：把源码目录挂进容器，改文件立即生效，无需重新构建镜像。

```bash
docker run -d -p 5000:5000 -v $(pwd):/app my-flask:1.0
```

> macOS / Windows 上绑定挂载涉及跨文件系统访问，性能明显低于 Linux 原生。数据库这类高 I/O 负载不要用 Bind Mount，改用命名卷。

---

## 八、网络：让容器互相通信

Docker 默认提供三种网络模式：

- **bridge**（默认）：容器通过宿主机网桥通信，外部访问需 `-p` 映射端口。
- **host**：容器直接使用宿主机网络栈，无隔离但性能最好。
- **none**：完全禁用网络，用于高安全要求的批处理任务。

同一个自定义 bridge 网络内的容器，**可以直接用容器名作为域名互访**，这是容器编排的基础。

```bash
# 创建自定义网络
docker network create app-net

# 分别启动两个容器加入同一网络
docker run -d --name backend --network app-net my-flask:1.0
docker run -d --name proxy   --network app-net nginx:1.27

# 在 proxy 里直接访问 backend:5000，无需知道 IP
docker exec proxy ping backend
docker exec proxy curl -s http://backend:5000

# 网络管理
docker network ls
docker network inspect app-net
docker network connect app-net another-container
docker network rm app-net
```

Nginx 反向代理容器时的配置片段：

```nginx
server {
    listen 80;
    location / {
        proxy_pass http://backend:5000;   # 直接用容器名
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

---

## 九、Docker Compose：一条命令管理多容器应用

单个容器用 `docker run` 足够，但 Web + 数据库 + 缓存三个服务、每次都要写一长串参数就难以维护。Compose 用一份 YAML 描述整套应用，`up` 启动、`down` 停止。

Compose v2 已作为插件内置，命令是 `docker compose`（带空格），无需再安装旧的 `docker-compose`（带连字符），并且新版 YAML 中**不再需要写 `version:` 字段**。

### 9.1 完整示例：Flask + PostgreSQL + Redis

`docker-compose.yml`：

```yaml
services:
  web:
    build: .
    ports:
      - "5000:5000"
    environment:
      DATABASE_URL: postgresql://appuser:apppass@db:5432/appdb
      REDIS_URL: redis://cache:6379/0
    volumes:
      - ./:/app # 开发期热更新；生产请去掉
    depends_on:
      db:
        condition: service_healthy
      cache:
        condition: service_started
    restart: unless-stopped

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: appuser
      POSTGRES_PASSWORD: apppass
      POSTGRES_DB: appdb
    volumes:
      - pg_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U appuser -d appdb"]
      interval: 5s
      timeout: 3s
      retries: 10

  cache:
    image: redis:7-alpine
    command: ["redis-server", "--appendonly", "yes"]
    volumes:
      - redis_data:/data

volumes:
  pg_data:
  redis_data:
```

注意 `web` 里的连接地址写的是 `db`、`cache`，也就是 service 名，Compose 自动创建网络并处理 DNS 解析。`depends_on` 只保证启动顺序，**必须配合 `condition: service_healthy` 才能保证依赖服务真正可用**，否则 Web 会因数据库尚未就绪而崩溃。

### 9.2 常用操作

```bash
docker compose up -d              # 后台启动全部服务
docker compose ps                 # 查看本项目服务状态
docker compose logs -f web        # 跟踪某个服务日志
docker compose exec web sh        # 进入容器
docker compose restart web        # 重启单个服务
docker compose build web          # 重建镜像
docker compose up -d --build web  # 改代码后重建并重启
docker compose down               # 停止并删除容器与网络（卷保留）
docker compose down -v            # 连卷一起删，数据会丢失
docker compose config            # 校验并打印最终合并后的配置
docker compose top               # 查看各服务的进程
```

### 9.3 配置分层与环境变量

用 `.env` 文件存放可变参数，避免把密码写死在 YAML 里：

```bash
# .env
POSTGRES_USER=appuser
POSTGRES_PASSWORD=change_me
APP_PORT=5000
```

在 YAML 中用 `${POSTGRES_USER}` 引用。再用 `docker-compose.override.yml` 覆盖开发环境差异（生产环境用 `-f docker-compose.yml -f docker-compose.prod.yml`）：

```yaml
# docker-compose.override.yml —— 仅开发用，自动加载
services:
  web:
    command: flask run --host=0.0.0.0 --reload
    environment:
      FLASK_DEBUG: "1"
```

---

## 十、镜像分发：推送到仓库

```bash
# 登录（Docker Hub 示例）
docker login

# 打标签，格式为 仓库地址/用户名/镜像名:版本
docker tag my-flask:1.0 yourname/my-flask:1.0

# 推送
docker push yourname/my-flask:1.0

# 在其他机器拉取运行
docker pull yourname/my-flask:1.0
```

私有仓库常见选择：GitHub Container Registry（`ghcr.io`）、阿里云 ACR、自建 Harbor。推送到 GHCR 需要先在其页面获取 token 或使用 `gh` CLI 登录：

```bash
echo $GH_TOKEN | docker login ghcr.io -u USERNAME --password-stdin
docker tag myapp:1.0 ghcr.io/USERNAME/myapp:1.0
docker push ghcr.io/USERNAME/myapp:1.0
```

---

## 十一、最佳实践清单

**镜像层面**

- 选择精简基础镜像：`alpine`、`-slim`、`distroless`，减少体积与攻击面。
- 固定版本标签，禁止生产使用 `latest`；需要更强不可变性时用 `@sha256:` 摘要。
- 多阶段构建，最终镜像只含运行产物。
- 合并 `RUN` 指令并及时清理包缓存：`apt-get install -y xx && rm -rf /var/lib/apt/lists/*`。
- 把变动最少的指令放前面（如依赖安装），最大化层缓存收益。
- 用 `.dockerignore` 排除 `.git`、构建产物、密钥文件。
- 以非 root 用户运行：`USER 10001`，配合 `--read-only` 挂载必要可写目录。

**运行层面**

- 显式设置资源限制：`--memory`、`--cpus`，防止单容器拖垮宿主机。
- 配置重启策略：`--restart unless-stopped`（Docker 管理的服务）；交给编排平台时由平台决定。
- 容器保持**单一职责**、**无状态**，状态一律外置到卷或数据库。
- 一个容器只跑一个前台进程，不要用 `nohup` / `systemd` 方式启动。
- 日志走标准输出，由 Docker 或采集器统一处理，别在容器内写日志文件。
- 健康检查用 `HEALTHCHECK` 或 Compose 的 `healthcheck`，让编排系统能识别真实可用性。

**安全层面**

- 镜像漏洞扫描：`docker scout compare` 或 Trivy，纳入 CI 流程。
- 不在镜像和 Dockerfile 中硬编码密钥，使用环境变量、Secret 挂载或构建期 `--secret`（BuildKit）。
- 谨慎使用 `--privileged`，它会绕过大部分隔离机制。
- 生产环境考虑 rootless 模式或 ECI 等加强隔离的方案。
- 定期更新基础镜像并重建，及时修复上游 CVE。

---

## 十二、常见问题排查

| 现象                                                    | 排查思路                                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 容器立刻退出                                            | `docker logs <容器>` 看报错；确认前台进程没有退出、CMD 写法正确                |
| 端口映射无效                                            | 服务是否监听 `0.0.0.0`；`docker ps` 的 PORTS 列是否正常；宿主机端口是否被占用  |
| `Bind for 0.0.0.0:80 failed: port is already allocated` | 端口冲突，`ss -lntp` 找占用进程或换端口                                        |
| 拉取镜像超时 / `net/http: TLS handshake timeout`        | 配置镜像加速器；检查代理；确认能访问仓库域名                                   |
| `permission denied` 挂载目录                            | 宿主机目录权限不足，调整属主或改用命名卷                                       |
| 容器间无法互访                                          | 是否在同一个自定义网络；`docker network inspect` 确认；防火墙规则              |
| 磁盘被占满                                              | `docker system df` 定位，`docker container prune` / `docker system prune` 清理 |
| 修改代码后镜像没变化                                    | 未重新构建，`docker compose up -d --build`；或缓存层顺序不对                   |
| 构建极慢                                                | 层顺序导致缓存失效；把依赖安装提前；检查 `.dockerignore` 是否排除了大目录      |
| 时区不对                                                | 挂载 `/etc/localtime` 或设置 `TZ=Asia/Shanghai` 环境变量                       |

调试利器：

```bash
docker inspect --format '{{.State.Status}} {{.State.ExitCode}}' my-app
docker events                       # 实时观察 Docker 事件流
docker compose logs --tail 200 web
docker run -it --rm my-flask:1.0 sh # 覆盖 CMD 进入容器排查构建产物
```

---

## 十三、下一步学习方向

- **进阶镜像构建**：BuildKit 高级特性（`--target` 构建指定阶段、缓存挂载 `--mount=type=cache`、Secret 挂载）、`docker buildx` 多架构交叉构建。
- **CI/CD**：在 GitHub Actions / GitLab CI 中自动构建并推送镜像，配合扫描做质量门禁。
- **编排**：Kubernetes 是容器编排的事实标准，Docker 是它的前置知识；小规模场景可先学 Docker Swarm。
- **可观测性**：Prometheus + Grafana 监控容器指标，Loki 聚合日志。
- **2026 年新方向**：Docker Desktop 持续强化 AI 相关工作流，`--gpus` 直通本地显卡运行模型推理容器；Docker Offload 支持把本地算力不足的 GPU 任务卸载到云端执行；`--runtime` 相关能力可让 Linux 容器与 WebAssembly 模块混合部署。关注 `docs.docker.com/desktop/release-notes` 获取组件版本变更。

---

## 附：一页速记

```bash
# 上手三连
docker run -d -p 8080:80 --name web nginx:1.27
docker exec -it web /bin/sh
docker rm -f web

# 从代码到镜像
docker build -t myapp:1.0 .
docker run -d -p 3000:3000 --env-file .env myapp:1.0

# 多服务编排
docker compose up -d --build
docker compose logs -f

# 清理
docker system df && docker system prune -af
```

Docker 的学习曲线并不陡峭，真正的收益来自动手：把一个小项目容器化，再用 Compose 加上数据库跑通，你就已经掌握了日常开发中最常用的那 80% 能力。

---

内容由 AI 生成
