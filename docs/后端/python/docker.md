# Docker

Docker 把应用和它依赖的系统库打成一份镜像。镜像跑起来是容器：同一份镜像在本机、测试机、服务器上启动，得到同一套环境。

容器和虚拟机都做隔离。容器共用宿主机的内核，只打包用户态的文件系统和进程，启动按秒计。虚拟机带一整套客户机内核，更重。

下面按 Docker Engine 与 Compose V2 写。命令里的 `docker compose`（中间空格）是当前写法。

## 三个东西

| 名字 | 是什么 | 类比 |
| --- | --- | --- |
| 镜像 image | 只读模板，分层存放文件系统 | 类 |
| 容器 container | 镜像跑起来的进程，可写层叠在镜像上 | 实例 |
| 仓库 registry | 存放和分发镜像的服务，默认是 Docker Hub | 包仓库 |

一次 `docker run` 做三件事：本地没有镜像就拉取，用镜像创建容器，启动里面的主进程。主进程退出，容器就停。

## 安装后先确认

macOS 装 [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/)。装完终端里应能跑：

```bash
docker version
docker info
docker run --rm hello-world
```

`hello-world` 会拉取一个很小的镜像，打印一段说明后退出。`--rm` 让容器退出后自动删除，适合一次性命令。

## 镜像

```bash
# 拉取。不写标签时默认 latest，生产环境写明版本
docker pull python:3.12-slim
docker pull nginx:1.27

# 本地有哪些镜像
docker images

# 给已有镜像起一个新名字（不复制层，只加一个标签）
docker tag python:3.12-slim my-python:3.12

# 删除本地镜像。有容器还在用它时会拒绝
docker rmi python:3.12-slim

# 清掉没有容器引用的悬空镜像
docker image prune
```

标签写在冒号后面：`python:3.12-slim`。`slim` 基于 Debian，去掉了编译工具和文档，体积小，适合跑已经装好依赖的 Python 应用。需要 `gcc` 编 C 扩展时用完整的 `python:3.12`，或在多阶段构建里只把编译留在前面一层。

## 容器

```bash
# 前台运行，当前终端就是容器的标准输出。Ctrl+C 会停掉主进程
docker run --rm -it python:3.12-slim python -c "print('hi')"

# 后台运行，-d 分离，-p 把宿主机端口映射到容器端口
docker run -d --name web -p 8080:80 nginx:1.27

# 正在跑的容器；-a 连同已退出的一起看
docker ps
docker ps -a

# 看日志。-f 持续跟着输出，--tail 只看末尾
docker logs web
docker logs -f --tail 100 web

# 进到正在跑的容器里开一个 shell
docker exec -it web bash

# 停、再启动、删除。运行中的容器要加 -f 才能删
docker stop web
docker start web
docker rm -f web
```

常用参数：

| 参数 | 作用 |
| --- | --- |
| `--name` | 给容器起名，方便 `logs`、`exec`、`stop` |
| `-d` | 后台运行，终端立刻返回 |
| `-it` | 分配终端并保持交互，跑 shell 或 REPL 时用 |
| `-p 宿主机:容器` | 端口映射。`-p 8000:8000` 让本机 8000 进容器 8000 |
| `-e KEY=VALUE` | 传入环境变量 |
| `--rm` | 退出后删除容器 |
| `-v` | 挂载卷或宿主机目录，见下一节 |
| `-w` | 容器内工作目录 |
| `--network` | 加入指定网络 |

端口只在 `-p` 时对宿主机开放。不写 `-p`，容器端口只在 Docker 网络内部可达。

一次性进 Python：

```bash
docker run --rm -it -v "$PWD":/work -w /work python:3.12-slim bash
```

当前目录挂到容器的 `/work`，里面装的包装在容器里，关掉就没了。适合试命令，不适合当项目环境。项目依赖放进镜像或用下面的卷持久化。

## 数据放哪

容器的可写层随容器删除一起消失。要留下的数据用卷或绑定挂载。

| 方式 | 写法 | 适合 |
| --- | --- | --- |
| 命名卷 | `-v pgdata:/var/lib/postgresql/data` | 数据库文件，由 Docker 管理，不跟项目目录走 |
| 绑定挂载 | `-v "$PWD":/app` | 开发时改宿主机代码，容器里立刻看到 |

