# Redis

> 内存里的数据结构服务器：读写极快，适合做**缓存、会话、计数、锁**和**轻量消息队列**。数据以 key 组织，常用类型包括 String、Hash、List、Set、Sorted Set、**Stream**。

---

## 1. 启动

本地练手用 Docker 最快：

```bash
docker run -d --name redis -p 6379:6379 redis:7
docker exec -it redis redis-cli
```

```text
PING          → PONG
SET hello world
GET hello     → "world"
```

连接串一般写成：

```env
REDIS_URL=redis://127.0.0.1:6379
# 有密码：redis://:password@127.0.0.1:6379/0
# TLS：rediss://...
```

最后的 `/0` 是逻辑库编号。业务 key 用 `业务:实体:id` 这种前缀，例如 `post:slug:hello`，方便排查和批量删。

---

## 2. 常用数据类型

| 类型       | 像什么                    | 典型用途               | 常用命令                        |
| ---------- | ------------------------- | ---------------------- | ------------------------------- |
| String     | 字符串 / 数字 / JSON 文本 | 缓存、计数、锁         | `SET` `GET` `INCR` `SETEX`      |
| Hash       | 字段字典                  | 用户资料、配置片段     | `HSET` `HGET` `HGETALL`         |
| List       | 双向链表                  | 简单队列、最新 N 条    | `LPUSH` `RPOP` `LRANGE`         |
| Set        | 无序去重集合              | 标签、共同好友         | `SADD` `SISMEMBER` `SINTER`     |
| Sorted Set | 按 score 排序的集合       | 排行榜、延时任务       | `ZADD` `ZRANGE` `ZRANGEBYSCORE` |
| Stream     | 只追加日志                | 事件、任务队列、消费组 | `XADD` `XREADGROUP` `XACK`      |

String 上缓存 JSON：

```bash
SET post:1 '{"title":"hi"}' EX 60     # 60 秒后过期
GET post:1
TTL post:1                            # 剩余秒数；-1 永不过期，-2 key 不存在
INCR page:views:home                  # 原子 +1
```

过期是 Redis 做缓存的默认手段。`SET key value EX 60` 写入和过期一次完成。

Hash 适合「一个对象多个字段」：

```bash
HSET user:42 name Ada role admin
HGET user:42 name
HGETALL user:42
```

List 当队列：左边进、右边出（或反过来）。适合**一条消息只被一个消费者拿走**的简单任务。需要消费确认、失败重试和历史回放时，用后面的 Stream。

```bash
LPUSH jobs '{"id":1}'
BRPOP jobs 5                          # 最多等 5 秒；阻塞命令要独占连接
```

Sorted Set 排行榜：

```bash
ZADD rank 100 alice 80 bob
ZREVRANGE rank 0 9 WITHSCORES         # 分数从高到低前 10
```

---

## 3. key、过期与删除

```bash
EXISTS post:1
DEL post:1
EXPIRE post:1 60
PERSIST post:1                        # 去掉过期时间
SCAN 0 MATCH post:* COUNT 100         # 生产扫 key 用 SCAN；KEYS * 会卡住实例
```

缓存更新的常见写法：**读时写入，改数据时删 key**（下次读再回源）。先删缓存再改库、或先改库再删缓存，都可能短暂脏读；对大多数读多写少接口，**改库后删缓存**就够用。

内存满了会按 `maxmemory-policy` 淘汰。缓存场景常用 `allkeys-lru`；会话、锁、Stream 这些**不能随便丢**的 key，淘汰策略要单独想清楚，或干脆和纯缓存拆实例。

---

## 4. Node 接入

```bash
npm i ioredis
```

`ioredis` 自带 TypeScript 类型，创建后会自动连上。

`src/redis.ts`：

```ts
import Redis from "ioredis";

export const redis = new Redis(
  process.env.REDIS_URL ?? "redis://127.0.0.1:6379",
  {
    maxRetriesPerRequest: 2,
  },
);

redis.on("error", (err) => {
  console.error("redis error", err);
});

export async function cacheGet<T>(key: string): Promise<T | null> {
  const raw = await redis.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function cacheSet(
  key: string,
  value: unknown,
  ttlSec = 60,
): Promise<void> {
  await redis.set(key, JSON.stringify(value), "EX", ttlSec);
}

export async function cacheDel(...keys: string[]): Promise<void> {
  if (keys.length) await redis.del(...keys);
}
```

