# DDD 领域模型架构

DDD（Domain-Driven Design，领域驱动设计）把业务规则放进领域模型，让代码里的名字和业务里的说法一致。架构按职责分成四层。领域层在最里面，只表达「这笔业务成立的条件」。外层负责收请求、排流程、读写数据库。

它和常见的 Controller、Service、DAO 三层是前后相接的两种分法。三层按技术职责切开，四层再把原来 Service 里的规则收成领域模型。

## 三层架构

三层按调用顺序分成 Controller、Service、DAO。Controller 接请求，Service 写这段业务要做什么，DAO 读写数据库。三层之间传递的 Model 多半是一张表的字段，状态修改发生在 Service 里。

| 层 | 常见类名 | 职责 |
| --- | --- | --- |
| Controller | `OrderController` | 接 HTTP，取路径和请求体，调用 Service，把结果收成响应 |
| Service | `OrderService` | 业务判断、计算、事务。按 id 取 Model，改字段，再交给 DAO |
| DAO | `OrderDao`、`OrderMapper` | SQL 或 ORM。按 id 查询、插入、更新 |

依赖从上到下：Controller 调用 Service，Service 调用 DAO。DAO 不依赖 Service。

```text
Controller  →  Service  →  DAO
                 ↓
               Model（字段对象，三层共用）
```

目录通常是：

```text
app/
  controller/
  service/
  dao/
  model/
```

同一次「提交订单」写在 Service 里。Model 只放字段。能不能提交、改成什么状态，都由 Service 判断后直接赋值。

```python
class Order:
    def __init__(self, order_id: str) -> None:
        self.id = order_id
        self.status = "draft"
        self.lines: list[dict] = []


class OrderDao:
    def get(self, order_id: str) -> Order: ...

    def update(self, order: Order) -> None: ...


class OrderService:
    def __init__(self, dao: OrderDao) -> None:
        self._dao = dao

    def submit(self, order_id: str) -> None:
        order = self._dao.get(order_id)
        if order.status != "draft":
            raise ValueError("只有草稿能提交")
        if not order.lines:
            raise ValueError("空订单不能提交")
        order.status = "submitted"
        self._dao.update(order)


class OrderController:
    def __init__(self, service: OrderService) -> None:
        self._service = service

    def submit(self, order_id: str) -> dict[str, str]:
        self._service.submit(order_id)
        return {"id": order_id, "status": "submitted"}
```

Controller 不写规则，DAO 不写规则。规则集中在 `OrderService.submit`。一个 Service 方法同时做三件事：判断状态、改 Model 的字段、调用 DAO 落库。

## 四层

一次下单从外向里走，结果再原路返回。

| 层 | 职责 | 知道什么 | 不知道什么 |
| --- | --- | --- | --- |
| 接口 | HTTP、CLI、消息入口。校验入参，把结果收成响应 | 应用服务的方法 | 表结构、业务规则 |
| 应用 | 一个用例的步骤：取出聚合、调用领域方法、保存、发事件 | 领域模型和仓储接口 | SQL、框架细节 |
| 领域 | 实体、值对象、聚合、领域服务、领域事件、仓储协议 | 业务语言和不变量 | HTTP、ORM、具体数据库 |
| 基础设施 | 仓储实现、消息、第三方客户端 | 表、驱动、外部 API | 规则该怎么定 |

依赖指向领域层。接口依赖应用，应用依赖领域。基础设施实现领域层声明的协议，由外层在启动时注入。领域层的 import 里不出现 FastAPI、SQLAlchemy、Redis。

```text
接口  →  应用  →  领域  ←  基础设施
                      （基础设施实现领域里的仓储协议）
```

目录可以按这个分：

```text
app/
  interfaces/          # 路由、请求体、响应体
  application/         # 用例，一个类对应一组相关操作
  domain/
    model/             # 实体、值对象、聚合
    service/           # 领域服务
    repository/        # 仓储协议
    event/             # 领域事件
  infrastructure/
    repository/        # 协议的数据库实现
```

## 三层和四层的对应

四层把三层的 Service 拆开。Controller 仍是入口，DAO 仍是数据库实现。原来 Service 方法体里的内容分成两处：规则进领域模型，步骤留在应用层。

