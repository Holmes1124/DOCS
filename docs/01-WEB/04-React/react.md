# React 原理

## setState 同步还是异步?

`setState` 和 `useState` 的 setter 都不会回头改当前这次渲染里的那个 state 变量。紧接着能读到新值还是旧值，取决于这次更新是当场提交，还是先放进队列、稍后再统一渲染。

- React 18 之前

```mermaid
flowchart TD
  start["setState / setCount"] --> pending["类组件：Fiber.updateQueue<br/>函数组件：hook.queue<br/>memoizedState 先不改"]
  pending --> flag{"外面套着批量？"}
  flag -->|"是：合成事件、生命周期"| wait["等这次调用结束"]
  wait --> late["调用结束后，从 HostRoot 走到这个组件<br/>队列算出的结果写入 memoizedState"]
  late --> old["写入发生在合成事件、生命周期调用 return 之后<br/>这段代码里读到的仍是旧值"]
  flag -->|"否：setTimeout、Promise、原生事件"| now["返回前就从 HostRoot 渲染完<br/>memoizedState 已写入，DOM 已是新的"]
  now --> fresh["类组件：this.state 被赋成这份 memoizedState<br/>函数组件：count 是渲染时留下的闭包，setCount 改不到它，读到的仍是旧值"]
```

### React 18 之后

两者都把 React 树挂到一个 DOM 节点上，并建出 `fiberRoot` 和 `hostRootFiber`。差别是这棵树用哪个入口建的。

```tsx
// 16、17 的入口。React 18 里还能用。一次调用既建根又渲染
ReactDOM.render(<App />, document.getElementById("root"));

// React 18 的入口。createRoot 只建根，render 才把 <App /> 放进 HostRoot 的 updateQueue
const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
```

`ReactDOM.render` 建的是旧根。只有合成事件和生命周期里批量，`setTimeout`、`Promise`、原生事件走上面 16、17 那张图。

`createRoot` 建的是新根。任何位置的 `setState` 都先入队，等这段代码跑完再渲染一次。要当场提交用 `flushSync`。

```mermaid
flowchart TD
  call["setState / setCount"] --> root{"createRoot ?"}
  root -->|"否，仍是 ReactDOM.render"| legacy["没有自动批量，走上面 16、17 的规则"]
  root -->|是| where{"包在 flushSync 里 ?"}
  where -->|否| batch["任何位置都先入队，合并成一次渲染，紧接着读到旧值"]
  where -->|是| now["当场提交，返回时 DOM 已更新"]
```

`setTimeout`、`Promise`、原生事件和 `onClick` 一样，都先入队

```tsx
import { flushSync } from "react-dom";

function onClick() {
  setCount(1);
  console.log(ref.current.textContent); // 还是旧文字，更新在队列里

  flushSync(() => {
    setCount(2);
  });
  console.log(ref.current.textContent); // "2"，硬走回「马上 flush」的口子。它返回之前 DOM 已经更新
  console.log(count); // 1, count 是本次渲染闭包里的常量，要等组件再次执行才能看到新值
}
```

## setState 是否合并?

类组件的 `setState` 会浅合并，`useState` 直接覆盖。 回调函数模式没法合并

```tsx
this.state = { user: { age: 1 } };
this.setState({ user: { name: "b" } });
//  user 变成 { name: "b" }，age 没了

this.setState((prev) => ({ count: prev.count + 1 }));
this.setState((prev) => ({ count: prev.count + 1 })); // 函数拿到的是已经合并过的结果，+2

// 函数组件
const [state, setState] = useState({ count: 0, name: "a" });
setState({ count: 1 }); // { count: 1 }，name 没了

setState((prev) => ({ ...prev, count: prev.count + 1 }));
setState((prev) => ({ ...prev, count: prev.count + 1 })); // { count: 2, name: "a" }
```

## React Fiber架构

Fiber 是 React 16 起的协调器。协调时每个元素变成一个 Fiber，挂到已有节点上复用，不会像元素那样每次新建，协调要走完整棵组件树，给每个节点标上插入、更新或删除，节点表示这一格要做的工作，上面记着组件实例或真实 DOM、state，以及这次的副作用。

> 示例： ClickCounter

```jsx
class ClickCounter extends React.Component {
  constructor(props) {
    super(props);
    this.state = { count: 0 };
    this.handleClick = this.handleClick.bind(this);
  }
  handleClick() {
    this.setState((state) => ({ count: state.count + 1 }));
  }
  render() {
    return (
      <div>
        <button key="1" onClick={this.handleClick}>
          {this.state.count}
        </button>
        <span>{this.state.count}</span>
      </div>
    );
  }
}
```

