# Next.js

> 面向前端开发者的 Next.js 核心原理剖析。围绕"一次页面访问到底发生了什么"这条主线，从渲染模型、组件体系、数据与缓存、导航与更新四个层面拆解 Next.js（App Router 架构）的设计思想与内部机制。

## Nextjs工程目录及各个文件作用

以 `create-next-app` 创建的 App Router + TypeScript 项目为基础，加上常见的业务目录，一个工程大致长这样（不是每一项都必须有）：

```text
my-app/
├── app/                    # 路由目录（App Router 核心）
│   ├── layout.tsx          # 根布局（必需）
│   ├── page.tsx            # 首页，对应 /
│   ├── loading.tsx         # 加载态
│   ├── error.tsx           # 错误兜底
│   ├── not-found.tsx       # 404 页面
│   ├── globals.css         # 全局样式
│   ├── favicon.ico         # 网站图标
│   ├── blog/
│   │   ├── page.tsx        # 对应 /blog
│   │   └── [id]/page.tsx   # 对应 /blog/:id
│   └── api/
│       └── posts/route.ts  # 接口，对应 /api/posts
├── components/             # 通用组件（约定俗成）
├── lib/                    # 工具函数、数据访问层（约定俗成）
├── public/                 # 静态资源，按原路径访问
├── proxy.ts                # 请求拦截（Next.js 15 及以前叫 middleware.ts）
├── instrumentation.ts      # 服务启动时的初始化（监控、链路追踪）
├── next.config.ts          # Next.js 配置
├── tsconfig.json           # TypeScript 配置与路径别名
├── package.json            # 依赖与脚本
├── eslint.config.mjs       # ESLint 配置
├── postcss.config.mjs      # PostCSS 配置（使用 Tailwind CSS 时）
├── next-env.d.ts           # 自动生成的类型声明，不要手改
├── .env.local              # 本地环境变量，不提交到 Git
└── .next/                  # 构建产物与缓存，不提交到 Git
```

如果创建项目时选择了 `src/` 目录，`app/`、`components/`、`lib/`、`proxy.ts` 放到 `src/` 下，`public/` 和各类配置文件仍留在根目录。

### 路由特殊文件

`app/` 下的文件夹决定 URL 路径，但只有放了 `page.tsx` 或 `route.ts`，这个路径才能被访问。

| 文件 | 作用 | 说明 |
| --- | --- | --- |
| `page.tsx` | 页面内容 | 当前路由独有的 UI |
| `layout.tsx` | 共享布局 | 包裹子路由，跳转时保留状态、不重新挂载；根布局必须包含 `<html>` 和 `<body>` |
| `template.tsx` | 模板 | 类似布局，但切换到不同子路由时会重新挂载 |
| `loading.tsx` | 加载态 | 自动用 `<Suspense>` 包裹页面 |
| `error.tsx` | 错误边界 | 必须是客户端组件；捕获不到同级 `layout.tsx` 的错误 |
| `global-error.tsx` | 全局错误兜底 | 处理根布局的错误，需要自带 `<html>` 和 `<body>` |
| `not-found.tsx` | 404 页面 | 调用 `notFound()` 时展示；根目录的还会处理未匹配的 URL |
| `default.tsx` | 并行路由兜底 | 插槽匹配不到内容时展示 |
| `route.ts` | 接口（Route Handler） | 不能和 `page.tsx` 放在同一级 |

同一路由段内，这些文件的嵌套关系如下：

```tsx
<Layout>
  <Template>
    <ErrorBoundary fallback={<Error />}>
      <Suspense fallback={<Loading />}>
        <ErrorBoundary fallback={<NotFound />}>
          <Page />
        </ErrorBoundary>
      </Suspense>
    </ErrorBoundary>
  </Template>
</Layout>
```

### 文件夹命名约定

| 写法 | 含义 | 示例 |
| --- | --- | --- |
| `blog` | 静态路由段 | `/blog` |
| `[id]` | 动态路由段 | `/blog/1` |
| `[...slug]` | 捕获所有子路径 | `/docs/a`、`/docs/a/b` |
| `[[...slug]]` | 可选捕获，父路径也能匹配 | `/docs`、`/docs/a/b` |
| `(marketing)` | 路由组，只用于归类，不出现在 URL 中 | `(marketing)/about` → `/about` |
| `_components` | 私有目录，不参与路由 | 放当前路由专用的组件 |
| `@modal` | 并行路由插槽，作为 props 传给父布局 | 仪表盘分区、弹窗 |
| `(.)photo` | 拦截路由，站内跳转时在当前布局里展示目标路由 | 点击缩略图弹出大图 |