```bash
docker volume create pgdata
docker volume ls
docker volume inspect pgdata

docker run -d --name db \
  -e POSTGRES_PASSWORD=secret \
  -v pgdata:/var/lib/postgresql/data \
  -p 5432:5432 \
  postgres:16
```

`docker rm` 删容器，命名卷还在。`docker volume rm pgdata` 才删数据。`docker system prune` 默认不动命名卷，加 `--volumes` 会连卷一起清，确认没有要留的数据再用。

## 网络

同一台 Docker 上，默认桥接网络里的容器可以用容器名互相访问。宿主机访问容器走 `-p` 映射出来的端口。

```bash
docker network create appnet

docker run -d --name db --network appnet \
  -e POSTGRES_PASSWORD=secret \
  postgres:16

docker run -d --name api --network appnet -p 8000:8000 \
  -e DATABASE_URL=postgresql://postgres:secret@db:5432/postgres \
  my-api:latest
```

`api` 容器里的主机名是 `db`，端口是容器自己的 `5432`，不是宿主机映射端口。两个容器不在同一网络时，这个名字解析不到。

## 写 Dockerfile

Dockerfile 是构建镜像的步骤。每一条指令产生一层，上面的层不变时，下面的构建会用缓存。

把依赖文件放在拷贝全部源码之前，改业务代码时就不用重新装包：

```dockerfile
FROM python:3.12-slim

WORKDIR /app

# 先只拷依赖声明，这一层在依赖没变时会命中缓存
COPY pyproject.toml uv.lock ./
RUN pip install uv && uv sync --frozen --no-dev

COPY . .

EXPOSE 8000

CMD ["uv", "run", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

要点：

- `CMD` 用 JSON 数组形式，进程是容器的 1 号进程，能收到停止信号。壳形式 `CMD uvicorn ...` 会套一层 `sh -c`，`docker stop` 时信号到不了应用。
- 监听 `0.0.0.0`。只绑 `127.0.0.1` 时，端口映射进得了容器网络栈，进不了进程。
- `EXPOSE` 只是文档，真正开口靠 `docker run -p` 或 Compose 的 `ports`。
- 构建上下文是 `docker build` 时那个目录。`.dockerignore` 里写上 `.venv`、`__pycache__`、`.git`，避免把本地虚拟环境打进镜像。

```bash
docker build -t my-api:latest .
docker run --rm -p 8000:8000 my-api:latest
```

`-t` 是打标签。最后的 `.` 是上下文目录，Dockerfile 默认就叫这个名字、放在上下文根上。文件名不同时加 `-f path/Dockerfile`。

多阶段构建把编译留在前面的阶段，最终镜像只保留运行需要的文件。编 C 扩展、前端打包时用得上：

```dockerfile
FROM python:3.12 AS build
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN pip install uv && uv sync --frozen --no-dev

FROM python:3.12-slim
WORKDIR /app
COPY --from=build /app/.venv /app/.venv
COPY . .
ENV PATH="/app/.venv/bin:$PATH"
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

## Compose

Compose 读一份 `compose.yaml`，按里面的清单创建网络、卷和容器。容器仍是前面那种容器，端口、环境变量、卷的含义和 `docker run` 相同。差别是多个容器写在一个文件里，一条 `docker compose up` 一起启动。

下面这份文件描述两个容器。`services` 下面每一段是一个容器，名字 `api`、`db` 既是服务名，也是对方访问时用的主机名。

```yaml
services:
  api:
    build: .                                          # docker build -t ... .
    ports:
      - "8000:8000"                                   # -p 8000:8000
    environment:
      DATABASE_URL: postgresql://postgres:secret@db:5432/app   # -e DATABASE_URL=...
    depends_on:
      db:
        condition: service_healthy                    # 等 db 健康检查通过再启动

  db:
    image: postgres:16                                # 用现成镜像，不构建
    environment:
      POSTGRES_PASSWORD: secret                       # -e POSTGRES_PASSWORD=secret
      POSTGRES_DB: app
    volumes:
      - pgdata:/var/lib/postgresql/data               # -v pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 10

volumes:
  pgdata:                                             # 声明命名卷，Compose 负责创建
```

文件名要叫 `compose.yaml`，和 Dockerfile 放在同一目录。在这个目录执行 `docker compose up -d`，等价于下面这一串（项目目录名假设是 `app`，Compose 会拿它当前缀）：