```jsx
render() {
  return React.createElement(
    "div",
    null,
    React.createElement(
      "button",
      { key: "1", onClick: this.handleClick },
      this.state.count,
    ),
  );
}
```

### React元素

```js
{
  $$typeof: Symbol(react.element),
  type: "div",
  key: null,
  ref: null,
  props: {
    children: {
      $$typeof: Symbol(react.element),
      type: "button",
      key: "1", // 从 props 里提出来，协调时用来认身份
      ref: null,
      props: {
        onClick: handleClick,
        children: 0, // this.state.count，还嵌在 button 元素里
      },
    },
  },
}
```

> [!NOTE]
> 元素的 `props.children` 和 Fiber 的 `child` 不是同一层。
>
> - **元素** `props.children`：标签里面写的子元素。`<A><B /></A>` 里，`A` 的 `children` 是元素 `B`，不是 `A` 的 `render` 返回的那棵元素。
> - **Fiber** `child`：`type` 为组件的 Fiber，`child` 指向 `render` 返回的那棵 Fiber 子树的根。`ClickCounter` 如果 `return <div><button /></div>`，`child` 就是 `div` 的 Fiber，不是里面的 `button`。

### Fiber节点结构

#### 关于memoizedState ｜ updateQueue

1. **类组件**

- memoizedState
  `this.state`。下面 `ClickCounter` 上的 `{ count: 0 }`。
- updateQueue
  是排队的 `setState`。点按钮后更新挂到这里，再渲染时算完写进 `memoizedState`，队列空了就是 `null`。

2. **函数组件**

- memoizedState  
  是这条组件上 hooks 链表的头。每个 hook 一格，`next`串起来，顺序就是调用hookÏ的顺序。

```ts
{ // 每一个hook链节点结构
  memoizedState: /* 这一格自己存的值：
    useState / useReducer：这次算完的那份 state；
    useMemo / useCallback：缓存的值和依赖
    useRef：那个 { current }
    useEffect：依赖数组等
  */,
  baseState: ...,
  queue: ..., // 只有 useState / useReducer 有。每次 setCount 往里挂一次更新，下次渲染才算进 memoizedState
  next: /* 调用顺序的下一格，最后一个是 null */,
}
```

- updateQueue  
  装的是 `useEffect` / `useLayoutEffect` 的回调。不是 `useState` 的队列，Ï`useState` 的更新在那个 hook 自己的 `queue` 上。

#### effectTag

- 0 `NoEffect`：没有副作用，commit 跳过
- 1 `PerformedWork`：这个节点自己跑过 render，不改 DOM
- 2 `Placement`：新建，commit 插入节点，之后 `componentDidMount`
- 4 `Update`：props / 文本变了，commit 改 DOM，之后 `componentDidUpdate`、`useLayoutEffect`
- 8 `Deletion`：current 上有、这次没了。先 `componentWillUnmount`，再从 DOM 拿掉
- 32 `Callback`：类组件 `setState` 带了回调
- 128 `Ref`：`ref` 是新的或换了，commit 赋上或清掉
- 256 `Snapshot`：类组件有 `getSnapshotBeforeUpdate`，DOM 还没改时调用
- 512 `Passive`：有 `useEffect`，绘制之后跑清理和回调

```js
// fiber节点

{
  tag: 1, // 工作类型， beginWork 靠它决定：跑函数、跑 render、建 DOM，还是只往下传 children。
  // 0 `FunctionComponent` | 1 `ClassComponent` | 5 `HostComponent` | 6`HostText`  ;
  key: null,
  type: ClickCounter, // 类组件是构造函数
  stateNode: new ClickCounter(), // 组件类实例
  pendingProps: {}, // 父组件这次元素带下来、这一轮还在用 / 刚要用 的 props
  memoizedProps: {}, // 上一轮已经跑完、用来产出子树的那份 props
  memoizedState: { count: 0 }, // 类组件：this.state；
  updateQueue: null, // 类组件： 排队的 setState
  alternate: null, // current 和 workInProgress树上的对应fibder节点互指
  effectTag: 0, // 副作用。0 是 NoEffect，commit 之后会清掉
  nextEffect: null, // 这一轮真正有副作用的 Fiber 串成一条单链表，这条链表是另加的，专门让 commit 不用再走完整棵树
  return: hostRootFiber, // 父节点
  child: divFiber, // 第一个子节点
  sibling: null, // 同一父节点的下一个
  index: 0,
}

{
  tag: 5,
  key: null,
  type: "div",
  stateNode: divDOM,
  pendingProps: { children: buttonElement }, // button 元素还在 props.children 里
  memoizedProps: { children: buttonElement },
  memoizedState: null,
  updateQueue: null,
  alternate: null,
  effectTag: 0,
  nextEffect: null,
  return: clickCounterFiber,
  child: buttonFiber,
  sibling: null,
  index: 0,
}

// fiber根节点
const root = ReactDOM.createRoot(document.getElementById("root"));
const fiberRoot = root._internalRoot;
const hostRootFiber = fiberRoot.current; // fiber根节点
hostRootFiber.stateNode = fiberRoot; // 指回
hostRootFiber.child; // ClickCounter 的 Fiber
```