### 环境变量

`.env`、`.env.local`、`.env.development`、`.env.production` 会被自动加载。变量默认只在服务端可读；加了 `NEXT_PUBLIC_` 前缀的变量会在构建时写进浏览器 JS，**不能放密钥**。

## 一、前言：Next.js 到底在解决什么问题

纯 React SPA 的默认工作方式是：服务器返回一个几乎空白的 HTML + 一个大 JS bundle，浏览器下载并执行 JS 后，页面才"活"起来。这带来三个天然短板：

1. **首屏白屏时间长**：HTML 里没有内容，用户要等 JS 下载、解析、执行、发请求、拿数据、渲染完整链路走完才能看到内容；
2. **SEO 不友好**：爬虫拿到的 HTML 接近空白，内容不可被索引；
3. **数据获取混乱**：组件里 useEffect 发请求，形成"瀑布式"请求链，页面越深请求越慢。

Next.js 的核心思路是：**把"渲染"和"数据获取"从浏览器搬到服务器，把"交互"留在浏览器**。它不是重新发明一个 UI 框架，而是在 React 之上补全了一整套"服务端优先"的工程体系：

- 服务端渲染（SSR）/ 静态生成（SSG）/ 增量再生（ISR）解决"HTML 里必须有内容"；
- React Server Components（RSC）解决"服务端渲染的组件如何与客户端交互组件协作"；
- 多层缓存解决"服务端渲染的开销如何摊薄"；
- 文件路由 + 预取解决"页面跳转如何做到秒开"。

一句话概括：**Next.js = React + 服务端渲染体系 + 缓存体系 + 路由与预取体系**。下面逐层拆解。

## 二、渲染模型：一个页面可以有几种"出生方式"

理解 Next.js 的第一步，是理解同一个页面在不同配置下，HTML 和 JS 的产生时机完全不同。

### 2.0 四种基础渲染模式

| 模式                | HTML 何时生成                 | 典型场景             | 关键特征                     |
| ------------------- | ----------------------------- | -------------------- | ---------------------------- |
| CSR（客户端渲染）   | 浏览器执行 JS 后              | 传统 SPA、后台系统   | 首屏依赖 JS，SEO 弱          |
| SSR（服务端渲染）   | 每次请求时，服务器现渲        | 个性化页面、实时数据 | 首屏有内容，服务器有开销     |
| SSG（静态生成）     | 构建时（build）               | 博客、文档、营销页   | 构建后零服务器成本，可走 CDN |
| ISR（增量静态再生） | 构建时生成 + 过期后后台重生成 | 电商商品页、新闻列表 | 静态的速度 + 动态的时效      |

Next.js 的演进方向非常清晰：**能静态就静态，必须动态才服务端渲染，交互才交给客户端**。App Router 中，页面默认是静态的（Server Component + 无动态数据 → 构建时预渲染），只有使用了动态数据、动态路由参数、cookies/headers 等"请求时信号"，才会自动转为动态渲染。

### 2.1 App Router页面何时动态渲染

判断依据可以收成一句：**构建时就能确定这份 HTML，就静态预渲染；必须看到这一次请求才能确定，就在请求到来时动态渲染。**

```tsx
// 仍然静态：没有请求时信息，构建时就能渲完
// app/about/page.tsx
export default async function Page() {
  const res = await fetch("https://api.example.com/posts", {
    cache: "force-cache", // 结果可在构建时取好并缓存
  });
  return <PostList posts={await res.json()} />;
}
```

**动态数据**：取数结果必须反映"此刻"，构建时定不下来。

```tsx
// 每次请求都重新取数 → 动态渲染
export default async function Page() {
  const res = await fetch("https://api.example.com/stock", {
    cache: "no-store",
  });
  return <Stock data={await res.json()} />;
}
```

**cookies / headers**：同一条路由，不同用户、不同请求头看到的内容不同，必须读到这一次请求。

