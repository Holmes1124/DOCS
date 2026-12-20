# RN性能

## 零、打开一个 RN 应用的完整流程

下面按 Release 包的冷启动过程画。开发模式从 Metro 拉取 Bundle，不走远程包的校验和回滚。

```mermaid
flowchart TD
  start(["点击图标或打开链接"]) --> create["创建进程<br/>T0 Native Start、FCP、TTI、TTFD 开始"]
  create --> shell["初始化原生壳 Application 或 AppDelegate"]
  shell --> monitor["注册崩溃、启动失败和白屏检测"]
  monitor --> container["准备原生 RN 容器<br/>创建 ReactRootView"]
  container --> instance["创建 RN 运行实例<br/>T1 Native Start 结束<br/>Runtime Init 开始"]
  instance --> engine["初始化 Hermes 或 JSC"]
  engine --> next(["进入选包和执行"])
```

原生 RN 容器是宿主里负责加载 Bundle、持有运行实例并挂载页面的那一层。

| 部分                                                            | 做什么                                                                 |
| --------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `MainApplication` / `AppDelegate`                               | 进程启动时准备 RN 宿主，登记原生模块                                   |
| `ReactNativeHost` 或新架构的 `ReactHost`                        | 决定 JS 从哪份 Bundle 加载，并持有运行实例                             |
| `ReactInstanceManager`、`RCTBridge`，或新架构的 `ReactInstance` | 创建 JS 引擎，执行 Bundle，提供 `ReactContext`                         |
| `ReactRootView` / `RCTRootView`                                 | 显示 RN 界面的原生视图，挂到 Activity、Window 或 `UIViewController` 上 |
| 承载页面的 `Activity` / `UIViewController`                      | 管理生命周期，把根视图放进当前屏幕                                     |

创建 `ReactRootView` 只准备挂载位置，属于 Native Start。Runtime Init 从创建 RN 运行实例开始，经过 Hermes 或 JSC 初始化，到 Bundle 入口开始执行。引擎就绪后，根组件才会挂到这个 `ReactRootView` 上。

引擎初始化之后按这个顺序选包。没有待生效的新包时，从上次成功的包开始。校验或执行失败，就换下一份。新包下载发生在上一次运行，不计入这一次冷启动的阶段耗时。

```mermaid
flowchart TD
  engine(["引擎已初始化"]) --> newer["新包"]
  newer --> newOk{"成功"}
  newOk -->|"是"| execute["执行 Bundle 入口<br/>T2 Runtime Init 结束<br/>Bundle Execute 开始"]
  newOk -->|"否"| last["上次成功的包"]
  last --> lastOk{"成功"}
  lastOk -->|"是"| execute
  lastOk -->|"否"| builtin["保底包"]
  builtin --> builtinOk{"成功"}
  builtinOk -->|"是"| execute
  builtinOk -->|"否"| fallback["失败兜底"]
  execute --> bundleEnd["Bundle 入口执行结束<br/>T3 Bundle Execute 结束"]
  bundleEnd --> paint["启动根组件并挂到 ReactRootView"]
  paint --> shown{"首屏有内容"}
  shown -->|"是"| fcp["首页首次有效内容<br/>T4 FCP 结束"]
  shown -->|"否"| fallback
  fcp --> data["首屏数据绘制完成<br/>T5 TTFD 结束"]
  data --> ready(["启动期任务排空后首页可交互<br/>T6 TTI 结束"])
```

保底包执行失败，或首屏没有起来时，由 Native 容器处理。当前页备有同路由 H5 时打开对应页面；没有 H5，或 H5 也打不开时，停在保底页或原生错误页。

```mermaid
flowchart TD
  fallback(["需要失败兜底"]) --> mapped{"当前页备有同路由 H5"}
  mapped -->|"否"| nativeErr["停在保底页或原生错误页"]
  mapped -->|"是"| h5["WebView 打开对应 H5"]
  h5 --> h5ok{"H5 打开成功"}
  h5ok -->|"是"| web(["展示 H5 页面"])
  h5ok -->|"否"| nativeErr
```

热启动时，进程、JS 引擎和已挂载的组件树都还在。界面回到前台后，恢复已有组件树并重新渲染，首页随即可交互。

温启动时，进程还在，Activity 或根视图已经销毁。界面重建后，若 JS 运行时仍在，就复用 Runtime，重新创建 `ReactRootView` 并挂载根组件；若运行时已经销毁，则从准备原生 RN 容器、创建 `ReactRootView`、创建运行实例和初始化引擎继续，再进入选包和执行。

## 一、指标含义与统计口径

延迟类指标汇总 **P50 / P75 / P95**。P75 用来判断大多数用户的体验，并和稳定性告警对齐；P95 用来看长尾。一次启动一条样本，一次页面可见周期一条样本。帧和内存先在端上收成汇总值再上报。

每条样本带上这些维度，否则全量平均数会被旗舰机和静止页面拉平：

- App 版本、RN 版本、Bundle 哈希、灰度批次
- 系统与系统版本、机型、内存档位（例如 Android ≤ 4GB 视为低端）
- 页面名、网络类型、屏幕刷新率
- 启动类型：冷启动、温启动、页面内跳转

内存档位要分开看。低端机的卡顿和 OOM 会淹没在全机型平均值里。

### 1. 启动性能

用户感知的启动，是从点击图标到首页能看、能点。中间要拆开，才能判断慢在原生、引擎还是包体。

三种启动分开入库：

| 类型       | 含义                                               |
| ---------- | -------------------------------------------------- |
| **冷启动** | 进程不在内存里，从进程创建开始                     |
| **温启动** | 进程还在，Activity / 根视图重新创建                |
| **热启动** | 进程和页面都在，从后台回到前台。单独统计回前台耗时 |

`performance.now()` 的时钟原点随 RN 版本变化。冷启动若只用 JS 时钟，进程创建、Application 初始化这段会计错。冷启动的起点用 Native 在进程启动时记下的时刻，JS 侧加上这段偏移。

RN 0.75+ 提供 `performance.rnStartupTiming`，覆盖的是 **RN Runtime 接手之后** 的阶段，不含更早的进程创建：

| 字段                                     | 含义                  |
| ---------------------------------------- | --------------------- |
| `startTime`                              | RN Runtime 开始初始化 |
| `executeJavaScriptBundleEntryPointStart` | Bundle 入口开始执行   |
| `endTime`                                | RN Runtime 初始化完成 |

阶段定义：

