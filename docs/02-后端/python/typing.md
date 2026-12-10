# Python typing

给变量、参数、返回值标类型。解释器运行时不拦截，检查靠 Cursor Pyright，运行时校验靠 Pydantic 这类库。

下面按 Python 3.12 写。容器用 `list[int]`，联合用 `int | str`。`List`、`Dict`、`Union`、`Optional` 是旧写法，效果相同。

## 基本类型

```python
name: str = "张三"
age: int = 18
score: float = 9.5
ok: bool = True
raw: bytes = b"hi"
nothing: None = None

def greet(user: str) -> str:
    return f"你好，{user}"
```

`-> None` 表示函数没有要返回的值。

## 容器

```python
nums: list[int] = [1, 2, 3]
user: dict[str, str | int] = {"name": "张三", "age": 18}
tags: set[str] = {"python"}
pair: tuple[str, int] = ("张三", 18)   # 定长，两项类型可以不同
scores: tuple[int, ...] = (90, 85)     # 不定长，每项都是 int
```

## 联合、可选、字面量

```python
from typing import Literal

def normalize(value: int | str) -> str:
    return str(value)

maybe: int | None = None               # 旧写法：Optional[int]

def load(mode: Literal["r", "w"]) -> None: # 字面量类型
    ...
```

`int | None` 表示值可以是 `int` 或 `None`。参数能不能省略，看有没有默认值。

## 函数与类对象

```python
from collections.abc import Callable

def apply(fn: Callable[[int, int], int], a: int, b: int) -> int:
    return fn(a, b)

class User:
    def __init__(self, name: str) -> None:
        self.name = name

def make(cls: type[User], name: str) -> User: 
    return cls(name)
```

`Callable[[参数类型...], 返回类型]`。

`type[User]` 是User类的类型，参数收到的是类对象，调用后得到实例。

`User` 是表示的User类，参数收到的是 User()的实例

## 参数标抽象类型

只遍历用 `Iterable`，要下标和长度用 `Sequence`，只读键值用 `Mapping`。这样 list 和 tuple 都能传进来。

```python
from collections.abc import Iterable, Mapping, Sequence

def total(nums: Sequence[int]) -> int:
    return sum(nums)

def collect(items: Iterable[str]) -> list[str]:
    return [item.upper() for item in items]

def names(data: Mapping[str, int]) -> list[str]:
    return list(data)
```

`Sequence[T]`是序列（`list`、`tuple`、`str`、`range`），能遍历，还能 `len()`、按下标取 `items[i]`

`Iterable[T]` 是可迭代对象（`list`、`tuple`、`set`、生成器、`str`），用 `for` 逐个取出 `T`

`Mapping[K, V]` 是映射类型（dict），用键取值 `data[key]`，遍历时得到的是键

## 固定结构

每个键名字和类型都固定时用 `TypedDict`，运行时仍是普通字典。带字段名的元组用 `NamedTuple`。

```python
from typing import NamedTuple, NotRequired, TypedDict

class UserDict(TypedDict): # 固定结构的字典
    name: str
    age: int
    email: NotRequired[str]    # 这个键可以不出现

user = UserDict(name="张三", age=18) # 得到的是字典，区别于普通类
user["name"]    # "张三"

class Point(NamedTuple): # 带字段名的元组
    x: float
    y: float
```

`TypedDict` 运行时是普通 `dict`，用 `user["name"]` 取值。检查器检查键是否存在、值的类型是否匹配。

没包 `NotRequired` 的键必须有。`email: NotRequired[str]` 表示这个键可以不出现；写了的话值必须是 `str`。

`NamedTuple` 运行时是 `tuple`，用 `point.x` 取值，也能 `point[0]`。创建后不能改字段。

## 泛型

同一次调用里，`T` 保持同一个类型。

```python
def first[T] (items: list[T]) -> T:
    return items[0]

class Box[T]:
    def __init__(self, value: T) -> None:
        self.value = value

    def get(self) -> T:
        return self.value

name = first(["张三", "李四"])    # 这次 T 是 str，返回 str
n = first([1, 2])                 # 这次 T 是 int，返回 int

box = Box("hi")                   # 创建实例，T 推断为 str
box_n: Box[int] = Box(42)         # 写明这个实例的 T 是 int
```

3.12 之前先用 `TypeVar` 声明 `T`。函数直接用它；类要继承 `Generic[T]`。`TypeVar("T")` 的字符串和变量名都是 `"T"`。调用方式和上面一样。

```python
from typing import Generic, TypeVar

T = TypeVar("T")

def first(items: list[T]) -> T:
    return items[0]

class Box(Generic[T]):
    def __init__(self, value: T) -> None:
        self.value = value

    def get(self) -> T:
        return self.value
```

## Annotated

类型仍是 `int`，方括号后面的内容是元数据。Pydantic 的 `Field` 就挂在这里。

```python
from typing import Annotated
from pydantic import Field

age: Annotated[int, Field(gt=0, description="年龄")]
```

`Annotated` 用来在类型后面再挂一段额外信息。类型检查器只看第一个参数，Python 自己不看后面的元数据，后面的内容留给 Pydantic 这类库在运行时读取

## 速查

| 写法                                        | 含义                          |
| ----------------------------------------- | --------------------------- |
| `str` `int` `float` `bool` `bytes` `None` | 基本类型                        |
| `list[int]` `dict[str, int]` `set[str]`   | 容器                          |
| `tuple[str, int]` / `tuple[int, ...]`     | 定长 / 不定长元组                  |
| `int | str`                               | 两者之一                        |
| `int | None`                              | 可以没有值                       |
| `Literal["r", "w"]`                       | 只能是这几个值                     |
| `Callable[[int], str]`                    | 函数                          |
| `type[User]`                              | 类对象                         |
| `Sequence` `Iterable` `Mapping`           | 抽象容器，从 `collections.abc` 导入 |
| `TypedDict` `NamedTuple`                  | 固定结构的字典、带字段名的元组             |
| `class Box[T]`                            | 泛型                          |
| `Annotated[int, Field(...)]`              | 类型加校验信息                     |
| `Any`                                     | 检查器不再追踪这个值                  |
