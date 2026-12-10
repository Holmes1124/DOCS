# 类

类把数据和方法放在一起。调用类得到实例。继承用来沿用一套行为，再改掉其中几处。`abc` 在运行时拦住还没写完的子类。`Protocol` 不看继承关系，检查器只看有没有这些方法。

下面按 Python 3.12 写。标注运行时不检查，写法见 [typing.md](typing.md)。

## 定义和实例

```python
class User:
    def __init__(self, name: str) -> None:
        self.name = name

    def greet(self) -> str:
        return f"你好，{self.name}"

user = User("张三")
print(user.greet())                 # 你好，张三
print(type(user).__name__)          # User
print(isinstance(user, User))       # True
```

`User("张三")` 会去调 `User.__init__`。`self` 就是这份新实例。`greet` 写在类上，`user.greet()` 调用时把 `user` 填进 `self`。

`User` 是类，`user` 是实例。参数要类本身时标 `type[User]`，要实例时标 `User`。

## 实例属性和类属性

写在 `self` 上的是实例属性，每个实例一份。写在类体里的是类属性，实例自己没有同名属性时，读到的是类上那一份。

```python
class Counter:
    total = 0

    def __init__(self, name: str) -> None:
        self.name = name
        Counter.total += 1

a = Counter("a")
b = Counter("b")
print(a.name, b.name)                    # a b
print(a.total, b.total, Counter.total)   # 2 2 2

a.total = 9
print(a.total, b.total, Counter.total)   # 9 2 2
```

`a.total = 9` 在 `a` 上新建了 `total`，把类属性挡住。`b.total` 和 `Counter.total` 仍是 2。

## 实例方法、类方法、静态方法

```python
from typing import Self

class Ticket:
    prefix = "T"

    def __init__(self, n: int) -> None:
        self.n = n

    def code(self) -> str:
        return f"{self.prefix}-{self.n}"

    @classmethod
    def start(cls) -> Self:
        return cls(1)

    @staticmethod
    def valid(n: int) -> bool:
        return n > 0

print(Ticket.start().code())    # T-1
print(Ticket.valid(0))          # False
```

实例方法的第一个参数是这份实例。`classmethod` 的第一个参数是类，用类或实例都能调用。`staticmethod` 不接收实例或类，就是放在类命名空间里的函数。

子类调用 `classmethod` 时，`cls` 是子类。`start` 里的 `cls(1)` 创建的是子类实例，`prefix` 也读子类上的。

```python
class Vip(Ticket):
    prefix = "V"

print(Vip.start().code())               # V-1
print(type(Vip.start()).__name__)       # Vip
```

## property

`@property` 把方法收成属性。读取时不用括号。同名的 `.setter` 接住赋值。

```python
class Account:
    def __init__(self, balance: int) -> None:
        self.balance = balance

    @property
    def balance(self) -> int:
        return self._balance

    @balance.setter
    def balance(self, value: int) -> None:
        if value < 0:
            raise ValueError(f"余额不能是 {value}")
        self._balance = value

print(Account(10).balance)      # 10
```

`__init__` 里的 `self.balance = balance` 走的是 setter。

```text
Account(-1)
# ValueError: 余额不能是 -1
```

只有 getter 时，赋值抛 `AttributeError`，信息是 `property 'n' of 'Acc' object has no setter`。

## 显示成字符串

`__repr__` 给调试看，目标是能看出这个值怎么来的。`__str__` 给打印看。`print` 和 f-string 用 `__str__`，没有 `__str__` 时用 `__repr__`。

```python
class Point:
    def __init__(self, x: int, y: int) -> None:
        self.x = x
        self.y = y

    def __repr__(self) -> str:
        return f"Point({self.x}, {self.y})"

    def __str__(self) -> str:
        return f"({self.x}, {self.y})"

p = Point(1, 2)
print(repr(p))          # Point(1, 2)
print(p)                # (1, 2)
```

`__eq__` 定义 `==`。对方不是本类时返回 `NotImplemented`，解释器会去试对方的比较。

