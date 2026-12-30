# TanStack Query

组件里用 `useEffect` 取数，要自己写 `loading`、`error`、重试、缓存、防重复请求。TanStack Query 把这些接管，它管的是**服务端状态**：一份服务端数据在前端的缓存副本。本地的开关、表单输入这类 UI 状态不归它管。

## 接入

```tsx
// main.tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 2,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>,
);
```

`QueryClient` 持有所有缓存和默认配置，整个应用一个；SSR 下每个请求一个（见后文）。

## useQuery

```tsx
import { useQuery } from "@tanstack/react-query";

function TodoList() {
  const { data, isPending, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["todos"],
    queryFn: async () => {
      const res = await fetch("/api/todos");
      if (!res.ok) throw new Error("请求失败"); // 非 2xx 要自己抛错
      return res.json();
    },
    select: (list) => list.filter((item) => !item.done), // 派生数据，不影响缓存里存的原数据
  });
}
```

- v5 用对象参数，`queryKey` 和 `queryFn` 必填。
- `queryFn` 失败要让 Promise reject，才会进重试和 error。返回 `undefined` 也会被当成错误。
- 状态区分：`isPending` 是首次还没有数据；`isFetching` 是正在请求（包括后台刷新）；`isLoading = isPending && isFetching`。
- 后台刷新时旧 `data` 还在，页面不会闪 loading，只在请求回来时替换。
- v5 去掉了 `useQuery` 的 `onSuccess` / `onError`。数据处理写进 `queryFn` 或 `select`，依赖数据的副作用放 `useEffect`。

## queryKey

`queryKey` 是这条缓存的身份标识。数组会被稳定序列化成 key，变化时自动按新 key 重新请求。

```ts
// 参数一定要放进 key，否则换个 id 还会读到上一个 id 的缓存
useQuery({ queryKey: ["todo", id], queryFn: () => fetchTodo(id) });

// 前缀匹配
queryClient.invalidateQueries({ queryKey: ["todo"] }); // 命中 ["todo", 1]、["todo", 2]...
```

- 结构一般是 `["资源", ...参数]`，比如 `["todos", { page, status }]`。
- 手写容易拼错，集中放一个工厂：

```ts
export const todoKeys = {
  all: ["todos"] as const,
  list: (params: { page: number }) => [...todoKeys.all, params] as const,
  detail: (id: string) => ["todo", id] as const,
};
```

- 对象键的顺序无关，但 `undefined`、函数会丢。`queryFn` 依赖的外部变量要放进 key，或者用 `enabled` 控制。

## staleTime 和 gcTime

| 配置         | 默认值        | 含义                                              |
| ------------ | ------------- | ------------------------------------------------- |
| `staleTime`  | `0`           | 数据新鲜多久。0 表示拿到就算旧，命中缓存也可能重取 |
| `gcTime`     | `5 * 60_000`  | 没有组件订阅后，缓存保留多久，过期删除            |

- `staleTime` 内命中缓存直接用，不发请求；`staleTime` 外仍会先返回缓存，再后台重取。
- 默认会重取的情况：组件挂载（数据旧）、窗口重新聚焦、网络重连、`queryKey` 变化。可用 `refetchOnWindowFocus: false` 等关掉。
- `gcTime` 只影响「没有组件再用它」的缓存。查询还在被使用时不会被回收。
- v5 起 `cacheTime` 改名为 `gcTime`。

## useMutation 和缓存更新

写操作成功或失败后，让相关查询失效，重新拉最新数据：

```tsx
const queryClient = useQueryClient();

const mutation = useMutation({
  mutationFn: (text: string) => api.addTodo(text),
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: todoKeys.all }); // 标旧，正在显示的查询立刻重取
  },
});

mutation.mutate("写文档");
```

- `mutation.isPending` 对应提交中，`mutation.error` 是失败错误。
- `invalidateQueries` 是把缓存标旧再重取；`setQueryData` 是直接改缓存。
- 乐观更新：先改缓存让 UI 立刻变，失败再回滚，最后以服务端数据为准：

```tsx
const mutation = useMutation({
  mutationFn: (text: string) => api.addTodo(text),
  onMutate: async (text) => {
    await queryClient.cancelQueries({ queryKey: todoKeys.all }); // 防止进行中的请求把乐观数据覆盖
    const prev = queryClient.getQueryData(todoKeys.all);
    queryClient.setQueryData(todoKeys.all, (old: Todo[] = []) => [
      ...old,
      { id: "temp", text, done: false },
    ]);
    return { prev };
  },
  onError: (_error, _text, context) => {
    queryClient.setQueryData(todoKeys.all, context?.prev); // 回滚
  },
  onSettled: () => {
    queryClient.invalidateQueries({ queryKey: todoKeys.all }); // 不管成败都以服务端为准
  },
});
```

## 常见场景

- **依赖请求**：`enabled: !!id`，id 没准备好不发请求；id 放进 key，切换时自动换缓存。
- **分页切页不闪**：`placeholderData: keepPreviousData`（v5 从 `@tanstack/react-query` 导入）。新页数据没回来时先显示上一页，`isFetching` 为 true。
- **无限滚动**：

```tsx
const { data, fetchNextPage, hasNextPage, isFetchingNextPage } =
  useInfiniteQuery({
    queryKey: ["feed"],
    queryFn: ({ pageParam }) => api.getFeed(pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
```

- **查询里复用另一份查询**：`queryFn` 里用 `queryClient.ensureQueryData`，命中缓存就不重复请求。
- **重试策略**：默认对失败请求重试 3 次、指数退避。业务错误、4xx 不重试的配置见 [Stability.md](../../03-基建/02-WEB/Stability.md)。
- 查不到的接口可以 `retry: false`，用户主动点重试再用 `refetch`。

