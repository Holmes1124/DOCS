# asyncio

一个线程。同步代码先跑完，停在等待上时，事件循环去跑别的任务。这一点和浏览器一样。

`asyncio.sleep(1)` 等于 `setTimeout(fn, 1000)`，单位是秒。

和 JS 有三处不一样，下面各有一段例子：

1. 浏览器的循环一直开着。Python 要用 `asyncio.run` 自己开。
2. JS 调用 async 函数会立刻跑到第一个 `await`。Python 调用 `async def` 得到协程对象，函数体还没跑。
3. JS 的 `await` 总会让出一次微任务，哪怕 Promise 已经完成。Python 在结果已经就绪时，`await` 就在当前这段代码里继续。

后面每个用法先放 JS，再放 Python。多次用到这个函数：

```python
import asyncio

async def fetch(name: str, seconds: float) -> str:
    await asyncio.sleep(seconds)
    return name
```

## asyncio.run

浏览器打开页面，循环已经在跑，异步函数直接写。

```js
async function main() {
  console.log("a")
  await new Promise((r) => setTimeout(r, 0))
  console.log("b")
}
main()
// a
// b
```

Python 脚本里没有现成的循环。`asyncio.run` 创建循环，把 `main` 跑完，再关掉。

```python
async def main() -> None:
    print("a")
    await asyncio.sleep(0)
    print("b")

asyncio.run(main())
# a
# b
```

已经在协程里面就直接 `await`。循环跑着的时候再调一次 `asyncio.run`，会抛 `RuntimeError`。

## async def 和 await

`async def` 对应 `async function`。`await` 对应 `await`。等到结果再往下走。

```js
async function fetchName() {
  return "天气"
}

async function main() {
  const name = await fetchName()
  console.log(name)
}
// 天气
```

```python
async def fetch_name() -> str:
    return "天气"

async def main() -> None:
    name = await fetch_name()
    print(name)

asyncio.run(main())
# 天气
```

`-> str` 是 `await` 之后的类型，相当于 TS 里 `Promise<string>` 的那个 `string`。调用 `fetch_name()` 本身还不是 `str`。

## 调用了，但没有 await

JS 里只要调用，函数就会跑到第一个 `await`。不写 `await`，活已经开始了。

```js
async function run() {
  console.log(1)
  await Promise.resolve()
  console.log(2)
}

console.log("a")
const p = run()
console.log("b")
await p
// a
// 1
// b
// 2
```

Python 里 `run()` 只创建协程对象，`1` 不会打印。没人 `await`，也没交给 `create_task`，运行时警告 `coroutine was never awaited`。

```python
async def run() -> None:
    print(1)
    await asyncio.sleep(0)
    print(2)

async def main() -> None:
    run() # 没有await

asyncio.run(main())
# （没有 1，没有 2）
```

## asyncio.sleep

JS 把定时器包成 Promise 再 `await`。Python 的定时器本身就是可等待对象。

```js
async function main() {
  console.log("开始")
  await new Promise((r) => setTimeout(r, 1000))
  console.log("1 秒后")
}
```

```python
async def main() -> None:
    print("开始")
    await asyncio.sleep(1)
    print("1 秒后")

asyncio.run(main())
```

`asyncio.sleep(0)` 等于「下一轮再回来」，接近 `await new Promise((r) => setTimeout(r, 0))`。

## 连续写两个 await

和 JS 一样，前一个结束，后一个才开始。两段等待的时间相加。

```js
async function main() {
  console.log(await fetch("天气", 1000))
  console.log(await fetch("路线", 1000))
}
// 约 2 秒
// 天气
// 路线
```

```python
async def main() -> None:
    print(await fetch("天气", 1))
    print(await fetch("路线", 1))

asyncio.run(main())
# 约 2 秒
# 天气
# 路线
```

## asyncio.create_task

想让两件事重叠，就把它排进循环，当前函数先去干别的。JS 里是「调用 async 函数，先不 await」。