```python
class Point:
    def __init__(self, x: int) -> None:
        self.x = x

    def __eq__(self, other: object) -> bool:
        if not isinstance(other, Point):
            return NotImplemented
        return self.x == other.x

print(Point(1) == Point(1))     # True
print(Point(1) == 1)            # False
```

## 单下划线和双下划线

```python
class Box:
    def __init__(self) -> None:
        self._label = "open"
        self.__code = 1

box = Box()
print(box._label)           # open
print(box._Box__code)       # 1
```

`_label` 是约定：给类内部用。解释器不拦外部读取。

`__code` 这种前面两个下划线、后面不是两个下划线的名字，会改写成 `_Box__code`。子类里再写 `__code`，改写后的名字不同，两份属性不会撞在一起。

## 继承

括号里写父类。子类带上父类的方法。`isinstance` 对父类也成立，`type(obj) is 父类` 只在类型正好是这个类时成立。

```python
class Person:
    def __init__(self, name: str) -> None:
        self.name = name

    def label(self) -> str:
        return self.name

class Student(Person):
    def __init__(self, name: str, grade: int) -> None:
        super().__init__(name)
        self.grade = grade

    def label(self) -> str:
        return f"{self.name}-{self.grade}"

s = Student("张三", 1)
print(s.label())                      # 张三-1
print(isinstance(s, Student))         # True
print(isinstance(s, Person))          # True
print(type(s) is Person)              # False
print(issubclass(Student, Person))    # True
```

子类自己写了 `__init__` 之后，父类的 `__init__` 要由子类调用。上面的 `super().__init__(name)` 就是在做这件事。漏掉的话，`self.name` 不会被赋上。

子类不写 `__init__`，创建时用父类的。

```python
class Alias(Person):
    pass

print(Alias("李四").label())          # 李四
```

```text
Alias()
# TypeError: Person.__init__() missing 1 required positional argument: 'name'
```

子类再往下继承时，已经实现过的方法继续有效。

```python
class Freshman(Student):
    pass

print(Freshman("张三", 1).label())    # 张三-1
```

## super

`super()` 从当前这份实例的 MRO 里，找到写在本类后面的下一个实现。单继承时，下一个就是括号里的父类。

```python
class Student(Person):
    def __init__(self, name: str, grade: int) -> None:
        super().__init__(name)
        self.grade = grade

    def label(self) -> str:
        return super().label() + f"-{self.grade}"

print(Student("张三", 1).label())     # 张三-1
```

这里的 `super().label()` 调到 `Person.label`。多继承时下一个不一定是括号里写的那一个，顺序见下一节。

## 多继承和 MRO

MRO 是这条继承链上的查找顺序，存在类的 `__mro__` 里。找方法时按这个元组从左到右，命中第一个就停。

```python
class A:
    def ping(self) -> list[str]:
        return ["A"]

class B(A):
    def ping(self) -> list[str]:
        return ["B", *super().ping()]

class C(A):
    def ping(self) -> list[str]:
        return ["C", *super().ping()]

class D(B, C):
    def ping(self) -> list[str]:
        return ["D", *super().ping()]

print(D().ping())
# ['D', 'B', 'C', 'A']

print([cls.__name__ for cls in D.__mro__])
# ['D', 'B', 'C', 'A', 'object']
```

`D` 的下一个是 `B`，`B` 的下一个是 `C`，然后才是 `A`。所以 `B.ping` 里的 `super()` 调到 `C.ping`。每个类都把 `super()` 继续传下去，钻石继承里 `A.ping` 只会走到一次。

两条路径对同一组基类要求相反的顺序时，类定义直接失败：

```python
class E(C, B):
    pass

class F(D, E):
    pass
```

```text
TypeError: Cannot create a consistent method resolution
order (MRO) for bases B, C
```

`D` 要 `B` 在 `C` 前面，`E` 要 `C` 在 `B` 前面，合不到一个序列里。

## abc

`abc.ABC` 是抽象基类。带 `@abstractmethod` 的方法，子类写出来之前，这个类不能创建实例。抽象类自己可以有普通方法，普通方法可以去调抽象方法。

