# MCP

Model Context Protocol。一份给 AI 应用用的标准（ai模型调用工具的一层中间层协议）：Server 声明自己有什么能力，Client 按同一套字段去发现和调用。模型本身不是 MCP 的一部分。

---

## 1. 三个角色

Host 是使用 MCP 的 AI 应用（聊天程序、Agent、IDE）。Client 是 Host 里「连一台 Server」的那根连接，一台 Server 对应一个 Client。Server 是暴露 tools / resources / prompts 的程序。

MCP 分两层：传输协议（stdio 子进程，或 Streamable HTTP）；数据协议是 JSON-RPC

## 2. JSON-RPC

```json
// request params
{
  "jsonrpc": "2.0",
  "method": "tools/list",
  "id": 1,
  "params": {}
}
```

## 3. 接口-方法

SDK 封装成 `client.list_tools()` / `client.call_tool()` 等。`async with Client(...)` 时自动发 `server/discover`。

```json
{
  "server/discover": "Client→Server，问协议版本、能力、身份（2026-07-28；旧版是 initialize）",
  "tools/list": "Client→Server，列出工具",
  "tools/call": "Client→Server，调用一个工具",
  "resources/list": "Client→Server，列出资源",
  "resources/read": "Client→Server，读取某个资源",
  "prompts/list": "Client→Server，列出提示词模板",
  "prompts/get": "Client→Server，按参数取出一组消息"
}
```

---

## 4. 握手完成后能读到的东西

对应 `server/discover` 的 `result`（也出现在 Client 对象上）：

```json
{
  "protocolVersion": "2026-07-28",
  // 双方谈妥的协议版本

  "serverInfo": {
    "name": "campus-weather", // Server 程序名
    "version": "", // Server 版本
    "title": null // 可选，给人看的标题
  },

  "instructions": "先查天气再给建议。支持的城市：北京、上海、广州、深圳、杭州、成都。",
  // Server 写给模型的用法，适合放进 Agent 的 system prompt

  "capabilities": {
    "tools": { "listChanged": true },
    // 非空 = 有工具；listChanged=true 表示工具列表会变
    "resources": { "subscribe": true, "listChanged": true },
    // 非空 = 有资源；subscribe 表示可订阅变更
    "prompts": { "listChanged": true }
    // 非空 = 有提示词模板
  }
}
```

某项 capability 为 `null` / 缺失，表示 Server 没有这项能力，不要去调对应方法。本 demo 只实现了 Tools；Python `MCPServer` 即使没注册 Resource/Prompt，握手里仍可能带上这两项（list 结果是空数组）。

---

## 5. Tool 字段

### `tools/list` 里的每一个 Tool

```json
{
  "name": "get_weather",
  // 必填。调用时用的名字，给程序看

  "title": "查询天气",
  // 可选。给 UI 看的短标题

  "description": "查询一座城市的模拟天气。city 用中文名，例如 杭州。",
  // 可选但最重要。给模型看：干什么、何时该用

  "inputSchema": {
    "type": "object",
    // 必填。参数的 JSON Schema，根必须是 object
    "title": "get_weatherArguments",
    "properties": {
      "city": {
        "title": "City",
        "type": "string",
        "description": "中文城市名，例如 北京"
      }
    },
    "required": ["city"]
  },

  "outputSchema": {
    "type": "object",
    // 可选。结构化返回值的 schema，对应 call 结果里的 structuredContent
    "title": "get_weatherOutput",
    "properties": {
      "result": { "title": "Result", "type": "string" }
    },
    "required": ["result"]
  }
}
```

### `tools/call` 请求的 `params`

```json
{
  "name": "get_weather",
  // 要调的工具名，必须是 list 里出现过的
  "arguments": { "city": "杭州" },
  // 参数对象，必须符合该工具的 inputSchema
  "_meta": {}
  // 协议信封，见第 8 节；不是工具参数
}
```

### `tools/call` 的 `result`