### 树存成链表

```mermaid
flowchart TD
  a1["a1"] --> b1["b1"] & b2["b2"]
  b2 --> c1["c1"] & c2["c2"]
  c1 --> d1["d1"] & d2["d2"]
```

**遍历流程：**

render 阶段从 `HostRoot` 进入 `workLoop`。每个 Fiber 走一次 `performUnitOfWork`：先 `beginWork`，按节点类型做这次渲染，返回 `child`。有 `child` 就往下；没有就 `completeWork`。有 `sibling` 转去同层，没有就顺着 `return` 只收尾父节点，不再 `beginWork`。走到根，`nextUnitOfWork` 变成 `null`，循环结束。

```mermaid
flowchart TD
  begin["beginWork"] -->|有 child| begin
  begin -->|没有| complete["completeWork"]
  complete -->|有 sibling| begin
  complete -->|父节点只收尾| complete
  complete -->|到根| commit["进入 commit"]
```

`beginWork` 的顺序是 a1、b1、b2、c1、d1、d2、c2。
`completeWork` 的顺序是 b1、d1、d2、c1、c2、b2、a1。子树收尾之后才轮到父节点。

```js
let workInProgress = createWorkInProgress(fiberRoot.current, null); // HostRoot
let nextUnitOfWork = workInProgress;

// 时间切片 ，一个 Fiber 是一个工作单元：剩余时间够就再处理一个，不够就把 nextUnitOfWork 留着，再注册一次，下一轮空闲从同一个节点继续
requestIdleCallback(workLoop);

function workLoop(deadline) {
  while (nextUnitOfWork && deadline.timeRemaining() > 1) {
    nextUnitOfWork = performUnitOfWork(nextUnitOfWork);
  }
  if (nextUnitOfWork) {
    requestIdleCallback(workLoop);
  } else {
    commitRoot(); // 参考文档下面的commit阶段
  }
}

function performUnitOfWork(workInProgress) {
  let next = beginWork(workInProgress);
  if (next === null) {
    next = completeUnitOfWork(workInProgress);
  }
  return next;
}

function beginWork(workInProgress) {
  const current = workInProgress.alternate; // 屏幕上的对应fiber节点
  if (workInProgress.tag === 1) {
    // 类组件才 render()，得到的是 React 元素
    const elements = workInProgress.stateNode.render();
    // 这里current.child，是类组件render后的第一个fiber子节点，而不是其本身
    workInProgress.child = reconcile(current && current.child, elements);
  } else if (workInProgress.tag === 5) {
    // div / button 都用 props.children。文本没有子节点
    workInProgress.child = reconcile(
      current && current.child,
      workInProgress.pendingProps.children, // 新的div fiber节点的children-> 对应新的button元素, 里面的数据已经是更新过了的
    );
  }
  return workInProgress.child;
}

// 通过协调，构建新的fiber节点
// <div><button>{count}</button><span>{count}</span></div>
// 1. beginWork(Comp)：reconcile(旧div, render()的div元素) → 新div
// 2. beginWork(div)：reconcile(旧button, [button元素, span元素]) → 新button，span 接到 button.sibling
// 3. beginWork(button) → 文本；beginWork(文本) 到底，收尾文本再收尾 button，sibling 交出 span
// 4. beginWork(span)：reconcile(旧文本, span.pendingProps.children) → 新文本，再 beginWork 它
function reconcile(currentFiber, elements) {
  const list = Array.isArray(elements) ? elements : [elements];
  let fiber = currentFiber;
  let first = null;
  let prev = null;

  for (let i = 0; i < list.length; i++) {
    const element = list[i];
    let newFiber;
    if (fiber && fiber.type === element.type && fiber.key === element.key) {
      newFiber = createWorkInProgress(fiber, element.props); // 复用，props 写上新的
    } else {
      if (fiber) fiber.effectTag = 8; // 旧的对不上，Deletion
      newFiber = createFiberFromElement(element);
      newFiber.effectTag = 2; // 新的，Placement
    }
    if (prev)
      prev.sibling = newFiber; // 重新链接节点关系
    else first = newFiber;
    prev = newFiber;
    fiber = fiber && fiber.sibling;
  }
  return first;
}

let firstEffect = null;
let lastEffect = null;

function pushEffect(fiber) {
  fiber.nextEffect = null;
  if (firstEffect === null) firstEffect = fiber;
  else lastEffect.nextEffect = fiber;
  lastEffect = fiber;
}

function completeUnitOfWork(workInProgress) {
  while (true) {
    const returnFiber = workInProgress.return;
    const siblingFiber = workInProgress.sibling;
    completeWork(workInProgress);
    // 收尾是后序，子节点已经进过链。effectTag > 1（有副作用） 才把自己接到尾巴上
    if (workInProgress.effectTag > 1) pushEffect(workInProgress);
    if (siblingFiber !== null) {
      return siblingFiber;
    } else if (returnFiber !== null) {
      // 父节点只收尾，不再 beginWork
      workInProgress = returnFiber;
      continue;
    } else {
      return null;
    }
  }
}

function completeWork(workInProgress) {
  const current = workInProgress.alternate;
  // HostComponent
  if (workInProgress.tag === 5 && current) {
    const payload = diffProperties(
      current.memoizedProps,
      workInProgress.pendingProps,
    );
    if (payload) {
      workInProgress.updateQueue = payload;
      workInProgress.effectTag |= 4; // Update，DOM 属性变了，比如 className
    }
  }
  // HostText
  if (
    workInProgress.tag === 6 &&
    current &&
    current.memoizedProps !== workInProgress.pendingProps
  ) {
    workInProgress.effectTag |= 4; // Update，文本变了
  }
  if (
    (!current && workInProgress.ref) ||
    (current && current.ref !== workInProgress.ref)
  ) {
    workInProgress.effectTag |= 128; // Ref，ref 是新的或换了
  }
  // 把「这一轮刚用完的 props」记成「已经产出子树的那份」
  workInProgress.memoizedProps = workInProgress.pendingProps;
}
```