```tsx
import { cookies, headers } from "next/headers";

export default async function Page() {
  const token = (await cookies()).get("token")?.value; // 登录态
  const lang = (await headers()).get("accept-language"); // 本次请求头
  const user = await getUser(token);
  return <Dashboard user={user} lang={lang} />;
}
```

**searchParams**：查询字符串只在请求到来时才存在。

```tsx
// 访问 /shop?sort=price&page=2 时才知道筛选条件 → 动态渲染
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; page?: string }>;
}) {
  const { sort, page } = await searchParams;
  return <Shop goods={await listGoods({ sort, page })} />;
}
```

**动态路由参数**：`[id]` 本身只表示路径可变。构建时能列出具体路径时，这些页面仍可预渲染；列不出、或渲染结果还依赖这次请求时，才转到请求时生成。

```tsx
// app/blog/[id]/page.tsx
// 构建时已知 id 列表，且内容只跟 id 有关 → 这些路径仍可静态生成
export async function generateStaticParams() {
  return [{ id: "1" }, { id: "2" }];
}

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Article post={await getPost(id)} />;
}
```

```tsx
// 动态段 + 请求时信号 → 同一篇文章也要按当前用户现渲
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const uid = (await cookies()).get("uid")?.value;
  return <Article post={await getPostForUser(id, uid)} />;
}
```

**显式声明**：不靠数据访问方式推断，直接要求每次请求都重新渲染。

```tsx
export const dynamic = "force-dynamic"; // 整页每次请求都重新渲染
export const revalidate = 0; // 不缓存渲染结果，按请求渲染
```

`'use client'` 只划分交互边界，不会单独把页面改成动态渲染。页面是否在请求时生成，看的是服务端渲染过程中有没有用到上面这些请求时信号。`draftMode()`、`connection()` 也属于同一类信号，一用上就会退出构建时预渲染。

### 2.2 静态渲染页面的完整时序

> App Router 里，静态渲染和动态渲染在浏览器侧几乎一样：先拿到带内容的 HTML，再下载 JS、水合。差别在服务端——**HTML 和 RSC Payload 是构建时就准备好的，还是这一次请求到来后才现算的**。

构建时：

1. Next.js 扫描路由，匹配到对应的 layout 与 page；
2. 执行服务端组件的渲染函数，`await` 可缓存的数据（例如 `force-cache` 的 fetch）；
3. 产出 **HTML** 和 **RSC Payload**，写入完整路由缓存。这一步对每个静态路径只做一次。

请求时，以访问 `/blog/123` 为例：

1. 浏览器请求 `/blog/123`；
2. 服务端匹配路由，直接取出构建时缓存的 HTML 与 RSC Payload，不再重新执行页面渲染；
3. 浏览器先用 HTML 立即绘制首屏（此时页面可见但不可交互）；
4. 浏览器下载客户端 JS，React 执行**水合（Hydration）**，把事件监听器挂到已有 DOM 上，页面"通电"；
5. 后续路由跳转不再刷新页面，由客户端 Router 接管。

```text
构建时：路由匹配 → 服务端组件渲染(取数) → HTML + RSC Payload → 写入缓存

请求时：请求 → 路由匹配 → 读取缓存中的 HTML + RSC Payload
                                              ↓
             浏览器：HTML 首屏绘制 → 下载 JS → 水合 → 可交互
```

若页面配置了 `revalidate`（ISR），请求仍先返回缓存结果。缓存过期后，这一次访问继续拿到旧内容，服务端在后台重新渲染，新结果准备好后替换缓存。

### 2.3 动态渲染页面的完整时序

页面用到了请求时信号，构建时无法确定最终 HTML。渲染推迟到请求到来之后，并且通常按这一次请求单独计算。

1. 浏览器请求 `/blog/123`，请求里带着本次的 cookie、请求头或查询参数；
2. Next.js 服务端匹配路由段（layout → page）；
3. 读取本次请求的信号，执行服务端组件的渲染函数，按需重新取数（可以是 async 函数，直接 await 数据）；
4. 服务端为这一次请求产出 **HTML**（给人看的快照）和 **RSC Payload**（给 React 用的"组件树说明书"，见第三章）；
5. 浏览器先用 HTML 立即绘制首屏（此时页面可见但不可交互）；
6. 浏览器下载客户端 JS，React 执行水合，页面"通电"；
7. 后续路由跳转不再刷新页面，由客户端 Router 接管。