```python
from abc import ABC, abstractmethod

class Animal(ABC):
    @abstractmethod
    def speak(self) -> str:
        ...

    def label(self) -> str:
        return self.speak().upper()

class Cat(Animal):
    def speak(self) -> str:
        return "miao"

print(Cat().label())                  # MIAO
print(Cat.__abstractmethods__)        # frozenset()
```

```text
Animal()
# TypeError: Can't instantiate abstract class Animal without an implementation for abstract method 'speak'

class Dog(Animal):
    pass

Dog()
# TypeError: Can't instantiate abstract class Dog without an implementation for abstract method 'speak'
```

`Dog.__abstractmethods__` 是 `frozenset({'speak'})`。`Cat` 写了 `speak` 之后这个集合是空的，`Cat()` 可以创建。`Kitten(Cat)` 不用再写 `speak`，沿用 `Cat` 的实现。

缺两个方法时，信息是 `without an implementation for abstract methods 'a', 'b'`。

抽象方法可以带实现。子类仍然必须覆盖它，覆盖之后可以用 `super()` 调原来的那一份。

```python
class Animal(ABC):
    @abstractmethod
    def speak(self) -> str:
        return "..."

class Bird(Animal):
    def speak(self) -> str:
        return super().speak() + "jiu"

print(Bird().speak())                 # ...jiu
```

`Animal` 继承 `ABC`，效果和 `class Animal(metaclass=ABCMeta)` 一样。标准库里的 `Iterable`、`Sequence`、`Mapping` 也是这种抽象基类，从 `collections.abc` 导入，用法见 [typing.md](typing.md)。

## 抽象属性和抽象类方法

`@property` 和 `@classmethod` 要叠在 `@abstractmethod` 上面，`abstractmethod` 贴着函数。子类用同样的形式覆盖。

```python
from typing import Self

class Maker(ABC):
    @classmethod
    @abstractmethod
    def create(cls) -> Self:
        ...

    @property
    @abstractmethod
    def name(self) -> str:
        ...

class App(Maker):
    def __init__(self, name: str) -> None:
        self._name = name

    @classmethod
    def create(cls) -> Self:
        return cls("app")

    @property
    def name(self) -> str:
        return self._name

print(App.create().name)              # app
```

`create` 或 `name` 少写一个，`App()` 仍然是抽象类，报错里会点出没实现的那个名字。

## register

`register` 把一个已经存在的类登记成抽象基类的虚拟子类。`isinstance` 和 `issubclass` 变为真。这个类的 `__mro__` 里没有抽象基类，抽象基类上的方法也不会加到它身上。

```python
class Drawable(ABC):
    @abstractmethod
    def draw(self) -> str:
        return "base"

class Circle:
    def draw(self) -> str:
        return "circle"

Drawable.register(Circle)

print(isinstance(Circle(), Drawable))     # True
print(issubclass(Circle, Drawable))       # True
print(Drawable in Circle.__mro__)         # False
print(Circle().draw())                    # circle
```

`Circle` 自己没写 `draw` 时，`isinstance(Circle(), Drawable)` 仍是 `True`，调用 `draw` 抛 `AttributeError: 'Circle' object has no attribute 'draw'`。

登记过的类用来接入一套已经写好的判断。方法要由这个类自己提供。

## Protocol

`Protocol` 描述一份结构：要有哪些方法、哪些属性。检查器看到结构对得上，就把这个对象当成该类型。类定义不用写进 `Protocol` 的子类列表。

```python
from typing import Protocol

class Speaker(Protocol):
    def speak(self) -> str:
        ...

class Pup:
    def speak(self) -> str:
        return "woof"

def announce(animal: Speaker) -> str:
    return animal.speak()

print(announce(Pup()))                # woof
```

`Pup` 没有继承 `Speaker`。`announce` 标的是 `Speaker`，Pyright 认 `Pup()`，因为上面有 `speak(self) -> str`。运行时 `announce` 就是普通调用，缺方法会在 `animal.speak` 这一行抛 `AttributeError`。

`Protocol` 类自己不能创建实例。

