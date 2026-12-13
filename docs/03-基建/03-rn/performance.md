# RN性能

本文从基建角度定义 React Native 的核心性能指标：每个指标在量什么、从哪一时刻算到哪一时刻、线上按什么口径聚合，以及用 Sentry 还是 APM 来采。指标用于发现版本劣化，告警和熔断见 [RN 稳定性](./Stability.md)。错误、符号还原和 Sentry 接入见 [Sentry 接入](../Sentry.md)。Web 侧的同类定义见 [Web 性能](../02-web/performance.md)。

## 一、和 Web 指标的对应关系

Web 有浏览器直接给出的 Core Web Vitals。RN 没有绘制事件、布局偏移和 Event Timing，同一条用户体验要换成原生帧、启动时间戳和业务标记。

| Web 指标 | RN 对应 | RN 里实际在量什么 |
| -------- | ------- | ----------------- |
| **FCP** | 首屏内容时间，Sentry 称 **TTID**（Time to Initial Display） | 进入页面后，第一帧出现有效内容 |
| **LCP** | 首屏完成时间，Sentry 称 **TTFD**（Time to Full Display） | 首屏依赖的数据已经画上。RN 没有「最大内容元素」，由业务标记结束点 |
| **TTI** | 可交互时间 | 首屏已绘制，且 JS 线程上的启动任务已经排空 |
| **INP** | 慢帧率 + JS Long Task | 没有交互到下一帧的标准事件。卡顿用掉帧、慢帧和 JS 阻塞时长表示 |
| **CLS** | 不采集 | 原生布局没有累积布局偏移。列表跳动、图片撑开作为业务指标单独立项 |
| **TTFB** | 接口首字节 | 只有原生网络计时能拆出首字节。JS 的 `fetch` 看到的是响应体下载完成 |
| **Navigation Timing** | 冷启动阶段耗时 | 进程创建、Runtime 初始化、Bundle 执行、首帧，分段计时 |

看板上的「冷启动 FCP」与稳定性文档里的 FCP（P75 < 2s）是同一个数：进程创建到首页首次有效内容。页面内跳转的 FCP 从路由开始算，不放进冷启动。

## 二、指标含义与统计口径

延迟类指标汇总 **P50 / P75 / P95**。P75 用来判断大多数用户的体验，并和 Web Vitals、稳定性告警对齐；P95 用来看长尾。一次启动一条样本，一次页面可见周期一条样本。帧和内存先在端上收成汇总值再上报。

每条样本带上这些维度，否则全量平均数会被旗舰机和静止页面拉平：

- App 版本、RN 版本、Bundle 哈希、灰度批次
- 系统与系统版本、机型、内存档位（例如 Android ≤ 4GB 视为低端）
- 页面名、网络类型、屏幕刷新率
- 启动类型：冷启动、温启动、页面内跳转

内存档位要分开看。低端机的卡顿和 OOM 会淹没在全机型平均值里。

### 1. 启动性能

用户感知的启动，是从点击图标到首页能看、能点。中间要拆开，才能判断慢在原生、引擎还是包体。

三种启动分开入库：

| 类型 | 含义 |
| ---- | ---- |
| **冷启动** | 进程不在内存里，从进程创建开始 |
| **温启动** | 进程还在，Activity / 根视图重新创建 |
| **热启动** | 进程和页面都在，从后台回到前台。不计入冷启动 FCP |

`performance.now()` 的零点在 JS Runtime 初始化之后。冷启动若只用这个时钟，进程创建、Application 初始化这段会计成 0。冷启动的起点用 Native 在进程启动时记下的时刻，JS 侧加上这段偏移。

新版本 RN（约 0.75+）提供 `performance.rnStartupTiming`，覆盖的是 **RN Runtime 接手之后** 的阶段，不含更早的进程创建：

| 字段 | 含义 |
| ---- | ---- |
| `startTime` / `endTime` | RN 启动序列的起止 |
| `initializeRuntimeStart` | Hermes / JSC Runtime 开始初始化 |
| `executeJavaScriptBundleEntryPointStart` / `End` | Bundle 入口开始执行、执行结束 |

