# ORM 与 Alembic

ORM 用 Python 类描述一张表，用一个实例描述一行。读写属性时，SQLAlchemy 把它译成 SQL。Alembic 记录表结构从上一版到下一版的步骤，升级和回退走同一份脚本。

改模型类只改代码里的描述。已经建好的表要靠迁移脚本才会变。

下面按 SQLAlchemy 2.0、Alembic 1.16、Python 3.12 写。字段标注的习惯和 `pydantic.md` 一致。异步会话和 `fastapi.md`、`asyncio.md` 里的 `async def` 配合。

## 三个对象

| 名字 | 是什么 |
| --- | --- |
| Engine | 连接池。负责连上数据库、借出连接 |
| Session | 一次工作单元。放进会话的对象，提交时写成 SQL |
| Model | 继承 `Base` 的类。一个类一张表，一个实例一行 |

一次写入的顺序是：建引擎，开会话，`add` 对象，`commit`。查询用 `select()`，再交给会话执行。

## 安装

```bash
uv add "sqlalchemy>=2.0" alembic
```

本地先把 ORM 跑通时用 SQLite，驱动在标准库里。接到 PostgreSQL 时再加上驱动：应用用异步驱动，Alembic 的默认脚本用同步驱动。

```bash
uv add asyncpg          # 应用：postgresql+asyncpg://
uv add psycopg2-binary  # Alembic：postgresql+psycopg2://
```

## 连接串

`+` 后面是驱动名。

| 场景 | URL |
| --- | --- |
| SQLite 同步 | `sqlite:///./app.db` |
| PostgreSQL 异步 | `postgresql+asyncpg://postgres:postgres@localhost:5432/app` |
| PostgreSQL 同步 | `postgresql+psycopg2://postgres:postgres@localhost:5432/app` |

三个斜杠的 SQLite 路径相对当前工作目录。PostgreSQL 的口令、库名写在 URL 里。课程项目的应用配置用 `asyncpg`，`alembic.ini` 里写的是 `psycopg2`，两套 URL 指向同一个库。

本地起一个库：

```bash
docker run -d --name pg \
  -e POSTGRES_PASSWORD=postgres \
  -p 5432:5432 \
  postgres:16
```

## 定义模型

`Mapped[T]` 表示这一列在 Python 里是 `T`，同时登记成表上的一列。`mapped_column` 里写长度、默认值、唯一这些标注推不出来的约束。

```python
from datetime import datetime

from sqlalchemy import String, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(50))
    email: Mapped[str | None] = mapped_column(String(255), unique=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
```

`Mapped[str]` 对应非空列。`Mapped[str | None]` 对应可空列。单个整数主键会做成自增。

`__tablename__` 是数据库里的表名。类名和表名各自独立，查询时用类，SQL 里出现的是表名。

课程代码里基类写成 `Base = declarative_base()`，模型同样继承它。新代码用上面的 `DeclarativeBase`。两种基类都有 `.metadata`，Alembic 对照的就是这份元数据。

练习时可以直接按模型建表。正式项目把建表交给后面的 Alembic，启动时再调 `create_all` 会和迁移各写各的。

```python
from sqlalchemy import create_engine

engine = create_engine("sqlite:///./app.db", echo=True)
Base.metadata.create_all(engine)
```

`echo=True` 把发出的 SQL 打到日志里，用来核对映射。

## 增删改查

会话用 `with` 包住。退出 `with` 时会话关闭；还没 `commit` 的修改会回滚。写入要显式提交。

```python
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session

engine = create_engine("sqlite:///./app.db", echo=True)

with Session(engine) as session:
    user = User(name="张三", email="a@example.com")
    session.add(user)
    session.commit()
    session.refresh(user)
    print(user.id, user.created_at)
```

`add` 把对象放进会话，此时还没发 INSERT。`commit` 发出 SQL 并结束这次事务。`refresh` 把数据库生成的 `id`、`created_at` 读回对象。

按主键取用 `get`，没有则是 `None`：

```python
with Session(engine) as session:
    user = session.get(User, 1)
```

按条件查用 `select()`。`scalars` 取出模型实例，`scalar` 要第一行，没有则是 `None`：

```python
with Session(engine) as session:
    user = session.scalar(select(User).where(User.email == "a@example.com"))
    users = session.scalars(select(User).order_by(User.id).limit(20)).all()
```

`where` 里写 Python 比较，SQLAlchemy 编译成 SQL。多个条件是 AND：

```python
select(User).where(User.name == "张三", User.email.is_not(None))
```

同一会话里改过的对象会被跟踪，下一次 `commit` 发出 UPDATE：