```text
Speaker()
# TypeError: Protocols cannot be instantiated
```

继承 `Protocol` 的类，运行时并不会因此变成抽象类。`...` 是空函数体，调用结果是 `None`。没覆盖的子类也能创建。

```python
class Empty(Speaker):
    pass

print(Empty().speak())                # None
```

要在运行时禁止这种半成品，用上一节的 `ABC`。

`Protocol` 还可以往下加方法。新协议的基类也得是 `Protocol`。

```python
class Greeter(Speaker, Protocol):
    def hello(self) -> str:
        ...

class Bot:
    def speak(self) -> str:
        return "hi"

    def hello(self) -> str:
        return "hello"

def run(bot: Greeter) -> str:
    return bot.hello() + bot.speak()

print(run(Bot()))                     # hellohi
```

```text
class Bad(Animal, Protocol):
    def speak(self) -> str:
        ...
# TypeError: Protocols can only inherit from other protocols, got <class '__main__.Animal'>
```

## runtime_checkable

普通 `Protocol` 不能做 `isinstance` 和 `issubclass`。加上 `@runtime_checkable` 之后可以。检查只看这个名字在不在，不看参数、返回值，也不看它是不是方法。

```python
from typing import Protocol, runtime_checkable

@runtime_checkable
class Speaker(Protocol):
    def speak(self) -> str:
        ...

class Pup:
    def speak(self) -> str:
        return "woof"

class Quiet:
    speak = "nope"

print(isinstance(Pup(), Speaker))     # True
print(issubclass(Pup, Speaker))       # True
print(isinstance(Quiet(), Speaker))   # True
print(isinstance(object(), Speaker))  # False
```

`Quiet.speak` 是字符串，`isinstance` 仍是 `True`。接着调用 `speak()` 会失败。这种检查适合确认属性有没有交过来，替代不了抽象类那一层拦截。

属性写成 `name: str` 时，`isinstance` 看这份实例上有没有 `name`。`__init__` 里赋上的也算。带这种非方法成员的协议不能 `issubclass`。

```python
@runtime_checkable
class Named(Protocol):
    name: str

class User:
    def __init__(self, name: str) -> None:
        self.name = name

print(isinstance(User("张三"), Named))    # True
```

```text
issubclass(User, Named)
# TypeError: Protocols with non-method members don't support issubclass()
```

没加 `@runtime_checkable` 时：

```text
isinstance(Pup(), Speaker)
# TypeError: Instance and class checks can only be used with @runtime_checkable protocols
```

## 选 abc 还是 Protocol

| | `ABC` | `Protocol` |
| --- | --- | --- |
| 关系 | 子类写在括号里，或用 `register` | 检查器看有没有这些方法 |
| 创建实例 | 抽象方法没覆盖就抛 `TypeError` | 协议本身不能创建；别的类缺方法也能创建 |
| `isinstance` | 继承和 `register` 都算 | 默认不行；`runtime_checkable` 只看名字在不在 |
| 适合 | 自己维护的类层次，要在运行时挡住半成品 | 调用方只承诺结构，类可以是别人写的 |

标准库容器走现成的 `collections.abc`。自己的业务类要保证子类写完全，用 `ABC`。函数只是需要「能 `speak`」的对象，用 `Protocol`。

## dataclass

`dataclass` 按标注生成 `__init__`、`__repr__` 和 `__eq__`。字段按类体里的顺序成为构造参数。

```python
from dataclasses import dataclass

@dataclass
class Item:
    name: str

@dataclass
class Book(Item):
    pages: int

print(Book("py", 200))
# Book(name='py', pages=200)
print(Book("py", 200) == Book("py", 200))     # True
```

子类字段接在父类字段后面。父类字段有默认值时，子类新增的字段也要有默认值，否则类定义抛 `TypeError: non-default argument 'pages' follows default argument`。

`frozen=True` 的实例不能改字段。

```python
@dataclass(frozen=True)
class Pair:
    x: int

pair = Pair(1)
```

```text
pair.x = 2
# FrozenInstanceError: cannot assign to field 'x'
```