阶段定义：

| 指标 | 含义 | 起止点 | 怎么统计 | 参考目标 |
| ---- | ---- | ------ | -------- | -------- |
| **Native Start** | 进程拉起到 RN Runtime 开始初始化 | 进程创建 → `initializeRuntimeStart` | 仅冷启动。P75 | 随包体和原生 SDK 数量观察趋势 |
| **Runtime Init** | 引擎初始化 | `initializeRuntimeStart` → Bundle 入口开始 | 冷启动 P75 | 随 Hermes 版本观察趋势 |
| **Bundle Execute** | 执行 JS Bundle 入口 | 入口开始 → 入口结束 | 冷启动 P75。和包体积一起看 | 入口执行随包体线性变长 |
| **冷启动 FCP** | 首页第一次出现有效内容 | 进程创建 → 首页内容首次 layout | 冷启动，一条启动一个数，P75 | < 2s |
| **TTI** | 首页真正能响应操作 | 与 FCP 同一起点 → 启动期 JS 任务排空后的下一帧 | 冷启动 P75 | < 3s |
| **TTFD** | 首页数据渲染完成 | 与 FCP 同一起点 → 业务标记「首屏数据已绘制」 | 冷启动 P75。超时未标记则记超时样本 | 按页面定，首页通常紧挨 TTI |

页面内跳转使用同一套 FCP / TTI / TTFD，起点改为路由开始，单独作为「页面首屏」，不和冷启动混在一个分位里。

Sentry 的 App Start（冷 / 温）终点是第一帧绘制，包含进程创建到首帧，适合作为冷启动总时长。`rnStartupTiming` 适合拆 Runtime 和 Bundle。两者相加时避免把首帧重复计两次：总时长以进程创建到 FCP 为准，阶段耗时只做拆解。

### 2. 渲染性能（帧率）

RN 有两条互不替代的帧时钟：

- **UI 帧**：主线程提交给屏幕的帧。iOS 用 `CADisplayLink`，Android 用 `Choreographer.FrameCallback`。原生驱动的滚动和动画卡顿看这条。
- **JS 帧**：`requestAnimationFrame` 回调的间隔，反映 JS 线程有没有被堵住。JS 卡住时，UI 线程仍可能按刷新率在画；原生布局过重时，UI 帧掉了，JS 帧仍可能正常。

刷新周期随设备变化。60Hz 是 16.67ms，120Hz 是 8.33ms。慢帧阈值用 `1000 / 刷新率`，写死 16.67ms 会把高刷机的卡顿算少。

| 指标 | 含义 | 怎么统计 | 参考目标 |
| ---- | ---- | -------- | -------- |
| **期望帧数** | 这段时间屏幕应有的帧 | 页面可见时长 / 刷新周期 | — |
| **掉帧率** | 错过了多少次垂直同步 | (期望帧数 − 实际绘制帧数) / 期望帧数 | < 5% |
| **慢帧** | 这一帧画出来了，但超过一个刷新周期 | 单帧耗时 > 刷新周期 | — |
| **慢帧率** | 慢帧占实际绘制帧的比例 | 慢帧数 / 实际绘制帧数 | < 10% |
| **冻结帧** | 单帧超过 700ms，界面等于卡住 | 页面可见期间的次数。700ms 与 Android Vitals、Sentry 一致 | 0 次 |
| **JS FPS** | JS 线程回调频率 | 页面可见期间，rAF 间隔的帧率 | 接近刷新率 |

统计窗口是一次页面可见周期（导航 focus 到 blur，或 App 进后台）。整段会话的平均 FPS 会被停在静止页的时间拉高，不能代表列表滑动。

上报一条页面汇总：`frames_total`、`slow_frame_rate`、`frozen_frames`、`js_fps`。逐帧上报量太大，也没有聚合价值。

Sentry 的慢帧阈值固定按约 16ms 计，高刷设备上偏松。要对齐刷新率时，用原生帧回调自算慢帧率，Sentry 的冻结帧（> 700ms）仍然可用。

### 3. 内存

