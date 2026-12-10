# MobX

MobX 把一份普通对象变成可观察的状态。代码里直接改属性，渲染时读过这些属性的组件会跟着更新。派生值写成 getter，依赖没变就不会重算。

Zustand 和 Redux 每次用一份新数据替换状态。MobX 是就地修改同一份对象，靠「这次读了哪些字段」决定通知谁。

下面按 MobX 7、`mobx-react-lite` 5 来写，函数组件，React 18 及以上。

## 安装

```bash
npm i mobx mobx-react-lite
```

`mobx` 管状态。`mobx-react-lite` 把函数组件接上这份状态。类组件再装 `mobx-react`，这里用不到。

## 最小例子

`makeAutoObservable` 看对象上已有的成员，自己区分数据、派生值和修改方法。这个对象就是 store，放在模块里，全应用一份。

```ts
// src/store/counter.ts
import { makeAutoObservable } from "mobx";

export const counter = makeAutoObservable({
  count: 0,
  inc() {
    this.count += 1;
  },
  dec() {
    this.count -= 1;
  },
  get double() {
    return this.count * 2;
  },
});
```

```tsx
import { observer } from "mobx-react-lite";
import { counter } from "./store/counter";

const CounterView = observer(function CounterView() {
  return (
    <button onClick={() => counter.inc()}>
      {counter.count} / {counter.double}
    </button>
  );
});
```

没有 Provider。`observer` 包住的组件，在渲染里读到 `count` 和 `double`，就只订阅这两项。`title` 之类的其他字段变了，这个组件不会重渲染。

点击时调用 `counter.inc()`，`this` 就是 `counter`。把方法拆出来再传要另外处理，见下面的 `autoBind`。

## makeAutoObservable 怎么推断

| 成员                        | 变成                       |
| --------------------------- | -------------------------- |
| 普通字段                    | observable，可观察的数据   |
| getter                      | computed，带缓存的派生值   |
| setter                      | action                     |
| 普通方法                    | autoAction，修改状态的动作 |
| generator 方法（`*load()`） | flow，异步动作             |

第二个参数用来改推断。`false` 表示跳过，这个成员保持原样：

```ts
const store = makeAutoObservable(
  {
    id: "a1",
    count: 0,
    inc() {
      this.count += 1;
    },
  },
  { id: false },
);
```

`id` 创建后不再变，不需要被观察。

类用来做多份实例。在构造函数里对 `this` 调用。这个类有父类，或者还会被继承时，`makeAutoObservable` 不能用，改成后面的 `makeObservable`，把字段逐个写上。

```ts
import { makeAutoObservable } from "mobx";

export class Todo {
  id = crypto.randomUUID();
  title: string;
  done = false;

  constructor(title: string) {
    this.title = title;
    makeAutoObservable(this, { id: false }, { autoBind: true });
  }

  toggle() {
    this.done = !this.done;
  }

  get label() {
    return `${this.done ? "[完成]" : "[未完成]"} ${this.title}`;
  }
}
```

第三个参数里的 `autoBind: true` 把方法绑到这一份实例上，于是 `onClick={todo.toggle}` 里的 `this` 仍是这条 todo。默认不绑。不写 `autoBind` 时，用 `onClick={() => todo.toggle()}`。

## 显式标注

每个成员想自己指定时用 `makeObservable`。推断够用就可以不写。

```ts
import { action, computed, makeObservable, observable } from "mobx";

class Counter {
  count = 0;

  constructor() {
    makeObservable(this, {
      count: observable,
      double: computed,
      inc: action,
    });
  }

  get double() {
    return this.count * 2;
  }

  inc() {
    this.count += 1;
  }
}
```

装饰器是另一条写法，用标准装饰器。类里面不要再调用 `makeObservable`。可观察字段写成 `accessor`：

```ts
import { action, computed, observable } from "mobx";

class Counter {
  @observable accessor count = 0;

  @computed
  get double() {
    return this.count * 2;
  }

  @action
  inc() {
    this.count += 1;
  }
}
```

TypeScript 5 起把 `experimentalDecorators` 关掉。继续用 `makeAutoObservable` 的话，编译配置不用动。

## React 里谁会重渲染

`observer` 只跟踪这次渲染期间读过的 observable。事件回调里读到的字段不会被订阅。

数据字段在组件函数内部解构，读取仍发生在渲染期间，订阅有效：

```tsx
const Panel = observer(function Panel() {
  const { count, double } = counter;
  return (
    <button onClick={() => counter.inc()}>
      {count} / {double}
    </button>
  );
});
```

在模块顶层解构，拿到的是当时那个数字，之后 store 再改，组件看不到：

```tsx
const { count } = counter;

const Panel = observer(function Panel() {
  return <span>{count}</span>;
});
```

