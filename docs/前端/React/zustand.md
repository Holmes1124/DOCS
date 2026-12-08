# Zustand

Zustand 是一个很小的 React 状态库。调用 `create` 得到一个 hook，这个 hook 就是 store：组件里用它读状态、调方法改状态。默认不需要 Provider，也不需要 action type 和 reducer。

# ｜安装

```bash
npm i zustand
```

# ｜最小例子

状态和方法写在同一个对象里。`set` 用来改状态，默认做浅合并：只传改动的字段，其余字段保留。

```ts
// src/store/counter.ts
import { create } from "zustand";

type CounterState = {
  count: number;
  inc: () => void;
  dec: () => void;
  setCount: (count: number) => void;
};

export const useCounter = create<CounterState>((set) => ({
  count: 0,
  inc: () => set((state) => ({ count: state.count + 1 })),
  dec: () => set((state) => ({ count: state.count - 1 })),
  setCount: (count) => set({ count }),
}));
```

```tsx
import { useCounter } from "./store/counter";

export default function Counter() {
  const count = useCounter((state) => state.count);
  const inc = useCounter((state) => state.inc);

  return <button onClick={inc}>{count}</button>;
}
```

传入 `useCounter` 的函数叫选择器。组件只订阅它返回的那一块数据。这里 `count` 变了才会重新渲染，别的字段变化不会带动这个组件。

# ｜set 和 get

`set` 有两种写法：

- `set({ count: 1 })`：直接写入新值
- `set((state) => ({ count: state.count + 1 }))`：根据当前状态计算。连续点击时用这种，每次都基于最新值

第二个参数传 `true` 时，用传入对象整体替换 state，浅合并不再发生。一般用不到。

`get` 在 action 里读取当前完整状态，适合一个方法依赖多个字段：

```ts
type CartState = {
  price: number;
  qty: number;
  total: () => number;
};

const useCart = create<CartState>((set, get) => ({
  price: 10,
  qty: 2,
  total: () => {
    const { price, qty } = get();
    return price * qty;
  },
}));
```

`total` 是方法，调用时才计算。如果希望 `total` 是随状态一起存的数字，就在每个会改 `price` / `qty` 的 action 里同时 `set` 它。

# ｜选择器

一次拿出整个 store，任意字段变化都会让组件重渲染：

```tsx
const { count, inc } = useCounter();
```

字段少的时候，拆成多次选择。每次返回的是数字或稳定的函数，用 `Object.is` 比较，值没变就不渲染：

```tsx
const count = useCounter((state) => state.count);
const inc = useCounter((state) => state.inc);
```

一次要拿多个字段，选择器如果返回新对象，每次比较都是新引用，组件会跟着别的字段一起渲染。用 `useShallow` 做浅比较：

```tsx
import { useShallow } from "zustand/react/shallow";

const { count, title } = useCounter(
  useShallow((state) => ({ count: state.count, title: state.title })),
);
```

选择器里做派生计算也可以。返回数组或对象时同样套 `useShallow`，否则计算结果每次都是新引用：

```tsx
const names = useUsers(
  useShallow((state) => state.users.map((user) => user.name)),
);
```

# ｜组件外读写

store 是普通对象，事件回调、请求模块里可以直接用，不必包一层组件。

```ts
useCounter.getState().count;
useCounter.getState().inc();

useCounter.setState({ count: 0 });
useCounter.setState((state) => ({ count: state.count + 1 }));

const unsubscribe = useCounter.subscribe((state, prev) => {
  console.log(prev.count, state.count);
});
unsubscribe();
```

# ｜异步

异步逻辑直接写成 store 里的方法。请求前写下 loading，回来再写数据。`set` 可以在 `await` 前后各调用一次。

```ts
type User = { id: string; name: string };

type UserState = {
  users: User[];
  loading: boolean;
  error: string | null;
  load: () => Promise<void>;
};

export const useUsers = create<UserState>((set) => ({
  users: [],
  loading: false,
  error: null,
  load: async () => {
    set({ loading: true, error: null });
    try {
      const users = await fetch("/api/users").then((res) => res.json());
      set({ users, loading: false });
    } catch (error) {
      set({ error: String(error), loading: false });
    }
  },
}));
```

```tsx
export default function UserList() {
  const users = useUsers((state) => state.users);
  const loading = useUsers((state) => state.loading);
  const load = useUsers((state) => state.load);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <p>加载中</p>;
  return (
    <ul>
      {users.map((user) => (
        <li key={user.id}>{user.name}</li>
      ))}
    </ul>
  );
}
```