| 指标               | 含义                             | 起止点                                         | 怎么统计                           | 参考目标                      |
| ------------------ | -------------------------------- | ---------------------------------------------- | ---------------------------------- | ----------------------------- |
| **Native Start**   | 进程拉起到 RN Runtime 开始初始化 | 进程创建 → `rnStartupTiming.startTime`         | 仅冷启动。P75                      | 随包体和原生 SDK 数量观察趋势 |
| **Runtime Init**   | 引擎初始化                       | `startTime` → Bundle 入口开始                  | 冷启动 P75                         | 随 Hermes 版本观察趋势        |
| **Bundle Execute** | 执行 JS Bundle 入口              | 入口开始 → Runtime 初始化完成                  | 冷启动 P75。和包体积一起看         | 入口执行随包体线性变长        |
| **冷启动 FCP**     | 首页第一次出现有效内容           | 进程创建 → 首页内容首次 layout                 | 冷启动，一条启动一个数，P75        | < 2s                          |
| **TTI**            | 首页真正能响应操作               | 与 FCP 同一起点 → 启动期 JS 任务排空后的下一帧 | 冷启动 P75                         | < 3s                          |
| **TTFD**           | 首页数据渲染完成                 | 与 FCP 同一起点 → 业务标记「首屏数据已绘制」   | 冷启动 P75。超时未标记则记超时样本 | 按页面定，首页通常紧挨 TTI    |

页面内跳转使用同一套 FCP / TTI / TTFD，起点改为路由开始，单独作为「页面首屏」，不和冷启动混在一个分位里。Sentry 把页面首次内容称为 **TTID**（Time to Initial Display），口径对应页面 FCP。

`rnStartupTiming` 适合拆 Runtime 和 Bundle。总时长以进程创建到 FCP 为准，阶段耗时只做拆解。

### 2. 渲染性能（帧率）

RN 有两条互不替代的帧时钟：

- **UI 帧**：主线程提交给屏幕的帧。iOS 用 `CADisplayLink`，Android 用 `Choreographer.FrameCallback`。原生驱动的滚动和动画卡顿看这条。
- **JS 帧**：`requestAnimationFrame` 回调的间隔，反映 JS 线程有没有被堵住。JS 卡住时，UI 线程仍可能按刷新率在画；原生布局过重时，UI 帧掉了，JS 帧仍可能正常。

刷新周期随设备变化。60Hz 是 16.67ms，120Hz 是 8.33ms。慢帧阈值用 `1000 / 刷新率`，写死 16.67ms 会把高刷机的卡顿算少。

| 指标         | 含义                               | 怎么统计                                                 | 参考目标   |
| ------------ | ---------------------------------- | -------------------------------------------------------- | ---------- |
| **期望帧数** | 这段时间屏幕应有的帧               | 页面可见时长 / 刷新周期                                  | —          |
| **掉帧率**   | 错过了多少次垂直同步               | (期望帧数 − 实际绘制帧数) / 期望帧数                     | < 5%       |
| **慢帧**     | 这一帧画出来了，但超过一个刷新周期 | 单帧耗时 > 刷新周期                                      | —          |
| **慢帧率**   | 慢帧占实际绘制帧的比例             | 慢帧数 / 实际绘制帧数                                    | < 10%      |
| **冻结帧**   | 单帧超过 700ms，界面等于卡住       | 页面可见期间的次数。700ms 与 Android Vitals、Sentry 一致 | 0 次       |
| **JS FPS**   | JS 线程回调频率                    | 页面可见期间，rAF 间隔的帧率                             | 接近刷新率 |

上报一条页面汇总：`frames_total`、`slow_frame_rate`、`frozen_frames`、`js_fps`。逐帧上报量太大，也没有聚合价值。

### 3. 内存

线上内存看进程占用。Hermes 的 `HermesInternal.getInstrumentedStats()`（`js_heapSize`、`js_allocatedBytes`、`js_numGCs`）只在插桩构建里可用。生产包以系统记账为准。

| 指标         | 含义                     | 怎么统计                                                      | 采集                                                                                                                       |
| ------------ | ------------------------ | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **进程内存** | 系统认为这个进程占了多少 | 采样序列的当前值                                              | iOS：`task_vm_info.phys_footprint`（Jetsam 按这个杀进程）。Android：进程 PSS，`Debug.getPss()` 或 `getProcessMemoryInfo()` |
| **峰值内存** | 这次会话最高占用         | 采样点里的最大值，按内存档位看 P75                            | 同上                                                                                                                       |
| **OOM**      | 被系统杀死或 Java 堆溢出 | 崩溃原因里的 Jetsam、`OutOfMemoryError`，和峰值、页面增量关联 | 崩溃 SDK                                                                                                                   |

常见只涨不降的来源：未移除的监听和定时器、图片缓存、闭包持有已卸载页面。

### 4. 网络性能

JS 层拦截 `fetch` / `XMLHttpRequest` 能拿到总耗时、HTTP 状态和失败类型。`fetch` 的耗时包含整个响应体下载。DNS、TCP、TLS、首字节要靠原生网络库：

- Android：OkHttp `EventListener`
- iOS：`URLSessionTaskTransactionMetrics`

| 指标       | 含义                          | 起止点                                | 怎么统计                                 |
| ---------- | ----------------------------- | ------------------------------------- | ---------------------------------------- |
| **DNS**    | 域名解析                      | `domainLookupEnd − domainLookupStart` | 按 host 看 P75                           |
| **TCP**    | 建立连接。HTTPS 里常含握手    | `connectEnd − connectStart`           | 按 host 看 P75                           |
| **TLS**    | 握手                          | `connectEnd − secureConnectionStart`  | 连接复用时这段为 0，单独看新建连接       |
| **TTFB**   | 发出请求到收到响应头 / 首字节 | `responseStart − requestStart`        | 按路径模板看 P75。偏高时先查服务端和链路 |
| **下载**   | 读完响应体                    | `responseEnd − responseStart`         | 和响应体大小一起看                       |
| **总耗时** | 从发起到体下载完              | `responseEnd − fetchStart`            | P75、P95、P99                            |
| **成功率** | 业务可用的响应占比            | HTTP 2xx / (请求数 − 主动取消)        | 4xx、5xx、超时、无网络分开计             |

### 5. JS Bundle 体积

包体积是构建期指标。启动时加载的是 Hermes 字节码（hbc），门禁比较 hbc 体积；同时记录压缩前的 JS Bundle，方便对照是哪次依赖变更变大的。

| 指标               | 含义                     | 怎么统计                                     |
| ------------------ | ------------------------ | -------------------------------------------- |
| **hbc 体积**       | 设备真正加载的字节码     | CI 对比上一稳定版。绝对值和增幅都看          |
| **JS Bundle 体积** | 编译成字节码之前的包     | `react-native bundle --dev false` 的产物大小 |
| **模块数量**       | 依赖越多，解析和执行越长 | 可视化工具数入口可达模块                     |
| **重复依赖**       | 同一包被打进多份         | 依赖检查，重复直接失败构建                   |