详情接口里先读缓存，未命中再查库并回填：

```ts
const key = `post:slug:${slug}`;
const cached = await cacheGet<Post>(key);
if (cached) return res.json(cached);

const post = await prisma.post.findUnique({ where: { slug } });
if (!post) return res.status(404).json({ error: "not found" });

await cacheSet(key, post, 60);
res.json(post);
```

更新或删除后：`await cacheDel(`post:slug:${post.slug}`)`。进程退出时 `await redis.quit()`（`disconnect()` 会直接掐连接）。

### 官方客户端 `redis`（对照）

```ts
import { createClient } from "redis";

const client = createClient({ url: process.env.REDIS_URL });
client.on("error", (err) => console.error("redis error", err));
await client.connect();

await client.set("hello", "world", { EX: 60 });
const v = await client.get("hello");
await client.close();
```

node-redis 方法名是驼峰（`hSet`、`xAdd`）；ioredis 跟 CLI 一样小写（`hset`、`xadd`）。选一个贯穿项目即可。

### 阻塞命令单独开连接

`BRPOP`、`XREAD` / `XREADGROUP` 带 `BLOCK` 时会占住这条 TCP 连接，同一客户端上的其它命令会排队。HTTP 服务里：业务读写用共享 `redis`，阻塞消费用 `redis.duplicate()`。

```ts
const blocker = redis.duplicate();
const job = await blocker.brpop("jobs", 5);
```

### 简单锁

多进程同时做一件事时，用「SET 成功才算拿到锁」：

```ts
const token = crypto.randomUUID();
const ok = await redis.set("lock:job:1", token, "EX", 10, "NX");
if (ok !== "OK") throw new Error("busy");

try {
  // 临界区
} finally {
  // 只删自己的锁，避免过期后误删别人的
  const lua = `
    if redis.call('GET', KEYS[1]) == ARGV[1] then
      return redis.call('DEL', KEYS[1])
    end
    return 0
  `;
  await redis.eval(lua, 1, "lock:job:1", token);
}
```

这是单实例上的短锁。要跨 Redis 主从做强一致锁，看官方 Redlock 说明，多数业务并不需要。

---

## 5. Redis Stream

Stream 是**只追加的日志**：每条记录有单调递增的 ID（`毫秒时间戳-序号`），字段是扁平的 `field → value`（值都是字符串）。适合：

- 业务事件（下单、支付、发货）
- 后台任务队列（要重试、要确认）
- 多组消费者各自按自己的进度读同一份历史

和另外两种「消息」手段对照：

|                     | Pub/Sub  | List 队列                | Stream                        |
| ------------------- | -------- | ------------------------ | ----------------------------- |
| 消息是否落盘/可回放 | 发出即丢 | 弹出即没（未消费的还在） | 留下，可按 ID 重读            |
| 多个订阅者          | 人人一份 | 一条只给一个消费者       | **不同消费组**各读一份        |
| 组内负载均衡        | 无       | 天然一人一条             | **同一组内**拆给多个消费者    |
| 处理失败            | 没了     | 自己把任务塞回去         | 未 ACK 的留在 PEL，可认领重试 |

### 5.1 写入与按范围读

```bash
XADD orders:events * type order.placed orderId o-1 amount 49.50
# 返回类似 1716998413541-0 ，* 表示让 Redis 自动生成 ID

XLEN orders:events
XRANGE orders:events - +              # 从头到尾；生产务必加 COUNT
XRANGE orders:events - + COUNT 20
XREVRANGE orders:events + - COUNT 5   # 最新 5 条
```

`XREAD` 可以阻塞等新消息，适合**一个消费者从头跟到尾**：

```bash
XREAD COUNT 10 BLOCK 5000 STREAMS orders:events $
# $ 表示「从现在起的新消息」；换成 0-0 则从最早开始
```

Stream 默认一直增长。写入时顺手裁剪：

```bash
XADD orders:events MAXLEN ~ 10000 * type order.placed orderId o-2
XTRIM orders:events MAXLEN ~ 10000
```