```python
with Session(engine) as session:
    user = session.get(User, 1)
    if user is None:
        raise LookupError("用户不存在")
    user.name = "李四"
    session.commit()
```

删除同样挂到提交上：

```python
with Session(engine) as session:
    user = session.get(User, 1)
    if user is not None:
        session.delete(user)
        session.commit()
```

## 事务

一次 `commit` 里的写入一起成功，一起失败。需要先拿到数据库生成的主键、又要和后面的插入放在同一事务里时，用 `flush`：它把挂起的 SQL 发出去，事务保持打开。

```python
with Session(engine) as session:
    author = User(name="张三")
    session.add(author)
    session.flush()
    post = Post(title="笔记", author_id=author.id)
    session.add(post)
    session.commit()
```

出错时 `rollback` 丢掉这次还没提交的修改。会话可以继续用。

```python
with Session(engine) as session:
    try:
        session.add(User(name="张三", email="a@example.com"))
        session.commit()
    except Exception:
        session.rollback()
        raise
```

`email` 列有唯一约束时，第二条相同邮箱会在 `commit`（或 `flush`）时被数据库拒绝。

## 关系

外键是真实的列。`relationship` 是按这列再取出的关联对象，表上没有这个字段。下面的 `User` 在上一节那些列之外加上 `posts`。两侧的 `back_populates` 写成对方的属性名。

```python
from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(50))
    posts: Mapped[list["Post"]] = relationship(back_populates="author")


class Post(Base):
    __tablename__ = "posts"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    author: Mapped["User"] = relationship(back_populates="posts")
```

字符串 `"Post"`、`"User"` 用来处理两个类互相引用。`back_populates` 把两侧连上：给 `post.author` 赋值时，`user.posts` 里也能看到这篇。

列表查询时把关联一次取出。`selectinload` 再发一条 `IN (...)` 查询，把文章装到每个用户上：

```python
from sqlalchemy.orm import selectinload

stmt = select(User).options(selectinload(User.posts))
users = session.scalars(stmt).all()
for user in users:
    print(user.name, [p.title for p in user.posts])
```

删掉用户时一并删掉他的文章，写在关系上：`relationship(..., cascade="all, delete-orphan")`。数据库自己级联，则写在外键上：`ForeignKey("users.id", ondelete="CASCADE")`。两边都写时，ORM 和数据库各按自己的规则做事，迁移里要带上 `ondelete`。

## 列

```python
from sqlalchemy import String, Text, text

name: Mapped[str] = mapped_column(
    String(255),
    nullable=False,
    server_default=text("''"),
)
bio: Mapped[str | None] = mapped_column(Text)
```

| 参数 | 作用 |
| --- | --- |
| `String(255)` `Text` `Integer` `DateTime` `UUID` | 列类型。`String` 要给长度 |
| `primary_key=True` | 主键 |
| `nullable=False` | 禁止 NULL。和 `Mapped[str]` 一致；课程代码里常再写一遍，读迁移脚本时更直观 |
| `unique=True` | 唯一约束 |
| `index=True` | 建索引 |
| `default=...` | 通过 ORM 插入时，由 Python 填上 |
| `server_default=text("...")` | 写进建表语句，数据库负责填。手写 SQL 插入也会用到 |
| `onupdate=datetime.now` | ORM 发现这行有改动时，在 Python 里刷新这一列 |

`default` 只在走 ORM 时生效。`server_default` 会进 Alembic 生成的脚本。PostgreSQL 里空字符串默认值写成 `text("''::character varying")` 或 `text("''::text")`，课程的 `demos` 表就是这种写法。

主键用 UUID 时，在 Python 侧生成：

```python
import uuid
from sqlalchemy import UUID

id: Mapped[uuid.UUID] = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
```

`default=uuid.uuid4` 传入函数本身。写成 `default=uuid.uuid4()` 会让所有行共用同一次调用的结果。

## 异步会话

FastAPI 的路由是 `async def` 时，用异步引擎。PostgreSQL 的驱动是 `asyncpg`。

```python
from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

engine = create_async_engine(
    "postgresql+asyncpg://postgres:postgres@localhost:5432/app",
    echo=True,
    pool_pre_ping=True,
)
SessionFactory = async_sessionmaker(engine, expire_on_commit=False)
```

`pool_pre_ping=True` 从池里取出连接前先探活，避开已经断开的连接。`expire_on_commit=False` 让提交之后属性仍可直接读。异步会话里属性过期后的刷新也必须 `await`，过期了再直接点属性会在缺少绿色线程的地方失败。

调用和同步相同，执行数据库的那一步加上 `await`：