参考门禁：hbc 或 JS Bundle > 1.5MB，或比上一版增加超过 10%，阻断发布。阈值按当前包体调整，写进基线表。

### 6. 组件渲染与 Long Task

重渲染次数、当前 View 数量适合在开发期用 React Native DevTools Profiler、Android Studio Profiler、Xcode Instruments、Perfetto 看。生产环境按组件上报开销和噪音都过大。

线上采 **Long Task**：JS 线程上一次连续执行超过 50ms。这段时间里 rAF、触摸和 setState 都排不进来，表现就是点击迟钝、动画卡住。

| 指标         | 怎么统计                           |
| ------------ | ---------------------------------- |
| **次数**     | 页面可见期间，阻塞超过 50ms 的次数 |
| **累计阻塞** | 这些间隔里超出 50ms 的部分相加     |
| **最长一次** | 单次最大值，用来对上 ANR / 冻结帧  |

采集方式：相邻两次 `requestAnimationFrame` 的间隔减去一个刷新周期，差值超过 50ms 记一次。

### 7. Bridge / TurboModule

旧架构每次调用异步过桥，参数走 JSON 序列化。新架构的 TurboModule 通过 JSI 调用，同步方法的调用路径更短，但大对象拷贝、在 JS 线程上同步调用原生，仍然会吃掉帧预算。

生产环境给已知热点打点：一次传入大列表、批量存储、在渲染路径上同步读原生数据。

| 指标         | 含义                                       | 怎么统计                               |
| ------------ | ------------------------------------------ | -------------------------------------- |
| **调用耗时** | JS 发起到 Native 结果回到 JS               | 按模块名 + 方法名记 P95                |
| **超帧调用** | 单次调用超过一个刷新周期（60Hz 下 > 16ms） | 页面可见期间的次数                     |
| **入参体积** | 序列化或拷贝的数据量                       | 与耗时一起上报，用来确认是不是数据太大 |

## 二、采集实现

采集按模块分开做，最后由页面会话串起来。JS 能直接读到的量在 JS 里算；进程时钟、刷新率、UI 帧、进程内存、网络分阶段，JS 读不到，由原生模块 `PerfNative` 提供。下面用「做什么」和简短伪代码说明实现，不展开平台 API 细节。

### 2.1 原生侧要提供什么

JS 只调用这一组能力，具体怎么取数留在原生实现里：

| 能力                  | JS 拿到什么                      | 用途                           |
| --------------------- | -------------------------------- | ------------------------------ |
| 进程已运行多久        | 毫秒数                           | 把 JS 时钟对齐到进程创建       |
| 本次启动类型          | `cold` / `warm` / `hot`          | 三种启动分开统计               |
| 设备快照              | 系统、机型、刷新率、总内存、档位 | 样本维度，以及按刷新率算帧预算 |
| 开始 / 结束 UI 帧统计 | 帧数、慢帧、冻结帧、掉帧率       | 页面可见期间的屏幕帧汇总       |
| 读一次进程内存        | 当前占用、可用内存、是否低内存   | 峰值和页面增量                 |

进程启动时刻必须在原生入口最早处记下，后面才能回答「进程创建到现在过了多少毫秒」。

```text
启动时：
  记下 processStart = 当前单调时钟
  // iOS：应用入口最早处
  // Android：Application.attachBaseContext

查询时：
  返回 (当前单调时钟 - processStart) 换成毫秒
```

冷启动、温启动、热启动由原生根据进程是否新建、根视图是否重建来判定，JS 只读取结果。

设备快照在首次需要时读一次即可。内存档位可按总内存划分，例如 Android 不超过 4GB 记为低端。

### 2.2 启动阶段

RN 0.75+ 的 `performance.rnStartupTiming` 已经给出 Runtime 相关时刻。用相邻时刻相减，得到 Runtime Init 和 Bundle Execute。

```typescript
export function readRuntimeStages() {
  const t = performance.rnStartupTiming;
  if (!t?.startTime || !t.endTime) return null;

  const runtimeStart = t.initializeRuntimeStart ?? t.startTime;
  const bundleStart = t.executeJavaScriptBundleEntryPointStart ?? t.startTime;
  const bundleEnd = t.executeJavaScriptBundleEntryPointEnd ?? t.endTime;

  return {
    runtimeStart, // js引擎Runtime Init的开始时间
    runtimeInit: bundleStart - runtimeStart, // js引擎Runtime Init 所花费时长
    bundleExecute: bundleEnd - bundleStart, // 执行 JS Bundle 入口 花费时长
  };
}
```

**_进程启动时间 到 js时钟开始时间 的时长_**

JS 时钟和进程时钟的原点不同。先问原生「进程创建到现在过了多久」，再减去此刻的 `performance.now()`，得到偏移。之后把 JS 时间戳加上这个偏移，就是相对进程创建的时间。

```typescript
export async function processStartOffset() {
  const sinceProcess = await PerfNative.millisSinceProcessStart();
  return sinceProcess - performance.now();
}
```

冷启动的 Native Start，就是 Runtime 开始时刻加上这段偏移。温启动、热启动不把这段算进冷启动分位。

```typescript
export async function collectStartupStages() {
  const offset = await processStartOffset();
  const type = await PerfNative.startupType();
  const stages = readRuntimeStages();
  // Native Start 时长： js引擎Runtime Init的开始时间 - 进程开始时间
  const nativeStart =
    stages == null ? null : Math.max(0, stages.runtimeStart + offset);

  return { type, offset, nativeStart, ...stages };
}
```

0.75 之前没有 `rnStartupTiming` 时，Runtime 与 Bundle 阶段改在原生打点，用同一次偏移传到 JS。社区库 `react-native-performance` 的 `nativeLaunchStart`、`runJsBundleStart`、`runJsBundleEnd`、`contentAppeared` 也可以作为这一段的来源，见第四节。

### 2.3 首屏 FCP、TTI 与 TTFD

`markFcp`、`markTti`、`markTtfd` 记下的是 **JS 时钟上的时刻**，还不是耗时。耗时要选定起点后再相减。每个页面只记第一次出现的时刻。

两种场景的起点不同：

| 场景 | 起点 | 耗时怎么算 |
| --- | --- | --- |
| 冷启动首页 | 进程创建 | JS 标记时刻 + `processStartOffset()` |
| 页面内跳转 | 这次路由开始 | JS 标记时刻 − 路由开始时刻 |

