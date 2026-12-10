# Pydantic

Pydantic 在创建对象时读取类型标注，做转换和校验。通过后得到的是对象，用 `user.name` 取值。校验失败抛 `ValidationError`。

类型检查器在写代码时看标注。Pydantic 在 `User(...)` 时再读一遍，负责转换和拦截。下面按 Pydantic v2 写。

## 定义模型

```python
from pydantic import BaseModel, Field
from typing import Annotated

class User(BaseModel):
    """描述""" # User.__doc__
    name: str = Field(description="用户名字", default="张三") 
    # 等价于下面的Annotated
    # name2: Annotated[str, Field(description="用户名字")] = "张三"
    age: int = Field(gt=0, description="年龄，必须是正整数")
    email: str | None = None
```

没写默认值的字段必须传。`gt=0` 要求大于 0。`email` 可以不传，默认 `None`。

## 创建

从字典，json串转成pydantic实例，结果一样：

```python
user = User(name="张三", age="18")
user = User.model_validate({"name": "张三", "age": 18})
user = User.model_validate_json('{"name": "张三", "age": 18}')

print(user.name, user.age)    # 张三 18
```

`age` 传入字符串 `"18"` 时会转成 `int`。转不成，或者 `age=-1`，就抛 `ValidationError`。

```python
from pydantic import ValidationError

try:
    User(name="李四", age=-1)
except ValidationError as exc:
    print(exc)
```

## 导回字典和 JSON

```python
user.model_dump()         # {'name': '张三', 'age': 18, 'email': None}
user.model_dump_json()    # '{"name":"张三","age":18,"email":null}'
```

## Field

约束和说明写在 `Field` 里。用 `Annotated` 挂到类型上，效果相同：

```python
from typing import Annotated
from pydantic import Field

age: Annotated[int, Field(gt=0, description="年龄")]
name: str = Field(min_length=1, max_length=20)
score: float = Field(default=0, ge=0, le=100)
tags: list[str] = Field(default_factory=list)
```

`gt` `ge` `lt` `le` 管数值。`min_length` `max_length` 管字符串和列表。`default_factory` 给每个实例单独做一个默认值，`list`、`dict` 用它。

`description` 会进 JSON Schema，用来告诉大模型这个参数该怎么填。

## 嵌套

```python
class Address(BaseModel):
    city: str

class Profile(BaseModel):
    name: str
    address: Address
    tags: list[str] = []

profile = Profile.model_validate({
    "name": "张三",
    "address": {"city": "杭州"},
    "tags": ["python"],
})
print(profile.address.city)
```

内层字典会按 `Address` 再建一个对象。

## 限定取值

```python
from typing import Literal

class Order(BaseModel):
    sort: Literal["asc", "desc"] = "asc"
```

`sort` 只能是 `"asc"` 或 `"desc"`。别的字符串在创建时失败。

## 邮箱

```python
from pydantic import EmailStr

class Contact(BaseModel):
    email: EmailStr
```

`EmailStr` 会检查邮箱格式。需要另装 `email-validator`。

## 生成给模型的参数 schema

```python
schema = User.model_json_schema()
```

返回的是字典。上面的 `User` 得到：

```json
{
  "type": "object",
  "title": "User",
  "properties": {
    "name": {
      "type": "string",
      "default": "张三",
      "description": "用户名字",
      "title": "Name"
    },
    "age": {
      "type": "integer",
      "exclusiveMinimum": 0,
      "description": "年龄，必须是正整数",
      "title": "Age"
    },
    "email": {
      "anyOf": [{ "type": "string" }, { "type": "null" }],
      "default": null,
      "title": "Email"
    }
  },
  "required": ["age"]
}
```

`properties` 里是每个字段。`gt=0` 写成 `exclusiveMinimum: 0`。`str | None` 写成 `anyOf`。有默认值的字段不在 `required` 里，所以这里必须传的只有 `age`。

Tool Calls 里把 `schema` 放到工具的 `parameters`。模型返回的参数字符串再用 `User.model_validate_json(...)` 变成对象。课程里的 `UserInfo` 就是这个用法。