### 协调 (发生在render阶段)

比对`current` 上的 Fiber和`render` 的返回值是 `createElement` 造出的新元素, 造出 `workInProgress`, 并打上不同的`effectTag`

每个子元素只和 `current` 比 `type`、`key`：

- 对上了：从那个 Fiber 复制出 `workInProgress` 节点，写上新 props。这一步只复用。文本或 DOM 属性确实变了，要等 `completeWork` 才把对应的宿主节点标成 Update（4）
- 这个元素在 `current` 里对不上：新建 Fiber，标成 Placement
- `current` 上的 Fiber 这次没有对应元素：标成 Deletion

### render 阶段

- 首次渲染

```ts
const root = ReactDOM.createRoot(document.getElementById("root")); // 只建 fiberRoot 和 HostRoot，child 还是 null
root.render(<App />); // { element: <App /> } 挂到 HostRoot.updateQueue，再排一次渲染
workLoop(HostRoot); // 第一轮 beginWork(HostRoot)，current.child 是 null
// App 及其子节点新建，effectTag 为 Placement，挂到 workInProgress.child
// current 等 commit 才换成这棵树
```

- 二次更新

```ts
this.setState({ a: 1 }); // 类组件：挂到 Fiber.updateQueue，memoizedState 先不改
setCount(2); // 函数组件：挂到 hook.queue
workLoop(HostRoot); // current 已在。没有这次更新的父节点不重跑 render
```

走到组件后，`beginWork` 靠 `tag` 分支。这一段不改 DOM。

**类组件（tag 1）**

`stateNode` 是实例，`pendingProps` 是这次的 props。

1. 首次挂载才 `constructor`，实例记到 `stateNode`
2. `updateQueue` 算进 `memoizedState`，赋给 `stateNode.state`。`getDerivedStateFromProps` 也在这里改它
3. `shouldComponentUpdate` 返回 `false`：不 `render`，`child` 沿用 `current`
4. `stateNode.render()`，返回值和 `current.child` 协调，写到 `workInProgress.child`

`UNSAFE_componentWillMount`、`UNSAFE_componentWillReceiveProps`、`UNSAFE_componentWillUpdate` 也在这一段。

**函数组件（tag 0）**

没有 `stateNode`。`memoizedState` 是 hooks 链表的头，Fiber 的 `updateQueue` 留给 effect。按 `next` 走每一格：

- `useState` / `useReducer`：这一格的 `queue` 算进它的 `memoizedState`
- `useMemo` / `useCallback`：依赖没变就用这一格存着的值
- `useEffect` / `useLayoutEffect`：比对依赖，回调记到 Fiber 的 `updateQueue`，这里不执行

函数返回值同样协调进 `workInProgress.child`。

### commit 阶段

`workLoop` 结束后，从 `firstEffect` 顺着 `nextEffect` 走。就是 `pushEffect` 串出来的那条链，只含 `effectTag > 1` 的节点，不再比 `type` / `key`。同一条链走三遍，这一段同步做完。标了 Deletion 的旧节点 `complete` 走不到，要在 `reconcile` 里就 `pushEffect`。