```python
async with SessionFactory() as session:
    session.add(User(name="张三", email="a@example.com"))
    await session.commit()

    user = await session.get(User, 1)
    rows = (await session.scalars(select(User))).all()
```

`add` 仍是同步的，它只改会话里的状态。`commit`、`get`、`scalars`、`execute`、`flush`、`rollback`、`refresh`、`delete` 在异步会话上要 `await`。`AsyncSession.delete` 会在级联时访问数据库，所以它也是协程。

挂到 FastAPI 上时，一个请求一个会话。依赖的写法见 `fastapi.md`：

```python
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException

app = FastAPI()

async def get_session() -> AsyncIterator[AsyncSession]:
    async with SessionFactory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise

@app.get("/users/{user_id}")
async def read_user(
    user_id: int,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> dict:
    user = await session.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="用户不存在")
    return {"id": user.id, "name": user.name}
```

`yield` 之后、请求结束时会话关闭。异常路径上先 `rollback`，这次事务里没提交的写入丢掉。提交仍放在写操作里显式 `await session.commit()`。

进程退出时归还连接池：`await engine.dispose()`。课程里这一步放在数据库封装的 `shutdown` 里。

## 交给 Pydantic

响应模型继续用 Pydantic。`from_attributes=True` 让 `model_validate` 去读 ORM 实例的属性。字段规则见 `pydantic.md`。

```python
from pydantic import BaseModel, ConfigDict

class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str

user = await session.get(User, 1)
body = UserOut.model_validate(user)
```

FastAPI 的响应模型只要字段对得上，也可以直接 `return user`，内部按同样的方式读属性。响应里要带 `posts` 时，查询先加上 `selectinload(User.posts)`，再交给 Pydantic。

## Alembic

Alembic 管的是表结构的版本。每个版本是 `alembic/versions/` 里的一个脚本：`upgrade()` 向前，`downgrade()` 退回。数据库里的 `alembic_version` 表记下当前停在哪个版本。

脚本串成一条链。文件头上的 `revision` 是自己的 id，`down_revision` 指向上一个 id。`upgrade head` 从当前版本沿着链走到最新。

### 初始化

在项目根目录执行。生成 `alembic.ini` 和 `alembic/` 目录。

```bash
alembic init alembic
```

`alembic.ini` 里的 URL 用同步驱动。命令都在含有这份 ini 的目录下执行，SQLite 的相对路径也是相对这个目录。

```ini
sqlalchemy.url = postgresql+psycopg2://postgres:postgres@localhost:5432/app
```

`alembic/env.py` 把模型的元数据交给自动生成。模型模块要被 import 一次，类才会注册到 `Base.metadata` 上。只导入 `Base`、没有导入任何模型时，比较结果是空的。

```python
from app.models.base import Base
from app.models import post, user  # 注册 User、Post

target_metadata = Base.metadata
```

课程项目里对应的一行是 `target_metadata = Base.metadata`。

### 生成并执行

改完模型后生成脚本。Alembic 会连上数据库，对照当前的表和模型。空库会得到整套建表语句。

```bash
alembic revision --autogenerate -m "create users table"
alembic upgrade head
```

生成的文件先打开看一遍，再执行 `upgrade`。自动生成覆盖建表、加列、加索引、外键。列改名、数据搬迁、函数和触发器需要自己改脚本。

其余常用命令：

```bash
alembic current            # 数据库现在停在哪一版
alembic history            # 整条版本链
alembic downgrade -1       # 退回一个版本
alembic upgrade head --sql # 只打印 SQL，不连库执行
```

`--sql` 适合在执行前看会发出什么语句。

### 脚本长什么样

文件头四个名字是链的结点。`down_revision` 指向上一个文件的 `revision`。第一个版本的 `down_revision` 是 `None`。

```python
"""create users table

Revision ID: 3c2b1a09f8e1
Revises:
Create Date: 2026-11-28 11:48:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "3c2b1a09f8e1"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(length=50), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("email"),
    )


def downgrade() -> None:
    op.drop_table("users")
```

已经有表、只加一列时，模型里加上字段，再 `--autogenerate` 一次。课程给 `demos` 加 `avatar` 时，生成的就是 `add_column` / `drop_column`：

```python
def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("nickname", sa.String(length=50), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "nickname")
```

已有数据的表上，新列如果 `nullable=False` 又没有 `server_default`，升级会失败：旧行填不上这个列。列上带 `server_default`，或者先加可空列、写 `op.execute` 回填、再改成非空。这几步放在同一个 `upgrade()` 里。