冷启动不能从首页组件挂载或路由开始算。`performance.now()` 在 JS 跑起来之后才有值，进程创建、原生壳初始化、引擎启动都发生在这之前。把 JS 时刻加上 2.2 的偏移，才是「从进程创建到这一刻」的毫秒数。

```text
offset = 进程已运行毫秒 - 当时的 performance.now()

冷启动 FCP = FCP 的 JS 时刻 + offset
页面 FCP   = FCP 的 JS 时刻 - 路由开始的 JS 时刻
```

例如查询偏移时，进程已运行 1800ms，`performance.now()` 为 400，则 offset = 1400。FCP 发生在 JS 时刻 900 时，冷启动 FCP = 900 + 1400 = 2300ms，表示从进程创建到首页首次 layout 用了 2300ms。

```typescript
const marks = new Map<string, number>();

function markOnce(name: string) {
  if (marks.has(name)) return;
  marks.set(name, performance.now()); // 只记 JS 时刻
}

export function resetScreenMarks(routeStart = performance.now()) {
  marks.clear();
  marks.set("route", routeStart);
}

export function markFcp() {
  markOnce("fcp"); // 首屏内容 View 的 onLayout
}

export function markTtfd() {
  markOnce("ttfd"); // 首屏请求落地并完成 setState 之后
}

// 页面内跳转：从路由开始算到各个标记
export function screenDurations() {
  const route = marks.get("route") ?? 0;
  const sinceRoute = (name: string) =>
    Math.max(0, (marks.get(name) ?? route) - route);
  return {
    fcp: sinceRoute("fcp"),
    tti: sinceRoute("tti"),
    ttfd: sinceRoute("ttfd"),
    ttfdTimeout: marks.has("ttfd") ? 0 : 1,
    fcpAt: marks.get("fcp") ?? 0,
    ttiAt: marks.get("tti") ?? 0,
    ttfdAt: marks.get("ttfd") ?? 0,
  };
}

// 冷启动：从进程创建算到各个标记
export async function coldStartDurations() {
  const offset = await processStartOffset();
  const sinceProcess = (name: string) =>
    Math.max(0, (marks.get(name) ?? 0) + offset);
  return {
    fcp: sinceProcess("fcp"),
    tti: sinceProcess("tti"),
    ttfd: sinceProcess("ttfd"),
    ttfdTimeout: marks.has("ttfd") ? 0 : 1,
  };
}
```

TTI 等到启动期交互排空，再等下一帧画完。回调里同时带上页面耗时和原始 JS 时刻，冷启动上报时用原始时刻加偏移：

```typescript
export function markTti(onReady, timeoutMs = 8000) {
  InteractionManager.runAfterInteractions(() => {
    requestAnimationFrame(() => {
      markOnce("tti");
      onReady(screenDurations());
    });
  });

  setTimeout(() => {
    if (!marks.has("ttfd")) markOnce("ttfd_timeout");
  }, timeoutMs);
}
```

首屏组件把三个标记挂在内容真正出现的位置：进入页面时重置标记；根 `View` 第一次 layout 记 FCP；数据写回并完成渲染后记 TTFD，再开始等 TTI。页面样本用 `screenDurations()` 的结果。首页冷启动样本用 `coldStartDurations()`，不要把「标记时刻 − 路由开始」再加偏移，那样起点仍是路由，不是进程创建。

### 2.4 JS 帧率与 Long Task

页面可见时，用 `requestAnimationFrame` 连续打点。相邻两次回调的间隔，就是 JS 线程这一帧实际花掉的时间。刷新周期 `frameBudgetMs = 1000 / 刷新率`。

```typescript
export function startJsFrames(frameBudgetMs: number) {
  let frames = 0;
  let longTasks = 0;
  let active = true;
  let last = performance.now();
  const startedAt = last;
  let raf = 0;

  const tick = () => {
    if (!active) return;
    const now = performance.now();
    const delta = now - last; // 这一帧 JS 实际花了多久
    last = now;
    frames += 1;

    if (delta - frameBudgetMs > 50) longTasks += 1;
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  return () => {
    active = false;
    cancelAnimationFrame(raf);
    const elapsed = last - startedAt;
    return {
      jsFps: elapsed > 0 ? (frames * 1000) / elapsed : 0,
      longTasks,
    };
  };
}
```

`jsFps` 是这段时间里的回调次数除以秒数。相邻两次回调的间隔比一个刷新周期多出超过 50ms，记一次 Long Task。页面离开或 App 进入后台时停止，把这两个值并进这一次页面样本。

看板上的掉帧率、慢帧率、冻结帧以 UI 帧汇总为准。

### 2.5 UI 帧

UI 帧由主线程在每次屏幕刷新时回调。统计方法和 JS 帧相同，差别只在时钟来源：iOS 跟屏幕刷新回调，Android 跟 `Choreographer` 的下一帧回调。两边都在页面可见期间累加，停止时返回一条汇总。

```text
开始统计:
  清零 实际帧、慢帧、冻结帧、掉帧
  刷新周期 = 1 / 当前屏幕刷新率
  记下开始时刻
  注册「下一帧即将绘制」回调

每一帧回调:
  间隔 = 本帧时刻 - 上一帧时刻
  实际帧 += 1
  若 间隔 > 刷新周期: 慢帧 += 1
  若 间隔 > 700ms: 冻结帧 += 1
  掉帧 += max(0, 间隔里大约错过了几个刷新周期)
  继续注册下一帧回调

停止统计:
  取消回调
  期望帧数 = 可见时长 / 刷新周期
  返回 {
    实际帧, 期望帧数, 慢帧, 冻结帧, 掉帧,
    慢帧率 = 慢帧 / 实际帧,
    掉帧率 = 掉帧 / 期望帧数
  }
```

JS 在页面进入时同时打开两条时钟，离开时一起收口：

```typescript
export async function startScreenFrames() {
  const device = await PerfNative.getDeviceSnapshot();
  const stopJsFrames = startJsFrames(1000 / device.refreshRate);
  PerfNative.startUiFrames();

  return {
    async stop() {
      const js = stopJsFrames();
      const ui = await PerfNative.stopUiFrames();
      return { ...ui, ...js, refreshRate: device.refreshRate };
    },
  };
}
```

### 2.6 内存

原生每次被问到时，读一次当前进程占用和系统可用内存。iOS 读进程的物理占用（系统按这个值判断是否杀进程），Android 读进程 PSS。读到的是字节数，再附带「当前是否低内存」。

JS 侧按采样点维护会话峰值，以及当前页进入时的基线。进页记基线，之后大约每 30 秒采一次；离页时用当前占用减去基线，得到这一页的内存增量。