```mermaid
flowchart TD
  before["第一遍：getSnapshotBeforeUpdate<br/>DOM 还是旧的"] --> mutation["第二遍：改 DOM<br/>componentWillUnmount<br/>useLayoutEffect 的清理"]
  mutation --> swap["workInProgress 换成 current"]
  swap --> layout["第三遍：componentDidMount / componentDidUpdate<br/>useLayoutEffect 的回调<br/>更新 ref"]
  layout --> paint["浏览器绘制"]
  paint --> passive["useEffect：先清理，再回调"]
```

```js
function commitRoot(root, finishedWork) {
  // 链是后序：子节点在父节点前面
  let fiber = firstEffect;
  while (fiber !== null) {
    commitBeforeMutation(fiber); // 有 Snapshot 才调 getSnapshotBeforeUpdate，读的是旧布局
    fiber = fiber.nextEffect;
  }

  fiber = firstEffect;
  while (fiber !== null) {
    // 修改dom; Placement 插入，Update 改属性，Deletion 先卸载再删
    // 执行一些声明周期或副作用，useLayoutEffect 清理；componentWillUnmount
    commitMutation(fiber);
    fiber = fiber.nextEffect;
  }
  // 》〉》〉》注意：页面上的 DOM 已经改了，但像素还要等这一轮 JavaScript 让出之后浏览器才会画

  root.current = finishedWork; // 屏幕上的树换成这棵 workInProgress

  fiber = firstEffect;
  while (fiber !== null) {
    // 执行一些声明周期或副作用：componentDidMount，componentDidUpdate 、这次的 useLayoutEffect、ref
    commitLayout(fiber);
    // 这时像素还没画。读 offsetWidth、getBoundingClientRect 会让浏览器按当前 DOM 把布局算出来，这次计算不需要等绘制
    fiber = fiber.nextEffect;
  }
  // 绘制
  // 绘制之后：先跑上次 useEffect 留下的清理，再跑这次的回调
}
```

`useLayoutEffect` 里能读到新布局。里面的 `setState` 会在绘制前再走一轮 `workLoop`。它的清理在第二遍改 DOM 时执行。

## react hook

函数组件的 hooks 在该 Fiber 的 `memoizedState(存的表头)` 上，是一条链表。`next` 按调用顺序串起来。`beginWork` 执行函数前把指针拨回链表头，第几次调用就拿第几格。

`setCount` 只往这一格的 `queue` 挂一次更新，不改 `memoizedState`。下次执行到这一格，才把 `queue` 算进去。

```js
let renderingFiber = null; // 正在执行函数体的那块函数组件 Fiber
let currentHook = null; // 这次 hook 走到的那一格
let isFirstMount = true;

function beginWorkFunction(fiberNode) {
  renderingFiber = fiberNode;
  isFirstMount = fiberNode.alternate === null; // 没有 alternate，就是第一次挂载
  currentHook = isFirstMount ? null : fiberNode.memoizedState; // 更新时拨回链表头
  fiberNode.type(fiberNode.pendingProps); // 执行函数组件，type 是 App，pendingProps 是这次的 props
}

function mountHook(memoizedState) {
  const hook = { memoizedState, queue: null, next: null };
  // 函数里第一个 hook 当成链表头；后面的接到上一格的 next
  if (renderingFiber.memoizedState === null)
    renderingFiber.memoizedState = hook;
  else currentHook.next = hook;
  currentHook = hook; // 停在刚建的这一格，下一次调用才能接到 next
  return hook;
}

function updateHook() {
  const hook = currentHook;
  currentHook = hook.next; // 拨到下一格，留给下一个 hook
  return hook;
}

function useState(initial) {
  const hook = isFirstMount ? mountHook(initial) : updateHook();
  if (!isFirstMount) {
    // 普通值直接写上；函数才调用，入参是这一格已经算到的 memoizedState
    hook.queue.forEach((next) => {
      hook.memoizedState =
        typeof next === "function" ? next(hook.memoizedState) : next;
    });
  }
  hook.queue = [];
  const setState = (next) => hook.queue.push(next); // 放进 queue 的是这次传入的值或更新函数
  return [hook.memoizedState, setState];
}

function useMemo(create, deps) {
  if (isFirstMount) {
    const hook = mountHook({ value: create(), deps });
    return hook.memoizedState.value;
  }
  const hook = updateHook();
  const prev = hook.memoizedState;
  if (_.isEqual(prev.deps, deps)) return prev.value; // 依赖没变，用这一格存着的值
  const value = create();
  hook.memoizedState = { value, deps };
  return value;
}
```

