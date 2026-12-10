# 旧架构

界面从一次 `setState` 到像素，要经过三条线程。JS 线程算出要改哪些节点，Shadow 线程用 Yoga 算出位置和尺寸，UI 线程把这些数字套到 `UIView` / Android `View` 上再画。

JS 和原生之间走 Bridge，消息是 JSON，发出去的一方等不到返回值。Shadow 线程和 UI 线程都在原生侧，交接用平台自己的队列，不再编 JSON。

## 三条线程

| 线程 | 上面跑什么 | 堵住时 |
| --- | --- | --- |
| JS 线程 | React、业务 JS、定时器、Bridge 回调 | 点击和 `setState` 都在这条队列里等。原生滚动还能动，要等 JS 才更新的界面出不来 |
| Shadow 线程 | Shadow 树、Yoga | 新的布局算不完，UI 线程继续画上一帧 |
| UI 线程（主线程） | 创建和更新原生视图、触摸、绘制 | 掉帧。Android 上堵太久会 ANR |

JavaScript 引擎只占 JS 线程这一条，早期是 JavaScriptCore，后来是 Hermes。渲染、事件回调、`setTimeout` 都排在这里，一次只跑一段，不能中途停。原生模块可以指定自己的线程，结果仍然编成 JSON 送回 JS。

性能监视器把 UI 和 JS 的帧率分开计，所以会只掉其中一个。

## 异步桥

两个方向各一条队列。JS → 原生放调用，原生 → JS 放回调和事件。调用推进队列时，JS 函数已经返回，结果要等反向那条消息。

模块名和方法名在启动注册时换成数字 id。同一轮里的调用积成三个对齐的数组，这一轮结束才整批送出：

```js
// [moduleIds, methodIds, params]
[
  [uiManager, uiManager],
  [createView, setChildren],
  [[12, "RCTView", 1, { flex: 1 }], [1, [12]]],
]
```

送出的时机有两种。原生正在 JS 里执行回调或事件时，JS 返回值就是这批队列。没有原生在等，Bridge 就在这一轮结束时把队列冲过去。原生解码后按顺序执行，每条方法跑在那个模块自己的线程上。React 一次提交里的几十条 UIManager 指令因此只过一次边界。

函数放不进这批数据。JS 把回调留在一张表里，参数里只放编号。原生做完，把编号和结果放进反向队列，JS 线程腾出来再按编号调用。Promise 的 resolve、reject 就是这两个编号。

原生要执行 JS，同样排进反向队列。触摸就是 `receiveEvent(tag, "topTouchEnd", payload)`。JS 正在跑别的任务时，事件在队列里等。同一方向按入队顺序处理。一次调用和它的回调是两条消息，中间可以夹进别的事件。

启动时模块的常量已经复制到 JS 对象上，之后读取不再过桥。个别方法可以标成同步，JS 线程停在这次调用上等原生直接返回。

## 一次更新

```mermaid
sequenceDiagram
  participant JS as JS 线程
  participant Bridge as Bridge
  participant Shadow as Shadow 线程
  participant UI as UI 线程

  JS->>JS: 算出 UIManager 指令
  JS->>Bridge: 整批 JSON
  Bridge->>Shadow: 改 Shadow 树，Yoga
  Shadow->>UI: 布局放进主线程队列
  UI->>UI: 更新原生视图，绘制
```

JS 跑完 React，产物是一组 UIManager 指令：`createView`、`updateView`、`setChildren`、`manageChildren`。它们积成上面那一批，过桥后由 Shadow 线程按顺序执行。宿主组件在 JS 里只有一个数字 `reactTag`。

Shadow 线程反序列化这批 JSON，就地改 Shadow 树。节点上有样式和层级，没有像素，也不是 `UIView`。iOS 上是 `RCTShadowView`，Android 上是 `ReactShadowNode`。Yoga 算出每个节点的 `x`、`y`、`width`、`height`。树只有一棵，别的线程不读它。

算完之后 Shadow 线程不碰真正的视图。它把每个 tag 的位置尺寸抄进一条操作，排到 UI 线程的队列里，自己继续处理下一批。UI 线程下一轮按 tag 找到或创建原生视图，设上 frame，挂上或摘下。这一帧大约 16ms，创建太多视图就会丢。一个节点对应一个原生视图。