JS 在调用的这一行就跑到第一个 `await`，所以 `1` 在 `b` 前面：

```js
console.log("a")
const p = run()
console.log("b")
await p
// a
// 1
// b
// 2
```

Python 的 `create_task` 先把任务排上，当前这段同步代码跑完、真正让出循环之后，任务才开始。所以 `b` 在 `1` 前面：

```python
async def run() -> None:
    print(1)
    await asyncio.sleep(0)
    print(2)

async def main() -> None:
    print("a")
    task = asyncio.create_task(run())
    print("b")
    await task

asyncio.run(main())
# a
# b
# 1
# 2
```

`task` 这个变量要留着。循环对任务只持有弱引用，唯一的引用丢了，任务可能跑到一半被回收。

`await task` 取出它的结果，和 `await` 一个 Promise 一样。

## asyncio.gather

对应 `Promise.all`。一起等，结果顺序和参数顺序一致。总时间接近最慢的那个。

```js
const [weather, route] = await Promise.all([
  fetch("天气", 1000),
  fetch("路线", 1000),
])
console.log(weather, route)
// 约 1 秒
// 天气 路线
```

```python
async def main() -> None:
    weather, route = await asyncio.gather(
        fetch("天气", 1),
        fetch("路线", 1),
    )
    print(weather, route)

asyncio.run(main())
# 约 1 秒
# 天气 路线
```

其中一个失败时，异常抛给 `await gather` 的地方。其余任务继续跑，和 `Promise.all` 一样，失败不会把兄弟请求停掉。

```python
async def boom() -> str:
    print("路线失败")
    raise RuntimeError("失败")

async def main() -> None:
    try:
        await asyncio.gather(fetch("天气", 0.1), boom())
    except RuntimeError:
        print("gather 抛出")
    await asyncio.sleep(0.1)

asyncio.run(main())
# 路线失败
# gather 抛出
# （天气那个任务此后仍会跑完）
```

## gather(..., return_exceptions=True)

对应 `Promise.allSettled`。失败的位置放异常对象，`gather` 本身不抛。

```js
const results = await Promise.allSettled([
  fetch("天气", 1000),
  Promise.reject(new Error("失败")),
])
console.log(results[0].value)
console.log(results[1].reason)
```

```python
async def main() -> None:
    weather, failed = await asyncio.gather(
        fetch("天气", 1),
        boom(),
        return_exceptions=True,
    )
    print(weather)
    print(failed)

asyncio.run(main())
# 天气
# RuntimeError: 失败
```

## asyncio.as_completed

谁先做完就先处理。JS 标准库没有同名函数，常见写法是自己循环 `Promise.race`。

```python
async def main() -> None:
    jobs = [fetch("天气", 1), fetch("路线", 0.2)]
    for done in asyncio.as_completed(jobs):
        print(await done)

asyncio.run(main())
# 路线
# 天气
```

## asyncio.wait

对应 `Promise.race`：拿到最先完成的，其它的还在跑。`wait` 要的是 Task，协程先 `create_task`。

```js
const winner = await Promise.race([
  fetch("天气", 1000),
  fetch("路线", 200),
])
console.log(winner)
// 路线
// 天气那个请求还在飞，race 不会取消它
```

```python
async def main() -> None:
    weather = asyncio.create_task(fetch("天气", 1))
    route = asyncio.create_task(fetch("路线", 0.2))
    done, pending = await asyncio.wait(
        {weather, route},
        return_when=asyncio.FIRST_COMPLETED,
    )
    for task in done:
        print(task.result())
    for task in pending:
        task.cancel()

asyncio.run(main())
# 路线
```

`pending` 里的任务要停，就自己 `cancel()`。`Promise.race` 也不会替你取消剩下的请求。

## asyncio.TaskGroup

JS 标准库没有这个。一组任务绑在同一段代码里：离开 `async with` 时全都结束了。成功时在块外面用 `.result()` 取值。