```typescript
export class MemoryMonitor {
  peakBytes = 0;
  pageEnterBytes = 0;
  lastDelta = 0;

  async sample() {
    const snap = await PerfNative.readMemory();
    this.peakBytes = Math.max(this.peakBytes, snap.processBytes);
    return snap;
  }

  async onPageEnter() {
    const snap = await this.sample();
    this.pageEnterBytes = snap.processBytes;
    this.timer ??= setInterval(() => void this.sample(), 30_000);
  }

  async onPageLeave() {
    const snap = await this.sample();
    this.lastDelta = snap.processBytes - this.pageEnterBytes;
    return {
      processBytes: snap.processBytes,
      memoryDelta: this.lastDelta,
      peakBytes: this.peakBytes,
      lowMemory: snap.lowMemory,
    };
  }

  async onBackground(peakLimitBytes: number) {
    const snap = await this.sample();
    clearInterval(this.timer);
    this.timer = null;
    return {
      processBytes: snap.processBytes,
      peakBytes: this.peakBytes,
      memoryDelta: this.lastDelta,
      overLimit: this.peakBytes > peakLimitBytes,
      lowMemory: snap.lowMemory,
    };
  }
}
```

峰值超过档位阈值时立刻上报，其余在进入后台时结算。开发期查泄漏用 DevTools 的内存快照；线上只保留峰值、增量和 OOM 关联。

### 2.7 网络

JS 拦截 `fetch` / `XMLHttpRequest`，记下总耗时、状态码和失败类型。主动取消的请求不进入成功率分母。路径先收成模板，例如 `/order/123` 收成 `/order/:id`。

DNS、TCP、TLS、TTFB 发生在原生网络栈里，要在请求生命周期的各个节点记下时刻，请求结束时再相减。Android 监听 OkHttp 的请求事件，iOS 在请求完成后读取系统给出的各阶段时间。两边产出同一组字段。

```text
请求开始:     记下 callStart
开始解析域名: 记下 dnsStart
解析完成:     记下 dnsEnd
开始建连:     记下 connectStart
开始 TLS:     记下 secureStart
建连完成:     记下 connectEnd
开始发请求:   记下 requestStart
收到响应头:   记下 responseStart
响应体读完:   记下 responseEnd，然后计算
  DNS    = dnsEnd - dnsStart
  TCP    = connectEnd - connectStart
  TLS    = 有握手时 connectEnd - secureStart，否则 0
  TTFB   = responseStart - requestStart
  下载   = responseEnd - responseStart
  总耗时 = responseEnd - callStart
  同时带上 host、路径、响应体大小
```

连接复用时没有新建连接，TCP、TLS 为 0，统计时单独看新建连接。Android 把监听挂到业务用的 OkHttp 客户端上；iOS 在业务 `URLSession` 的完成回调里读阶段时间，若已有代理，就在原代理里转发这一次采集。

同一请求的 JS 总耗时和原生分阶段，用客户端生成的请求 id 串起来。

### 2.8 JS Bundle 体积

CI 在发布前比较当前 hbc 和上一稳定版。超过绝对上限，或相对上一版增长超过约定比例，就让构建失败。

```javascript
const LIMIT_BYTES = 1.5 * 1024 * 1024;
const GROWTH_LIMIT = 0.1;

function check(currentFile, baselineFile) {
  const current = fs.statSync(currentFile).size;
  const baseline = fs.existsSync(baselineFile)
    ? fs.statSync(baselineFile).size
    : current;
  const growth = baseline > 0 ? (current - baseline) / baseline : 0;
  const failed = current > LIMIT_BYTES || growth > GROWTH_LIMIT;
  console.log(JSON.stringify({ current, baseline, growth, failed }));
  if (failed) process.exit(1);
}
```

流水线里先打出 Release Bundle，再编成 Hermes 字节码，最后用当前 hbc 和基线 hbc 跑上面的检查。同时记下压缩前的 JS Bundle 大小，方便对照是哪次依赖变更变大的。

### 2.9 Bridge / TurboModule

给热点原生方法包一层计时。生产环境只包已知会传大对象、或会在渲染路径上同步调用的方法。

```typescript
export function wrapNativeCall(moduleName, methodName, frameBudgetMs, invoke) {
  return async (...args) => {
    const started = performance.now();
    try {
      return await invoke(...args);
    } finally {
      const duration = performance.now() - started;
      bridgeSamples.push({
        module: moduleName,
        method: methodName,
        duration,
        argBytes: safeJsonLength(args),
        overFrame: duration > frameBudgetMs,
      });
    }
  };
}
```

结算时按模块名加方法名聚合 P95、超帧次数和入参体积，挂到当前页面样本上。

### 2.10 上报时机与落盘

| 样本                                     | 结算时刻                                   |
| ---------------------------------------- | ------------------------------------------ |
| 冷启动各阶段 + 冷启动 FCP / TTI          | 首页 TTI 标记完成时，只发一次              |
| 页面 FCP / TTI / TTFD / 帧率 / Long Task | 页面离开，或 App 进入后台                  |
| 内存峰值                                 | 进入后台，以及单次采样超过档位阈值时立即发 |
| 网络                                     | 请求结束立即入队，随批量上报离开           |
| Bridge 热点                              | 跟当前页面一起结算                         |

页面可能被杀掉，进后台时把未发送的汇总写进本地存储，下次启动补报。补报仍带原会话的版本和 Bundle 哈希。

```typescript
export class PerfReporter {
  queue = [];

  enqueue(sample, immediate = false) {
    this.queue.push({ timestamp: Date.now(), ...this.context, ...sample });
    if (immediate || this.queue.length >= 20) return this.flush();
    this.timer ??= setTimeout(() => this.flush(), 3000);
  }

  async flush() {
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0);
    try {
      await this.send(batch);
    } catch {
      const cached = JSON.parse(
        (await this.persist.getItem(QUEUE_KEY)) || "[]",
      );
      await this.persist.setItem(
        QUEUE_KEY,
        JSON.stringify(cached.concat(batch)),
      );
    }
  }

  async replay() {
    const cached = JSON.parse((await this.persist.getItem(QUEUE_KEY)) || "[]");
    if (cached.length === 0) return;
    await this.persist.setItem(QUEUE_KEY, "[]");
    this.queue.unshift(...cached);
    await this.flush();
  }
}
```

App 进入后台时，先结算当前页，再立刻把队列发出去。启动时先 `replay()`，把上次没发出去的样本补上。

一条页面样本的形状：

