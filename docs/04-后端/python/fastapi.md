# FastAPI

FastAPI 读函数上的类型标注，把一次 HTTP 请求拆成参数，把返回值收成 JSON。校验用 Pydantic。这些标注同时生成 OpenAPI，浏览器打开 `/docs` 就能看和试。

下面按 Python 3.12、Pydantic v2、FastAPI 0.115 及以后写。异步部分和 `asyncio.md` 是同一套规则。

uvicorn 是 ASGI 服务器，用来跑 FastAPI、Starlette 这类应用，命令里的 `main:app` 表示「模块名:应用变量名」

## 安装和启动

```bash
uv add "fastapi[standard]"
fastapi dev main.py
```

`fastapi dev` 会监听文件变化并重载。生产用 uvicorn，`main:app` 是「模块名:应用变量名」：

```bash
uvicorn main:app --host 0.0.0.0 --port 8000
```

启动后：

| 地址 | 内容 |
| --- | --- |
| `/docs` | Swagger UI，可直接发请求 |
| `/redoc` | 另一份文档页 |
| `/openapi.json` | OpenAPI 原文 |

`Field(description=...)`、`Query(description=...)` 会进这份文档。

## 一个接口

```python
from fastapi import FastAPI

app = FastAPI(title="示例")

@app.get("/")
async def root() -> dict[str, str]:
    return {"message": "你好"}
```

装饰器决定方法和路径。函数参数是入参，返回值是响应体。`get` `post` `put` `patch` `delete` 各有一个装饰器。

函数名会变成 OpenAPI 里的 `operationId`，同一个应用里别重名。`summary` 和 `tags` 只影响文档：

```python
@app.get("/health", summary="健康检查", tags=["meta"])
async def health() -> dict[str, str]:
    return {"status": "ok"}
```

## 参数从哪来

名字出现在路径模板里，就从路径取，并按标注做转换。其余的简单类型从查询字符串取。转换失败、约束失败，请求不会进函数，直接返回 422。

```python
from typing import Annotated
from fastapi import FastAPI, Path, Query

app = FastAPI()

@app.get("/items/{item_id}")
async def read_item(
    item_id: Annotated[int, Path(gt=0, description="物品编号")],
    q: Annotated[str | None, Query(max_length=20)] = None,
    limit: int = 10,
) -> dict:
    return {"item_id": item_id, "q": q, "limit": limit}
```

`GET /items/3?q=pen&limit=10` 得到 `{"item_id": 3, "q": "pen", "limit": 10}`。`q` 可以不传。`limit` 不传时是 10。`/items/0` 和 `/items/abc` 都是 422。

`Path`、`Query` 上的 `gt` `ge` `min_length` 和 Pydantic 的 `Field` 是同一类约束。

路由按注册顺序匹配。固定路径写在带参数的路径前面，否则 `me` 会先被当成 `item_id`：

```python
@app.get("/items/me")
async def read_me() -> dict[str, str]:
    return {"name": "me"}

@app.get("/items/{item_id}")
async def read_item(item_id: int) -> dict[str, int]:
    return {"item_id": item_id}
```

请求头用 `Header`。参数名里的下划线对应头里的连字符，`user_agent` 读的是 `User-Agent`：

```python
from fastapi import Header

@app.get("/me")
async def me(
    user_agent: Annotated[str | None, Header()] = None,
    x_token: Annotated[str | None, Header()] = None,
) -> dict:
    return {"user_agent": user_agent, "x_token": x_token}
```

查询参数很多、还要一起校验时，用一个模型接住。字段规则仍写在 `Field` 里，调用是 `GET /items?skip=0&limit=10`：

```python
from pydantic import BaseModel, Field

class Page(BaseModel):
    skip: int = Field(0, ge=0)
    limit: int = Field(10, gt=0, le=100)

@app.get("/items")
async def list_items(page: Annotated[Page, Query()]) -> Page:
    return page
```