```text
请求(含 cookie / headers / 查询参数)
  → 路由匹配
  → 读取本次请求信号
  → 服务端组件渲染(现取数)
  → HTML + RSC Payload
        ↓
浏览器：HTML 首屏绘制 → 下载 JS → 水合 → 可交互
```

### 2.4 流式渲染（Streaming）：不等等所有数据

传统 SSR 的痛点是"木桶效应"：页面里最慢的那个接口决定整页白屏时间。App Router 用 **Suspense + 流式响应** 解决这个问题：

- 服务端组件可以 `await` 慢数据，但被 `<Suspense fallback={...}>` 包裹的部分会先输出 fallback（骨架屏）；
- 服务器以流的方式分块（chunk）发送 HTML，快部分先渲染，慢部分数据就绪后追加；
- 用户感知：首屏秒出骨架 → 内容逐块填充，而不是整页干等。

```tsx
// app/blog/[id]/page.tsx
import { Suspense } from "react";
import { getPost, getComments } from "@/lib/data";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <article>
      <Suspense fallback={<h1>加载中...</h1>}>
        <PostContent id={id} /> {/* 内部 await getPost，慢也不阻塞外壳 */}
      </Suspense>
      <Suspense fallback={<p>评论加载中...</p>}>
        <Comments id={id} />
      </Suspense>
    </article>
  );
}
```

前端视角的关键认知：**Suspense 边界就是"流式分块"的边界**。边界外的内容先到达浏览器，边界内后到达；每个边界独立降级、独立填充，互不拖累。

## 三、RSC 与组件体系：服务端和客户端如何分工

### 3.1 两类组件，两个世界

App Router 中所有组件默认是 **Server Component（服务端组件）**；在文件顶部加 `'use client'` 后，该文件及其所有导入的子组件都进入 **Client Component（客户端组件）** 世界。

| 维度                      | Server Component         | Client Component                                 |
| ------------------------- | ------------------------ | ------------------------------------------------ |
| 运行位置                  | 服务器（构建时或请求时） | 浏览器                                           |
| 能否 async 取数           | 能，直接 await           | 不能直接 await，需 useEffect / SWR / React Query |
| 能否用 useState/useEffect | 不能                     | 能                                               |
| 能否访问 DOM/window       | 不能                     | 能                                               |
| 是否进 JS bundle          | 不进（代码可留服务端）   | 进，需下载水合                                   |
| 适用角色                  | 布局、静态内容、数据容器 | 按钮、表单、弹窗、一切交互                       |

核心原则：**交互边界尽量小**。不要把整页标成 `'use client'`，而应该把页面保持为服务端组件，只把真正需要交互的叶子节点（点赞按钮、搜索框）下沉为客户端组件。这样大部分 UI 的 JS 根本不需要发送到浏览器，包体积显著减小。

```tsx
// app/layout.tsx —— 布局默认是服务端组件
import Logo from "./logo"; // 服务端组件：async 取数后展示
import Search from "./search"; // 客户端组件：'use client'，有输入交互

async function getSearchPlaceholder() {
  const res = await fetch("https://api.example.com/search-placeholder");
  const data = await res.json();
  return data.placeholder as string; // 例如返回 "搜索 Next.js 文档"
}

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const placeholder = await getSearchPlaceholder();

  return (
    <nav>
      <Logo />
      {/* placeholder 是服务端取到的字符串，可以传给客户端组件 */}
      <Search placeholder={placeholder} />
    </nav>
  );
}
```

```tsx
// app/logo.tsx —— 服务端组件：可 async 取数，代码留在服务端
async function getSiteName() {
  const res = await fetch("https://api.example.com/site");
  const data = await res.json();
  return data.name as string;
}

export default async function Logo() {
  const name = await getSiteName();
  return <a href="/">{name}</a>;
}
```

```tsx
// app/search.tsx —— 客户端组件：需要状态和输入交互
"use client";

import { useState } from "react";

export default function Search({ placeholder }: { placeholder: string }) {
  const [keyword, setKeyword] = useState("");

  return (
    <input
      value={keyword}
      placeholder={placeholder}
      onChange={(event) => setKeyword(event.target.value)}
    />
  );
}
```

