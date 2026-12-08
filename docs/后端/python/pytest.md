# pytest

pytest 收集名字以 `test_` 开头的函数并运行。函数里的 `assert` 不成立，这条用例失败，终端会打印表达式两边的值。

下面按 pytest 8、Python 3.12 写，示例在 pytest 9 里同样能跑。课程项目的开发依赖是 `pytest>=8.4.2`，配置在 `api/pytest.ini`。测接口时和 `fastapi.md` 里的 `TestClient` 配合。要直接 `await` 被测协程，再装 `pytest-asyncio`，规则和 `asyncio.md` 相同。

## 安装

```bash
uv add --dev pytest
uv run pytest
```

`--dev` 写进 `pyproject.toml` 的 `dependency-groups.dev`。课程里这一组是：

```toml
[dependency-groups]
dev = [
    "httpx>=0.28.1",
    "pytest>=8.4.2",
]
```

`httpx` 是 `TestClient` 的底层客户端。只测普通函数时，装 pytest 即可。

## 一条用例

被测函数和用例可以先放在同一个文件里。正式项目里被测代码在 `app/`，用例在 `tests/`。

```python
def add(a: int, b: int) -> int:
    return a + b


def test_add() -> None:
    assert add(1, 2) == 3
```

在该文件所在目录执行 `uv run pytest`。通过时最后一行是 `1 passed`。把期望改成 `4`，失败信息是：

```text
E       assert 3 == 4
```

pytest 重写了 `assert`，所以能看到 `add(1, 2)` 的结果是 3。

## 收集

pytest 从当前目录往下找。默认规则：

| 对象 | 会被收集 |
| --- | --- |
| 文件 | `test_*.py`、`*_test.py` |
| 类 | 名字以 `Test` 开头，并且没有 `__init__` |
| 函数、方法 | 名字以 `test_` 开头 |

`helper()` 不会被当成用例。类里的 `test_add` 会被收集。pytest 自己创建测试类的实例，所以测试类不写 `__init__`。

```python
class TestAdd:
    def test_positive(self) -> None:
        assert add(1, 2) == 3

    def test_zero(self) -> None:
        assert add(0, 0) == 0
```

课程的 `pytest.ini` 把搜索范围收成 `tests/`，名字规则和默认值一样：

```ini
python_files = test_*.py *_test.py
python_classes = Test*
python_functions = test_*
testpaths = tests
```

目录和被测包对齐。健康检查的用例在 `tests/app/interfaces/endpoints/test_status_routes.py`，对应 `app/interfaces/endpoints/status_routes.py`。每一层放 `__init__.py`，`tests` 是一个包，`from app.main import app` 从仓库根才能解析。

在 `tests/` 子目录里执行 pytest，包根可能不在 `sys.path` 上，会报 `ModuleNotFoundError: app`。回到仓库根再跑。

## 运行

| 命令 | 作用 |
| --- | --- |
| `uv run pytest` | 按 `testpaths` 收集并运行 |
| `uv run pytest tests/test_calc.py` | 只跑这个文件 |
| `uv run pytest tests/test_calc.py::test_add` | 只跑这一条 |
| `uv run pytest tests/test_calc.py::TestAdd::test_zero` | 类里的一条 |
| `uv run pytest -k add` | 名字里带 `add` 的用例 |
| `uv run pytest -k "add and not zero"` | 按名字筛选，可用 `and` `or` `not` |
| `uv run pytest -x` | 第一条失败就停 |
| `uv run pytest --lf` | 只跑上次失败的 |
| `uv run pytest --ff` | 上次失败的排在前面 |
| `uv run pytest -q` | 少打印过程 |

`-v` 让每个用例占一行。`-s` 把用例里的 `print` 打到终端。pytest 默认截获标准输出，失败时才附在报告里。课程的 `addopts = -v -s`，所以每次运行都带着这两项，启动日志会直接出现在终端。

## 断言

相等、成员、比较都写成 `assert`：

```python
def test_values() -> None:
    user = {"name": "张三", "age": 18}
    assert user["name"] == "张三"
    assert "age" in user
    assert user["age"] > 0
```

期望抛出某种异常时用 `pytest.raises`。`match` 是正则，对照异常信息。

```python
import pytest


def parse_age(text: str) -> int:
    age = int(text)
    if age <= 0:
        raise ValueError("年龄必须大于 0")
    return age


def test_bad_age() -> None:
    with pytest.raises(ValueError, match="年龄"):
        parse_age("0")


def test_not_a_number() -> None:
    with pytest.raises(ValueError):
        parse_age("abc")
```