列表把每一行拆成自己的 `observer`。父组件遍历时只接触数组本身，某一行的 `title` 变了，只有那一行重渲染。

```tsx
const TodoList = observer(function TodoList({ todos }: { todos: Todo[] }) {
  return (
    <ul>
      {todos.map((todo) => (
        <TodoItem key={todo.id} todo={todo} />
      ))}
    </ul>
  );
});

const TodoItem = observer(function TodoItem({ todo }: { todo: Todo }) {
  return <li onClick={() => todo.toggle()}>{todo.label}</li>;
});
```

子组件如果不是 `observer`，它自己不会订阅。父组件得在渲染里读到那份数据，子组件才能靠 props 更新。

整页只有一小块依赖 store 时，用 `Observer`，其余保持普通组件：

```tsx
import { Observer } from "mobx-react-lite";

function Page() {
  return <Observer>{() => <span>{counter.count}</span>}</Observer>;
}
```

`observer` 自己会比较 props。外层再包 `memo` 通常是多余的。

## action：一次改完再通知

一个 action 里改几个字段，订阅者等这个函数返回后收到一次通知。中间状态不会漏到界面上。

```ts
rename(title: string) {
  this.title = title;
  this.updatedAt = Date.now();
}
```

默认是 `enforceActions: "observed"`。已经有组件或 `autorun` 在订阅的数据，只能在 action 里改，否则会报错。还没人订阅的时候可以直接改，构造函数里给初值就属于这种。

入口可以收成「任何修改都得在 action 里」：

```ts
import { configure } from "mobx";

configure({ enforceActions: "always" });
```

## computed

getter 就是派生值。依赖的字段没变时，再次读取直接返回上次的结果。

```ts
get unfinishedCount() {
  return this.todos.filter((todo) => !todo.done).length;
}
```

getter 里只计算。改状态、发请求放在方法里。computed 在依赖变化后可能被求值多次，副作用会重复跑。

## 异步

普通 `async` 方法里，只有第一个 `await` 之前的代码算在 action 内。`await` 之后再改字段，用 `runInAction` 包起来。这样能通过严格模式检查，连续几次赋值也还是一次通知。

```ts
import { makeAutoObservable, runInAction } from "mobx";

type User = { id: string; name: string };

export const users = makeAutoObservable({
  list: [] as User[],
  loading: false,
  error: null as string | null,

  async load() {
    this.loading = true;
    this.error = null;
    try {
      const list: User[] = await fetch("/api/users").then((res) => res.json());
      runInAction(() => {
        this.list = list;
        this.loading = false;
      });
    } catch (error) {
      runInAction(() => {
        this.error = String(error);
        this.loading = false;
      });
    }
  },
});
```

```tsx
const UserList = observer(function UserList() {
  useEffect(() => {
    users.load();
  }, []);

  if (users.loading) return <p>加载中</p>;
  if (users.error) return <p>{users.error}</p>;
  return (
    <ul>
      {users.list.map((user) => (
        <li key={user.id}>{user.name}</li>
      ))}
    </ul>
  );
});
```

generator 会被收成 `flow`。每个 `yield` 后面的赋值仍在 action 里，不用再写 `runInAction`。

```ts
import { makeAutoObservable } from "mobx";

export const users = makeAutoObservable({
  list: [] as User[],
  loading: false,

  *load() {
    this.loading = true;
    try {
      const list: User[] = yield fetch("/api/users").then((res) => res.json());
      this.list = list;
    } finally {
      this.loading = false;
    }
  },
});
```

调用还是 `users.load()`。返回的 Promise 上有 `cancel()`，卸载时可以停掉还没跑完的 flow：

```tsx
useEffect(() => {
  const pending = users.load();
  return () => pending.cancel();
}, []);
```

构建工具如果把 generator 转掉了，推断会失效，在第二个参数里写明 `load: flow`。

## 组件外监听

日志、同步到别的库、在请求模块里等一个条件，都可以不经过组件。三个函数都返回取消订阅的函数。

`autorun` 立刻执行一次。函数里读到的字段变了，就再执行。读取和副作用写在一起。

```ts
import { autorun } from "mobx";

const dispose = autorun(() => {
  console.log(counter.count);
});

dispose();
```

`reaction` 把「看什么」和「变了做什么」分开。副作用默认不立刻执行，等数据相对上一次发生变化才跑。

```ts
import { reaction } from "mobx";

const dispose = reaction(
  () => counter.count,
  (count, prev) => {
    console.log(prev, count);
  },
);
```

`when` 等到条件为真，执行一次然后结束。也可以 `await when(() => users.list.length > 0)`。

```ts
import { when } from "mobx";

const dispose = when(
  () => !users.loading,
  () => {
    console.log(users.list.length);
  },
);
```

放进组件时在 `useEffect` 里订阅，清理函数里取消：

