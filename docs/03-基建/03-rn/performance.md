# RN性能

本文档旨在从基建角度，系统性梳理 React Native (RN) 应用的核心性能指标，并提供生产环境下的数据采集与上报方案，帮助团队建立可观测、可告警、可回溯的性能监控体系。

## 一、核心性能指标体系

React Native 的性能监控需要覆盖 JS 线程、UI 渲染、内存及网络等多个维度。以下是必须关注的核心指标：

### 1. 启动性能 (Startup Performance)

启动速度直接影响用户留存，需将冷启动链路拆分为多个阶段进行监控：

| 指标                              | 含义                             | 参考目标 |
| --------------------------------- | -------------------------------- | -------- |
| **Native Start**                  | App 进程启动到 RN Runtime 初始化 | —        |
| **JS Start**                      | JS Runtime（Hermes）开始执行     | —        |
| **JS Bundle Execute**             | Bundle 开始执行到入口执行完成    | —        |
| **FCP**（First Contentful Paint） | 首屏首次出现有效内容             | < 2s     |
| **TTI**（Time to Interactive）    | 首屏真正可交互，事件处理器就绪   | < 3s     |

> 新版本 RN 已提供 `performance.rnStartupTiming` API，可获取 RN Runtime 初始化、JS Bundle entry 执行等阶段时间戳。

### 2. 渲染性能（帧率 / Frame Rate & Jank）

React Native 存在**两条独立的帧率**，需分别监控：

- **JS Frame Rate**：JS 线程处理业务逻辑（API 调用、事件响应、状态更新）的帧率。JS 线程阻塞会导致动画冻结、触摸响应延迟。
- **UI Frame Rate**：主线程处理原生 UI 渲染的帧率。

| 指标         | 说明                                | 参考目标  |
| ------------ | ----------------------------------- | --------- |
| **平均 FPS** | 页面/场景的平均帧率                 | >= 60 FPS |
| **掉帧率**   | 帧率低于阈值（如 < 55 FPS）的帧占比 | < 5%      |
| **冻结帧**   | 单帧渲染耗时 > 700ms 的极端卡顿     | 0 次      |
| **慢帧率**   | 单帧渲染耗时 > 16.67ms 的帧占比     | < 10%     |

### 3. 内存性能 (Memory Usage)

内存问题通常导致 App 崩溃或系统后台杀进程：

| 指标                       | 说明                                                             |
| -------------------------- | ---------------------------------------------------------------- |
| **RAM**                    | App 总内存占用（含 Native + JS）                                 |
| **JSC Heap / Hermes Heap** | JavaScript 引擎内存占用                                          |
| **GC 频率**                | 新生代/老生代垃圾回收次数                                        |
| **内存泄漏**               | 内存持续增长不释放（常见原因：未清理的监听器、图片缓存、定时器） |
| **峰值内存**               | 单次会话中的最高内存占用                                         |

> 参考目标：内存占用 < 设备总内存的 30%。

### 4. 网络性能

| 指标                   | 说明                                                 |
| ---------------------- | ---------------------------------------------------- |
| **请求耗时**           | DNS 解析 + TCP 连接 + TLS 握手 + 请求发送 + 响应接收 |
| **成功率**             | HTTP 2xx 响应占比                                    |
| **首字节时间（TTFB）** | 请求发出到收到第一个字节的时间                       |
| **响应体大小**         | 影响解析耗时和内存占用                               |

### 5. JS Bundle 体积

| 指标            | 说明                                                                |
| --------------- | ------------------------------------------------------------------- |
| **Bundle 大小** | 直接影响启动耗时，可通过 `npx react-native bundle --dev false` 检查 |
| **模块数量**    | 依赖越多，解析和执行越慢                                            |
| **重复依赖**    | 同一包被多次打包                                                    |

### 6. 组件渲染性能

| 指标           | 说明                                                        |
| -------------- | ----------------------------------------------------------- |
| **重渲染次数** | 组件不必要的 re-render，可通过 React DevTools Profiler 定位 |
| **Views 数量** | 当前创建和销毁的 UI 组件数量，应尽可能低                    |
| **Long Task**  | JS 主线程上执行超过 50ms 的同步任务                         |

### 7. Bridge / TurboModule 通信性能

| 指标                    | 说明                                                                            |
| ----------------------- | ------------------------------------------------------------------------------- |
| **Bridge 通信耗时**     | JS 与 Native 之间的跨线程通信耗时（新架构 TurboModules 下有所改善，但仍需关注） |
| **序列化/反序列化耗时** | 大 JSON 数据跨 Bridge 传输的开销                                                |