异常对象可以取出来再断言：

```python
def test_error_text() -> None:
    with pytest.raises(ValueError) as exc_info:
        parse_age("-1")
    assert "大于 0" in str(exc_info.value)
```

Pydantic 校验失败抛的是 `ValidationError`，和 `pydantic.md` 里创建对象失败是同一种异常：

```python
from pydantic import BaseModel, ValidationError


class User(BaseModel):
    age: int


def test_user_age() -> None:
    with pytest.raises(ValidationError):
        User(age="x")
```

浮点用 `pytest.approx`：

```python
def test_float() -> None:
    assert 0.1 + 0.2 == pytest.approx(0.3)
```

## fixture

fixture 是给用例准备数据的函数。用例把 fixture 的名字写进参数，pytest 先调用 fixture，再把返回值传进来。同名参数会自动对上。

```python
import pytest


@pytest.fixture
def user() -> dict[str, object]:
    return {"name": "张三", "age": 18}


def test_name(user: dict[str, object]) -> None:
    assert user["name"] == "张三"
```

`yield` 前面是准备，用例结束后执行 `yield` 后面的清理。连接、临时文件、`TestClient` 都用这个写法。用例失败时，清理仍会执行。

```python
from collections.abc import Iterator


class Conn:
    def close(self) -> None:
        print("closed")


def connect() -> Conn:
    return Conn()


@pytest.fixture
def conn() -> Iterator[Conn]:
    connection = connect()
    yield connection
    connection.close()


def test_query(conn: Conn) -> None:
    assert conn is not None
```

标注写成 `Iterator[Conn]`，用例参数收到的是 `yield` 出去的那个 `Conn`。

`scope` 决定这份数据创建几次：

| scope | 创建时机 |
| --- | --- |
| `function` | 每个用例一次，默认 |
| `class` | 每个测试类一次 |
| `module` | 每个测试模块一次 |
| `package` | 每个包一次 |
| `session` | 一次 `pytest` 命令一次 |

会改动同一份数据的用例用默认的 `function`，每条用例拿到新的。依赖完整应用时用 `session`，避免每条用例都重新建连接。

同一组输入要驱动多条用例时，把数据放进 fixture 的 `params`。每一项跑一遍依赖它的用例，`request.param` 是当前这一项。

```python
@pytest.fixture(params=[1, 0, -1])
def number(request: pytest.FixtureRequest) -> int:
    return request.param


def test_non_negative(number: int) -> None:
    assert number >= 0
```

`1` 和 `0` 通过，`-1` 失败，报告里是三条。

## conftest.py

`conftest.py` 放共享的 fixture。pytest 收集到某个目录时，会加载该目录以及上级目录里的 `conftest.py`。用例文件不用 `import` 这些 fixture。

```text
tests/
├── conftest.py
└── app/
    └── interfaces/
        └── endpoints/
            └── test_status_routes.py
```

子目录再放一个 `conftest.py`，里面的 fixture 只对该目录及以下生效。

课程里的客户端在 `tests/conftest.py`，整个测试进程只创建一次：

```python
import pytest
from fastapi.testclient import TestClient

from app.main import app


@pytest.fixture(scope="session")
def client() -> TestClient:
    with TestClient(app) as c:
        yield c
```

`with TestClient(app)` 进入时跑应用 `lifespan` 的前半段（初始化 Redis、Postgres、COS），离开 `with` 时跑后半段。`yield` 把客户端交给用例，全部用例结束后才离开 `with`。少了这个 `with`，启动逻辑不跑，访问数据库会得到 `RuntimeError: Postgres未初始化，请先调用init()`。`fastapi.md` 的测试一节是同一件事。

用例按参数名取这个客户端：

```python
from fastapi.testclient import TestClient


def test_get_status(client: TestClient) -> None:
    response = client.get("/api/status")
    data = response.json()
    assert response.status_code == 200
    assert data.get("code") == 200
```

`get` `post` 的参数和 `fastapi.md` 一致：`json=` 发 JSON body，`params=` 发查询字符串，`headers=` 发请求头。

换掉某个依赖时，键是原来的函数，值是替身。一组用例共用 session 级客户端时，在用例结束前清掉，避免替身留到下一条：