```json
{
  "timestamp": 1717200000000,
  "app_version": "2.1.0",
  "bundle_hash": "a1b2c3",
  "session_id": "abc-123",
  "page": "Home",
  "device": {
    "platform": "ios",
    "os_version": "17.4",
    "model": "iPhone15,2",
    "refresh_rate": 60,
    "memory_total": 6144,
    "tier": "mid"
  },
  "metrics": {
    "type": "screen",
    "fcp": 420,
    "tti": 860,
    "ttfd": 1100,
    "frames_total": 600,
    "slow_frame_rate": 0.04,
    "frozen_frames": 0,
    "js_fps": 58,
    "js_long_tasks": 2,
    "memory_delta": 12
  }
}
```

冷启动单独一条，`type` 为 `startup`，带上 `native_start`、`runtime_init`、`bundle_execute`，以及加过进程偏移的 `fcp`、`tti`、`ttfd`。

### 2.11 页面会话串起来

页面获得焦点时：重置首屏标记，开始记内存基线，同时打开 JS 帧和 UI 帧。页面失去焦点时：停掉帧统计，结算内存增量，把帧、内存、Bridge、网络汇总成一条页面样本入队。

```typescript
export function useScreenPerf(page, reporter) {
  const memory = useRef(new MemoryMonitor()).current;
  const frames = useRef(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      resetScreenMarks();
      void memory.onPageEnter();
      void startScreenFrames().then((session) => {
        if (alive) frames.current = session;
        else void session.stop();
      });

      return () => {
        alive = false;
        void (async () => {
          const frameSummary = frames.current
            ? await frames.current.stop()
            : null;
          frames.current = null;
          const mem = await memory.onPageLeave();
          reporter.enqueue({
            page,
            metrics: {
              type: "screen",
              ...frameSummary,
              ...mem,
              bridge: drainBridgeSamples(),
              network: drainNetwork(),
            },
          });
        })();
      };
    }, [page, memory, reporter]),
  );
}
```

进入后台时再采一次内存，峰值超限或作为本次会话的内存样本立即入队。

启动样本在首页 TTI 回调里发一次。冷启动用标记的 JS 时刻加上进程偏移，得到从进程创建算起的 FCP、TTI、TTFD。温启动和热启动用相对路由的时间。发过一次后不再重复。

```typescript
export async function reportStartup(reporter, times) {
  if (startupSent) return;
  startupSent = true;
  const stages = await collectStartupStages();
  const cold = stages.type === "cold";
  const sinceProcess = (jsTime: number) =>
    Math.max(0, jsTime + stages.offset);

  reporter.enqueue(
    {
      page: "Home",
      metrics: {
        type: "startup",
        startup_type: stages.type,
        native_start: stages.nativeStart,
        runtime_init: stages.runtimeInit,
        bundle_execute: stages.bundleExecute,
        fcp: cold ? sinceProcess(times.fcpAt) : times.fcp,
        tti: cold ? sinceProcess(times.ttiAt) : times.tti,
        ttfd: cold ? sinceProcess(times.ttfdAt) : times.ttfd,
        ttfd_timeout: times.ttfdTimeout,
      },
    },
    true,
  );
}
```

## 三、业内通用方案

线上通常同时用两类数据：一类是挂在一次访问上的链路，用来把慢和错误、版本、调用栈对上；一类是可聚合的时序指标，用来做分位数大盘。Sentry、Datadog 偏前一类，并带 Mobile Vitals。Firebase Performance、阿里云 ARMS、自建指标库偏后一类。

### 3.1 Sentry

`@sentry/react-native` 在 `tracesSampleRate > 0` 且打开对应开关后，产生事务和 span。帧计数贴在页面事务上。

| 能力          | 开关 / API                                             | 得到什么                                                                 |
| ------------- | ------------------------------------------------------ | ------------------------------------------------------------------------ |
| 冷 / 温启动   | `enableAppStartTracking`                               | 进程创建到根组件挂载的 span，含原生阶段                                  |
| 页面事务      | `enableAutoPerformanceTracing` + React Navigation 集成 | 每次页面访问一条事务。TTID 和帧率靠页面事务带上页面维度                  |
| TTID          | 导航集成自动记录                                       | 对应页面 FCP                                                             |
| TTFD          | `Sentry.TimeToFullDisplay` / `reportFullyDisplayed`    | 对应首屏数据渲染完成，需业务把完成信号置位                               |
| 慢帧 / 冻结帧 | `enableNativeFramesTracking`                           | 事务上的 `frames_total`、`frames_slow`、`frames_frozen`。慢帧阈值约 16ms |
| JS 阻塞       | `enableStallTracking`                                  | JS 线程失去响应的 span，用来对调用栈                                     |
| 网络          | 自动包装 `fetch` / XHR                                 | span 上的总耗时和状态码                                                  |
| 自定义耗时    | `Sentry.startSpan`                                     | 一条业务链路，例如下单                                                   |
| Hermes 火焰图 | `profilesSampleRate`                                   | 某次卡顿的采样调用栈                                                     |

```typescript
import * as Sentry from "@sentry/react-native";

const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: true,
});

Sentry.init({
  dsn: "https://examplePublicKey@o0.ingest.sentry.io/0",
  tracesSampleRate: 0.2,
  enableAutoPerformanceTracing: true,
  enableAppStartTracking: true,
  enableNativeFramesTracking: true,
  enableStallTracking: true,
  integrations: [navigationIntegration],
});

export function registerSentryNavigation(ref: unknown) {
  navigationIntegration.registerNavigationContainer(ref);
}

export default Sentry.wrap(App);
```

生产环境 `tracesSampleRate` 从 0.1～0.2 起。它同时决定启动、页面、网络 span 的样本比例。错误采样由 `sampleRate` 单独控制，见 Sentry 文档。根组件用 `Sentry.wrap` 包起来，App Start 才能覆盖到首次挂载。

业务链路用 span 包住：

```typescript
await Sentry.startSpan({ name: "checkout_flow", op: "ui.action" }, async () => {
  await submitOrder();
});
```

Sentry 适合回答：这次 Release 有没有新的错误和崩溃，慢发生在启动、首屏、掉帧还是某个接口 span。按内存档位、刷新率聚合的慢帧率、进程内存峰值、DNS / TCP / TLS / TTFB，以及需要更高采样的耗时直方图，放到指标通道。

同一指标只保留一个对外口径。对外的「冷启动 FCP」以进程创建到首页首次有效内容为准。Sentry App Start 的终点更早（根组件挂载或第一帧，未必已有业务内容），看板上的名字分开写。

### 3.2 Datadog RUM

Datadog React Native SDK 采集会话、页面、操作、请求，以及 Mobile Vitals：主线程刷新率、JS 线程刷新率、慢渲染、超过 700ms 的冻结帧、超过 100ms 的长任务，还有页面级 CPU 和内存。Android 上的 TTID 依赖在 JS 启动前完成原生初始化。