```json
{
  "content": [
    {
      "type": "text",
      // text=纯文本；还可以是 image / audio / resource / resource_link
      "text": "杭州：阴，气温 14°C，西风 2 级。建议：湖边风大，带件薄外套。"
    }
  ],
  // 非结构化结果。Agent 一般只取 type=text 的 text，交给模型当 role=tool

  "structuredContent": {
    "result": "杭州：阴，气温 14°C，西风 2 级。建议：湖边风大，带件薄外套。"
  },
  // 结构化 JSON。Python 返回 str/float 时，SDK 常包成 { "result": ... }

  "isError": false
  // true = 工具业务失败，模型应看到这段文字并改主意。不是 JSON-RPC error
}
```

`content` 里其它 `type`：

```json
{
  "type": "text",
  "text": "...",
  "type": "image",
  "data": "<base64>",
  "mimeType": "image/png",
  "type": "audio",
  "data": "<base64>",
  "mimeType": "audio/wav",
  "type": "resource",
  "resource": {},
  "type": "resource_link",
  "uri": "note://handbook"
}
```

`resource` 是把内容嵌进来；`resource_link` 只给链接，需要再 `resources/read`。

---

## 6. Resource 字段

只读数据，像文件。通常由 Host 决定读不读。**只列字段，demo 不实现。**

`resources/list` 里每一项：

```json
{
  "uri": "note://handbook",
  // 资源地址。协议不限制 scheme
  "name": "handbook",
  // 程序名
  "title": "使用说明",
  // UI 标题
  "description": "校园天气助手的使用说明。",
  "mimeType": "text/plain",
  "size": 256
  // 原始字节数，用来估 token
}
```

`resources/read` 请求：

```json
{
  "uri": "note://handbook"
}
```

`resources/read` 结果：

```json
{
  "contents": [
    {
      "uri": "note://handbook",
      "mimeType": "text/plain",
      "text": "......"
      // 文本用 text；二进制用 blob（base64）
    }
  ],
  "ttlMs": 0,
  // 客户端可缓存毫秒数；0 表示立刻过期
  "cacheScope": "private"
  // private 禁止共享缓存；public 允许
}
```

---

## 7. Prompt 字段

Server 预写的提问模板，通常由用户在 UI 里点选。**只列字段，demo 不实现。**

`prompts/list` 里每一项：

```json
{
  "name": "travel_advice",
  "description": "去某座城市前，先查天气再给建议。",
  "arguments": [
    {
      "name": "city", // 填空名
      "description": "城市",
      "required": true
    }
  ]
}
```

`prompts/get` 请求（`arguments` 的值必须是字符串）：

```json
{
  "name": "travel_advice",
  "arguments": { "city": "上海" }
}
```

`prompts/get` 结果：

```json
{
  "description": "去某座城市前，先查天气再给建议。",
  "messages": [
    {
      "role": "user",
      // user 或 assistant
      "content": {
        "type": "text",
        "text": "我明天要去上海。请先查天气再告诉我穿什么。"
      }
    }
  ]
}
```

---

## 8. `_meta` 是什么

`_meta` **不是工具参数**。它是 MCP 在每条消息上预留的协议信封：说「这条 JSON-RPC 怎么解释」，不说「天气查哪座城」。

2026-07-28 无会话状态：每一条请求都要自己带齐版本、身份、能力。SDK 自动填，`call_tool(...)` 不用手写。

```json
{
  "method": "tools/call",
  "params": {
    "name": "get_weather",
    "arguments": { "city": "杭州" },
    // ↑ 业务：你的工具函数读这两个

    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      // 本条请求按哪个协议版本解析。不是 Server 软件版本

      "io.modelcontextprotocol/clientInfo": {
        "name": "mcp",
        "version": "0.1.0"
        // Client 自我介绍。Python SDK 默认身份，不是天气 Server。
        // 只给日志/排错，不参与鉴权，可伪造
      },

      "io.modelcontextprotocol/clientCapabilities": {}
      // 本条里 Client 声明自己会的能力。{} = 没额外声明（例如不会 elicitation）
    }
    // ↑ 协议：MCP 运行时读
  }
}
```

`io.modelcontextprotocol/` 是规范保留前缀。`_meta` 是开放对象，也可塞自己的键。可选 `progressToken`：带上表示「慢的话用这个 token 发进度通知」。