```python
def test_with_fake_token(client: TestClient) -> None:
    app.dependency_overrides[get_token] = lambda: "test-token"
    try:
        response = client.get("/me")
        assert response.status_code == 200
    finally:
        app.dependency_overrides.clear()
```

## 参数化

同一条断言配多组输入，用 `@pytest.mark.parametrize`。第一个参数是参数名，第二个是每组值。每组值跑一次，失败时节点名里带着这组值，例如 `test_add[1-2-3]`。

```python
import pytest


@pytest.mark.parametrize(
    ("a", "b", "expected"),
    [
        (1, 2, 3),
        (0, 0, 0),
        (-1, 1, 0),
    ],
)
def test_add(a: int, b: int, expected: int) -> None:
    assert a + b == expected
```

参数名写成 `"a,b,expected"` 效果相同。两组装饰器叠在一起是笛卡尔积，下面会跑 4 次：

```python
@pytest.mark.parametrize("x", [0, 1])
@pytest.mark.parametrize("y", [2, 3])
def test_pair(x: int, y: int) -> None:
    assert isinstance(x + y, int)
```

`ids` 给每组起一个可读的名字，作为关键字参数传入：

```python
@pytest.mark.parametrize(
    "age",
    [-1, 0],
    ids=["negative", "zero"],
)
def test_rejected(age: int) -> None:
    with pytest.raises(ValueError):
        parse_age(str(age))
```

传进去的列表、字典是原对象。用例里改了它，后面同一组参数还能看到这次修改。

## 标记

还没实现的用例先跳过，运行结果里记为跳过：

```python
@pytest.mark.skip(reason="下一步再补")
def test_later() -> None:
    ...
```

按条件跳过：

```python
import sys

import pytest


@pytest.mark.skipif(sys.version_info < (3, 12), reason="需要 Python 3.12")
def test_py312() -> None:
    assert True
```

已知会失败、先挂上，用 `xfail`。它按预期失败时记为 `x`。意外通过时记为 `X`。

```python
@pytest.mark.xfail(reason="边界还没修")
def test_known_bug() -> None:
    assert parse_age("0") == 0
```

自定义标记先在配置里登记，否则 pytest 输出一条警告。

```ini
[pytest]
markers =
    slow: 会访问外部服务
```

```python
@pytest.mark.slow
def test_status(client: TestClient) -> None:
    response = client.get("/api/status")
    assert response.status_code == 200
```

```bash
uv run pytest -m slow
uv run pytest -m "not slow"
```

## 内置 fixture

常用的三个：

| 名字 | 给用例的东西 |
| --- | --- |
| `tmp_path` | 这条用例专属的临时目录，类型是 `pathlib.Path`，结束时删除 |
| `monkeypatch` | 临时改环境变量、属性、字典项，用例结束自动还原 |
| `capsys` | 截获这条用例期间的 stdout 和 stderr |

```python
import os
from pathlib import Path

import pytest


def test_write(tmp_path: Path) -> None:
    path = tmp_path / "note.txt"
    path.write_text("你好", encoding="utf-8")
    assert path.read_text(encoding="utf-8") == "你好"


def test_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("APP_ENV", "test")
    assert os.environ["APP_ENV"] == "test"


def test_cwd(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(os, "getcwd", lambda: "/tmp/demo")
    assert os.getcwd() == "/tmp/demo"
```

`setattr` 的目标是用例运行时真正读到的那个对象。业务代码写的是 `from app.clock import now`，补丁就打在使用方模块的 `now` 上，例如 `monkeypatch.setattr("app.services.report.now", lambda: "2026-11-28")`。

```python
def test_print(capsys: pytest.CaptureFixture[str]) -> None:
    print("你好")
    out, err = capsys.readouterr()
    assert out.strip() == "你好"
    assert err == ""
```

课程的 `addopts` 带了 `-s`，标准输出直接打到终端，`capsys.readouterr()` 得到空字符串。要断言打印内容时，用 `-o addopts=` 清掉这份默认参数：

```bash
uv run pytest -o addopts= -v tests/test_print.py
```

标准库的 `unittest.mock.patch` 同样在 `with` 期间把目标换成替身。下面把 `app.services.report.now` 换成固定返回值，`with` 结束后恢复原函数：

```python
from unittest.mock import patch

from app.services import report


def test_now() -> None:
    with patch("app.services.report.now", return_value="2026-11-28"):
        assert report.label() == "2026-11-28"
```