线上内存看进程占用，不看 JS 堆的调试计数。Hermes 只有插桩构建才提供 `HermesInternal.getInstrumentedStats()`（`js_heapSize`、`js_allocatedBytes`、`js_numGCs`）。生产包以系统记账为准。

| 指标 | 含义 | 怎么统计 | 采集 |
| ---- | ---- | -------- | ---- |
| **进程内存** | 系统认为这个进程占了多少 | 采样序列的当前值 | iOS：`task_vm_info.phys_footprint`（Jetsam 按这个杀进程）。Android：进程 PSS，`Debug.getPss()` 或 `getProcessMemoryInfo()` |
| **峰值内存** | 这次会话最高占用 | 采样点里的最大值，按内存档位看 P75 | 同上 |
| **页面增量** | 离开页面后有没有还回来 | 离开时占用 − 进入时占用。同一页往返多次仍单调上升，记为泄漏信号 | 进入、离开各采一次 |
| **整机剩余内存** | 设备是不是已经处于低内存 | `lowMemory` / `availMem`，用来给 OOM 样本打标 | Android `ActivityManager.getMemoryInfo()` 返回的是整机内存，不是本进程占用 |
| **OOM** | 被系统杀死或 Java 堆溢出 | 崩溃原因里的 Jetsam、`OutOfMemoryError`，和峰值、页面增量关联 | 崩溃 SDK |

iOS 的 `phys_footprint` 和 Android 的 PSS 口径不同，两平台分开展示。

采样点：页面进入、页面离开、App 进后台、页面可见时每 30 秒。参考线按档位设，例如低端机峰值 256MB、中高端 400MB 进入排查。统一按「占总内存 30%」在 8GB 设备上过松，在 3GB 设备上过严。

常见只涨不降的来源：未移除的监听和定时器、图片缓存、闭包持有已卸载页面。

### 4. 网络性能

JS 层拦截 `fetch` / `XMLHttpRequest` 能拿到总耗时、HTTP 状态和失败类型。`fetch` 的耗时包含整个响应体下载。DNS、TCP、TLS、首字节要靠原生网络库：

- Android：OkHttp `EventListener`
- iOS：`URLSessionTaskTransactionMetrics`

| 指标 | 含义 | 起止点 | 怎么统计 |
| ---- | ---- | ------ | -------- |
| **DNS** | 域名解析 | `domainLookupEnd − domainLookupStart` | 按 host 看 P75 |
| **TCP** | 建立连接。HTTPS 里常含握手 | `connectEnd − connectStart` | 按 host 看 P75 |
| **TLS** | 握手 | `connectEnd − secureConnectionStart` | 连接复用时这段为 0，单独看新建连接 |
| **TTFB** | 发出请求到收到响应头 / 首字节 | `responseStart − requestStart` | 按路径模板看 P75。偏高时先查服务端和链路 |
| **下载** | 读完响应体 | `responseEnd − responseStart` | 和响应体大小一起看 |
| **总耗时** | 从发起到体下载完 | `responseEnd − fetchStart` | P75、P95、P99 |
| **成功率** | 业务可用的响应占比 | HTTP 2xx / (请求数 − 主动取消) | 4xx、5xx、超时、无网络分开计 |
| **响应体大小** | 下行字节 | Content-Length 或实际读取字节 | P75。影响解析时间和内存 |

路径要收成模板再聚合：`/orders/123` 收成 `/orders/:id`，query 去掉。否则每个 id 一条序列，分位数没有意义。慢请求按总耗时 > 1000ms 计占比。核心接口失败要能和该页白屏、TTFD 超时关联，关联方式见 [RN 稳定性](./Stability.md)。

### 5. JS Bundle 体积

包体积是构建期指标，不进线上采样。启动时加载的是 Hermes 字节码（hbc），门禁比较 hbc 体积；同时记录压缩前的 JS Bundle，方便对照是哪次依赖变更变大的。