```bash
docker network create app_default
docker volume create app_pgdata
docker build -t app-api .

docker run -d --name app-db-1 --network app_default \
  -e POSTGRES_PASSWORD=secret \
  -e POSTGRES_DB=app \
  -v app_pgdata:/var/lib/postgresql/data \
  postgres:16

docker run -d --name app-api-1 --network app_default \
  -p 8000:8000 \
  -e DATABASE_URL=postgresql://postgres:secret@db:5432/app \
  app-api
```

网络 `app_default` 把两个容器接在一起，所以 API 里的主机名写 `db`，端口写容器自己的 `5432`。卷还是上次说的那块：Postgres 往 `/var/lib/postgresql/data` 写，内容落在命名卷 `pgdata` 里。`ports` 只开在 `api` 上，本机浏览器访问 `localhost:8000`；数据库没有 `ports`，本机连不到 `5432`，只有同一网络里的 `api` 能连。

`healthcheck` 是容器里反复执行的一条命令。`pg_isready` 成功退出，这个服务才算健康。`depends_on` 因此可以等数据库就绪再起 API。

### 和 Dockerfile 怎么配合

两个文件放在同一目录，各管一段：

```text
项目/
  Dockerfile       # 怎么做出 API 镜像
  compose.yaml     # 用哪些镜像、怎么启动
  pyproject.toml
  main.py
```

`api` 下的 `build: .` 就是「用这里的 Dockerfile 做镜像」。`db` 下的 `image: postgres:16` 没有 Dockerfile，直接拉取现成镜像。数据库不用你构建，所以只有 API 需要 Dockerfile。

`docker compose up -d --build` 的顺序是：

1. 看到 `build: .`，按 Dockerfile 构建 API 镜像。`COPY . .` 在这一步把源码复制进镜像的 `/app`。
2. 看到 `image: postgres:16`，本地没有就拉取。
3. 创建网络和卷 `pgdata`。
4. 用 Postgres 镜像启动 `db`，卷挂到 `/var/lib/postgresql/data`。
5. 健康检查通过后，用刚构建的 API 镜像启动 `api`，带上 `ports` 和 `environment`。

Dockerfile 决定镜像里有什么、默认跑哪条命令。Compose 决定这个镜像跑起来时的端口、环境变量、网络和卷。同一件事写在两边时，以 Compose 为准：`command` 盖住 `CMD`，`ports` 才是真正的端口映射，`EXPOSE` 仍然只是文档。

```bash
# 按 Dockerfile 构建 API，再后台启动 api 和 db
docker compose up -d --build

# 看这组容器
docker compose ps

# 跟某个服务的日志
docker compose logs -f api

# 在 api 服务里开 shell
docker compose exec api bash

# 停掉并删除这组容器和网络。卷默认保留
docker compose down

# 连命名卷一起删
docker compose down -v
```

## 日常命令

```bash
# 容器、网络、未使用镜像占的空间
docker system df

# 停掉的容器、悬空镜像、未使用网络。不加 --volumes 时保留命名卷
docker system prune

# 把运行中容器的文件拷出来 / 拷进去
docker cp web:/etc/nginx/nginx.conf ./nginx.conf
docker cp ./index.html web:/usr/share/nginx/html/index.html

# 看容器里的进程、资源
docker top web
docker stats
```

镜像要推到仓库时：

```bash
docker tag my-api:latest registry.example.com/my-api:1.0.0
docker push registry.example.com/my-api:1.0.0
```

Docker Hub 的名字是 `用户名/镜像名:标签`。私有仓库在标签最前面加上主机名。推之前先 `docker login`。

## 排错时看哪里

容器起不来，先看退出码和日志：

```bash
docker ps -a
docker logs api
docker inspect api --format '{{.State.ExitCode}} {{.State.Error}}'
```

常见情况：

| 现象 | 先查 |
| --- | --- |
| 本机端口拒绝连接 | 进程是否监听 `0.0.0.0`，`-p` 左边是否是你访问的端口 |
| 容器之间主机名找不到 | 是否在同一网络；Compose 里用服务名，不是 `localhost` |
| 改了代码镜像没变 | 构建是否用了缓存；`docker compose up -d --build` |
| 重启后数据没了 | 数据库目录有没有进命名卷；`down -v` 会删卷 |
| `exec` 报没有 shell | `slim` 和 distroless 镜像可能没有 `bash`，试 `sh` |
