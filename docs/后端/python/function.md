# 函数

函数把一段计算收成名字。定义时写出形参，调用时传入实参。同一次定义可以按位置传、按名字传、省略带默认值的、一次传一串。

下面按 Python 3.12 写。例子里的 `-> int` 只是标注，运行时不检查。类型写法见 [typing.md](typing.md)。

## 定义和返回

```python
def add(a: int, b: int) -> int:
    return a + b

print(add(1, 2))          # 3
```

`def` 执行时生成函数对象，函数体先不跑。调用时才从第一行往下走，遇到 `return` 停下来，把后面的值交回去。

没有 `return`，或者只写 `return`，交回去的都是 `None`。

```python
def touch() -> None:
    print("touched")

print(touch())
# touched
# None
```

`return` 后面跟多个值，实际交回一个元组。左边用同样个数的名字接住。

```python
def split_name(text: str) -> tuple[str, str]:
    left, right = text.split("-", 1)
    return left, right

name, city = split_name("张三-杭州")
print(name, city)         # 张三 杭州
```

## 位置参数

实参按从左到右对上形参。个数少了、多了都会在调用时抛 `TypeError`。

```python
def introduce(name: str, city: str) -> str:
    return f"{name}在{city}"

print(introduce("张三", "杭州"))
# 张三在杭州
```

```text
introduce("张三")
# TypeError: introduce() missing 1 required positional argument: 'city'

introduce("张三", "杭州", "西湖")
# TypeError: introduce() takes 2 positional arguments but 3 were given
```

## 关键字参数

`名字=值` 按形参名对上，顺序可以换。位置实参写在前面，关键字实参写在后面。同一个形参不能占两次。

```python
print(introduce(city="杭州", name="张三"))   # 张三在杭州
print(introduce("张三", city="杭州"))        # 张三在杭州
```

```text
introduce(name="张三", "杭州")
# SyntaxError: positional argument follows keyword argument

introduce("张三", name="李四")
# TypeError: introduce() got multiple values for argument 'name'

introduce("张三", "杭州", extra=1)
# TypeError: introduce() got an unexpected keyword argument 'extra'
```

## 默认值

形参写上 `=值`，调用时可以不传。省略的用默认值，传了的覆盖它。

在同一段位置形参里，带默认值的排在后面。`def greet(title: str = "同学", name: str)` 是语法错误：`parameter without a default follows parameter with a default`。

```python
def greet(name: str, title: str = "同学") -> str:
    return f"{title}{name}"

print(greet("张三"))                 # 同学张三
print(greet("张三", "老师"))          # 老师张三
print(greet("张三", title="老师"))    # 老师张三
```

## 默认值在定义时算好

默认值在 `def` 执行时算一次，之后每次调用共用这一份。列表、字典这种可变对象放进默认值，上一次 `append` 的结果会留到下一次。

```python
def append_item(item: int, bucket: list[int] = []) -> list[int]:
    bucket.append(item)
    return bucket

print(append_item(1))     # [1]
print(append_item(2))     # [1, 2]
```

要每次一份新列表，默认值用 `None`，进函数再创建。

```python
def append_item(item: int, bucket: list[int] | None = None) -> list[int]:
    if bucket is None:
        bucket = []
    bucket.append(item)
    return bucket

print(append_item(1))     # [1]
print(append_item(2))     # [2]
```

数字、字符串、元组当默认值，每次读到的都是定义时那一份，内容改不了。

## 只允许位置

`/` 左边的形参只能按位置传。名字不进调用方的关键字。这种参数适合 `len`、`divmod` 这类实现里名字不重要、以后还可能改名的函数。

```python
def divmod_pair(a: int, b: int, /) -> tuple[int, int]:
    return a // b, a % b

print(divmod_pair(7, 3))  # (2, 1)
```

```text
divmod_pair(a=7, b=3)
# TypeError: divmod_pair() got some positional-only arguments passed as keyword arguments: 'a, b'
```

`/` 右边仍是普通形参，位置和关键字都能用。

```python
def scale(value: float, /, factor: float = 2) -> float:
    return value * factor

print(scale(3))                  # 6
print(scale(3, factor=1.5))      # 4.5
```

`value` 仍然只能按位置。`scale(value=3)` 抛 `TypeError`，信息是 `got some positional-only arguments passed as keyword arguments: 'value'`。

## 只允许关键字

`*` 右边的形参只能按名字传。调用处能看见每个值是什么意思，布尔和数值不会因为多写一个位置实参对错位。

```python
def fetch(url: str, *, timeout: float = 3.0, tls: bool = True) -> str:
    return f"{url} timeout={timeout} tls={tls}"

print(fetch("https://example.com", timeout=1.0, tls=False))
# https://example.com timeout=1.0 tls=False
```

```text
fetch("https://example.com", 1.0)
# TypeError: fetch() takes 1 positional argument but 2 were given
```

`*` 单独出现，不收集多余的位置实参，只负责把后面的形参改成只允许关键字。`timeout` 带了默认值，`tls` 也带了，两个都可以省略。

只允许关键字的形参可以不写默认值，这时调用必须带上这个名字。它也可以排在带默认值的关键字形参后面。

```python
def connect(host: str, *, port: int, tls: bool = True) -> str:
    return f"{host}:{port} tls={tls}"

print(connect("localhost", port=5432))
# localhost:5432 tls=True
```