## SSR 与水合

服务端把数据预取进 `QueryClient`，把缓存用 `dehydrate` 转成可序列化对象随 HTML 下发；浏览器用 `HydrationBoundary` 把它灌回客户端的 `QueryClient`。这样组件首次渲染就能直接读到数据：HTML 和客户端首帧一致，首屏也不会再请求一次。

```mermaid
flowchart LR
  A["服务端：每请求 new QueryClient<br/>prefetchQuery 写入缓存"] --> B["dehydrate 成普通对象<br/>随 HTML / RSC Payload 下发"]
  B --> C["客户端：HydrationBoundary 灌回缓存<br/>useQuery 直接命中，挂载不再请求"]
```

要点：

- 服务端预取时用的 key 和 `queryFn` 要和客户端完全同一份，hydration 才能对上。
- 服务端 `prefetchQuery` 吞掉错误、不抛异常，客户端挂载后按自己的重试策略再请求；需要失败直接抛用 `fetchQuery`。
- **`QueryClient` 不能做成模块级单例**，否则不同用户的缓存会串在一起。每个请求一份，客户端才能共用一个。
- 客户端默认 `staleTime` 和数据保持一致，并且大于 0，否则服务端取完就算旧，客户端挂载立刻二次请求。

### Next.js App Router

每请求的 server client 用 React `cache` 包一层，同一请求里多个服务端组件共用一个；浏览器只建一次单例：

```ts
// app/get-query-client.ts
import {
  QueryClient,
  defaultShouldDehydrateQuery,
  isServer,
} from "@tanstack/react-query";
import { cache } from "react";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000, // 大于 0，客户端挂载不再重复请求
      },
      dehydrate: {
        // 默认只 dehydrate 成功的查询；打开后 pending 也带下去，支持流式 Suspense
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === "pending",
      },
    },
  });
}

const getServerQueryClient = cache(makeQueryClient);

let browserQueryClient: QueryClient | undefined;

export function getQueryClient() {
  if (isServer) return getServerQueryClient(); // 同一请求复用，不同请求隔离
  if (!browserQueryClient) browserQueryClient = makeQueryClient(); // 浏览器单例
  return browserQueryClient;
}
```

```tsx
// app/providers.tsx
"use client";
import { QueryClientProvider } from "@tanstack/react-query";
import { getQueryClient } from "./get-query-client";

export function Providers({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
```

服务端组件里预取，再用 `HydrationBoundary` 包住客户端组件：

```tsx
// app/todos/page.tsx
import { HydrationBoundary, dehydrate } from "@tanstack/react-query";
import { getQueryClient } from "../get-query-client";
import { fetchTodos } from "./api";

export default async function Page() {
  const queryClient = getQueryClient();

  // await：等数据回来再渲染，这一段会阻塞
  await queryClient.prefetchQuery({
    queryKey: ["todos"],
    queryFn: fetchTodos,
  });

  // 不 await：先出外壳，配合客户端 useSuspenseQuery + Suspense 流式补上
  // void queryClient.prefetchQuery({ queryKey: ["todos"], queryFn: fetchTodos });

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <Todos />
    </HydrationBoundary>
  );
}
```

```tsx
// app/todos/todos.tsx —— 客户端组件
"use client";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { fetchTodos } from "./api";

function Todos() {
  const { data } = useQuery({ queryKey: ["todos"], queryFn: fetchTodos });
  // 或 useSuspenseQuery：没有数据时挂起，等 Suspense 接管，错误交给 ErrorBoundary
  return <ul>{data?.map((todo) => <li key={todo.id}>{todo.text}</li>)}</ul>;
}
```

### Next.js Pages Router

客户端在 `_app.tsx` 建单例；服务端在 `getServerSideProps` 里每请求 `new QueryClient`，把 `dehydratedState` 当 props 传回去：

```tsx
// pages/_app.tsx
export default function App({ Component, pageProps }: AppProps) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <Component {...pageProps} />
    </QueryClientProvider>
  );
}

// pages/todos.tsx
export async function getServerSideProps() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000 } },
  });
  await queryClient.prefetchQuery({ queryKey: ["todos"], queryFn: fetchTodos });
  return {
    props: { dehydratedState: dehydrate(queryClient) },
  };
}

export default function Page({ dehydratedState }: { dehydratedState: DehydratedState }) {
  return (
    <HydrationBoundary state={dehydratedState}>
      <Todos />
    </HydrationBoundary>
  );
}
```

### 水合注意事项

- **数据必须可序列化**。`dehydrate` 走 JSON，`Date` 变字符串、`Map`/`Set` 丢失。用 ISO 字符串传，客户端在 `select` 里转回 `Date`。
- **首帧要同源**。水合不一致常见原因：渲染里用 `new Date()`、`Math.random()`、`window`、`locale`、登录态分支不同。服务端渲染出的列表，客户端首次渲染也必须渲染同一个列表，不能因为 `isPending` 就换成骨架屏。
- **只预取真正需要的查询**。慢接口放服务端会拖长 TTFB，用不 await 的预取配合 Suspense，或者干脆放客户端加载。
- **不是所有页面都要 dehydrate**。纯客户端页面只需 `QueryClientProvider`。

## v5 变化速查

- `useQuery` / `useMutation` 对象参数；`queryKey` 必填。
- `cacheTime` → `gcTime`；`keepPreviousData: true` → `placeholderData: keepPreviousData`。
- `isLoading` 含义改为 `isPending && isFetching`，首次无数据的判断用 `isPending`。
- `useQuery` 的 `onSuccess` / `onError` / `onSettled` 移除，只保留在 `useMutation`。