| 指标 | 含义 | 怎么统计 |
| ---- | ---- | -------- |
| **hbc 体积** | 设备真正加载的字节码 | CI 对比上一稳定版。绝对值和增幅都看 |
| **JS Bundle 体积** | 编译成字节码之前的包 | `react-native bundle --dev false` 的产物大小 |
| **模块数量** | 依赖越多，解析和执行越长 | 可视化工具数入口可达模块 |
| **重复依赖** | 同一包被打进多份 | 依赖检查，重复直接失败构建 |

参考门禁：hbc 或 JS Bundle > 1.5MB，或比上一版增加超过 10%，阻断发布。阈值按当前包体调整，写进基线表。

### 6. 组件渲染与 Long Task

重渲染次数、当前 View 数量适合在开发期用 React Native DevTools Profiler、Android Studio Profiler、Xcode Instruments、Perfetto 看。生产环境逐组件上报开销和噪音都过大。

线上采 **Long Task**：JS 线程上一次连续执行超过 50ms。这段时间里 rAF、触摸和 setState 都排不进来，表现就是点击迟钝、动画卡住。

| 指标 | 怎么统计 |
| ---- | -------- |
| **次数** | 页面可见期间，阻塞超过 50ms 的次数 |
| **累计阻塞** | 这些间隔里超出 50ms 的部分相加 |
| **最长一次** | 单次最大值，用来对上 ANR / 冻结帧 |

采集方式：相邻两次 `requestAnimationFrame` 的间隔减去一个刷新周期，差值超过 50ms 记一次。Sentry 的 stall 检测记的是 JS 事件循环失去响应的 span，适合落到某次页面事务上查调用栈；次数和累计时长仍以端上汇总为准。

### 7. Bridge / TurboModule

旧架构每次调用异步过桥，参数走 JSON 序列化。新架构的 TurboModule 通过 JSI 调用，同步方法不再整段 JSON 往返，但大对象拷贝、在 JS 线程上同步调用原生，仍然会吃掉帧预算。

生产环境不拦截全部原生模块。只对已知热点打点：一次传入大列表、批量存储、在渲染路径上同步读原生数据。

| 指标 | 含义 | 怎么统计 |
| ---- | ---- | -------- |
| **调用耗时** | JS 发起到 Native 结果回到 JS | 按模块名 + 方法名记 P95 |
| **超帧调用** | 单次调用超过一个刷新周期（60Hz 下 > 16ms） | 页面可见期间的次数 |
| **入参体积** | 序列化或拷贝的数据量 | 与耗时一起上报，用来确认是不是数据太大 |

## 三、采集实现

### 3.1 启动阶段

```typescript
type RnStartupTiming = {
  startTime: number;
  endTime: number;
  initializeRuntimeStart: number;
  executeJavaScriptBundleEntryPointStart: number;
  executeJavaScriptBundleEntryPointEnd: number;
};

function readRuntimeStages() {
  const timing = (
    performance as Performance & { rnStartupTiming?: RnStartupTiming }
  ).rnStartupTiming;
  if (!timing) return null;

  return {
    runtimeInit:
      timing.executeJavaScriptBundleEntryPointStart -
      timing.initializeRuntimeStart,
    bundleExecute:
      timing.executeJavaScriptBundleEntryPointEnd -
      timing.executeJavaScriptBundleEntryPointStart,
    rnStartup: timing.endTime - timing.startTime,
  };
}
```

冷启动总时长加上 Native 偏移。Native 在进程启动时记录起点，对 JS 暴露「进程启动到此刻」的毫秒数：

```typescript
import { NativeModules } from "react-native";

async function processStartOffset() {
  const sinceProcess =
    await NativeModules.StartupClock.millisSinceProcessStart();
  // 此后 performance.now() 的时间戳加上 offset，就是相对于进程创建的时间
  return sinceProcess - performance.now();
}
```

0.75 之前没有 `rnStartupTiming` 时，Runtime 与 Bundle 阶段改在 Native 打点，通过同一次偏移传到 JS。

### 3.2 首屏 FCP、TTI 与 TTFD

页面 FCP 的起点、终点都在 JS 时钟上，用 `performance.mark` 即可。每个页面只记第一次。