## 异步用例

`TestClient` 是同步的。它把请求交给 ASGI 应用并等到响应，接口级用例写成普通 `def` 即可，被测视图仍可以是 `async def`。课程的 `dev` 组没有 `pytest-asyncio`，现有用例都是这种写法。

要在用例里直接 `await`，再装插件：

```bash
uv add --dev pytest-asyncio
```

默认是 strict：只有带 `@pytest.mark.asyncio` 的协程才会跑，异步 fixture 用 `@pytest_asyncio.fixture`。项目只用 asyncio 时，在配置里打开 auto，协程用例和 `@pytest.fixture` 的异步 fixture 都会被接管。

```ini
[pytest]
asyncio_mode = auto
```

```python
import pytest


async def echo(text: str) -> str:
    return text


async def test_echo() -> None:
    assert await echo("你好") == "你好"


@pytest.fixture
async def token() -> str:
    return "test-token"


async def test_token(token: str) -> None:
    assert token == "test-token"
```

strict 模式下把上面的 fixture 改成 `@pytest_asyncio.fixture`，用例加上 `@pytest.mark.asyncio`。

## 配置

配置文件放在仓库根。pytest 8 读 `pytest.ini` 的 `[pytest]`，或 `pyproject.toml` 的 `[tool.pytest.ini_options]`。配置只放一处。课程用的是 `pytest.ini`：

```ini
[pytest]
cache_dir = tmp/.pytest_cache
addopts = -v -s
python_files = test_*.py *_test.py
python_classes = Test*
python_functions = test_*
testpaths = tests
```

| 项 | 课程里的值 | 作用 |
| --- | --- | --- |
| `cache_dir` | `tmp/.pytest_cache` | 缓存写到 `tmp/`，不堆在仓库根 |
| `addopts` | `-v -s` | 每次都逐条打印，并显示 `print` |
| `testpaths` | `tests` | 不带路径运行时只扫 `tests/` |

缓存记着上次失败的节点，`--lf` 和 `--ff` 靠它。删掉 `tmp/.pytest_cache` 就忘掉上次结果。

写在 `pyproject.toml` 里时：

```toml
[tool.pytest.ini_options]
cache_dir = "tmp/.pytest_cache"
addopts = "-v -s"
testpaths = ["tests"]
```

pytest 9 还可以用原生表 `[tool.pytest]`，`addopts` 和 `testpaths` 写成数组。课程锁定在 8，继续用上面的 ini。

## 报告里的字母

不开 `-v` 时，每个用例是一个字母：

| 字母 | 含义 |
| --- | --- |
| `.` | 通过 |
| `F` | `assert` 失败 |
| `E` | 用例或 fixture 抛了断言以外的异常 |
| `s` | 跳过 |
| `x` | 预期失败（xfail） |
| `X` | 标了 xfail，实际通过 |

`-v` 时这些字母换成一行一行的 `PASSED`、`FAILED`。末尾的短摘要可以用 `-ra` 打开，失败、跳过、xfail 各列一条原因。

## 速查

| 写法 | 含义 |
| --- | --- |
| `def test_xxx()` | 一条用例 |
| `assert a == b` | 失败时打印两边的值 |
| `pytest.raises(Exc, match="...")` | 期望抛出这种异常，`match` 匹配信息 |
| `pytest.approx(0.3)` | 浮点比较 |
| `@pytest.fixture` | 按参数名注入的准备函数 |
| `yield` | 用例结束后做清理 |
| `scope="session"` | 整次运行只创建一次 |
| `conftest.py` | 该目录及子目录共享的 fixture，自动加载 |
| `@pytest.mark.parametrize("a,b", [...])` | 同一函数、多组输入 |
| `@pytest.mark.skip` / `skipif` / `xfail` | 跳过、按条件跳过、已知失败 |
| `-m slow` / `-m "not slow"` | 按标记筛选 |
| `tmp_path` | 用例专属临时目录 |
| `monkeypatch.setenv` / `setattr` | 临时改环境变量或属性，结束时还原 |
| `with TestClient(app) as c: yield c` | 接口测试，并跑 `lifespan` |
| `app.dependency_overrides[fn] = fake` | 测试时替换依赖，结束前 `clear()` |
| `asyncio_mode = auto` | 协程用例不用逐个加 mark |
| `uv run pytest -k name` | 按名字筛选 |
| `uv run pytest --lf` | 只跑上次失败的 |