布局本身仍是服务端组件。它先在服务端请求 `placeholder`，再把返回的字符串传给 `Search`。`Logo` 的渲染结果直接进入页面，`Search` 作为客户端边界嵌入其中。浏览器拿到这段输入框的 HTML 后，再加载 `Search` 的 JS 并水合，输入框才真正可交互。

### 3.2 RSC Payload：两个世界之间的"协议"

服务端组件渲染的结果不是 HTML 字符串，而是一种叫 **RSC Payload（React Server Component Payload）** 的紧凑序列化格式。 包含：

1. 服务端组件的渲染结果（已渲染的 UI 描述）；
2. 客户端组件的**占位符** + 对应 JS 文件的引用 + 来自服务端组件传进来的props(必须可序列化，函数、Symbol 等传不过去)

浏览器端 React 拿到 RSC Payload 后，用它来协调（reconcile）客户端与服务端组件树：服务端部分直接采用，客户端部分等自己的 JS 加载后渲染并水合

这解释了两个常见现象：

- **为什么服务端组件里 `console.log` 在浏览器控制台看不到**——它压根没在浏览器执行；
- **为什么给客户端组件传函数会报错**——RSC Payload 是序列化数据，函数无法跨边界传递，只能用 Server Actions 或 API 路由回传。

#### 1. 服务端组件渲染产出

`Logo` 在服务端执行完毕后，组件函数本身不会发给浏览器。留下的是已经算好的 UI 描述，写入 RSC Payload：

```text
// 产出1-UI 描述
// ["$", 类型, key, props]
["$", "a", null, { "href": "/", "children": "知识库" }]
```

#### 2. 客户端组件在服务端构建时产出

- 静态页面在构建时留下模块引用和占位符，同时预渲染出初始 HTML；
- 动态页面则在请求时产出同样结构的结果。

`Search` 的交互代码不在服务端执行。

```text
// 产出1-模块引用:
// I 行记录客户端模块：模块 id、需要下载的 JS chunk、导出名称
1:I["./search.tsx", ["static/chunks/search.js"], "default"]

// 产出2-占位符
// "$L1" 是占位符，指向第 1 行的客户端模块
// 产出3-props， 里是服务端请求返回的 placeholder，序列化后的字符串
["$", "$L1", null, { "placeholder": "搜索 Next.js 文档" }]

// 产出4-html字符串
<input placeholder="搜索 Next.js 文档" value="" />
```

### 3.3 水合（Hydration）：静态 HTML 如何"通电"

水合是 React 把事件处理程序附加到服务器输出的静态 DOM 上的过程。前端必须理解它的两个代价：

1. **水合要求服务端 HTML 与客户端首次渲染结果一致**。服务端用 `Math.random()`、`Date.now()`、读取 `window` 等产生随机/环境相关输出，就会触发水合不匹配（hydration mismatch），React 可能整棵子树丢弃重渲；
2. **水合期间页面"可见但不可点"**。水合是纯 CPU 工作，JS 越大水合越久，这段时间的交互丢失叫 TTI（Time to Interactive）延迟。

规避手段：随机内容放进客户端组件并配合 `suppressHydrationWarning` 或延迟到 useEffect；`'use client'` 组件内部渲染逻辑保证首次渲染确定性；大列表考虑 `use client` 边界内再拆分。

### 3.4 Server Actions：客户端调服务端的"正式通道"

既然函数不能跨边界传，Next.js 提供了 Server Actions：在文件里加 `'use server'`，导出的异步函数会被编译器转换成"服务端函数引用"，客户端组件可以像调普通异步函数一样调用它，实际执行发生在服务端。

```ts
// app/actions.ts
"use server";
export async function likePost(id: string) {
  await db.likes.create({ postId: id });
  revalidateTag("post-" + id); // 让相关缓存失效，页面数据自动更新
}
```

```tsx
// app/ui/like-button.tsx
"use client";
import { likePost } from "../actions";
export function LikeButton({ id }: { id: string }) {
  return <button onClick={() => likePost(id)}>点赞</button>;
}
```

原理上，Server Action 被编译为一个 POST 接口 + 客户端 stub：调用时 React 发送表单数据到服务端，服务端执行后返回新的 RSC Payload，客户端据此更新 UI。它把"API 路由 + fetch + 重新取数"三步合并成一步，是 App Router 时代数据 mutations 的推荐姿势。