`~` 表示近似裁剪，按内部宏节点整块删，比精确 `MAXLEN` 便宜。保留条数是护栏，慢消费者要盯着，避免还没处理就被裁掉。

### 5.2 消费组：多人协作处理

消费组记住两件事：

1. **last-delivered-id**：这组已经把消息发到哪了
2. **PEL**（Pending Entries List）：已经交给某个消费者、但还没 `XACK` 的消息

同一组里，一条消息只给一个消费者；不同组互不影响，适合「通知服务」和「统计服务」各读全量。

```text
XADD  →  Stream
              ├─ group notifications   worker-a / worker-b   （组内分活）
              └─ group analytics       worker-c              （自己读全量）
```

```bash
# 组不存在时连 key 一起建；0 表示从现有历史开始，改成 $ 则只消费之后的新消息
XGROUP CREATE orders:events notifications 0 MKSTREAM

# > 表示「本组还没发给任何人的新消息」
XREADGROUP GROUP notifications worker-a COUNT 10 BLOCK 5000 STREAMS orders:events >

# 处理成功再确认
XACK orders:events notifications 1716998413541-0

XPENDING orders:events notifications     # 谁还没 ACK、积压多少
XINFO GROUPS orders:events
```

消费者崩溃或处理太慢时，消息会停在它的 PEL。别的消费者用 `XAUTOCLAIM` 把**空闲超过一段时间**的消息认领过来，再处理并 ACK：

```bash
XAUTOCLAIM orders:events notifications worker-b 60000 0-0 COUNT 10
# 60000 = 空闲至少 60 秒才认领，避免把还在干活的消费者抢走
```

投递语义是 **至少一次**：ACK 之前进程挂了，消息还会再来。业务处理要做成幂等（按 `orderId` 查是否已处理）。

重启后的同一消费者，先用自己的名字把 ID 从 `0` 读一遍 PEL，把上次没 ACK 的做完，再改用 `>` 拉新消息。

### 5.3 Node 里的生产者 / 消费者

生产者可以放在 API 进程；解析函数、建组、消费循环、认领放进同一个 worker 文件。ioredis 的 Stream 返回值是嵌套数组，先收成对象再给业务用：

```ts
function fieldsToObject(flat: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i + 1 < flat.length; i += 2) out[flat[i]] = flat[i + 1];
  return out;
}
```

生产者（共享连接即可）：

```ts
import { redis } from "./redis.js";

const STREAM = "orders:events";

export async function publishOrderEvent(
  type: string,
  payload: Record<string, string>,
) {
  return redis.xadd(
    STREAM,
    "MAXLEN",
    "~",
    "10000",
    "*",
    "type",
    type,
    ...Object.entries(payload).flat(),
  );
}
```

消费组只需建一次；重复创建会报 `BUSYGROUP`，启动时忽略即可：

```ts
export async function ensureGroup(group: string) {
  try {
    await redis.xgroup("CREATE", STREAM, group, "0", "MKSTREAM");
  } catch (err) {
    if (!(err instanceof Error) || !err.message.includes("BUSYGROUP"))
      throw err;
  }
}
```

消费者进程：阻塞读走独立连接，ACK 仍走共享连接。

```ts
import { redis } from "./redis.js";

const STREAM = "orders:events";
const GROUP = "notifications";
const CONSUMER = process.env.CONSUMER_NAME ?? "worker-a";

async function handle(id: string, fields: Record<string, string>) {
  console.log(id, fields);
  // 写库、发邮件……按业务 ID 做成幂等
}

async function consumeForever() {
  await ensureGroup(GROUP);
  const blocker = redis.duplicate();

  while (true) {
    const raw = await blocker.xreadgroup(
      "GROUP",
      GROUP,
      CONSUMER,
      "COUNT",
      10,
      "BLOCK",
      5000,
      "STREAMS",
      STREAM,
      ">",
    );

    if (!raw) continue; // BLOCK 超时，没有新消息

    for (const [, entries] of raw as [string, [string, string[]][]][]) {
      for (const [id, flat] of entries) {
        const fields = fieldsToObject(flat);
        try {
          await handle(id, fields);
          await redis.xack(STREAM, GROUP, id);
        } catch (err) {
          console.error("handle failed", id, err);
          // 不 ACK：留在 PEL，等重试或 XAUTOCLAIM
        }
      }
    }
  }
}
```