```typescript
import {
  DatadogProvider,
  DatadogProviderConfiguration,
  TrackingConsent,
  DdRum,
} from "@datadog/mobile-react-native";

const config = new DatadogProviderConfiguration(
  "<CLIENT_TOKEN>",
  "prod",
  TrackingConsent.GRANTED,
  {
    site: "US1",
    rumConfiguration: {
      applicationId: "<APPLICATION_ID>",
      trackInteractions: true,
      trackResources: true,
      trackErrors: true,
      sessionSampleRate: 20,
      nativeCrashReportEnabled: true,
    },
  },
);

export function App() {
  return (
    <DatadogProvider configuration={config}>
      <Navigation />
    </DatadogProvider>
  );
}

export function markDatadogTiming(name: string) {
  DdRum.addTiming(name);
}
```

页面跟踪接到 React Navigation 后，Vitals 才能落到具体页面。自采的冷启动 FCP、按刷新率计算的慢帧率，用 `DdRum.addTiming` 或自定义属性补上，并带上 Bundle 哈希和灰度批次。

### 3.3 Firebase Performance

Firebase Performance 提供自定义 Trace、HTTP Metric，以及 Android 上的屏幕慢帧 / 冻结帧。自定义 Trace 回答「这条业务链路花了多久」。

```typescript
import {
  getPerformance,
  trace,
  httpMetric,
  startScreenTrace,
} from "@react-native-firebase/perf";
import { Platform } from "react-native";

export function startCheckoutTrace() {
  const t = trace(getPerformance(), "checkout_flow");
  t.start();
  t.putAttribute("user_type", "vip");
  t.putMetric("item_count", 3);
  return t;
}

export async function tracedGet(url: string) {
  const metric = httpMetric(getPerformance(), url, "GET");
  metric.start();
  const response = await fetch(url);
  metric.setHttpResponseCode(response.status);
  metric.setResponseContentType(response.headers.get("Content-Type"));
  const length = response.headers.get("Content-Length");
  metric.setResponsePayloadSize(length ? Number(length) : null);
  metric.stop();
  return response;
}

export function startAndroidScreenTrace(screenName: string) {
  if (Platform.OS !== "android") return null;
  return startScreenTrace(getPerformance(), screenName);
}
```

`startScreenTrace` 在 iOS 上会抛错，屏幕帧数据只在 Android 使用。页面慢帧率和内存峰值仍按一次可见周期汇总，作为指标上报。

### 3.4 阿里云 ARMS

`@arms/rum-reactnative` 内置采集 JS 层的 API 耗时、页面访问和错误。帧率、进程内存、启动耗时作为自定义指标写入。数据落在所选地域，适合要求数据留在国内的应用。

```typescript
import armsRum from "@arms/rum-reactnative";

armsRum.init({
  endpoint: "<your-endpoint>",
  env: "prod",
  version: "2.1.0",
  collectors: {
    api: true,
    jsError: true,
    consoleError: true,
  },
  tracing: {
    enable: true,
    sample: 0.1,
    propagatorTypes: ["tracecontext"],
  },
  sessionConfig: {
    sampleRate: 1,
  },
  reportConfig: {
    flushTime: 3000,
    maxEventCount: 20,
  },
  properties: {
    bundle_hash: "a1b2c3",
  },
});

export function reportArmsMetric(
  name: string,
  value: number,
  properties: Record<string, string | number>,
) {
  armsRum.sendCustom({
    type: "rn_perf",
    name,
    group: "performance",
    value,
    properties,
  });
}

export function reportArmsScreen(
  page: string,
  fcp: number,
  slowFrameRate: number,
) {
  reportArmsMetric("screen_fcp", fcp, { page });
  reportArmsMetric("slow_frame_rate", slowFrameRate, { page });
}
```

React Navigation 页面切换用 `armsRum.startTrackingViews(navigationRef)` 接上。

### 3.5 react-native-performance

社区库 `react-native-performance` 补齐 User Timing 和一组原生启动 mark，适合自建采集在 JS 侧统一读启动阶段。

```typescript
import performance, { PerformanceObserver } from "react-native-performance";

new PerformanceObserver((list) => {
  const names = new Set(list.getEntries().map((entry) => entry.name));
  if (!names.has("runJsBundleEnd") && !names.has("contentAppeared")) return;

  performance.measure("nativeLaunch", "nativeLaunchStart", "nativeLaunchEnd");
  performance.measure("runJsBundle", "runJsBundleStart", "runJsBundleEnd");

  const nativeLaunch = performance.getEntriesByName("nativeLaunch")[0];
  const runJsBundle = performance.getEntriesByName("runJsBundle")[0];
  reportArmsMetric("native_launch", nativeLaunch?.duration ?? 0, {});
  reportArmsMetric("js_bundle", runJsBundle?.duration ?? 0, {});
}).observe({ type: "react-native-mark", buffered: true });

performance.mark("homeFcp");
performance.measure("homeFcpFromLaunch", "nativeLaunchStart", "homeFcp");
```

常用 mark：

| 名称                | 含义                  |
| ------------------- | --------------------- |
| `nativeLaunchStart` | 原生进程初始化开始    |
| `nativeLaunchEnd`   | 原生进程初始化结束    |
| `runJsBundleStart`  | Bundle 解析和执行开始 |
| `runJsBundleEnd`    | Bundle 解析和执行结束 |
| `contentAppeared`   | 根组件挂载并呈现      |

业务仍要自己打 FCP / TTI / TTFD。iOS bridgeless 模式下要核对该库版本能否发出这些原生 mark。

### 3.6 自建指标与 OpenTelemetry

自建链路把第二节的汇总值写入时序库。JS 侧用 span 串「点击 → 路由 → 请求」。帧率、启动偏移、PSS / footprint 在 Native 收成 metric 再导出。

```typescript
type MetricPoint = {
  name: string;
  value: number;
  unit: "ms" | "ratio" | "byte" | "count";
  attributes: Record<string, string | number>;
};

export function toMetricPoints(sample: {
  page: string;
  metrics: Record<string, number | string>;
}): MetricPoint[] {
  const page = sample.page;
  const metrics = sample.metrics;
  const points: MetricPoint[] = [];
  const push = (name: string, value: unknown, unit: MetricPoint["unit"]) => {
    if (typeof value !== "number") return;
    points.push({ name, value, unit, attributes: { page } });
  };

  push("rn.startup.fcp", metrics.fcp, "ms");
  push("rn.screen.tti", metrics.tti, "ms");
  push("rn.screen.ttfd", metrics.ttfd, "ms");
  push("rn.screen.slow_frame_rate", metrics.slow_frame_rate, "ratio");
  push("rn.screen.frozen_frames", metrics.frozen_frames, "count");
  push("rn.memory.peak", metrics.peakBytes, "byte");
  push("rn.memory.delta", metrics.memoryDelta, "byte");
  return points;
}

export async function exportMetrics(points: MetricPoint[]) {
  await fetch("https://metrics.example.com/v1/rn-perf", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ points }),
  });
}
```

