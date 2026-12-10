# 网络和数据层

## 网络容灾

请求会失败、会变慢，手机会没网。容灾是让这些情况有固定的处理，而不是一直停在 loading。

先分清失败种类，再决定要不要重试、界面展示什么。

| 情况                         | 表现                             | 处理                                   |
| ---------------------------- | -------------------------------- | -------------------------------------- |
| 没网、超时、连不上           | 请求抛错，没有 HTTP 状态码       | 可重试。读接口失败时展示上次成功的数据 |
| 408、429、500、502、503、504 | 服务端暂时不可用，或要求放慢     | 可重试。429 按 `Retry-After` 等        |
| 400、401、403、404           | 参数、登录或权限有问题           | 不重试。401 走重新登录                 |
| 业务失败                     | HTTP 200，正文里 `code` 表示失败 | 不重试，把业务错误展示出来             |

`fetch` 自己不带超时，不中断的话调用方会一直等。用 `AbortSignal.timeout` 到点取消：

```ts
const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
```

自动重试只包在 GET、HEAD，以及服务端保证重复执行结果不变的 PUT、DELETE 上。间隔用指数退避，例如 300ms、600ms、1200ms，最多 3 次。创建订单这类 POST 不自动重试；如果必须重试，同一次操作带同一个 `Idempotency-Key`，服务端用这个 key 认出重复请求。

用 `@react-native-community/netinfo` 看当前网络。`isConnected` 只表示连上了 Wi-Fi 或蜂窝，`isInternetReachable` 才表示能访问外网；后者还在探测时是 `null`。它适合切换「离线」提示，不适合当作每个请求发之前的开关，状态会滞后，该发的请求仍要发。

```ts
const state = await NetInfo.fetch();
state.isConnected;
state.isInternetReachable;
```

读接口失败时继续显示上次成功的结果，并标明数据可能过期。写操作离线时先存在本地队列，恢复网络后按顺序重放；队列里的每一条都要能安全地重放，发成功或明确被拒绝后再删掉。埋点这类可丢的请求失败了就丢，不要挡住主流程。

## 缓存策略

缓存是把一次成功的响应留下来，下次少等、没网也能看。分三层，互不替代：

| 层        | 放哪               | 谁在用                                                                          |
| --------- | ------------------ | ------------------------------------------------------------------------------- |
| HTTP 缓存 | 系统网络库         | 响应头 `Cache-Control`、`ETag`。分强缓存和协商缓存，见下面                      |
| 内存缓存  | 进程里             | TanStack Query、SWR、Apollo。按请求参数做 key，同一次飞行中的相同请求合并成一个 |
| 磁盘缓存  | MMKV、AsyncStorage | 进程杀掉后还在。登录态放 Keychain / Keystore，不要和接口缓存放在一起            |

### 强缓存和协商缓存

HTTP 缓存先看这份响应还能不能直接用。能直接用就是强缓存，期间不再发请求。过期了再拿着凭证去问服务端这份有没有变，这是协商缓存。问询仍然要走一趟网络，省的是正文流量。

第一次响应把两样东西一起给下来：

```http
HTTP/1.1 200 OK
Cache-Control: max-age=3600
ETag: "v1"
Last-Modified: Wed, 02 Dec 2026 02:00:00 GMT
```

`max-age=3600` 表示从收到响应起 3600 秒内是新鲜的。这段时间里同一个 URL 的 GET 由本地缓存直接返回，状态是 200，请求到不了服务端。`Expires` 是旧的写法，给一个绝对过期时间，本机时钟不准就会提前或推迟失效。两个头都有时用 `max-age`。

过期之后进入协商。客户端把上次的凭证带回去：

```http
GET /users/1
If-None-Match: "v1"
If-Modified-Since: Wed, 02 Dec 2026 02:00:00 GMT
```

这两个都是请求头，由客户端在协商时带上。`If-None-Match` 对应上次响应里的 `ETag`，问的是还有没有和 `"v1"` 不一样的版本。`If-Modified-Since` 对应 `Last-Modified`，问的是这个时间点之后改过没有。

业务数据用内存加磁盘更可控。常见四种读法：