```typescript
import { InteractionManager } from "react-native";

function markOnce(name: string) {
  if (performance.getEntriesByName(name).length > 0) return;
  performance.mark(name);
}

// 首屏内容 View 的 onLayout 里调用
export function markFcp() {
  markOnce("fcp");
}

// 首屏请求落地并完成 setState 后调用
export function markTtfd() {
  markOnce("ttfd");
}

export function markTti(onReady: (times: Record<string, number>) => void) {
  InteractionManager.runAfterInteractions(() => {
    requestAnimationFrame(() => {
      markOnce("tti");
      const pick = (name: string) =>
        performance.getEntriesByName(name)[0]?.startTime ?? 0;
      onReady({
        fcp: pick("fcp"),
        tti: pick("tti"),
        ttfd: pick("ttfd"),
      });
    });
  });
}
```

冷启动上报前给 `fcp`、`tti`、`ttfd` 加上 `processStartOffset()`。页面内跳转从路由开始的 mark 相减，不加这段偏移。

Sentry 接入了导航集成后，TTID 会挂在页面事务上。TTFD 需要业务标明数据已经画完：

```tsx
import * as Sentry from "@sentry/react-native";

function HomeScreen({ loaded }: { loaded: boolean }) {
  return (
    <Sentry.TimeToFullDisplay record={loaded}>
      <HomeContent />
    </Sentry.TimeToFullDisplay>
  );
}
```

`record` 在首屏数据绘制完成后变为 `true`。超时仍未置位的访问，在端上记为 TTFD 超时，避免慢样本从分位数里消失。

### 3.3 帧率

JS 帧用 rAF，窗口随页面可见性开关。下面这段量的是 JS 线程，UI 帧要走原生回调或 Sentry 的帧计数。

```typescript
class JsFrameMonitor {
  private frames = 0;
  private dropped = 0;
  private longTasks = 0;
  private blockedMs = 0;
  private last = 0;
  private startedAt = 0;
  private active = false;
  private raf = 0;

  start(frameBudgetMs: number) {
    this.frames = 0;
    this.dropped = 0;
    this.longTasks = 0;
    this.blockedMs = 0;
    this.active = true;
    this.startedAt = performance.now();
    this.last = this.startedAt;
    const tick = () => {
      if (!this.active) return;
      const now = performance.now();
      const delta = now - this.last;
      this.last = now;
      this.frames += 1;
      // 间隔里容纳了几帧，多出来的就是 JS 线程没跟上的帧
      this.dropped += Math.max(0, Math.round(delta / frameBudgetMs) - 1);
      if (delta - frameBudgetMs > 50) {
        this.longTasks += 1;
        this.blockedMs += delta - frameBudgetMs;
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    this.active = false;
    cancelAnimationFrame(this.raf);
    const elapsed = this.last - this.startedAt;
    return {
      jsFps: elapsed > 0 ? (this.frames * 1000) / elapsed : 0,
      jsDroppedFrames: this.dropped,
      longTasks: this.longTasks,
      blockedMs: this.blockedMs,
    };
  }
}
```

`frameBudgetMs` 传入 `1000 / 刷新率`。页面 blur 或 App 进入后台时 `stop()`，把返回值并进这一次页面样本。

UI 帧的原生入口：

| 指标 | iOS | Android |
| ---- | --- | ------- |
| UI 帧耗时 | `CADisplayLink` | `Choreographer.FrameCallback` |
| 慢帧 / 冻结帧汇总 | Sentry `enableNativeFramesTracking` 写在页面事务上 | 同左 |
| 进程内存 | `task_vm_info.phys_footprint` | `Debug.getPss()` |
| 整机剩余内存 | `os_proc_available_memory` | `ActivityManager.getMemoryInfo()` |
| CPU（排查用，不做版本门禁） | `host_processor_info` | `/proc/stat` 与进程 `utime` |

UI 掉帧率、慢帧率、冻结帧用原生帧回调的「期望帧数 − 实际提交帧数」和单帧耗时。上面 rAF 的 `jsDroppedFrames` 只代表 JS 线程错过的回调。

### 3.4 内存