| 三层 | 四层 | 同一段代码去哪 |
| --- | --- | --- |
| Controller | 接口层 | 路径、请求体、状态码、响应 JSON |
| Service 里的步骤 | 应用层 | 取出聚合、调用领域方法、保存、提交事务、发事件 |
| Service 里的规则 | 领域层 | 状态能不能变、空订单能不能提交、金额怎么加总 |
| Model（只有字段） | 领域模型 | 字段还在，判断和状态迁移写成模型的方法 |
| DAO | 基础设施的仓储实现 | SQL、ORM、行和对象的转换 |
| — | 领域层的仓储协议 | 应用层依赖的 `get` / `save`，启动时注入具体实现 |

三层的 `OrderService.submit` 里，两段 `if` 和 `order.status = "submitted"` 变成 `order.submit()`。`dao.get` 和 `dao.update` 留在应用服务里，由仓储完成读写。

DAO 在三层里被 Service 直接调用，类和 SQL 放在一起。四层里协议放在领域层，带 SQL 的类放在基础设施，应用层只看见协议。

## 统一语言和限界上下文

统一语言是同一套词。业务说「提交订单」，代码里就是 `order.submit()`，表名、接口字段、异常文案沿用同一个词，不另起「创建单据」「落单」这类近义词。

限界上下文是这套词的生效范围。销售上下文里的「订单」带价格、优惠、支付状态。仓储上下文里的「订单」带拣货、发运、签收。两个上下文各有自己的模型，用领域事件或明确的翻译对象交换数据，不共用一个大类把所有字段塞进去。

## 领域模型里的对象

领域模型是带行为的对象，用来守住不变量。不变量是必须始终为真的规则，例如「已支付的订单不能改明细」「数量必须大于 0」。

| 对象 | 判断标准 | 例子 |
| --- | --- | --- |
| 值对象 | 没有独立身份，相等看全部字段，创建后不改 | 金额、地址、订单行 |
| 实体 | 有稳定身份，字段可变，相等看 id | 用户、商品 |
| 聚合 | 一组必须一起保持一致的对象 | 订单 + 订单行 |
| 聚合根 | 聚合对外的唯一入口，外部只拿它的 id | `Order` |
| 领域服务 | 动作涉及多个聚合，放不进某一个实体 | 跨账户转账 |
| 领域事件 | 已经发生的事实，用过去时命名 | `OrderSubmitted` |
| 仓储 | 按聚合根存取，看起来像一个集合 | `OrderRepository` |

聚合是事务边界。一次事务只改一个聚合。订单和库存是两个聚合：下单时订单只记录「要扣哪些库存」，扣减由库存聚合自己完成，两边用事件衔接。需要同时改两个聚合才能成立的规则，说明聚合边界划大了，或者该拆成两个用例。

外部代码不拿聚合内部的实体改字段。要改订单行，调用 `order.add_line(...)`。聚合根在方法里检查状态，不满足就抛领域异常。

## 订单聚合

下面用标准库写一个最小聚合。金额和订单行是值对象。`Order` 是聚合根，明细和状态只能通过它的方法变。

```python
from dataclasses import dataclass, field
from decimal import Decimal


@dataclass(frozen=True)
class Money:
    amount: Decimal
    currency: str = "CNY"

    def __post_init__(self) -> None:
        if self.amount < 0:
            raise ValueError("金额不能为负")

    def __add__(self, other: "Money") -> "Money":
        if self.currency != other.currency:
            raise ValueError("币种不同")
        return Money(self.amount + other.amount, self.currency)

    def __mul__(self, qty: int) -> "Money":
        return Money(self.amount * qty, self.currency)


@dataclass(frozen=True)
class OrderLine:
    sku: str
    qty: int
    price: Money

    def __post_init__(self) -> None:
        if self.qty <= 0:
            raise ValueError("数量必须大于 0")

    @property
    def subtotal(self) -> Money:
        return self.price * self.qty


@dataclass(frozen=True)
class OrderSubmitted:
    order_id: str


class Order:
    def __init__(self, order_id: str) -> None:
        self.id = order_id
        self._lines: list[OrderLine] = []
        self.status = "draft"
        self.events: list[object] = []

    def add_line(self, line: OrderLine) -> None:
        if self.status != "draft":
            raise ValueError("只有草稿能改明细")
        self._lines.append(line)

    @property
    def total(self) -> Money:
        total = Money(Decimal(0))
        for line in self._lines:
            total = total + line.subtotal
        return total

    def submit(self) -> None:
        if self.status != "draft":
            raise ValueError("只有草稿能提交")
        if not self._lines:
            raise ValueError("空订单不能提交")
        self.status = "submitted"
        self.events.append(OrderSubmitted(self.id))
```