响应侧：

```json
{
  "result": {
    "content": [],
    "_meta": {
      "io.modelcontextprotocol/serverInfo": {
        "name": "campus-weather",
        "version": ""
      }
    }
    // Server 盖章：这条 result 来自哪个实现。只供显示和调试
  }
}
```

---

## 9. stdio MCP Server 构建和连接

本机子进程。一对 stdin/stdout，没有端口。Client 负责拉起 Server。

### Server

```python
from mcp.server import MCPServer

mcp = MCPServer("campus-weather", instructions="先查天气再给建议。")

@mcp.tool()
def get_weather(city: str) -> str:
    """查询一座城市的天气。city 用中文名，例如 杭州。"""
    return f"{city}：阴，14°C"

if __name__ == "__main__":
    mcp.run(transport="stdio")
```

1. `name` 来自函数名；`description` / 参数说明来自 docstring 和类型注解。模型只看这些。
2. 返回 `str` → `content: [{type:text}]`；`float`/`dict` 会进文本或 `structuredContent`。
3. 业务失败返回错误说明（或抛 `ToolError`），SDK 设 `isError=true`。不要把「没查到」做成协议级崩溃。
4. stdout 整条是 JSON-RPC，禁止 `print()`。日志用 `logging`，默认写到 stderr。

### Client

下面几种都由 Client 拉起子进程，经 stdin/stdout 说话，不用先另开终端跑 Server。离开 `async with` 会停掉这个子进程。

#### 本地 server 文件

```python
from mcp import Client, StdioServerParameters

params = StdioServerParameters(
    command="uv",
    args=["run", "python", "6_1_mcp_server_stdio.py"],
)
async with Client(params) as client:
    result = await client.call_tool("get_weather", {"city": "杭州"})
```

`command` 是本机解释器，`args` 指向自己的脚本。`cwd`、`env` 写在 `StdioServerParameters` 上；脚本路径相对 `cwd`。

#### 远端 server 文件

配置

```json
{
  "mcpServers": {
    "time": {
      "command": "uvx",
      "args": ["mcp-server-time"]
    }
  }
}
```

```python
from mcp import Client, StdioServerParameters

# PyPI ， uvx 从 PyPI 取包并在本机执行，例如 mcp-server-time。本机不用先放一份源码
params = StdioServerParameters(
    command="uvx",
    args=["mcp-server-time"],
)

# npm
npm_params = StdioServerParameters(
    command="npx",
    args=["-y", "@modelcontextprotocol/server-filesystem", "/Users/you/notes"],
)

#git
git_params = StdioServerParameters(
    command="uvx",
    args=[
        "--from",
        "git+https://github.com/modelcontextprotocol/servers.git#subdirectory=src/time",
        "mcp-server-time",
    ],
)

async with Client(params) as client:
    result = await client.call_tool(
        "get_current_time", {"timezone_name": "Asia/Shanghai"}
    )

```

---

## 10. streamable-http Server 构建和连接

给别的进程用 URL 来连。Server 先听一个地址，Client 再连上去。默认 `http://127.0.0.1:8000/mcp`。

### Server

```python
from mcp.server import MCPServer

mcp = MCPServer("campus-weather", instructions="先查天气再给建议。")

@mcp.tool()
def get_weather(city: str) -> str:
    """查询一座城市的天气。city 用中文名，例如 杭州。"""
    return f"{city}：阴，14°C"

if __name__ == "__main__":
    mcp.run(transport="streamable-http", host="127.0.0.1", port=8000)
```

工具名、返回值和业务失败的处理同上一节。`host="0.0.0.0"` 才接受本机以外的连接。路径默认 `/mcp`。先单独把 Server 跑起来。

### Client

配置

```json
{
  "mcpServers": {
    "amap-maps-streamableHTTP": {
      "url": "https://mcp.amap.com/mcp?key=c2fd3f20356a64374a61d3d1b2eb1164"
    }
  }
}
```