```python
async def main() -> None:
    async with asyncio.TaskGroup() as tg:
        weather = tg.create_task(fetch("天气", 1))
        route = tg.create_task(fetch("路线", 1))
    print(weather.result(), route.result())

asyncio.run(main())
# 约 1 秒
# 天气 路线
```

有一个失败，同组还在跑的任务会被取消，然后抛出 `ExceptionGroup`。

```python
async def main() -> None:
    try:
        async with asyncio.TaskGroup() as tg:
            tg.create_task(fetch("天气", 1))
            tg.create_task(boom())
    except ExceptionGroup as eg:
        print(eg.exceptions[0])

asyncio.run(main())
# 失败
```

`.result()` 放在 `async with` 外面。块还没结束时任务可能还在跑，那时调用会抛 `InvalidStateError`。

## asyncio.timeout

对应 `AbortSignal.timeout`。到时取消里面正在 `await` 的任务，退出 `async with` 的地方抛 `TimeoutError`。

```js
const signal = AbortSignal.timeout(500)
await fetch("/weather", { signal })
// 超时后请求被 abort
```

```python
async def main() -> None:
    try:
        async with asyncio.timeout(0.5):
            await fetch("天气", 2)
    except TimeoutError:
        print("超时")

asyncio.run(main())
# 超时
```

Python 的超时作用在这块代码的 `await` 上。JS 的 `fetch` 需要自己带上 `signal`，一个普通的 `await delay()` 如果没读 signal，abort 进不去。

## asyncio.wait_for

只包一个等待，效果和 `asyncio.timeout` 一样。

```python
async def main() -> None:
    try:
        await asyncio.wait_for(fetch("天气", 2), timeout=0.5)
    except TimeoutError:
        print("超时")

asyncio.run(main())
# 超时
```

## Task.cancel

JS 用 `AbortController`。对方要配合，比如 `fetch(url, { signal })`，abort 才变成拒绝。`AbortError` 是普通异常，`catch (e)` 接得住。

```js
const controller = new AbortController()
const p = fetch("/weather", { signal: controller.signal })
controller.abort()
```

Python 对任务调用 `cancel()`。这个任务下次执行到 `await` 时，循环往里面注入 `CancelledError`。`sleep`、网络请求都会在这个点停下来。

先让任务跑到 `await`，再取消，函数里面的清理才会执行：

```python
async def work() -> None:
    try:
        await asyncio.sleep(10)
        print("跑完了")
    except asyncio.CancelledError:
        print("清理")
        raise

async def main() -> None:
    task = asyncio.create_task(work())
    await asyncio.sleep(0)
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        print("已取消")

asyncio.run(main())
# 清理
# 已取消
```

`raise` 把取消继续抛出去，任务才会以取消结束。`CancelledError` 继承 `BaseException`，`except Exception` 接不住：

```python
async def main() -> None:
    task = asyncio.create_task(work())
    await asyncio.sleep(0)
    task.cancel()
    try:
        await task
    except Exception:
        print("这里不会打印")

asyncio.run(main())
```

## asyncio.to_thread

协程里直接调用 `time.sleep`、同步 HTTP、`input()`，线程会停住，别的任务一起等。效果和主线程上的同步 XHR 一样。

这种同步函数用 `to_thread` 丢到线程池。当前协程在这里等，循环继续。浏览器里同类的事是放进 Worker；Worker 用 `postMessage` 传数据，`to_thread` 是普通函数调用，内存和这边共享。

```python
import time

def slow_add(a: int, b: int) -> int:
    time.sleep(0.2)
    return a + b

async def main() -> None:
    result = await asyncio.to_thread(slow_add, 1, 2)
    print(result)

asyncio.run(main())
# 3
```

参数是「函数，然后是这个函数自己的参数」。`slow_add(1, 2)` 写成 `asyncio.to_thread(slow_add, 1, 2)`。线程里不能写 `await`。

## async with