## 请求体和响应

单个 Pydantic 模型参数就是 JSON 请求体。返回值的标注就是响应模型：FastAPI 按这个模型再校验一遍，然后序列化。对不上响应模型时，客户端得到 500。

```python
from pydantic import BaseModel, Field

class Item(BaseModel):
    name: str = Field(min_length=1, max_length=20)
    price: float = Field(gt=0)
    tags: list[str] = []

@app.post("/items")
async def create_item(item: Item) -> Item:
    return item
```

`POST /items`，body：

```json
{"name": "笔", "price": 3.5, "tags": ["文具"]}
```

路径和 body 可以同时出现。`item_id` 在路径里，`item` 在 body 里：

```python
@app.put("/items/{item_id}")
async def update_item(item_id: int, item: Item) -> Item:
    return item
```

两个模型都放在参数里时，body 按参数名嵌套：`{"item": {...}, "user": {...}}`。

对外不想露出的字段，单独做一个响应模型。响应模型里没有的字段不会出现在 JSON 里。

```python
from fastapi import status

class UserIn(BaseModel):
    name: str
    password: str

class UserOut(BaseModel):
    name: str

@app.post("/users", status_code=status.HTTP_201_CREATED)
async def create_user(user: UserIn) -> UserOut:
    return UserOut(name=user.name)
```

默认状态码是 200。创建成功常用 201，写在装饰器的 `status_code` 上。204 没有 body，直接返回一个空响应：

```python
from fastapi import Response

@app.delete("/items/{item_id}")
async def delete_item(item_id: int) -> Response:
    return Response(status_code=status.HTTP_204_NO_CONTENT)
```

## 错误

业务上拒绝这个请求，用 `HTTPException`。它变成对应状态码，body 是 `{"detail": "..."}`。

```python
from fastapi import HTTPException

ITEMS: dict[int, Item] = {}

@app.get("/items/{item_id}")
async def read_item(item_id: int) -> Item:
    item = ITEMS.get(item_id)
    if item is None:
        raise HTTPException(status_code=404, detail="物品不存在")
    return item
```

缺字段、类型不对、`Field` 不过，函数不会执行。422 的 `detail` 是一组错误，`loc` 从位置走到字段：

```json
{
  "detail": [
    {
      "type": "greater_than",
      "loc": ["body", "price"],
      "msg": "Input should be greater than 0",
      "input": -1
    }
  ]
}
```

`loc` 的第一段是 `path`、`query` 或 `body`。

想换成自己的错误形状，注册异常处理器。业务异常自己定义；校验错误用 `RequestValidationError`。

```python
from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

class AppError(Exception):
    def __init__(self, code: int, msg: str) -> None:
        self.code = code
        self.msg = msg

@app.exception_handler(AppError)
async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.code,
        content={"code": exc.code, "msg": exc.msg},
    )

@app.exception_handler(RequestValidationError)
async def handle_validation(request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(status_code=422, content={"code": 422, "msg": "参数不对"})
```

处理器可以是 `async def`，也可以是普通 `def`。

## 依赖

`Depends` 在进入视图之前调用，返回值注入到参数里。依赖还可以再依赖别的函数。同一次请求里，同一个依赖默认只执行一次，后面的地方拿到同一份结果。

```python
from typing import Annotated
from fastapi import Depends, Header, HTTPException

async def get_token(authorization: Annotated[str, Header()]) -> str:
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="未授权")
    return token

Token = Annotated[str, Depends(get_token)]

@app.get("/me")
async def me(token: Token) -> dict[str, str]:
    return {"token": token}
```

请求头是 `Authorization: Bearer secret`。`Token` 这种别名可以在多个接口上重复用。

用完要关闭的资源，依赖里写 `yield`。`yield` 之前是准备，响应发出去之后执行 `finally`。视图函数抛了异常，`finally` 仍然会走。