```python
def upgrade() -> None:
    op.add_column("users", sa.Column("nickname", sa.String(length=50), nullable=True))
    op.execute("UPDATE users SET nickname = name WHERE nickname IS NULL")
    op.alter_column(
        "users",
        "nickname",
        existing_type=sa.String(length=50),
        nullable=False,
    )
```

自动生成把「改列名」看成删掉旧列、加一列新的。打开脚本，改成保留数据的写法：

```python
op.alter_column("users", "name", new_column_name="full_name")
```

空白版本自己填数据订正：

```bash
alembic revision -m "backfill nickname"
```

脚本里的常用操作：

| 调用 | 作用 |
| --- | --- |
| `op.create_table` / `op.drop_table` | 建表、删表 |
| `op.add_column` / `op.drop_column` | 加列、删列 |
| `op.alter_column` | 改类型、可空、列名、默认值 |
| `op.create_index` / `op.drop_index` | 索引 |
| `op.create_foreign_key` / `op.drop_constraint` | 外键和其他约束 |
| `op.execute("SQL")` | 数据订正 |

`downgrade()` 按相反的顺序写。加过的列在降级里删掉，建过的表在降级里丢掉。降过级之后，这一版 `upgrade` 里写过的数据订正也一起退回。

### 和启动分开

迁移是部署步骤：先 `alembic upgrade head`，再启动应用。多个进程一起在启动时升级，会同时改 `alembic_version`。课程项目的 `main.py` 里留着 `command.upgrade(...)`，并注释掉了，就是把迁移留在启动之外。

确实要在代码里跑一次时：

```python
from alembic import command
from alembic.config import Config

command.upgrade(Config("alembic.ini"), "head")
```

这条会用 `alembic.ini` 里的同步 URL 连库。工作目录要能找到这份 ini 和 `alembic/`。

## 改一张表的顺序

1. 改模型：加字段、改类型、加关系、补 `server_default`。
2. `alembic revision --autogenerate -m "说明"`。
3. 打开新脚本，核对 `upgrade` 和 `downgrade`。列改名、非空列、数据回填按上一节改脚本。
4. `alembic upgrade head`。
5. 跑一遍相关的查询。要退回这一版：`alembic downgrade -1`。

模型、迁移脚本、已经执行过的库，三处一致才算改完。只改了模型时，旧库仍是旧表，插入新字段会报列不存在。

## 速查

| 写法 | 含义 |
| --- | --- |
| `class Base(DeclarativeBase)` | 模型基类。`Base.metadata` 收集全部表 |
| `Base = declarative_base()` | 课程里的基类写法，同样提供 `.metadata` |
| `Mapped[T]` + `mapped_column(...)` | 一个列。`T` 含 `None` 则可空 |
| `__tablename__` | 数据库里的表名 |
| `create_engine(url, echo=True)` | 同步引擎。`echo` 打印 SQL |
| `create_async_engine(url, pool_pre_ping=True)` | 异步引擎。取出连接前先探活 |
| `with Session(engine)` | 同步工作单元。退出时未提交的修改回滚 |
| `async_sessionmaker(..., expire_on_commit=False)` | 异步会话工厂。提交后属性仍可读 |
| `session.add(obj)` | 插入挂起，等 `commit` 或 `flush` |
| `session.get(Model, pk)` | 按主键取，没有则 `None`。异步要 `await` |
| `session.scalar(select(...))` | 第一行，没有则 `None` |
| `session.scalars(select(...)).all()` | 模型实例的列表 |
| `session.delete(obj)` | 删除挂起。异步会话上写成 `await session.delete(obj)` |
| `session.flush()` | 发出 SQL，事务保持打开 |
| `session.commit()` / `session.rollback()` | 提交，或丢掉这次未提交的修改 |
| `relationship` + `selectinload` | 关联对象，以及用一条 `IN` 查询装上 |
| `ForeignKey("users.id", ondelete="CASCADE")` | 外键。`ondelete` 交给数据库级联 |
| `default=uuid.uuid4` | Python 侧默认值，传入函数 |
| `server_default=text("...")` | 写进表定义的默认值，会进迁移脚本 |
| `ConfigDict(from_attributes=True)` | Pydantic 从 ORM 实例读字段 |
| `alembic init alembic` | 生成 `alembic.ini` 和版本目录 |
| `target_metadata = Base.metadata` | 自动生成所对照的模型。模型模块要先被导入 |
| `alembic revision --autogenerate -m "..."` | 按模型和库的差异写脚本 |
| `alembic upgrade head` | 升到最新 |
| `alembic downgrade -1` | 退一个版本 |
| `alembic current` / `alembic history` | 当前版本、整条链 |
| `revision` / `down_revision` | 这一版的 id，以及它的上一版 |