把「先做一件异步的事，用完一定再做清理」收成一块。前面的 `asyncio.timeout`、`TaskGroup`、`Lock`、`Semaphore` 都是这个语法。

展开写就是 `try/finally`，清理那一步也要 `await`：

```python
conn = Conn()
name = await conn.__aenter__()
try:
    print("用", name)
finally:
    await conn.__aexit__(None, None, None)
```

`async with` 把这段包起来。进入时 `await __aenter__()`，离开时 `await __aexit__(异常类型, 异常对象, traceback)`。块正常结束，这三个参数是 `None`。

1. `await __aenter__()` ；`as` 后面的变量是 `__aenter__` 的返回值。返回 `self` 时，`as` 才是这个对象本身
2. 执行 `with` 里面的代码
3. `await __aexit__(...)` ；`__aexit__`  里会处理接收 `with` 里的抛错，return True就不再继续往外抛错

### 块里出错，退出照样走

```python
class Conn:
    async def __aenter__(self) -> str:
        print("开")
        return "连接"

    async def __aexit__(self, exc_type, exc, tb) -> None:
        name = exc_type.__name__ if exc_type else None
        print("关", name)
        return True

async def main() -> None:
    try:
        async with Conn() as name:
            print('with内部')
            raise RuntimeError("查询失败")
    except RuntimeError as exc:
        print("外面接到", exc)

asyncio.run(main())
# 开
# with内部
# 关 RuntimeError
# 外面接到 查询失败（不会打印， __aexit__内部reture True了）
```



```python
class Conn:
    def __init__(self, name: str) -> None:
        self.name = name

    async def __aenter__(self) -> str:
        print("开", self.name)
        return self.name

    async def __aexit__(self, exc_type, exc, tb) -> None:
        print("关", self.name)

async def main() -> None:
    async with Conn("外") as outer, Conn("内") as inner:
        print("用", outer, inner)

asyncio.run(main())
# 开 外
# 开 内
# 用 外 内
# 关 内
# 关 外
```

写成两层 `async with`，顺序相同。

## yield 和 async for

`async def` 里写了 `yield`，函数就变成异步生成器，对应 JS 的 `async function*`。用 `async for` 取，对应 `for await...of`。

```js
async function* lines() {
  console.log("准备你")
  yield "你"
  console.log("准备好")
  await new Promise((r) => setTimeout(r, 0))
  yield "好"
}

for await (const text of lines()) {
  console.log("拿到", text)
}
// 准备你
// 拿到 你
// 准备好
// 拿到 好
```

```python
async def lines():
    print("准备你")
    yield "你"
    print("准备好")
    await asyncio.sleep(0)
    yield "好"

async def main() -> None:
    async for text in lines():
        print("拿到", text)

asyncio.run(main())
# 准备你
# 拿到 你
# 准备好
# 拿到 好
```

`yield "你"` 把值交给 `async for`，生成器停在这一行，等消费者来取下一项。`await asyncio.sleep` 才把等待交给事件循环，这段时间别的任务可以跑。

`await lines()` 会抛 `TypeError`。异步生成器不是协程，不能这样等。

## asyncio.Lock

单线程，和 JS 一样，没有两段代码同时改一行。交错发生在 `await`：一个任务停住时，另一个任务可以改同一份数据。

两个任务都「读出 n，让出，再写回 n + 1」时，会各读到 `0`，最后变成 `1`：

```python
count = {"n": 0}

async def add() -> None:
    n = count["n"]
    await asyncio.sleep(0)
    count["n"] = n + 1

async def main() -> None:
    await asyncio.gather(add(), add())
    print(count["n"])

asyncio.run(main())
# 1
```

`asyncio.Lock` 就是 JS 里手写的 promise 队列互斥。持锁期间另一个协程进不了这块：

```python
count = {"n": 0}
lock = asyncio.Lock()

async def add() -> None:
    async with lock:
        n = count["n"]
        await asyncio.sleep(0)
        count["n"] = n + 1

async def main() -> None:
    await asyncio.gather(add(), add())
    print(count["n"])

asyncio.run(main())
# 2
```