若团队已经用 OpenTelemetry，把上面的 `MetricPoint` 映射成 OTLP metric，span 只保留业务链路。页面结束发一条汇总，成本按指标点数计算。

### 3.7 方案怎么配

| 能力       | Sentry                     | Datadog                   | Firebase Performance   | ARMS                  | 自建指标                 |
| ---------- | -------------------------- | ------------------------- | ---------------------- | --------------------- | ------------------------ |
| 冷启动     | App Start span             | TTID / 自定义 timing      | 自定义 Trace           | 自定义指标            | 端上算出的直方图         |
| 页面首屏   | TTID 自动，TTFD 要业务标记 | 页面 View + timing        | 自定义 Trace           | 页面访问 + 自定义指标 | 同一套 mark              |
| UI 帧      | 慢帧 / 冻结帧，阈值约 16ms | Mobile Vitals             | Android 屏幕 Trace     | 自采后写入            | 按真实刷新率自算         |
| JS 卡顿    | stall span                 | 长任务                    | 自定义 Trace           | 自采后写入            | Long Task 次数和累计时长 |
| 网络       | `fetch` 总耗时、状态码     | Resource 耗时，可关联后端 | HTTP Metric / 原生拦截 | API 耗时和成功率      | 加上 DNS、TCP、TLS、TTFB |
| 内存       | 随错误现场查看             | 页面 CPU / 内存           | 自定义 metric          | 自采后写入            | 峰值和页面增量           |
| 包体积     | 放在 CI                    | 放在 CI                   | 放在 CI                | 放在 CI               | 放在 CI                  |
| 错误与符号 | Issue、面包屑、source map  | Issue 与堆栈还原          | 需搭配 Crashlytics     | JS 错误与 Native 崩溃 | 另接崩溃 SDK             |
| 统计       | 受 `tracesSampleRate` 限制 | 按会话采样                | 控制台聚合 Trace       | 事件聚合              | 预聚合后可提高采样       |
| 数据位置   | SaaS 默认在境外            | 按站点选择                | Google 云              | 国内地域              | 内网                     |

已经接入 Sentry 的应用，用 Sentry 看 Release、错误和慢发生在哪一段，首页和核心列表补上 TTFD。下面这些用 APM 或自建指标：

- 按内存档位、刷新率聚合的冷启动 FCP P75、页面慢帧率、冻结帧次数
- 进程内存峰值和页面增量
- DNS / TCP / TLS / TTFB
- 业务链路上需要高采样的耗时直方图

两边都采页面耗时时，共用一个 `page` 名和 Bundle 哈希，保证版本对比对得上熔断输入。

## 四、上报链路

```text
+----------+    +----------+    +----------+    +----------+
|  RN 客户端 |----|  端上汇总  |----|  上报网关  |----|  存储     |
|  帧/内存   |    | 一条页面   |    | 鉴权/限流  |    | 时序指标  |
|  启动标记  |    | 或一条启动 |    |            |    | 或 Sentry |
+----------+    +----------+    +----------+    +----------+
```

帧监控、内存采样留在客户端；离开页面时已经是汇总值。网关做鉴权、限流和按类型写入：采样事务进 Sentry 或 Datadog，预聚合指标进时序库或 ARMS。

| 策略     | 做法                                                                                                     |
| -------- | -------------------------------------------------------------------------------------------------------- |
| **采样** | Sentry 性能事务 10%～20%。预聚合后的启动、页面帧率、内存可以提高采样，甚至全量，因为一条页面只有一个汇总 |
| **批量** | 指标队列按 3 秒或 20 条发送。崩溃、ANR、冻结帧立即发                                                     |
| **网络** | 蜂窝网络下优先发崩溃、冻结帧和启动超时，其余汇总随下一次 Wi-Fi 或下次启动补报                            |
| **缓存** | 发送失败写入本地存储，下次启动补报，带原 release 和 Bundle 哈希                                          |
| **脱敏** | 路径模板化，去掉 query。请求体、响应体、用户输入不进性能事件                                             |

## 五、基线与告警

每个版本保存一份基线：冷启动 FCP 的 P75、核心页面慢帧率、内存峰值 P75、hbc 体积、核心接口 P95。告警比较的是这一版相对上一稳定版的抬升，阈值是值班的起点。

| 检查项         | 基线示例 | 告警                            |
| -------------- | -------- | ------------------------------- |
| 冷启动 FCP P75 | 1800ms   | > 2s，或比上一稳定版明显变慢    |
| 冷启动 TTI P75 | 2400ms   | > 3s                            |
| 首页慢帧率     | 4%       | > 10%，或冻结帧出现             |
| 内存峰值 P75   | 按档位   | 低端 > 256MB，中高端 > 400MB    |
| hbc / Bundle   | 1.2MB    | > 1.5MB，或增幅 > 10%，阻断发布 |
| 核心接口 P95   | 800ms    | > 1500ms，或成功率下降          |

FCP、冻结帧、OOM 与错误率一起作为灰度熔断的输入。

开发期定位用 React Native DevTools 的 Profiler 看重渲染，用 Perfetto、Android Studio Profiler 或 Instruments 看 UI 帧和内存分配。这些工具用于复现和归因。

## 六、小结

1. **口径先写死再采集。** 冷启动从进程创建算到首页有效内容；页面指标从路由算到页面离开。延迟看 P75 / P95，帧和内存按一次可见周期汇总。
2. **两条帧时钟分开。** UI 帧看屏幕有没有按时画出来，JS 帧和 Long Task 看线程有没有被堵住。
3. **启动、首屏、帧、内存、网络、包体积、Bridge 都要有采集。** JS 负责 mark、rAF 和请求总耗时；进程时钟、UI 帧、进程内存、网络分阶段走 Native。
4. **Sentry 负责把慢和某一次 Release、某条错误联系起来。** 启动 span、TTID / TTFD、冻结帧、接口 span 用它。Datadog 用 Mobile Vitals 看刷新率、冻结帧和长任务。
5. **APM 负责分位数大盘。** ARMS、Firebase Performance 和自建指标承接内存、按刷新率计算的慢帧率、网络分阶段、高采样直方图。
6. **包体积留在 CI。** 发布前用 hbc 基线拦住体积回退。