按采样点读进程内存，维护会话峰值和当前页进入时的基线。进后台时把峰值、最后一次采样、尚未结算的页面增量发出去。开发期查泄漏用 DevTools 的内存快照；线上只保留峰值、增量和 OOM 关联，不做堆快照。

### 3.5 网络

JS 拦截适合统一拿到总耗时和状态码。取消的请求（`AbortError`）不进入成功率分母。

```typescript
const originalFetch = global.fetch.bind(global);

global.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url;
  const path = normalizePath(url);
  const start = Date.now();
  try {
    const response = await originalFetch(input, init);
    reportNetwork({
      path,
      duration: Date.now() - start,
      status: response.status,
      ok: response.ok,
    });
    return response;
  } catch (error) {
    const aborted = (error as Error).name === "AbortError";
    if (!aborted) {
      reportNetwork({
        path,
        duration: Date.now() - start,
        status: 0,
        ok: false,
      });
    }
    throw error;
  }
};
```

DNS、TCP、TLS、TTFB 由 OkHttp / URLSession 的计时回调，按同一套路径模板上报。同一请求的 JS 总耗时和原生分阶段用一个客户端生成的请求 id 串起来。

### 3.6 上报时机

| 样本 | 结算时刻 |
| ---- | -------- |
| 冷启动各阶段 + 冷启动 FCP / TTI | 首页 TTI 标记完成时，只发一次 |
| 页面 FCP / TTI / TTFD / 帧率 / Long Task | 页面 blur，或 App 进入 `background` |
| 内存峰值 | 进入后台，以及单次采样超过档位阈值时立即发 |
| 网络 | 请求结束立即入队，随批量上报离开 |

页面可能被杀掉，进后台时把未发送的汇总写进本地存储（MMKV），下次启动补报。补报仍带原会话的版本和 Bundle 哈希。

## 四、Sentry 采集与 APM 的对比

Sentry 和 APM 解决的问题不同。Sentry 的性能数据是挂在采样事务上的链路和 Mobile Vitals，和错误、Release、面包屑在一起。APM（阿里云 ARMS、Firebase Performance，或自建的指标库）存的是可聚合的时序指标，用来做分位数大盘。接入和符号表以 [Sentry 接入](../Sentry.md) 为准，这里只比较性能采集。

### 4.1 Sentry 能直接拿到的性能数据

`@sentry/react-native` 在 `tracesSampleRate > 0` 且打开对应开关后，产生的是事务和 span，帧计数贴在页面事务上，而不是逐帧事件。

| 能力 | 开关 / API | 得到什么 |
| ---- | ---------- | -------- |
| 冷 / 温启动 | `enableAppStartTracking` | 进程创建到首帧的 span，含原生阶段 |
| 页面事务 | `enableAutoPerformanceTracing` + React Navigation 集成 | 每次页面访问一条事务。没有页面事务，TTID 和帧率就没有页面维度 |
| TTID | 导航集成自动记录 | 对应页面 FCP |
| TTFD | `Sentry.TimeToFullDisplay` | 对应首屏数据渲染完成，需业务把 `record` 置位 |
| 慢帧 / 冻结帧 | `enableNativeFramesTracking` | 事务上的 `frames_total`、`frames_slow`、`frames_frozen`。慢帧阈值约 16ms |
| JS 阻塞 | `enableStallTracking` | JS 线程失去响应的 span，用来对调用栈 |
| 网络 | 自动包装 `fetch` / XHR | span 上的总耗时和状态码，不含 DNS / TCP / TLS |
| 自定义耗时 | `Sentry.startSpan` | 一条业务链路，例如下单 |
| Hermes 火焰图 | `profilesSampleRate` | 某次卡顿的采样调用栈，不是帧率指标 |

```typescript
import * as Sentry from "@sentry/react-native";

Sentry.init({
  dsn: "https://examplePublicKey@o0.ingest.sentry.io/0",
  tracesSampleRate: 0.2,
  enableAutoPerformanceTracing: true,
  enableAppStartTracking: true,
  enableNativeFramesTracking: true,
  enableStallTracking: true,
});
```