定期认领卡住的消息（和消费循环放在同一进程）：

```ts
async function claimIdle() {
  const result = await redis.xautoclaim(
    STREAM,
    GROUP,
    CONSUMER,
    60_000,
    "0-0",
    "COUNT",
    10,
  );
  const entries =
    (result as [string, [string, string[]][], string[]?])[1] ?? [];
  const deleted = (result as [string, unknown, string[]?])[2] ?? [];
  if (deleted.length) console.error("trimmed before claim", deleted);

  for (const [id, flat] of entries) {
    try {
      await handle(id, fieldsToObject(flat));
      await redis.xack(STREAM, GROUP, id);
    } catch (err) {
      console.error("claim handle failed", id, err);
    }
  }
}

void consumeForever();
setInterval(() => {
  void claimIdle();
}, 30_000);
```

`xreadgroup` 在 ioredis 里超时返回 `null`，有数据时形状是：

```text
[
  [ streamKey, [ [ id, [field, value, field, value, ...] ], ... ] ]
]
```

多开几个消费者时，**每个进程一个不同的 `CONSUMER` 名**，并各自 `duplicate()` 出阻塞连接。组不变，活会自动拆开。

node-redis 对应写法：

```ts
await client.xAdd(
  STREAM,
  "*",
  { type: "order.placed", orderId: "o-1" },
  {
    TRIM: { strategy: "MAXLEN", strategyModifier: "~", threshold: 10000 },
  },
);
await client.xGroupCreate(STREAM, GROUP, "0", { MKSTREAM: true });
const res = await blocker.xReadGroup(
  GROUP,
  CONSUMER,
  [{ key: STREAM, id: ">" }],
  {
    COUNT: 10,
    BLOCK: 5000,
  },
);
await client.xAck(STREAM, GROUP, id);
```

---

## 6. 和 Express 放在一起

API 进程只负责读写缓存、以及 `XADD` 投递任务；耗时处理放到单独的 worker 进程跑上面的消费循环。这样 HTTP 不被 `BLOCK` 拖住，挂了 worker 消息也还在 Stream 里。

探活可以分两层：`/health` 只看进程；`/ready` 里 `await redis.ping()`，编排系统用 ready 判断能不能接流量。

---

## 7. 易踩坑

1. **把 Redis 当唯一数据库**：默认内存存储，要持久化就打开 RDB / AOF，并接受重启丢最近一小段的风险。订单等主数据放 PostgreSQL，Redis 做加速和队列。
2. **没有过期的缓存 key**：内存只涨不降；写入时带上 `EX` / `PX`。
3. **生产环境 `KEYS *`**：改用 `SCAN`。
4. **大 JSON、大 key**：单次 `GET` 会堵住其它请求；对象拆 Hash，列表分页。
5. **阻塞命令占用共享连接**：`BRPOP` / `XREADGROUP BLOCK` 用 `duplicate()`。
6. **消费了不 `XACK`**：PEL 一直涨，重启后重复处理；失败可以不 ACK，成功必须 ACK。
7. **Stream 从不裁剪**：磁盘/内存被事件日志吃满；`XADD` 带 `MAXLEN ~`。
8. **处理逻辑不幂等**：至少一次投递下，同一 `orderId` 可能进 `handle` 两次。
9. **连接没监听 `error`、退出没 `quit`**：进程里未处理的 error 事件会直接崩；滚动发布时连接泄漏。

---

## 对照

| 需求                           | 用什么                 |
| ------------------------------ | ---------------------- |
| 接口缓存、验证码、限流计数     | String + TTL           |
| 登录会话                       | Hash 或 String，设过期 |
| 排行榜                         | Sorted Set             |
| 实时推送、允许丢               | Pub/Sub                |
| 简单任务、允许自己做重试       | List + `BRPOP`         |
| 要确认、重试、多组订阅、可回放 | **Stream + 消费组**    |

命令细节以 [Redis 文档](https://redis.io/docs/latest/) 为准；Stream 总览见 [Redis Streams](https://redis.io/docs/latest/develop/data-types/streams/)。