```js
function App() {
  const [n, setN] = useState(0); // 第 1 格，memoizedState 是数值
  const double = useMemo(() => n * 2, [n]); // 第 2 格，memoizedState 是 { value, deps }
  const [on, setOn] = useState(false); // 第 3 格
}

// 挂载后： App fiber.memoizedState 指向第一格hook
// 第 1 格 memoizedState = 0
// 第 2 格 memoizedState = { value: 0, deps: [0] }
// 第 3 格 memoizedState = false
setN(1); // 只让第 1 格 queue = [1]。函数里的 n 还是 0
// 下次渲染：第 1 格变成 1；第 2 格依赖变了，重新计算 value；第 3 格没有更新
```

## react 合成事件

`onClick` 写在 JSX 里，协调之后留在宿主 Fiber 的 `memoizedProps.onClick`。监听不挂在这个 fiber.stateNode 上, 而是挂载在root根节点上，统一收集，统一派发

`scroll`、`load`、音视频不冒泡，直接绑在对应元素上。`onClick` 换成新函数不用重新绑定，下次点击读的是 Fiber 上的 `memoizedProps`

```mermaid
flowchart TD
  click["点击按钮 DOM"] --> native["原生事件冒泡到 #root"]
  native --> listen["#root 上唯一的 click 监听"]
  listen --> fiber["event.target 找到按钮 Fiber"]
  fiber --> walk["顺着 return 往上收集"]
  walk --> capQ["onClickCapture 放进捕获队列"]
  walk --> bubQ["onClick 放进冒泡队列"]
  capQ --> dispatchCap["先派发捕获：从外到内"]
  bubQ --> dispatchBub["再派发冒泡：从内到外"]
  dispatchCap --> batch["调用包在批量更新里<br/>同一次点击的 setState 合成一次渲染"]
  dispatchBub --> batch
```

伪代码流程实现

```tsx
const root = document.getElementById("root");

function findFiber(node) {
  while (node) {
    // 创建 DOM 时写上：dom["__reactFiber$" + 随机后缀] = fiber
    const __reactFiber = Object.keys(node).find((name) =>
      name.startsWith("__reactFiber$"),
    );
    const fiber = node[__reactFiber];
    if (fiber) return fiber;
    node = node.parentNode; // 文字节点没有这个属性，往父节点找
  }
  return null;
}

function SyntheticEvent(nativeEvent) {
  return {
    nativeEvent,
    target: nativeEvent.target, // 点中的 DOM，沿途不变
    type: nativeEvent.type,
    currentTarget: null, // 每次调用前改成这一层 Fiber 的 stateNode
    persisted: false,
    stopped: false,
    persist() {
      // React 16 调用后，就在release那里不回收重置了
      this.persisted = true; // React 17 起这个函数是空的
    },
    stopPropagation() {
      this.stopped = true; // 后面的父 Fiber 不再调用
      nativeEvent.stopPropagation(); // React 17 停在 #root。React 16 的监听已在 document 上，拦不住那边
    },
    preventDefault() {
      nativeEvent.preventDefault(); // 取消链接跳转、表单提交。要在监听里马上调用，return false 没用
    },
    // React 16：监听返回后清空。React 17 起不再调用
    release() {
      if (this.persisted) return;
      this.target = null;
      this.type = null;
      this.currentTarget = null;
    },
  };
}

function collect(nativeEvent, propName) {
  const list = [];
  let fiber = findFiber(nativeEvent.target); // event.target 在捕获阶段就已经是按钮
  while (fiber) {
    const listener = fiber.memoizedProps?.[propName];
    if (listener) list.push({ listener, currentTarget: fiber.stateNode });
    fiber = fiber.return; // 从按钮走到外层，队列里是内到外
  }
  return list;
}

function dispatch(nativeEvent, list, fromOutside) {
  const event = SyntheticEvent(nativeEvent);
  // 打开批量标记再派发。onClick 里的 setState 只入队，memoizedState 先不改
  // 回调返回后关掉标记，从 HostRoot 走一次 workLoop
  batchedUpdates(() => {
    const start = fromOutside ? list.length - 1 : 0;
    const step = fromOutside ? -1 : 1;
    for (
      let i = start;
      i >= 0 && i < list.length && !event.stopped;
      i += step
    ) {
      event.currentTarget = list[i].currentTarget;
      list[i].listener(event);
    }
  });
  event.release(); // React 17 起不再回收，这行不执行
}

function dispatchCapture(nativeEvent) {
  // #root 的捕获监听。这时原生事件还没进按钮
  dispatch(nativeEvent, collect(nativeEvent, "onClickCapture"), true);
}

function dispatchBubble(nativeEvent) {
  // 事件进过按钮、再冒泡回 #root 才到这里。捕获里 stopPropagation 了就不会进这个函数
  dispatch(nativeEvent, collect(nativeEvent, "onClick"), false);
}

root.addEventListener("click", dispatchCapture, true); // 捕获
root.addEventListener("click", dispatchBubble); // 冒泡
```