生产环境 `tracesSampleRate` 从 0.1～0.2 起。它同时决定启动、页面、网络 span 的样本比例。错误采样由 `sampleRate` 单独控制，见 Sentry 文档。

### 4.2 APM 能补上的部分

APM 按指标上报：端上先收成一个数或一张直方图，再按版本、页面、机型聚合。内存曲线、按真实刷新率计算的慢帧率、网络分阶段、全量 P75 大盘，适合放在这里。

| 方案 | 性能上适合做什么 |
| ---- | ---------------- |
| **阿里云 ARMS**（`@arms/rum-reactnative`） | JS 层的 API 耗时、页面访问、自定义指标。帧率和进程内存要自己采了再当自定义指标写进去 |
| **Firebase Performance** | 自定义 Trace；Android 可通过原生插件拦截 OkHttp，拿到更接近原生的 HTTP 耗时。启动和屏幕渲染依赖原生 SDK |
| **自建（OpenTelemetry 或直接写时序库）** | JS 侧用 span 串「点击 → 路由 → 请求」。帧率、启动偏移、PSS / footprint 在 Native 收成 metric 再导出。只装 JS 版 OTel 包看不到 UI 帧和进程内存 |

自定义 Trace 的形状（以 Firebase 为例）：

```typescript
import perf from "@react-native-firebase/perf";

async function customTrace() {
  const trace = await perf().startTrace("checkout_flow");
  trace.putAttribute("user_type", "vip");
  trace.putMetric("item_count", 3);
  await trace.stop();
}
```

这类 Trace 回答「这条业务链路花了多久」。页面慢帧率和内存峰值仍按一次可见周期汇总，作为指标上报。

### 4.3 对照

| 维度 | Sentry | APM / 自建指标 |
| ---- | ------ | -------------- |
| 数据模型 | 采样事务 + span。帧数贴在事务上 | 直方图、比值、采样序列 |
| 冷启动 | App Start span，含进程到首帧，能下钻到原生阶段 | 端上算出的冷启动 FCP 直方图，样本可以更密 |
| 页面首屏 | TTID 自动，TTFD 要业务标记 | 同一套 mark，结算时当指标上报 |
| UI 帧 | 慢帧 / 冻结帧比例。慢帧阈值约 16ms | 可按真实刷新率自算掉帧率和慢帧率 |
| JS 卡顿 | stall span，能看到挂在哪次页面上 | Long Task 次数和累计阻塞时长 |
| 网络 | `fetch` 总耗时、状态码 | 加上 OkHttp / URLSession 的 DNS、TCP、TLS、TTFB |
| 内存 | 不作为常规指标 | PSS / `phys_footprint` 的峰值和页面增量 |
| 包体积 | 不采集 | 不采集。放在 CI |
| 错误与符号 | Issue 聚合、面包屑、Hermes source map、dSYM、mapping，和性能事务在同一个 Release 下 | 需要另接崩溃 SDK 才能把慢和崩溃对上同一次发布 |
| 统计 | 受 `tracesSampleRate` 限制的事务样本 | 端上预聚合后的指标，P75 可以覆盖更高比例的启动和页面 |
| 告警 | 适合错误率和某条事务的耗时回归 | 适合 FCP、慢帧率、内存峰值相对上一版的抬升 |
| 成本 | 按错误事件和事务配额计。逐帧写事务会打满配额 | 按指标点数计。页面结束发一条汇总，成本可控 |
| 数据位置 | SaaS 默认在境外。符号表能否上传见 Sentry 文档的合规部分 | 国内 APM 或自建可留在内网 |

### 4.4 分工

已经接入 Sentry 的应用，用 Sentry 回答两件事：这次 Release 有没有新的错误和崩溃，慢发生在启动、首屏、掉帧还是某个接口 span。开关按 4.1 打开即可，TTFD 在首页和核心列表补上。

下面这些用 APM 或自建指标，不塞进 Sentry 事务：

- 按内存档位、刷新率聚合的冷启动 FCP P75、页面慢帧率、冻结帧次数
- 进程内存峰值和页面增量
- DNS / TCP / TLS / TTFB
- 业务链路上需要高采样的耗时直方图