`Money(Decimal("-1"))` 在构造时失败。`submit()` 在没有明细时失败。提交之后 `add_line` 失败。这三条规则都在模型里，调用方不用再写一遍。

`events` 只是这次操作产生的事实。应用层保存成功后把它们交出去，领域层不负责发消息。

值对象用 `frozen=True`，修改意味着换一个新对象。实体的身份是 `id`，两个 `Order("1")` 即使明细不同也指同一张订单，比较时看 `id`。

## 仓储是协议

领域层只声明「能按 id 取出和保存订单」。用什么表、什么 ORM，留给基础设施。

```python
from typing import Protocol


class OrderRepository(Protocol):
    def get(self, order_id: str) -> Order: ...

    def save(self, order: Order) -> None: ...
```

基础设施里的实现负责行和对象的转换：读出来还原成 `Order`，保存时把聚合写成表。转换放在这一侧，领域类不带 `from_row` 这类方法也可以，带上也可以，关键是 SQL 不进领域层。

应用层一次用例里加载、修改、保存同一个聚合：

```python
class SubmitOrder:
    def __init__(self, orders: OrderRepository) -> None:
        self._orders = orders

    def execute(self, order_id: str) -> None:
        order = self._orders.get(order_id)
        order.submit()
        self._orders.save(order)
        # 提交成功后再发布 order.events
```

`SubmitOrder` 不判断空订单、不改 `status`。规则在 `Order.submit`。应用服务负责事务：`save` 失败则整次回滚，事件不发出去。

接口层把 HTTP 收成一次调用：

```python
@app.post("/orders/{order_id}/submit")
def submit_order(order_id: str) -> dict[str, str]:
    SubmitOrder(orders).execute(order_id)
    return {"id": order_id, "status": "submitted"}
```

路由函数里没有业务判断。入参形状、状态码、错误文案留在接口层。领域异常在这里翻译成 409 或 422。

## 领域服务

规则能放进某个实体，就放进实体。只有动作天然属于多个对象时才用领域服务。

转账是典型情况。扣款和入账分别是两个账户的不变量，组合成「转账」的步骤不属于付款方或收款方单独一方：

```python
class Transfer:
    def execute(self, src: Account, dst: Account, amount: Money) -> None:
        src.withdraw(amount)
        dst.deposit(amount)
```

`withdraw` 自己保证余额够。`Transfer` 只规定两边都要发生。它仍然在领域层，不写 SQL。

应用服务和领域服务的差别在内容。应用服务编排用例（取聚合、开事务、保存、发事件）。领域服务表达业务动作，入参和返回值都是领域对象。

## 领域事件

事件表示已经发生的事，命名用过去时：`OrderSubmitted`、`PaymentReceived`。里面放下游重建事实所需要的数据，通常是聚合 id 和当时的关键数字，不放整个聚合对象。

发布放在应用层，紧跟在持久化成功之后。处理方在自己的事务里改自己的聚合。销售上下文发出 `OrderSubmitted`，仓储上下文新增一张发货单。两边的模型互不引用。

同一事务里要改的状态，直接调聚合方法。跨聚合、跨上下文、可以稍后完成的反应，走事件。

## 和常见写法的对应

| 需求 | 放在哪 |
| --- | --- |
| 路径、查询参数、响应 JSON | 接口层 |
| 这个接口要依次做哪几步 | 应用层 |
| 状态能不能变、金额怎么加总 | 聚合根的方法 |
| 没有身份、靠值相等的数据 | 值对象 |
| 按 id 加载和保存一个聚合 | 仓储协议 + 基础设施实现 |
| 两个聚合之间的业务动作 | 领域服务 |
| 别的上下文需要知道的事实 | 领域事件 |

Pydantic 的 `BaseModel` 可以承担值对象和实体的数据部分，校验仍然在创建时发生。业务状态的迁移写成模型上的方法，不写进路由或只做搬运的 service。仓储协议用 `typing.Protocol` 即可，应用层依赖协议，测试时换一个内存实现。