根视图不在这批指令里。原生事先建好 `RCTRootView` / `ReactRootView`，子视图挂回这块上。

点击是反方向再加一遍。UI 线程收到触摸，命中视图后把事件编成 JSON 推进 Bridge，JS 里的 `onPress` 再 `setState`，走上面那条路。一次点击改界面，Bridge 过两趟：去一趟事件，回一趟指令。Shadow 线程不参与触摸。

## Shadow 线程和 UI 线程

两条线程各有一份登记表，都用 `reactTag` 当键。Shadow 线程只改影子节点，UI 线程只改原生视图。布局数字在入队时抄一份，UI 线程用的是这份拷贝，不回去读 Shadow 树。

iOS 上，`RCTUIManager` 的方法跑在它自己的串行队列。一批指令布局完，生成 UIBlock，`dispatch_async` 到 main queue。块里是 tag 和 frame，主线程执行时才动 `UIView`。

UI 线程忙的时候，操作在主队列里等，屏幕继续画上一帧。Shadow 线程不等这些操作执行完。

文本的宽高跟字体有关。Yoga 算到 `Text` 时向平台要一次尺寸。iOS 上这次测量常常要同步借用主线程，量完回到 Shadow 队列再把这棵树算完。

## 读布局

`measure`、`measureInWindow` 把请求送过 Bridge，调用返回时手里没有坐标。`useLayoutEffect` 跑在 JS 这次提交的末尾，指令还在队列里，Yoga 还没算。能对上这次布局的是 `onLayout`：视图摆好之后事件再过桥回来，里面的 `setState` 赶上的是下一帧。依赖这次测量的视图会先按旧尺寸画出来，再跳一次。

## 原生模块

启动时初始化 Bridge，模块一并注册。`NativeModules` 上的方法默认异步，参数和返回值都是 JSON，结果排回 JS 线程才执行。有界面的控件是 ViewManager，JS 用 `requireNativeComponent` 接到树上，之后走同一条 UIManager 指令。

### jsBridge.open

业务里的 `jsBridge.open(name, func)` 是包在一个原生模块上的入口。`name` 是能力的名字，`func` 是做完后要执行的函数。扫码、读登录态、打开页面都进这一个 `open`，原生用 `name` 查登记表，再交给对应的处理函数。

`func` 留在 JS。`open` 给这次调用一个编号，过桥的是名字、参数和这个编号。这和上面 Bridge 保存回调的方式相同：参数里只有编号，结果放进反向队列，JS 线程腾出来再按编号调用。业务自己再留一张表时，结果走这条队列里的事件，编号由这张表删掉。同一个编号可以回多次，用来送进度。

```js
const callbacks = new Map();
let seed = 0;

function open(name, params, func) {
  const id = ++seed;
  if (func) callbacks.set(id, func);
  NativeModules.JsBridge.open(name, params, id);
}

function onCallback({ id, data }) {
  const func = callbacks.get(id);
  callbacks.delete(id);
  func?.(data);
}
```

调用写成 `open(name, func)` 时，第二个参数就是回调，过桥的参数是空。

送出时仍积进那三个数组。模块名和方法名在启动注册时已经换成 id，参数槽里是这次的名字和编号：

```js
// [moduleIds, methodIds, params]
[
  [jsBridge],
  [open],
  [["scan", { from: "home" }, 7]],
]
```

`JsBridge` 随 Bridge 一起注册。`open` 在这个模块自己的线程上执行，`registry["scan"]` 去做扫码。做完把 `7` 和结果放进反向队列。JS 线程执行 `onCallback`，取出 `func`。登记表里没有这个名字时，队列里带的是错误，`func` 照样执行。

```text
jsBridge.open("scan", func)
  → 记下 func，编号 7
  → JsBridge.open("scan", params, 7)
  → registry["scan"]
  → 反向队列 { id: 7, data }
  → 调用 func
```

桥自带的 Callback 调用一次后，这个编号就作废。连续把结果送回来时用上面这张表，事件按同一个编号再发。
