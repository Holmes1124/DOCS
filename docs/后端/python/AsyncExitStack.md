# AsyncExitStack

`async with` 在写代码时就把「进几个上下文、缩进到哪结束」定死了。`contextlib.AsyncExitStack` 把同一套进入和退出收成一个对象：运行时再决定进几个，想关的时候再 `await aclose()`。

关闭顺序和嵌套的 `async with` 一样，后进先出。标准库，下面按 Python 3.12 写。同步版是 `contextlib.ExitStack`。

`asyncio.md` 里的 `async with` 是这里的起点。一个异步上下文管理器：

```python
class Conn:
    def __init__(self, name: str) -> None:
        self.name = name

    async def __aenter__(self) -> str:
        print("开", self.name)
        return self.name

    async def __aexit__(self, exc_type, exc, tb) -> None:
        print("关", self.name)
```

## 同一段逻辑的两种写法

个数固定、用完就关，直接写 `async with`：

```python
async def main() -> None:
    async with Conn("外") as outer:
        async with Conn("内") as inner:
            print("用", outer, inner)

# 开 外
# 开 内
# 用 外 内
# 关 内
# 关 外
```

一行里写两个，顺序相同：`async with Conn("外") as outer, Conn("内") as inner`。

改成栈，进入和退出拆开。`enter_async_context` 就是一次 `async with ... as`，返回值是 `__aenter__` 的返回值：

```python
from contextlib import AsyncExitStack

async def main() -> None:
    stack = AsyncExitStack()
    try:
        outer = await stack.enter_async_context(Conn("外"))
        inner = await stack.enter_async_context(Conn("内"))
        print("用", outer, inner)
    finally:
        await stack.aclose()
```

输出和上面一样。`aclose()` 先关「内」，再关「外」。

`AsyncExitStack` 自己也是异步上下文管理器。个数在这一块里就用完时，用它包起来，离开块时自动 `aclose()`：

```python
async def main() -> None:
    async with AsyncExitStack() as stack:
        outer = await stack.enter_async_context(Conn("外"))
        inner = await stack.enter_async_context(Conn("内"))
        print("用", outer, inner)
```

课里的两个客户端是同一组对照：

| 文件 | 写法 |
| --- | --- |
| `6_7_mcp-client-demo.py` | `async with stdio_client(...)` 套 `async with ClientSession(...)` |
| `6_7_mcp-client-with-exit-stack.py` | 两次 `enter_async_context`，`finally` 里 `aclose()` |

`stdio_client` 在外层，`ClientSession` 在内层。关掉时先关 session，再关 stdio。

## 对照

| | `async with` | `AsyncExitStack` |
| --- | --- | --- |
| 个数 | 写代码时定死 | 循环、配置、运行时再决定 |
| 代码形状 | 一层缩进包一层 | 多次 `enter_async_context`，铺平 |
| 活多久 | 缩进结束就关 | `aclose()`，或离开包住它的 `async with` |
| 能不能跨函数 | 资源出不了这个块 | 栈可以放在 `self` 上，别的方法接着用 |
| 关闭顺序 | 先内后外 | 后登记的先关 |
| 块里抛错 | 已进入的仍会 `__aexit__` | 已登记的仍会关，前提是走到了 `aclose()` |

第二行进入失败时，第一行已经登记的仍会关：

```python
class Boom:
    async def __aenter__(self) -> None:
        print("第二个进入失败")
        raise RuntimeError("连不上")

    async def __aexit__(self, exc_type, exc, tb) -> None:
        print("第二个不会关")

async def main() -> None:
    async with AsyncExitStack() as stack:
        await stack.enter_async_context(Conn("已经开了"))
        await stack.enter_async_context(Boom())

# 开 已经开了
# 第二个进入失败
# 关 已经开了
# 然后 RuntimeError 继续往外抛
```

`__aenter__` 自己抛了的那个，还没登记，不会再调它的 `__aexit__`。这和 `async with` 相同：进都没进成，就没有退出。