## 四、数据获取与四层缓存体系

### 4.1 服务端取数：async 组件 + fetch

服务端组件可以直接写成 `async` 函数，在组件里 `await` 数据，不需要 `useEffect`，也不需要先写一个 API 路由。

```mermaid
flowchart LR
    A["请求到达 / 构建预渲染"] --> B["执行 async 服务端组件"]
    B --> C["await fetch 或查询数据库"]
    C --> D["拿到数据，渲染 UI"]
    D --> E["输出 HTML + RSC Payload"]
    E --> F["浏览器展示页面"]
```

多个请求之间没有依赖时，应当并行发起，避免形成瀑布：

```tsx
export default async function Page() {
  // 两个请求同时发出，总耗时取决于较慢的那个
  const [user, posts] = await Promise.all([getUser(), getPosts()]);
  return <Profile user={user} posts={posts} />;
}
```

### 4.2 四层缓存总览

一次页面访问会依次经过这些缓存，任意一层命中，就不用继续往下走：

```mermaid
flowchart TD
    Start(["用户访问页面"]) --> RC{"① Router Cache<br/>浏览器里有这段路由吗？"}
    RC -- "命中" --> Show(["展示页面"])
    RC -- "未命中" --> FRC{"② Full Route Cache<br/>服务端有渲染好的页面吗？"}
    FRC -- "命中" --> Return["返回 HTML / RSC Payload"]
    FRC -- "未命中或动态路由" --> Render["渲染服务端组件"]
    Render --> RM{"③ Request Memoization<br/>本次渲染请求过吗？"}
    RM -- "命中" --> Data["拿到数据"]
    RM -- "未命中" --> DC{"④ Data Cache<br/>有可用的缓存数据吗？"}
    DC -- "命中" --> Data
    DC -- "未命中" --> Source[("接口 / 数据源")]
    Source -- "按缓存策略写入 Data Cache" --> Data
    Data --> Done["生成 HTML / RSC Payload<br/>静态路由写入 Full Route Cache"]
    Done --> Return
    Return -- "写入 Router Cache" --> Show
```

图中是主流程。数据或页面超过 `revalidate` 时间后，会先返回旧内容，同时在后台更新。

这四层缓存的对象不一样：Request Memoization 和 Data Cache 缓存接口数据，Full Route Cache 和 Router Cache 缓存页面渲染结果。

| 层级 | 缓存什么 | 存在哪里 | 能复用多久 | 何时失效 |
| --- | --- | --- | --- | --- |
| Request Memoization（请求记忆化） | 同一次渲染里，相同 `fetch` 的返回结果 | 服务端内存 | 只在这一次渲染中 | 本次渲染结束就清空 |
| Data Cache（数据缓存） | `fetch` 拿到的接口数据 | 服务端持久化 | 跨请求、跨部署 | 到达 revalidate 时间，或手动失效 |
| Full Route Cache（完整路由缓存） | 整页已经渲染好的 HTML 和 RSC Payload | 服务端持久化 | 跨请求，直到页面需要重渲 | 数据变化、`revalidatePath`，或重新部署 |
| Router Cache（路由器缓存） | 浏览器已经拿到的各路由段 RSC 数据 | 浏览器内存 | 当前这次页面会话 | 刷新页面、超时，或重新预取 |

可以按这个顺序记：接口数据先进入数据缓存，页面渲染结果再进入完整路由缓存，浏览器再留下一份路由数据，下次跳转时直接使用。

### 4.3 fetch 的三种缓存策略

App Router 中 `fetch` 被扩展了缓存语义（默认 `force-cache`）：

```ts
// 策略一：永久缓存 —— 极少变更的内容（文章正文、商品详情）
await fetch(url, { cache: "force-cache" });

// 策略二：定时再生 —— 周期性更新的内容（排行榜、汇率）
await fetch(url, { next: { revalidate: 60 } }); // 60 秒内用缓存，过期后台更新

// 策略三：不缓存 —— 实时性要求高的内容（用户通知、库存）
await fetch(url, { cache: "no-store" });
```

前端常见误区：以为"SSR 就是每次请求都重新取数"。实际上默认策略下，静态路由构建时取数并缓存，运行时直接吐缓存；只有 `no-store` 或动态信号才会让每次请求真正打到上游。**"页面是动态的还是静态的"由数据访问方式决定，而不是由路由写法决定。**