```python
from collections.abc import AsyncIterator

class DB:
    async def close(self) -> None:
        ...

async def get_db() -> AsyncIterator[DB]:
    db = DB()
    try:
        yield db
    finally:
        await db.close()

DBDep = Annotated[DB, Depends(get_db)]

@app.get("/items")
async def list_items(db: DBDep) -> list[Item]:
    return []
```

这是一次请求的范围。进程一级的连接放在下面的 `lifespan` 里，依赖只负责从那里取出来。

## 拆路由

接口多了以后按文件拆。`APIRouter` 和 `app` 用同一套装饰器。`prefix` 加在每条路径前面，`tags` 在文档里分组。

```python
from fastapi import APIRouter

router = APIRouter(prefix="/items", tags=["items"])

@router.get("/{item_id}")
async def read_item(item_id: int) -> dict[str, int]:
    return {"item_id": item_id}

app.include_router(router, prefix="/api")
```

最终路径是 `/api/items/{item_id}`。一组接口都要先通过某个依赖时，挂在路由器上：

```python
router = APIRouter(
    prefix="/items",
    tags=["items"],
    dependencies=[Depends(get_token)],
)
```

## 生命周期

进程启动和退出用 `lifespan`。代码跑到 `yield` 时应用开始接请求，进程退出时从 `yield` 后面继续。连接池、客户端放在 `app.state` 上。

```python
from contextlib import asynccontextmanager

@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.ready = True
    yield
    app.state.ready = False

app = FastAPI(lifespan=lifespan)
```

请求里要拿这份状态，写一个依赖去读 `request.app.state`：

```python
def get_ready(request: Request) -> bool:
    return request.app.state.ready
```

`yield` 前面抛异常，应用起不来。

## 同步和异步

视图和依赖都可以写成 `async def` 或普通 `def`。

`async def` 跑在事件循环上。等待用 `await`。`time.sleep`、`requests.get`、同步数据库客户端会占住这条线程，同进程里别的请求一起停。这段和 asyncio 笔记里的同步函数相同。

普通 `def` 由 FastAPI 放到线程池里跑，里面可以写阻塞调用。函数体里没有 `await`。

```python
import asyncio
import time

@app.get("/async-sleep")
async def async_sleep() -> dict[str, str]:
    await asyncio.sleep(1)
    return {"ok": "async"}

@app.get("/sync-sleep")
def sync_sleep() -> dict[str, str]:
    time.sleep(1)
    return {"ok": "sync"}
```

响应发出之后还要做的事，放进 `BackgroundTasks`。它在同一个进程里、响应之后执行。进程停了，还没跑完的任务一起停。

```python
from fastapi import BackgroundTasks

def write_log(text: str) -> None:
    print(text)

@app.post("/items")
async def create_item(item: Item, background: BackgroundTasks) -> Item:
    background.add_task(write_log, item.name)
    return item
```

`add_task` 的参数是函数，后面是这个函数的参数。传入 `async def` 也可以。

## 中间件

中间件包住所有请求。`call_next` 把请求交给后面的路由，回来的是响应，可以改头。

```python
import time
from fastapi import Request

@app.middleware("http")
async def timing(request: Request, call_next):
    start = time.perf_counter()
    response = await call_next(request)
    elapsed = f"{time.perf_counter() - start:.4f}"
    response.headers["X-Process-Time"] = elapsed
    return response
```

后注册的中间件在更外层，请求先到它。

页面和接口不同源时，浏览器要先得到允许。`CORSMiddleware` 负责回这些头：

```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

`allow_credentials=True` 时，`allow_origins` 要写具体地址，不能是 `["*"]`。

## 文件

`UploadFile` 表示上传的文件，内容用 `await file.read()` 读取。小文件可以直接要 `bytes`。和文件一起上传的普通字段用 `Form()`，这种请求是 `multipart/form-data`。

```python
from fastapi import File, Form, UploadFile