# ｜拆分

数据互不相干时，各写一个 `create`。计数和用户列表就是两个 store，互不影响。

同一块业务要拆文件时，用 slice：每个函数返回自己的字段和方法，最后展开到一个 store。

```ts
import { create, StateCreator } from "zustand";

type BearSlice = {
  bears: number;
  addBear: () => void;
};

type FishSlice = {
  fishes: number;
  addFish: () => void;
};

const createBearSlice: StateCreator<
  BearSlice & FishSlice,
  [],
  [],
  BearSlice
> = (set) => ({
  bears: 0,
  addBear: () => set((state) => ({ bears: state.bears + 1 })),
});

const createFishSlice: StateCreator<
  BearSlice & FishSlice,
  [],
  [],
  FishSlice
> = (set) => ({
  fishes: 0,
  addFish: () => set((state) => ({ fishes: state.fishes + 1 })),
});

export const useZoo = create<BearSlice & FishSlice>()((...args) => ({
  ...createBearSlice(...args),
  ...createFishSlice(...args),
}));
```

`StateCreator` 的后三个类型参数是中间件占位。没有中间件时写成 `[], [], []`。slice 之间要互相读状态，把 `get` 也接上，通过 `get()` 拿另一块的字段。

# ｜中间件

中间件是包住 store 创建函数的一层。常用两个：`persist` 把状态存进 `localStorage`，刷新还在；`devtools` 接到 Redux DevTools。

用了中间件之后，`create` 要写成 `create<State>()(middleware(...))`。多出来的那对括号是为了让 TypeScript 推断中间件改过的类型。

```ts
import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";

type SettingsState = {
  theme: "light" | "dark";
  setTheme: (theme: "light" | "dark") => void;
};

export const useSettings = create<SettingsState>()(
  devtools(
    persist(
      (set) => ({
        theme: "light",
        setTheme: (theme) => set({ theme }, false, "settings/setTheme"),
      }),
      {
        name: "settings-storage", // localStorage 的 key
        partialize: (state) => ({ theme: state.theme }), // 只存数据，方法不用存
      },
    ),
    { name: "SettingsStore" },
  ),
);
```

`devtools` 放在最外层。`set` 的第三个参数是这条更新在 DevTools 里显示的名字。

刷新后 `persist` 会把存过的状态合并回来，这一步是异步的。首屏如果必须等恢复完成，可以读 `hasHydrated`：

```ts
const hydrated = useSettings.persist.hasHydrated();
```

或者在应用入口订阅一次：

```ts
useSettings.persist.onFinishHydration(() => {
  // 本地状态已经写回 store
});
```

# ｜同一个 store 要多份实例

`create` 出来的 store 是全局单例。一个页面上要多份互不相干的状态（比如同时编辑两篇文章），用 `createStore` 配 Context。`createStore` 来自 `zustand/vanilla`，也可以从 `zustand` 一起导入。

工厂函数返回的是 vanilla store，上面只有 `getState`、`setState`、`subscribe`、`getInitialState`，没有 `Provider`。多实例仍然要自己建一个 React Context，把这一份 store 放进去。

v3 有过 `zustand/context`，用法是 `const { Provider, useStore } = createContext()`，然后 `<Provider createStore={createEditorStore}>`。那个 `Provider` 是 `createContext()` 返回的，不是 store 上的属性，内部还是包了一层 React Context。v4 标成废弃，v5 删掉了这个入口。现在按下面这种写。

```tsx
import { createContext, useContext, useState } from "react";
import { createStore, useStore } from "zustand";

type EditorState = {
  text: string;
  setText: (text: string) => void;
};

const EditorContext = createContext<ReturnType<
  typeof createEditorStore
> | null>(null);

function createEditorStore(initialText: string) {
  return createStore<EditorState>((set) => ({
    text: initialText,
    setText: (text) => set({ text }),
  }));
}

export function EditorProvider({
  initialText,
  children,
}: {
  initialText: string;
  children: React.ReactNode;
}) {
  const [store] = useState(() => createEditorStore(initialText));
  return (
    <EditorContext.Provider value={store}>{children}</EditorContext.Provider>
  );
}

export function useEditor<T>(selector: (state: EditorState) => T): T {
  const store = useContext(EditorContext);
  if (!store) throw new Error("useEditor 必须放在 EditorProvider 里");
  return useStore(store, selector);
}
```

每个 `EditorProvider` 持有自己的 store。子组件通过 `useEditor((state) => state.text)` 只订阅这一份。