### 4.4 手动失效：revalidatePath 与 revalidateTag

数据变更后，主动通知缓存失效，是 ISR 模式闭环的关键：

```ts
import { revalidatePath, revalidateTag } from "next/cache";

revalidatePath("/blog/123"); // 让某条路由的缓存失效
revalidateTag("post-123"); // 让打了同一标签的所有数据缓存失效
```

失效不是"立刻重建页面"，而是标记过期：下一次请求命中时触发后台重新渲染（ISR 的 stale-while-revalidate 语义），旧内容先顶上去，新内容准备好后无缝替换。

## 五、路由与导航：为什么跳转能"秒开"

### 5.1 文件路由与路由段

App Router 用文件系统约定路由：`app/blog/[id]/page.tsx` 对应 `/blog/:id`。一个 URL 被拆成多个**路由段（segment）**，每段可以有自己的 `layout.tsx`、`page.tsx`、`loading.tsx`、`error.tsx`。布局嵌套渲染，跳转时只替换发生变化的叶子段，外层布局保持不动——这是"页面切换不闪屏、滚动位置不丢"的结构基础。

动态段参数在新一代版本中是异步的（Promise），需要 await：

```tsx
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params; // 读取动态路由参数
}
```

### 5.2 预取（Prefetch）：把未来的页面提前搬进缓存

`<Link>` 默认对"视口内且大概率会被点击"的链接做预取：浏览器空闲时，提前请求目标路由的 RSC Payload 并写入 Router Cache。用户真正点击时，数据已在内存，导航近乎瞬时完成。

```tsx
import Link from 'next/link'
<Link href="/blog/123">读文章</Link>   {/* 默认预取 */}
<Link href="/admin" prefetch={false}>后台</Link>   {/* 可关闭 */}
```

配合 `loading.tsx`（导航即展示加载态）与 `Suspense`（流式填充），Next.js 把"导航反馈"做成了三层体验：点击立刻有 loading → RSC 数据到达后流式填充 → 完整页面就绪。

### 5.3 客户端导航与服务器导航

- **客户端导航**（Link / router.push）：不刷新页面，客户端 Router 请求目标路由的 RSC Payload，在内存中完成组件树切换；
- **服务器导航**（`<a href>` 原生链接、`router.refresh()`、redirect 到外部）：浏览器整页重新加载，走完整 SSR 流程。

`router.refresh()` 的特殊之处：不改变 URL，但让服务端重新渲染当前路由并合并结果——适合"服务端数据变了，想拉最新状态"的场景。

## 六、服务端能力边界：API 路由与 Middleware

### 6.1 API 路由：后端逻辑的官方入口

`app/api/**/route.ts` 是标准的 Route Handler，可以处理任意 HTTP 方法，用于对第三方 API 做代理、聚合、鉴权：

```ts
// app/api/aggregate/route.ts
export async function GET() {
  const [a, b] = await Promise.all([fetchA(), fetchB()]);
  return Response.json({ a, b }); // 浏览器只看到一个接口，瀑布在服务端并行消化
}
```

前端收益：把"浏览器串行调 5 个接口"变成"浏览器调 1 个接口、服务端并行调 5 个"，网络往返从 5 次降为 1 次，且第三方密钥永远不出服务端。

### 6.2 Middleware：请求进入渲染前的"拦截器"

`middleware.ts` 运行在 Edge 运行时，在页面渲染之前执行，可以改写请求/响应、做鉴权跳转、A/B 分流、多语言路由：

```ts
import { NextResponse } from "next/server";
export function middleware(req: Request) {
  const token = req.cookies.get("token");
  if (!token && req.nextUrl.pathname.startsWith("/dashboard")) {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next(); // 放行
}
```

注意：Middleware 是"边缘网关"，不是应用代码的一部分——它不能访问数据库连接池等 Node 重能力，适合轻量、无状态的前置逻辑。

## 七、构建与产物：前端工程师的"编译视角"

从构建管线看，`next build` 做了四件事：