| 策略     | 行为                   | 适合                                 |
| -------- | ---------------------- | ------------------------------------ |
| 只走网络 | 每次都请求             | 支付结果、库存                       |
| 网络优先 | 先请求，失败再用缓存   | 要新数据，离线也要能看               |
| 缓存优先 | 先展示缓存，后台再请求 | 列表、个人资料                       |
| 只走缓存 | 本次不再请求           | 这一会话里已经拉过、而且不会变的数据 |

列表和资料多用缓存优先，也就是先给旧数据，同时在后台刷新。TanStack Query 里 `staleTime` 是多久之内算新鲜、不再请求，`gcTime` 是没人用之后在内存里再留多久：

```ts
useQuery({
  queryKey: ["user", id],
  queryFn: () => fetchUser(id),
  staleTime: 60_000,
  gcTime: 5 * 60_000,
});
```

## GraphQL / RESTful 是什么

App 向服务端要数据、提交修改，常见两种接口风格。两者都走 HTTP，差别在于一次请求怎么描述「要什么」。

RESTful 把数据看成资源，一个资源一条地址，用 HTTP 方法表示动作。

| 方法        | 含义           | 例子              |
| ----------- | -------------- | ----------------- |
| GET         | 读取           | `GET /users/1`    |
| POST        | 新建           | `POST /users`     |
| PUT / PATCH | 整体或局部更新 | `PATCH /users/1`  |
| DELETE      | 删除           | `DELETE /users/1` |

返回哪些字段由这条接口固定。要用户和他的帖子，通常打两次，或者让后端专门做一条把两边拼在一起的接口。

GraphQL 是一种查询语言。整个接口通常只有一个地址，例如 `POST /graphql`。客户端在请求正文里写出要哪些字段，服务端按同一份 schema 解析后，只返回这些字段。

```graphql
query {
  user(id: "1") {
    name
    posts {
      title
    }
  }
}
```

写操作用 `mutation`，服务端主动推送用 `subscription`。字段名、参数和类型都写在 schema 里，这份 schema 就是前后端的约定。

|                    | RESTful                      | GraphQL                      |
| ------------------ | ---------------------------- | ---------------------------- |
| 地址               | 一个资源一条 URL             | 通常一个 `/graphql`          |
| 返回什么           | 接口实现里定死               | 查询里点名的字段             |
| 一次要多块关联数据 | 多次请求，或后端另做聚合接口 | 一次查询里把关联字段一起写上 |
| 修改               | POST、PUT、PATCH、DELETE     | `mutation`                   |
| 实时               | 另接 WebSocket 等            | `subscription`               |
| 约定               | 路径、方法、文档或 OpenAPI   | schema                       |

React Native 里 RESTful 直接用 `fetch` 或 axios 打不同路径。GraphQL 把查询字符串发到同一个地址，常用 Apollo Client 或 urql 来发请求、按类型做缓存。

## AsyncStorage

》〉不推荐存令牌，密钥

`@react-native-async-storage/async-storage` 是一块持久化的键值存储。App 杀掉进程之后还在。iOS 和 Android 都落在 SQLite 里，接口是异步的，只存字符串。库本身不加密。

`yarn add @react-native-async-storage/async-storage`，然后 `bundle exec pod install`，再重新编译。v3 要求 React Native 0.76 及以上。

v3 按名字分成独立的库，互不影响。缓存和设置分开，退出登录时可以只清缓存：

```ts
import { createAsyncStorage } from "@react-native-async-storage/async-storage";

const cache = createAsyncStorage("cache");
const settings = createAsyncStorage("settings");
```

对象要先 `JSON.stringify`，读出来再 `JSON.parse`。没有这个 key 时 `getItem` 得到 `null`。

```ts
await cache.setItem("user:1", JSON.stringify({ id: "1", name: "ada" }));

const raw = await cache.getItem("user:1");
const user = raw ? JSON.parse(raw) : null;

await cache.removeItem("user:1");
```

一次写多条用 `setMany`，一次读多条用 `getMany`。同一次调用要么全部成功，要么全部不生效。`getMany` 里不存在的 key 对应值是 `null`。

```ts
await cache.setMany({
  "user:1": JSON.stringify({ id: "1", name: "ada" }),
  feed: JSON.stringify([{ id: "p1" }]),
});

const rows = await cache.getMany(["user:1", "feed"]);
await cache.removeMany(["user:1", "feed"]);
```

`getAllKeys` 列出当前这个库里的 key。`clear` 清空这一整个库，`settings` 不受影响。