---

## 二、数据采集与上报方案

在生产环境中，需采用低侵入、低开销的采集策略。

### 1. 采集方式架构

```text
+-------------------------------------------------+
|                  采集层 (Client)                 |
|  +----------+ +----------+ +------------------+ |
|  | 自动采集  | | 手动埋点  | |  Native 桥接采集  | |
|  |(SDK Hook)| |(Custom)  | |(System APIs)     | |
|  +----------+ +----------+ +------------------+ |
+-------------------------------------------------+
```

### 2. 自动采集（SDK 内置）

主流 APM SDK（如阿里云 ARMS、Firebase Performance Monitoring、腾讯 Bugly）均支持自动采集：

- **启动耗时**：SDK 在 App 入口自动打点，采集冷启动各阶段时间。
- **页面切换**：集成 React Navigation 后自动采集页面名称和加载时间。
- **网络请求**：通过拦截 `fetch` / `XMLHttpRequest` 自动采集请求耗时、状态码、响应大小。Android 端可通过 Google Performance Monitoring Plugin 自动监控 HTTPS 请求。
- **JS 异常**：捕获 `ErrorBoundary`、`console.error`、未处理的 Promise Rejection。

### 3. 手动埋点（自定义 Trace）

对于业务关键路径，使用自定义 Trace 进行精确测量：

```typescript
import perf from "@react-native-firebase/perf";

// 自定义任务耗时追踪
async function customTrace() {
  const trace = await perf().startTrace("checkout_flow");
  trace.putAttribute("user_type", "vip");
  trace.putMetric("item_count", 3);
  // ... 业务逻辑
  await trace.stop();
}
```

### 4. 帧率与卡顿采集

可以使用 `react-native-performance` 库或手动利用 `requestAnimationFrame` 计算：

```typescript
// 方式一：使用 react-native-performance 库
import performance, { PerformanceObserver } from "react-native-performance";

const obs = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.entryType === "frame") {
      const fps = 1000 / entry.duration;
      if (fps < 55) {
        reportMetric("js_fps_drop", fps);
      }
    }
  }
});
obs.observe({ entryTypes: ["frame"] });
```

```typescript
// 方式二：手动 FPS 采集
class FrameRateMonitor {
  private frameRates: number[] = [];
  private lastTime = 0;

  start() {
    const tick = () => {
      const now = performance.now();
      if (this.lastTime) {
        const delta = now - this.lastTime;
        this.frameRates.push(1000 / delta);
      }
      this.lastTime = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  getAverageFPS(): number {
    if (!this.frameRates.length) return 0;
    return this.frameRates.reduce((a, b) => a + b) / this.frameRates.length;
  }

  getDroppedFrames(): number {
    return this.frameRates.filter((fps) => fps < 55).length;
  }
}
```

### 5. 内存与 Hermes 指标采集

在 Hermes 引擎下，可通过 Native 模块桥接获取精确的内存数据：

- **iOS**: 使用 `task_info` / `mach_task_basic_info` 获取物理内存占用。
- **Android**: 使用 `ActivityManager.getMemoryInfo()`。
- **JS Heap**: 通过 `react-native-heap-profiler` 或 Hermes 内部 API 获取 `allocated bytes`。

### 6. Native 层采集方式汇总

| 指标     | iOS 采集方式                         | Android 采集方式                  |
| -------- | ------------------------------------ | --------------------------------- |
| 内存占用 | `task_info` / `mach_task_basic_info` | `ActivityManager.getMemoryInfo()` |
| CPU 占用 | `host_processor_info`                | `/proc/stat`                      |
| 帧率     | `CADisplayLink` / `os_signpost`      | `Choreographer.FrameCallback`     |
| 磁盘 IO  | `dispatch_io` 统计                   | `Os.statvfs()`                    |

### 7. 网络请求监控

通过 Monkey Patching 拦截 `fetch` 和 `XMLHttpRequest`，自动注入请求 ID 并记录耗时：

```typescript
const originalFetch = global.fetch;
global.fetch = (url, options) => {
  const startTime = Date.now();
  return originalFetch(url, options)
    .then((response) => {
      reportNetworkMetrics(url, Date.now() - startTime, response.status);
      return response;
    })
    .catch((error) => {
      reportNetworkError(url, Date.now() - startTime, error);
      throw error;
    });
};
```

---

## 三、上报链路设计