```text
connect("localhost")
# TypeError: connect() missing 1 required keyword-only argument: 'port'
```

## 不定个数的位置参数

`*args` 把多出来的位置实参收成一个元组。一个不传时是空元组。

```python
def total(*nums: int) -> int:
    return sum(nums)

print(total())            # 0
print(total(1, 2, 3))     # 6
```

前面还可以有固定形参。固定的先对上，剩下的进 `args`。

```python
def join_with(sep: str, *parts: str) -> str:
    return sep.join(parts)

print(join_with("-", "张三", "杭州"))   # 张三-杭州
print(repr(join_with("-")))             # ''
```

## 不定个数的关键字参数

`**kwargs` 把对不上固定形参的关键字收成一个字典，键是字符串。

```python
def profile(name: str, **extra: str) -> dict[str, str]:
    data = {"name": name}
    data.update(extra)
    return data

print(profile("张三", city="杭州", title="同学"))
# {'name': '张三', 'city': '杭州', 'title': '同学'}
```

`*` 和 `**` 后面的名字只是约定，写成 `*nums`、`**extra` 一样。函数里用这个名字取出那一组值。

## 形参排在一起

完整顺序是：只允许位置、`/`、普通形参、`*args` 或单独的 `*`、只允许关键字、`**kwargs`。用到哪一段就写哪一段。

```python
def build(
    kind: str,
    /,
    name: str,
    *tags: str,
    city: str,
    active: bool = True,
    **extra: str,
) -> dict[str, object]:
    return {
        "kind": kind,
        "name": name,
        "tags": tags,
        "city": city,
        "active": active,
        "extra": extra,
    }

print(build("user", "张三", "vip", "new", city="杭州", level="1"))
# {'kind': 'user', 'name': '张三', 'tags': ('vip', 'new'),
#  'city': '杭州', 'active': True, 'extra': {'level': '1'}}
```

这次调用里：

| 实参 | 落到 |
| --- | --- |
| `"user"` | `kind`，只能按位置 |
| `"张三"` | `name`，位置或关键字都行 |
| `"vip"`, `"new"` | `tags`，元组 |
| `city="杭州"` | `city`，必须写出名字 |
| 省略 | `active` 用 `True` |
| `level="1"` | `extra`，字典 |

`kind="user"` 这种写法里，`kind` 被 `**extra` 收进字典，位置上的 `kind` 仍然空着：

```text
build(kind="user", name="张三", city="杭州")
# TypeError: build() missing 1 required positional argument: 'kind'
```

签名里去掉 `**extra` 之后，同一个调用报 `got some positional-only arguments passed as keyword arguments: 'kind'`。

## 调用时拆开

调用处的 `*` 把序列拆成位置实参，`**` 把字典拆成关键字实参。字典的键要对上形参名，或者被 `**kwargs` 接住。

```python
nums = [1, 2]
print(add(*nums))                       # 3

options = {"city": "杭州"}
print(introduce("张三", **options))     # 张三在杭州

print(total(*[1, 2], 3))                # 6
```

拆开之后仍要遵守位置在前、关键字在后。`introduce(**{"name": "张三"}, "杭州")` 同样是 `SyntaxError`。

定义里的 `*args` 和调用里的 `*` 是两件事。定义是收集，调用是拆开。两边可以接在一起：

```python
def relay(*args: int, **kwargs: int) -> tuple[tuple[int, ...], dict[str, int]]:
    return args, kwargs

print(relay(*[1, 2], **{"step": 3}))
# ((1, 2), {'step': 3})
```

## 传进去的是这个对象

形参是函数内部的名字，绑定调用时传进来的对象。函数里改这个对象的内容，外面那个名字看到的是同一份。

```python
def bump(box: list[int]) -> None:
    box.append(1)

xs = [0]
bump(xs)
print(xs)             # [0, 1]
```

给形参重新赋值，绑的是另一个对象，外面的名字不变。

```python
def shift(n: int) -> None:
    n = n + 1

x = 1
shift(x)
print(x)              # 1
```

要交回新值，用 `return`。调用方自己决定要不要接住。

```python
def shifted(n: int) -> int:
    return n + 1

x = shifted(x)
print(x)              # 2
```

## 函数当实参

函数是对象，可以放进变量，也可以传进另一个函数。

```python
from collections.abc import Callable

def apply(fn: Callable[[int], int], value: int) -> int:
    return fn(value)

def square(n: int) -> int:
    return n * n

print(apply(square, 4))     # 16
print(apply(shifted, 4))    # 5
```

`Callable[[int], int]` 表示：收一个 `int`，交回一个 `int`。更多写法在 [typing.md](typing.md) 的「函数与类对象」。

一行就能写完的函数用 `lambda`。它是表达式，只能写一条，结果就是返回值。

```python
print(apply(lambda n: n + 10, 4))   # 14
```

## 先固定一部分参数

`functools.partial` 先填上若干实参，得到一个新的可调用对象。剩下的在真正调用时再传。

```python
from functools import partial

def power(base: int, exp: int) -> int:
    return base ** exp

square = partial(power, exp=2)
print(square(5))              # 25
print(square.keywords)        # {'exp': 2}
```

`partial` 填进去的也是普通实参，位置和关键字的规则不变。`square(5)` 等于 `power(5, exp=2)`。