```tsx
useEffect(
  () =>
    reaction(
      () => counter.count,
      (count) => {
        document.title = String(count);
      },
    ),
  [],
);
```

## 同一份逻辑要多份实例

模块里的 `makeAutoObservable({ ... })` 是单例。一个页面上同时编辑两篇文章时，用类，每个 Provider 持有自己的实例。

```tsx
import { createContext, useContext, useState } from "react";
import { makeAutoObservable } from "mobx";
import { observer } from "mobx-react-lite";

class Editor {
  text: string;

  constructor(text: string) {
    this.text = text;
    makeAutoObservable(this);
  }

  setText(text: string) {
    this.text = text;
  }
}

const EditorContext = createContext<Editor | null>(null);

export function EditorProvider({
  initialText,
  children,
}: {
  initialText: string;
  children: React.ReactNode;
}) {
  const [editor] = useState(() => new Editor(initialText));
  return (
    <EditorContext.Provider value={editor}>{children}</EditorContext.Provider>
  );
}

function useEditor() {
  const editor = useContext(EditorContext);
  if (!editor) throw new Error("useEditor 必须放在 EditorProvider 里");
  return editor;
}

export const EditorView = observer(function EditorView() {
  const editor = useEditor();
  return (
    <textarea
      value={editor.text}
      onChange={(event) => editor.setText(event.target.value)}
    />
  );
});
```

`useState(() => new Editor(...))` 让这份实例只创建一次。写在函数体里直接 `new`，每次渲染都换一份新 store，输入会丢。

几块业务要互相读时，用一个根对象装住它们。子 store 自己已经调用过 `makeAutoObservable`，根对象上把这两项标成 `false`，避免对已经观察过的对象再处理一次。

```ts
class UserStore {
  name = "";

  constructor() {
    makeAutoObservable(this);
  }
}

class RootStore {
  user: UserStore;
  editor: Editor;

  constructor() {
    this.user = new UserStore();
    this.editor = new Editor("");
    makeAutoObservable(this, {
      user: false,
      editor: false,
    });
  }
}
```

根对象自己没有可观察字段时，可以不调用 `makeAutoObservable`，它只是一个容器。

## 只属于某个组件的状态

用 `useLocalObservable`。对象在这个组件第一次渲染时创建。组件仍然要包 `observer`，这个 hook 自己不订阅。

```tsx
import { observer, useLocalObservable } from "mobx-react-lite";

const Timer = observer(function Timer() {
  const timer = useLocalObservable(() => ({
    seconds: 0,
    tick() {
      this.seconds += 1;
    },
  }));

  return <button onClick={() => timer.tick()}>{timer.seconds}</button>;
});
```

## 数组和对象

在 action 里按普通数组改即可。`push`、`splice`、按下标替换，都会通知订阅者。整份换掉就直接赋值。

```ts
add(title: string) {
  this.todos.push(new Todo(title));
}

remove(id: string) {
  const index = this.todos.findIndex((todo) => todo.id === id);
  if (index !== -1) this.todos.splice(index, 1);
}

replace(next: Todo[]) {
  this.todos = next;
}
```

对象上原来没有的字段，直接赋值，会一起变成可观察的。接口返回的一整份数据如果只整体替换、不改里面的字段，用 `observableRef`，按引用通知，不会把每一层都变成 Proxy：

```ts
import { makeAutoObservable, observableRef } from "mobx";

class ProfileStore {
  profile: { name: string; bio: string } | null = null;

  constructor() {
    makeAutoObservable(this, {
      profile: observableRef,
    });
  }

  setProfile(profile: { name: string; bio: string }) {
    this.profile = profile;
  }
}
```

打印或者交给 `JSON.stringify`、接口之前，先转成普通数据。直接打印看到的是 Proxy。

```ts
import { toJS } from "mobx";

console.log(toJS(users.list));
```

## 服务端渲染

服务端渲染完就不会再更新。在入口关掉订阅，避免 `observer` 在服务端挂上反应：

```ts
import { enableStaticRendering } from "mobx-react-lite";

enableStaticRendering(typeof window === "undefined");
```

## 旧文章里已经变了的写法

MobX 7 拿掉了一批旧入口，按现在的文档写：

- 装饰器字段写成 `@observable accessor count = 0`，类里不再调用 `makeObservable(this)`。旧的 `@observable count = 0` 配 `experimentalDecorators` 属于 MobX 6。
- 函数组件用 `observer` 或 `Observer`。`useObserver` 已删除。
- 多实例用 React Context。`mobx-react` 的 `Provider` 和 `inject` 已删除。
- 组件内 store 用 `useLocalObservable`。`useLocalStore` 已删除。
- 注解的点号写法改成独立导出：`observable.ref` 是 `observableRef`，`action.bound` 是 `actionBound`。