1. **路由分析**：扫描 app 目录，确定每条路由的渲染类型（静态 / 动态）——构建日志里的 `○ Static` / `ƒ Dynamic` 就是最终判决；
2. **服务端编译**：Server Component 代码被编译成服务端可执行产物，客户端组件代码被打包、分 chunk、加哈希；
3. **预渲染**：静态路由在构建时执行渲染，产出 HTML + RSC Payload 存入缓存；
4. **Manifest 生成**：产出客户端路由清单与资源映射，供运行时按需加载。

部署形态上，静态产物可以整体丢 CDN（零服务器），动态部分需要 Node 运行时（自托管或 Vercel 等平台）。这解释了 Next.js 的成本模型：**静态比例越高，越接近纯前端项目的部署成本；动态比例越高，越接近传统后端服务。**

## 八、性能心智模型：前端该盯哪些指标

把前面所有机制映射到性能指标上，形成一张排查地图：

| 指标   | 含义           | 对应的 Next.js 优化手段                                                 |
| ------ | -------------- | ----------------------------------------------------------------------- |
| LCP    | 最大内容绘制   | SSR/SSG 让首屏 HTML 带内容；图片用 next/image；慢块用 Suspense 先出骨架 |
| FCP    | 首次内容绘制   | 静态生成 + CDN；减少服务端串行 await                                    |
| TTI    | 可交互时间     | 缩小 'use client' 边界，减少水合工作量                                  |
| INP    | 交互到下次绘制 | 避免长任务阻塞主线程；服务端处理重逻辑                                  |
| 包体积 | JS 下载量      | 服务端组件不进 bundle；next/dynamic 懒加载；next.config 分析 bundle     |

三条经验法则：

1. **首屏内容问题找渲染模式**（能不能静态？数据能不能并行？慢块有没有 Suspense？）；
2. **交互卡顿问题找水合与包体积**（'use client' 是不是标大了？有没有把图表库整个水合进首屏？）；
3. **数据陈旧问题找缓存策略**（该 no-store 的有没有 force-cache？变更后有没有 revalidateTag？）。

## 九、常见误区速查

| 误区                            | 真相                                                         |
| ------------------------------- | ------------------------------------------------------------ |
| "App Router 的页面都是 SSR"     | 默认静态优先，只有动态数据/动态信号才转动态渲染              |
| "服务端组件和 SSR 是一回事"     | SSR 是"HTML 提前渲染"的总称；RSC 是组件级分工，两者正交      |
| "'use client' 加在组件函数上方" | 必须加在文件顶部、所有 import 之前，作用于整个模块图         |
| "客户端组件不能拿服务端数据"    | 可以通过 props 接收服务端数据（必须可序列化）                |
| "fetch 默认不缓存"              | App Router 默认 force-cache，这是新手数据"不更新"的头号原因  |
| "next/image 只是 img 标签封装"  | 它背后是按需优化服务：尺寸裁剪、格式转换、懒加载、LCP 预加载 |
| "middleware 可以连数据库"       | Edge 运行时能力受限，重逻辑应放在服务端组件或 API 路由       |

## 十、总结：一张图记住 Next.js

```text
                    ┌────────────── 服务端 ──────────────┐
  浏览器请求 ──────▶ │ Middleware(边缘拦截)                │
                    │   ↓                                │
                    │ 路由段渲染：Server Components       │
                    │   ├─ async 取数（并行）             │
                    │   └─ fetch → 数据缓存 → 路由缓存     │
                    │   ↓                                │
                    │ 产出 HTML + RSC Payload（流式）      │
                    └───────────────┬────────────────────┘
                                    ↓
                    ┌────────────── 浏览器 ──────────────┐
                    │ HTML 首屏绘制（可见）                │
                    │   ↓                                │
                    │ 下载 JS → 水合客户端组件（可交互）    │
                    │   ↓                                │
                    │ Router Cache + 预取 → 后续导航秒开   │
                    │ Link / Server Actions / refresh      │
                    └────────────────────────────────────┘
```

回到最初的问题：Next.js 的核心原理就是**"内容在服务端出生，交互在客户端通电，缓存在两层摊薄成本，预取让跳转失去等待"**。前端工程师使用它时的心智负担，本质上只有一个——**想清楚每一块 UI 属于哪个世界（服务端还是客户端），以及每一份数据应该活在哪一层缓存里**。把这两件事想明白，App Router 的几乎所有行为都可以被准确预测。