### stopPropagation 和 preventDefault

按钮自己身上更早的原生监听，在 `onClick` 里停来不及，要写在 `onClickCapture` 里。同一节点上其余原生监听还是会跑，连它们一起停用 `e.nativeEvent.stopImmediatePropagation()`。

## ReactDOM.createRoot 为什么自动走批量

- React 17

只有套在 `batchedUpdates` 里才推迟。标记关掉时从 `HostRoot` 走一次 `workLoop`。

```tsx
let hostRootFiber = null;
let isBatching = false;

function render(element) {
  hostRootFiber = { child: null, updateQueue: [{ element }] };
  workLoop(hostRootFiber);
}

function batchedUpdates(fn) {
  const prev = isBatching;
  isBatching = true;
  try {
    fn(); // 合成事件、生命周期里的 setState
  } finally {
    isBatching = prev;
    if (!isBatching) workLoop(hostRootFiber);
  }
}

function setState(next) {
  hook.queue.push(next); // 类组件写 fiber.updateQueue。memoizedState 先不改
  if (!isBatching) workLoop(hostRootFiber); // setTimeout、Promise、原生事件，同步提交走workLoop
}
```

- React 18

`ReactDOM.render` 仍走上面。`createRoot` 的 `setState` 一律只登记，`batchedUpdates` 收尾不再渲染。

```tsx
let fiberRoot = null;
let scheduled = false;
let lane = "default"; // 点击时是 "discrete"

function createRoot() {
  const hostRootFiber = { child: null, updateQueue: [] };
  fiberRoot = { current: hostRootFiber };
  return {
    render(element) {
      hostRootFiber.updateQueue.push({ element });
      schedule();
    },
  };
}

function batchedUpdates(fn) {
  fn(); // setState 已经 schedule 过了
}

function setState(next) {
  hook.queue.push(next);
  schedule(); // 任何位置都只登记
}

function schedule() {
  if (scheduled) return; // 这段里多次 setState 合成一次
  scheduled = true;
  const run = () => {
    scheduled = false;
    workLoop(fiberRoot.current);
  };
  // 这段返回后：先清空微任务，这时可以绘制，再执行下一个宏任务
  if (lane === "discrete")
    queueMicrotask(run); // 点击：workLoop 在微任务里，绘制前
  else macroTask(run); // setTimeout、Promise、transition：workLoop 在下一个宏任务里，绘制可以先发生
}

function flushSync(fn) {
  fn();
  workLoop(fiberRoot.current); // 返回时 DOM 已更新
}
```

## React Concurrent 并发渲染

- 时间切片：停的是同一次渲染。一个 Fiber 是一个工作单元，剩余时间不够就把 `nextUnitOfWork` 留着，下一轮空闲从同一个节点继续。这次更新还是那一次，让出的空隙给浏览器处理点击和绘制。
- 并发渲染：更高优先级的更新进来时，做到一半的 `workInProgress` 可以丢掉，屏幕上的 `current` 先不动，转去做新的那次。Commit 仍然一次做完，不会被更高优先级的更新插入打断，这次的 DOM 改完才绘制。

## HOC

```tsx
import hoistNonReactStatics from "hoist-non-react-statics";

function hoc(WrappedComponent) {
  class Wrapper extends React.Component {
    render() {
      const { forwardedRef, ...rest } = this.props;
      return <WrappedComponent ref={forwardedRef} {...rest} />;
    }
  }

  const Forwarded = React.forwardRef((props, ref) => (
    <Wrapper {...props} forwardedRef={ref} />
  ));

  const name = WrappedComponent.displayName || WrappedComponent.name;
  Forwarded.displayName = `hoc(${name})`;
  return hoistNonReactStatics(Forwarded, WrappedComponent);
}
```

## useTransition

输入框打字要过滤大列表时，列表计算会卡住输入。`startTransition` 把列表这次更新标成低优先级：输入框先渲染，列表稍后再算。

```tsx
const [isPending, startTransition] = useTransition();

function onChange(e) {
  setKeyword(e.target.value); // 高优先级，输入框马上更新
  startTransition(() => {
    setList(filter(e.target.value)); // 低优先级，可以被打断
  });
}
```