```python
from mcp import Client

async with Client("http://127.0.0.1:8000/mcp") as client:
    result = await client.call_tool("get_weather", {"city": "杭州"})
```

URL 字符串走 Streamable HTTP。离开 `async with` 只断开这次连接，已经在听的 Server 继续跑。

### 会话

*【老版本】*把一次连接当成一段会话。版本和能力只在开头谈一次，所以必须先握手。

```
1. POST server/discover   问版本、能力和 serverInfo。可缓存，不建会话
2. POST tools/list        拿工具
3. POST tools/call        调一个工具
```

每一条请求都带 `MCP-Protocol-Version`，值和 body 里 `_meta` 的 `protocolVersion` 相同。对不上则 `400`，错误码 `-32020`（Header mismatch）。

`initialize` 谈定四件事：

1. 用哪一版协议
2. 客户端能做什么
3. 服务端能做什么
4. 服务端的名字和说明

谈完再发 `notifications/initialized`，这段会话才算开始。

stdio 两边的管道一直开着，握手一次就用到进程结束。HTTP 每个 POST 都是独立的，老版本用响应头里的 `Mcp-Session-Id` 把后面的请求粘回同一次握手。服务端还能顺着这个会话给客户端发请求。

```http
HTTP/1.1 200 OK
Mcp-Session-Id: 1868a90c3e8b4a1f

POST /mcp HTTP/1.1
Mcp-Session-Id: 1868a90c3e8b4a1f
```

_【2026-07-28新版本】_ 把协议版本和客户端能力写进每一次请求的 `params._meta`，请求头再带同一份版本号，无需先握手连接。服务端看这一次请求就能处理，换哪台机器回答都可以。服务端不顺着连接回调客户端。要取消一次调用，断开这次响应即可。

---

## 11. Agent 如何使用 MCP

Agent = LLM + 记忆（messages）+ 工具循环。MCP 只负责发现、执行、把结果变回文本。

```
用户问题
  → client.list_tools()
  → 把 Tool.name / description / inputSchema 填进模型的 tools
  → 调 LLM
  → 若返回 tool_calls：client.call_tool(name, arguments)
  → 把 CallToolResult.content 写成 role=tool
  → 再调 LLM，直到没有 tool_calls 或达到轮次上限
```

MCP Tool → 模型 `tools[]`：

```json
{
  "type": "function",
  "function": {
    "name": "get_weather",
    // 来自 MCP Tool.name
    "description": "查询一座城市的模拟天气。",
    // 来自 MCP Tool.description
    "parameters": {
      "type": "object",
      "properties": { "city": { "type": "string" } }
    }
    // 来自 MCP Tool.inputSchema
  }
}
```

模型 `tool_calls[]` → `tools/call`：

```json
{
  "function": {
    "name": "get_weather",
    // → MCP params.name
    "arguments": "{\"city\":\"杭州\"}"
    // JSON 字符串 → 解析成 MCP params.arguments
  }
}
```

`CallToolResult` → 模型 messages：

```json
{
  "role": "tool",
  "tool_call_id": "<模型给的 id，不是 MCP 的 jsonrpc id>",
  "content": "杭州：阴，气温 14°C，西风 2 级。建议：湖边风大，带件薄外套。"
  // 来自 result.content 里 type=text 的 text
}
```

`instructions` 建议拼进 Agent 的 system prompt。不要为每个工具写 if/else；新工具加在 Server 上即可。

```bash
uv run python mcp/agent.py
# 试试：杭州明天出门要带伞吗？ / 1.5 加 2.5 等于多少？
# 需要 OPENAI_API_KEY、MODEL，可选 OPENAI_BASE_URL
```

---

## 12. 一张图串起来

```
Agent (Host)
  ├─ messages[]          记忆
  ├─ LLM API             选工具、写回答
  └─ MCP Client  ─────────── 传输（stdio / HTTP）──────────► MCP Server
         list_tools / call_tool                         @mcp.tool
```

Server 用 `inputSchema` 描述参数 → Client 原样交给模型 → 模型填 arguments → Client `call_tool` → Server 用 `content`/`isError` 回答 → Client 原样交给模型。