@app.post("/files")
async def upload(
    title: Annotated[str, Form()],
    file: UploadFile,
) -> dict[str, str | int]:
    content = await file.read()
    return {"title": title, "filename": file.filename or "", "size": len(content)}
```

## 流式响应

一段一段往外写时返回 `StreamingResponse`。生成器里每次 `yield` 一块。这种返回值走自己的响应，不再按响应模型做校验。

```python
from collections.abc import AsyncIterator
from fastapi.responses import StreamingResponse

async def words() -> AsyncIterator[str]:
    for word in ["你", "好"]:
        yield word
        await asyncio.sleep(0.2)

@app.get("/stream")
async def stream() -> StreamingResponse:
    return StreamingResponse(words(), media_type="text/plain")
```

## 测试

`TestClient` 在进程里直接调用应用，不另起端口。写成 `with`，进入时跑 `lifespan` 的前半段，退出时跑后半段。

```python
from fastapi.testclient import TestClient

def test_missing_item() -> None:
    with TestClient(app) as client:
        response = client.get("/items/1")
    assert response.status_code == 404
    assert response.json()["detail"] == "物品不存在"

def test_create_item() -> None:
    with TestClient(app) as client:
        response = client.post("/items", json={"name": "笔", "price": 3.5})
    assert response.status_code == 200
    assert response.json()["name"] == "笔"
```

`json=` 发 JSON body。查询参数用 `params=`，请求头用 `headers=`。

测试里换掉依赖：键是原来的函数，值是替身。测完清掉，避免影响后面的用例。

```python
def fake_token() -> str:
    return "test-token"

app.dependency_overrides[get_token] = fake_token
app.dependency_overrides.clear()
```

## 速查

| 写法 | 含义 |
| --- | --- |
| `app = FastAPI(lifespan=...)` | 应用。`lifespan` 管进程启动和退出 |
| `@app.get(path)` `@app.post` `put` `patch` `delete` | 注册一条路由 |
| `fastapi dev main.py` | 开发时启动并自动重载 |
| `uvicorn main:app --host 0.0.0.0 --port 8000` | 按模块变量启动 |
| `/docs` `/openapi.json` | 交互文档、OpenAPI |
| `item_id: int` 且在路径里 | 路径参数，按标注转换 |
| `q: str = None` 这种简单类型 | 查询参数 |
| `Annotated[T, Query(...)]` `Path` `Header` | 给参数加约束、说明 |
| `Annotated[Model, Query()]` | 一组查询参数收成一个模型 |
| 单个 `BaseModel` 参数 | JSON 请求体 |
| `-> Model` | 响应模型。过滤字段并再校验一次 |
| `status_code=status.HTTP_201_CREATED` | 成功时的状态码 |
| `raise HTTPException(status_code, detail)` | 转成对应状态码，body 为 `{"detail": ...}` |
| 参数校验失败 | 422，`detail[].loc` 指向字段 |
| `@app.exception_handler(Exc)` | 自己决定这种异常的响应 |
| `Annotated[T, Depends(fn)]` | 调用 `fn`，把结果注入参数 |
| `yield` 的依赖 | 请求开始前准备，响应后执行 `finally` |
| `APIRouter(prefix, tags)` | 一组路由。`include_router` 挂到应用上 |
| `app.state` | 进程级对象，依赖里用 `request.app.state` 取 |
| `async def` 视图 | 跑在事件循环上，阻塞调用会卡住别的请求 |
| `def` 视图 | 跑在线程池，里面可以阻塞 |
| `BackgroundTasks.add_task(fn, *args)` | 响应发出后再执行 |
| `@app.middleware("http")` | 包住全部请求，`call_next` 交给路由 |
| `UploadFile` / `Form()` | 文件和表单字段 |
| `StreamingResponse(agen)` | 分块写出，不再走响应模型 |
| `with TestClient(app) as client` | 进程内调用，并跑 `lifespan` |
| `app.dependency_overrides[fn] = fake` | 测试时替换依赖 |