- 在 `startTransition` 回调里的 `setState` 入队时带 transition 标记；出了这段同步代码就失效。它只影响状态更新和渲染调度，不负责等异步数据：React 18 里把 `await` 放进去不会被等待，`await` 之后再 `setState` 也不带 transition 标记。
- React 19 增强了 `startTransition`，可以直接传 async 函数（Async Transitions）：会等这个 Promise 结束，期间 `isPending` 一直为 true，跨 `await` 的 `setState` 算 transition，常配合 `useActionState` 处理表单提交。
- 低优先级渲染做到一半，用户又输入，就丢掉这次结果按最新值重算，中间状态不提交。
- `isPending` 表示还有 transition 更新在排队，可用来调淡旧列表或转圈，别清空内容。
- 等太久会升级为高优先级，保证最终一定提交。

## useDeferredValue

值来自父组件或 context 等不便包进 `startTransition` 的场景，用它。它不产生 `setState`，只是让本次渲染先用旧值，等低优先级那次渲染完成再换成新值。

```tsx
function Search({ keyword }) {
  const deferred = useDeferredValue(keyword);
  const stale = deferred !== keyword; // 列表还是上一轮的

  return (
    <>
      <input value={keyword} onChange={onChange} />
      <List keyword={deferred} style={{ opacity: stale ? 0.5 : 1 }} />
    </>
  );
}
```

- 内部同样走 transition 优先级，先用旧值渲染，浏览器空了再追上新值，列表不会闪 loading。
- 不是防抖，没有固定延迟，打字快时中间几次渲染可能直接跳过，只提交最新一次。
- 和 `useTransition` 的区别：transition 管「哪几个 `setState` 可以慢」；deferred 管「值已经到了，但渲染可以慢半拍」。

## useFormState

`useActionState` 在 React 18 Canary 和 19 RC 里的旧名字，从 `react-dom` 导出。用法基本一样，区别是返回值只有 `[state, formAction]`，没有 `isPending`，pending 得放到子组件里用 `useFormStatus` 取。

```tsx
import { useFormState, useFormStatus } from "react-dom";

function Submit() {
  const { pending } = useFormStatus();
  return <button disabled={pending}>保存</button>;
}

function Form() {
  const [state, formAction] = useFormState(saveName, { error: null });

  return (
    <form action={formAction}>
      <input name="name" />
      {state.error && <p>{state.error}</p>}
      <Submit />
    </form>
  );
}
```

- action 同样收到 `(prevState, formData)`，返回值成为新 state，提交期间走 transition。
- `useFormStatus` 必须在 `<form>` 的子组件里调用，它读的是最近一层表单的提交状态。
- React 19 正式版改名为 `useActionState`，来源换成 `react`，并把 `isPending` 直接放到返回值里；迁移时改名字和导入即可。

## useActionState

React 19 的表单状态 Hook（原 `useFormState`），用来接表单提交 action：把 `formData` 交给函数处理，返回值变成状态，提交期间自动给你 pending。

```tsx
import { useActionState } from "react";

async function saveName(prevState, formData) {
  const name = formData.get("name");
  if (!name) return { error: "Name is required" };
  await api.save(name);
  return { error: null }; // 返回值会成为下一次渲染的 state
}

function Form() {
  const [state, formAction, isPending] = useActionState(saveName, {
    error: null,
  });

  return (
    <form action={formAction}>
      <input name="name" />
      {state.error && <p>{state.error}</p>}
      <button disabled={isPending}>保存</button>
    </form>
  );
}
```

- 签名：`const [state, formAction, isPending] = useActionState(action, initialState)`。
- `formAction` 交给 `<form action>` 或 `<button formAction>`，提交时 React 自动用 `new FormData(form)` 调 action，第一个参数是上一次返回的 state。
- 提交在 transition 里执行，期间 `isPending` 为 true，渲染可以被打断，输入框不会被卡住。
- action 必须是函数，返回值就是新的 state；首次渲染用 `initialState`。
- React 19 起从 `react` 导出；React 18 里叫 `useFormState`，来自 `react-dom`。

### 配合 startTransition 手动触发

`<form action={formAction}>` 时 React 会自动包一层 transition。想自己凑 `FormData`、或者按钮不在表单里，就手动调 `formAction`，外面套 `startTransition`：

```tsx
const [state, formAction, isPending] = useActionState(saveName, {
  error: null,
});

function onSave() {
  const formData = new FormData();
  formData.set("name", draft);

  startTransition(() => {
    formAction(formData); // 手动触发，套了 transition 才有 isPending
  });
}
```

- `formAction` 本质就是个普通 async 函数，需要 transition 上下文：套了 `startTransition`，`isPending` 才会变 true，渲染也能被打断；直接调则不会进 transition，状态照样更新，只是没有 pending。
- 也可以传真实表单：`startTransition(() => formAction(new FormData(formRef.current)))`。
- 同时还有别的 `setState` 想跟着一起慢，放进同一个 `startTransition` 即可。