同一指标只保留一个对外口径。对外的「冷启动 FCP」以进程创建到首页首次有效内容为准。Sentry App Start 的首帧时间和这个 FCP 起点相同、终点更早（第一帧，未必已有业务内容），看板上的名字分开写。

两边都采页面耗时时，共用一个 `page` 名和 Bundle 哈希，保证版本对比对得上 [稳定性](./Stability.md) 里的熔断输入。

## 五、上报链路

```text
+----------+    +----------+    +----------+    +----------+
|  RN 客户端 |----|  端上汇总  |----|  上报网关  |----|  存储     |
|  帧/内存   |    | 一条页面   |    | 鉴权/限流  |    | 时序指标  |
|  启动标记  |    | 或一条启动 |    |            |    | 或 Sentry |
+----------+    +----------+    +----------+    +----------+
```

帧监控、内存采样留在客户端；离开页面时已经是汇总值。网关只做鉴权、限流和按类型写入：采样事务进 Sentry，预聚合指标进时序库。

| 策略 | 做法 |
| ---- | ---- |
| **采样** | Sentry 性能事务 10%～20%。预聚合后的启动、页面帧率、内存可以提高采样，甚至全量，因为一条页面只有一个汇总 |
| **批量** | 指标队列按 3 秒或 20 条发送。崩溃、ANR、冻结帧立即发 |
| **网络** | 蜂窝网络下优先发崩溃、冻结帧和启动超时，其余汇总随下一次 Wi-Fi 或下次启动补报 |
| **缓存** | 发送失败写入 MMKV，下次启动补报，带原 release 和 Bundle 哈希 |
| **脱敏** | 路径模板化，去掉 query。请求体、响应体、用户输入不进性能事件 |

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
    "js_long_tasks": 2,
    "js_blocked_ms": 140,
    "memory_delta": 12
  }
}
```

冷启动单独一条，`type` 为 `startup`，带上 `native_start`、`runtime_init`、`bundle_execute`，以及加过进程偏移的 `fcp`、`tti`、`ttfd`。

## 六、基线与告警

每个版本保存一份基线：冷启动 FCP 的 P75、核心页面慢帧率、内存峰值 P75、hbc 体积、核心接口 P95。告警比较的是这一版相对上一稳定版的抬升，阈值是值班的起点。

| 检查项 | 基线示例 | 告警 |
| ------ | -------- | ---- |
| 冷启动 FCP P75 | 1800ms | > 2s，或比上一稳定版明显变慢 |
| 冷启动 TTI P75 | 2400ms | > 3s |
| 首页慢帧率 | 4% | > 10%，或冻结帧出现 |
| 内存峰值 P75 | 按档位 | 低端 > 256MB，中高端 > 400MB |
| hbc / Bundle | 1.2MB | > 1.5MB，或增幅 > 10%，阻断发布 |
| 核心接口 P95 | 800ms | > 1500ms，或成功率下降 |

FCP、冻结帧、OOM 与错误率一起作为灰度熔断的输入，规则见 [RN 稳定性](./Stability.md)。

开发期定位仍用 React Native DevTools 的 Profiler 看重渲染，用 Perfetto、Android Studio Profiler 或 Instruments 看 UI 帧和内存分配。这些工具不产生线上指标。

## 七、小结

1. **口径先写死再采集。** 冷启动从进程创建算到首页有效内容；页面指标从路由算到 blur。延迟看 P75 / P95，帧和内存按一次可见周期汇总。
2. **两条帧时钟分开。** UI 帧看屏幕有没有按时画出来，JS 帧和 Long Task 看线程有没有被堵住。
3. **Sentry 负责把慢和某一次 Release、某条错误联系起来。** 启动 span、TTID / TTFD、冻结帧、接口 span 用它。
4. **APM 负责分位数大盘。** 内存、按刷新率计算的慢帧率、网络分阶段、高采样直方图走指标，不上报逐帧事件。
5. **包体积留在 CI。** 线上采样看不到 hbc 变大，发布前用基线拦住。