手动建栈时，`try/finally` 负责保证 `aclose()` 能跑到。少了 `finally`，中途异常会把已经打开的连接留在那里。

## 跨方法持有

`async with` 的资源活不过这块缩进。Agent 在 `init_mcp` 里连上，在 `chat_loop` 里反复调用，在 `cleanup` 里才关，缩进盖不住这三段。

`6_7_ReAct-Agent-with-mcp.py` 把栈放在实例上：

```python
class ReActAgent:
    def __init__(self) -> None:
        self.exit_stack = AsyncExitStack()
        self.session = None

    async def init_mcp(self) -> None:
        transport = await self.exit_stack.enter_async_context(stdio_client(server_params))
        stdio, write = transport
        self.session = await self.exit_stack.enter_async_context(ClientSession(stdio, write))
        await self.session.initialize()

    async def cleanup(self) -> None:
        await self.exit_stack.aclose()
```

`main` 里 `try/finally` 调 `cleanup()`。对话循环抛错、用户输入 `quit`，两条路都会关连接。

`aclose()` 可以再调一次，第二次是空操作。

## 个数来自运行时

服务器列表来自配置时，写不出固定层数的 `async with`：

```python
async def open_all(configs: list[StdioServerParameters]) -> list[ClientSession]:
    sessions = []
    async with AsyncExitStack() as stack:
        for params in configs:
            stdio, write = await stack.enter_async_context(stdio_client(params))
            session = await stack.enter_async_context(ClientSession(stdio, write))
            await session.initialize()
            sessions.append(session)
        return sessions  # 返回前会先 aclose，调用方拿到的 session 已经退出
```

块里可以正常调用这些 session。`return` 发生在 `async with` 里面，返回值交出去之前栈已经关了。连接要交给调用方继续用，用下面的 `pop_all`。

## 把所有权交出去

`pop_all()` 把已登记的清理挪到一个新栈上，原栈变空。包住原栈的 `async with` 结束时无东西可关，资源跟新栈走：

```python
async def open_conns(names: list[str]) -> AsyncExitStack:
    async with AsyncExitStack() as stack:
        for name in names:
            await stack.enter_async_context(Conn(name))
        return stack.pop_all()

async def main() -> None:
    stack = await open_conns(["外", "内"])
    try:
        print("调用方继续用")
    finally:
        await stack.aclose()

# 开 外
# 开 内
# 调用方继续用
# 关 内
# 关 外
```

在 `async with stack` 里面写 `return stack`，离开这个 `with` 时会先 `aclose()`，调用方拿到的栈已经空了。要移交，就 `return stack.pop_all()`。

## 清理回调

有些收尾不是上下文管理器，是一个要 `await` 的函数。`push_async_callback` 把它按同样的后进先出放进栈。回调收不到异常对象，也压不住异常：

```python
async def main() -> None:
    async with AsyncExitStack() as stack:
        await stack.enter_async_context(Conn("连接"))

        async def audit() -> None:
            print("写审计")

        stack.push_async_callback(audit)
        print("业务")

# 业务
# 写审计
# 关 连接
```

回调比连接后登记，所以先执行。

同步清理用 `callback`。同步的 `with` 用 `enter_context`，可以和异步的混在同一个栈里：

```python
from contextlib import suppress

async def main() -> None:
    async with AsyncExitStack() as stack:
        await stack.enter_async_context(Conn("异步"))
        stack.enter_context(suppress(ValueError))  # 同步上下文，压住块里的 ValueError
        stack.callback(print, "同步收尾")
        raise ValueError("忽略")
```

关掉用 `await stack.aclose()`。`AsyncExitStack` 没有同步的 `close()`，只有 `ExitStack` 有。

## 什么时候用哪个

个数写得死、就在当前函数里用完：`async with`。缩进本身就是生命周期。

下面三种用 `AsyncExitStack`：

1. 个数要跑起来才知道，例如一组 MCP server。
2. 资源要活过当前函数，例如 Agent 的 `init` / `chat` / `cleanup`。
3. 在辅助函数里打开，再用 `pop_all()` 把关闭权交给调用方。