这把锁协调协程。线程之间用 `threading.Lock`。

## asyncio.Semaphore

同时放行的数量。前端里常用 `p-limit` 做同一件事。下面最多 2 个任务待在 `async with` 里面：

```python
limit = asyncio.Semaphore(2)

async def work(name: str) -> None:
    async with limit:
        print("开始", name)
        await asyncio.sleep(0.05)
        print("结束", name)

async def main() -> None:
    await asyncio.gather(*(work(name) for name in ["甲", "乙", "丙"]))

asyncio.run(main())
# 开始 甲
# 开始 乙
# 结束 甲
# 结束 乙
# 开始 丙
# 结束 丙
```

丙要等甲或乙出来，名额才够。

## 结果已经有了，await 还让不让出

JS 的 `await` 总会把恢复排进微任务，哪怕 Promise 已经完成。微任务排在 `setTimeout(0)` 前面。

```js
async function main() {
  console.log("a")
  queueMicrotask(() => console.log("micro"))
  setTimeout(() => console.log("timeout"), 0)
  console.log(await Promise.resolve(1))
  console.log("b")
}
// a
// micro
// 1
// b
// timeout
```

Python 没有微任务队列。Future 已经有结果时，`await` 不挂起，下一行跟着执行。`call_soon` 要等真正让出循环才跑，`asyncio.sleep(0)` 就是那个让出点。

```python
async def main() -> None:
    loop = asyncio.get_running_loop()
    print("a")
    loop.call_soon(lambda: print("soon"))
    fut = loop.create_future()
    fut.set_result(1)
    print(await fut)
    print("b")
    await asyncio.sleep(0)
    print("c")

asyncio.run(main())
# a
# 1
# b
# soon
# c
```

看 `1` 的位置：JS 在打印 `1` 之前，会先把已经排好的微任务跑掉。Python 把 `1` 和 `b` 放在同一次同步代码里，`soon` 要等到 `sleep(0)` 之后。

## 速查

| JS | Python | 例子在 |
| --- | --- | --- |
| 循环一直开着 | `asyncio.run(main())` | 启动循环 |
| `async function` / `await` | `async def` / `await` | 定义和等待 |
| 调用即跑到第一个 await | `fn()` 只得到协程对象 | 调用了但没有 await |
| `await new Promise(r => setTimeout(r, ms))` | `await asyncio.sleep(秒)` | 定时器 |
| 连续 `await` | 连续 `await` | 时间相加 |
| 调用后先不 await | `asyncio.create_task` | `b` 在 `1` 前面 |
| `Promise.all` | `asyncio.gather` | 一起等 |
| `Promise.allSettled` | `gather(..., return_exceptions=True)` | 失败放进结果 |
| 自己循环 `Promise.race` | `asyncio.as_completed` | 谁先完成谁先处理 |
| `Promise.race` | `asyncio.wait(..., FIRST_COMPLETED)` | 只要最快的一个 |
| 自己用 AbortController 取消同组 | `asyncio.TaskGroup` | 一个失败取消其余 |
| `AbortSignal.timeout` | `asyncio.timeout` / `asyncio.wait_for` | 超时 |
| `controller.abort()` | `task.cancel()` | 下一次 `await` 收到 `CancelledError` |
| Worker | `asyncio.to_thread(fn, *args)` | 同步函数丢到线程 |
| `try/finally`、`await using` | `async with` | 进入和退出都要等 |
| `async function*`、`for await` | `yield`、`async for` | 把值交给消费者 |
| promise 队列互斥 | `asyncio.Lock` | 两次加一得到 2 |
| `p-limit` | `asyncio.Semaphore(n)` | 同时最多 n 个 |
| `await Promise.resolve()` | 已完成的 Future 上 `await` | `1` 和 `b` 连在一起 |
