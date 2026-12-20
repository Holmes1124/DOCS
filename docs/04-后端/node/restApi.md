# 接口风格

> 接口怎么「说话」的约定。不是框架，是前后端/服务间对齐的风格。日常最多见的是 REST；其它按场景选用。

| 风格           | 一句话           | 常见场景             |
| -------------- | ---------------- | -------------------- |
| REST           | 资源 + HTTP 方法 | 对外 CRUD API        |
| RPC / JSON-RPC | 调远程函数       | 内部服务、动作型接口 |
| GraphQL        | 客户端自选字段   | BFF、页面字段差异大  |
| WebSocket      | 双向长连接       | 聊天、协作           |
| SSE            | 服务端单向推流   | 通知、进度、日志流   |
| Webhook        | 对方有事回调你   | 支付结果、第三方事件 |
| SOAP           | XML + 正式契约   | 老企业/政务对接      |

---

## REST API

用 **URL 定位资源**，用 **HTTP 方法表示动作**，用 **状态码表示结果**。

```text
GET    /tasks       → 列表
GET    /tasks/1     → 详情
POST   /tasks       → 新建
PUT    /tasks/1     → 整体替换（幂等：同一请求打多次结果一样）
PATCH  /tasks/1     → 部分更新（只改传的字段）
DELETE /tasks/1     → 删
```

要点：

- 路径用名词：`/tasks`，少写 `/getTasks`
- 无状态：每次请求自带认证（如 JWT）
- `200`/`201` 成功，`400` 参数错，`401` 未登录，`404` 没有

多数人口中的「REST」= 资源型 HTTP JSON API，不必抠满全部 REST 约束。

---

## RPC

**Remote Procedure Call**：按「调函数」建模，而不是「操作资源」。

```text
createTask({ title })
getUser({ id })
```

HTTP 上常见形态：`POST /rpc/createTask`，或固定一个入口传 `method`。内部微服务里 **gRPC**（Protobuf + HTTP/2）也属 RPC，强类型、性能好。

适合：动作不好塞进 CRUD（「结算」「审批通过」），或服务间高频调用。

### JSON-RPC

RPC 的一种 JSON 约定：请求带 `method`、`params`、`id`，响应带 `result` 或 `error`。

```json
{
  "jsonrpc": "2.0",
  "method": "createTask",
  "params": { "title": "写文档" },
  "id": 1
}
```

```json
{ "jsonrpc": "2.0", "result": { "id": "t1" }, "id": 1 }
```

一个 URL 打天下；浏览器生态和缓存不如 REST 直观，对内比对外更常见。

---

## GraphQL

通常 **一个端点**（如 `POST /graphql`），客户端用查询语言声明要哪些字段，少打几次接口、少拿多余字段。

```graphql
query {
  task(id: "1") {
    title
    done
  }
}
```

适合：前端页面多、字段需求差很大。代价是服务端要写 resolver、缓存/权限比 REST 更绕；简单 CRUD 用 REST 往往更省事。

---

## WebSocket

**双向长连接**：连上后客户端和服务端都能随时推消息，不必每次新建 HTTP 请求。

适合：聊天、在线协作、实时对战。不适合当普通 CRUD 的替代——握手、重连、鉴权都要自己设计。

---

## SSE

**Server-Sent Events**：浏览器用 `EventSource` 连上后，**服务端单向推文本事件**（仍是 HTTP）。

适合：通知、导出进度、打字机式 AI 输出。只需服务→客户端时比 WebSocket 简单；要双向还是用 WebSocket。

---

## Webhook

不是你去拉，而是 **对方有事就 POST 到你提供的 URL**。

```text
支付成功 → POST https://your.api/webhooks/pay
GitHub push → POST https://your.api/webhooks/github
```

要点：验签（防伪造）、尽快 `200`（重活异步）、接受对方重试（要幂等）。

---

## SOAP / XML-RPC

偏老的企业协议：XML 报文、WSDL 契约、工具链重。银行/政务遗留系统还常见；**新项目一般不选**，除非对接方强制要求。

---

## 怎么选

1. 对外资源 CRUD → **REST**
2. 内部高性能 / 强类型 → **gRPC**（或 JSON-RPC）
3. 前端聚合查询很复杂 → **GraphQL**
4. 实时双向 → **WebSocket**；只需服务端推 → **SSE**
5. 第三方异步通知你 → **Webhook**