### 1. 整体架构

```text
+----------+    +----------+    +----------+    +----------+
|  RN 客户端 |----|  采集SDK  |----|  上报网关  |----|  存储/分析 |
|  (埋点)   |    | (聚合/采样)|    | (鉴权/限流)|    | (时序DB)  |
+----------+    +----------+    +----------+    +----------+
                                                      |
                                                +-----v----+
                                                |  可视化    |
                                                | Dashboard |
                                                +----------+
```

### 2. 上报策略 (Reporting Strategy)

| 策略           | 说明                                                                    |
| -------------- | ----------------------------------------------------------------------- |
| **采样率控制** | 生产环境通常设置 10%~20% 的采样率（`sample: 0.1`），降低服务端压力      |
| **批量上报**   | 设置时间阈值（如 3s）和数量阈值（如 20 条），攒批发送，减少网络请求次数 |
| **优先级队列** | 崩溃/ANR 等关键事件优先上报，性能指标可延迟                             |
| **网络感知**   | Wi-Fi 环境下全量上报；蜂窝网络下仅上报关键错误，或暂停上报存本地        |
| **本地缓存**   | 上报失败时写入本地存储（MMKV / AsyncStorage / SQLite），下次启动补报    |
| **数据清洗**   | 严禁采集用户敏感信息（如密码、输入内容），仅采集性能数据                |

### 3. SDK 初始化示例（以 ARMS 为例）

```typescript
import armsRum from "@arms/rum-reactnative";

armsRum.init({
  endpoint: "<YOUR-ENDPOINT>",
  env: "prod",
  version: "1.0.0",
  sample: 0.1, // 10% 采样率
  collectors: {
    api: true, // API 请求监控
    jsError: true, // JS 错误捕获
    consoleError: true, // console.error 监听
  },
  sessionConfig: {
    sampleRate: 1, // 100% 会话采样
  },
  reportConfig: {
    flushTime: 3000, // 3s 上报间隔
    maxEventCount: 20, // 单次最大事件数
  },
});
```

### 4. 数据模型建议

每条性能事件建议包含以下字段：

```json
{
  "timestamp": 1717200000000,
  "app_version": "2.1.0",
  "device": {
    "platform": "ios",
    "os_version": "17.4",
    "model": "iPhone15,2",
    "memory_total": 6144
  },
  "session_id": "abc-123",
  "metrics": {
    "type": "startup",
    "native_start": 120,
    "js_start": 350,
    "bundle_execute": 800,
    "fcp": 1200,
    "tti": 1800
  }
}
```

---

## 四、推荐基建工具链

### 1. 开源与商业 APM 方案

- **阿里云 ARMS**：提供 `@arms/rum-reactnative` SDK，支持自动采集 API、JS 错误、页面切换，支持自定义 Trace。
- **Firebase Performance Monitoring**：支持自定义 Trace 和 HTTP 请求监控，Android 端可通过 Gradle 插件自动监控 HTTPS 请求。
- **腾讯 Bugly**：提供终端性能监控 Pro SDK，支持错误与页面访问监控。

### 2. 标准化追踪 (OpenTelemetry)

对于自建监控平台，建议接入 OpenTelemetry，统一 Trace 格式：

```bash
npm install @opentelemetry/api @opentelemetry/sdk-trace-base
npm install @opentelemetry/exporter-trace-otlp-http
```

通过 Span 记录从用户点击 -> 路由跳转 -> 组件渲染 -> 网络请求的全链路耗时。

### 3. 调试与可视化

- **Flipper**：React Native 官方调试平台，支持查看网络请求、数据库、内存分配及时间轴（Timeline）。
- **React DevTools Profiler**：用于定位组件不必要的重渲染（Re-renders）。

---

## 五、性能基线与 CI/CD 集成

建议在每个版本发布后，将核心指标存入基线数据库，在 CI/CD 流程中自动对比：

| 检查项       | 基线示例 | 告警阈值          |
| ------------ | -------- | ----------------- |
| 冷启动 TTI   | 1800ms   | > 2500ms 触发告警 |
| 首页平均 FPS | 58       | < 50 触发告警     |
| 内存峰值     | 256MB    | > 400MB 触发告警  |
| Bundle 大小  | 1.2MB    | > 1.5MB 阻断发布  |
| API P99 耗时 | 800ms    | > 1500ms 触发告警 |

> **核心原则**：聚焦启动速度和用户高频访问的页面（如首页、主列表），优先修复影响最大的问题。
