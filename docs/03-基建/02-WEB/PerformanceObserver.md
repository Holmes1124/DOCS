# PerformanceObserver API

## 一、概述

`PerformanceObserver` 是 Web Performance API 提供的核心接口，用于**监听浏览器性能事件**。它允许开发者异步获取性能度量数据（如页面加载耗时、资源加载时间、布局偏移等），而无需轮询 `performance.getEntries()`。

**核心价值**：

- **异步非阻塞**：性能数据到达时通过回调通知，不占用主线程
- **精确监听**：只关注你关心的指标类型，过滤无关数据
- **实时性强**：性能事件发生时立即触发回调，适合实时监控场景
- **渐进增强**：与 `performance.getEntriesByType()` 配合可获取历史数据

**API 签名**：

```javascript
const observer = new PerformanceObserver((list, observer) => {
  // 处理性能条目
});
observer.observe(options);
```

---

## 二、基本用法

### 2.1 最简示例

```javascript
const observer = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    console.log(entry.name, entry.entryType, entry.startTime, entry.duration);
  }
});

// 监听资源加载事件
observer.observe({ type: "resource", buffered: true });
```

### 2.2 监听多种类型

```javascript
const observer = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    switch (entry.entryType) {
      case "paint":
        console.log("Paint:", entry.name, entry.startTime);
        break;
      case "largest-contentful-paint":
        console.log("LCP:", entry.startTime);
        break;
      case "layout-shift":
        console.log("CLS:", entry.value);
        break;
    }
  }
});

// 同时监听多种类型
observer.observe({
  type: "paint",
  buffered: true,
});
observer.observe({
  type: "largest-contentful-paint",
  buffered: true,
});
observer.observe({
  type: "layout-shift",
  buffered: true,
});
```

### 2.3 使用 types 参数（已废弃）

```javascript
// ❌ 不推荐：types 数组方式已废弃，各类型行为不一致
observer.observe({
  types: ["paint", "resource"],
  buffered: true,
});

// ✅ 推荐：分别调用 observe()
observer.observe({ type: "paint", buffered: true });
observer.observe({ type: "resource", buffered: true });
```

---

## 三、核心概念详解

### 3.1 回调函数参数

回调函数接收两个参数：

| 参数       | 类型                           | 说明                 |
| ---------- | ------------------------------ | -------------------- |
| `list`     | `PerformanceObserverEntryList` | 新到达的性能条目集合 |
| `observer` | `PerformanceObserver`          | 观察器实例本身       |

`PerformanceObserverEntryList` 提供以下方法：

| 方法                            | 返回值               | 说明                                    |
| ------------------------------- | -------------------- | --------------------------------------- |
| `getEntries()`                  | `PerformanceEntry[]` | 所有未消费的新条目，按 `startTime` 排序 |
| `getEntriesByType(type)`        | `PerformanceEntry[]` | 按类型过滤（已废弃，不推荐）            |
| `getEntriesByName(name, type?)` | `PerformanceEntry[]` | 按名称和类型过滤（已废弃，不推荐）      |

### 3.2 关键概念：buffered

`buffered: true` 表示**回放历史数据**。默认情况下，`PerformanceObserver` 只接收注册之后新产生的性能事件。设为 `true` 后，会在回调中立即回放该类型已发生的事件。

```javascript
// 页面加载 2 秒后才注册
setTimeout(() => {
  const obs = new PerformanceObserver((list) => {
    // 即使 FCP 在注册前已经发生，这里也能收到
    console.log(list.getEntries());
  });
  obs.observe({ type: "paint", buffered: true });
}, 2000);
```

**注意**：`buffered` 的回放取决于浏览器的 Performance Timeline 缓冲区大小和保留策略。某些类型（如 `event`）不支持 buffered 回放。

### 3.3 生命周期方法

```javascript
const observer = new PerformanceObserver(callback);
observer.observe({ type: "..." });

// 获取尚未通过回调处理完的条目（调用后 list 会被清空）
const remaining = observer.takeRecords();

// 停止监听某种类型
observer.disconnect(); // 停止所有监听

// 重置（断开并重新连接，保留配置）
observer.takeRecords(); // 先清空
```

---

## 四、支持的 EntryType 详解

### 4.1 指标分类总览

| 分类     | EntryType                  | 触发时机        | 是否支持 buffered | 是否持续触发 |
| -------- | -------------------------- | --------------- | :---------------: | :----------: |
| 页面导航 | `navigation`               | 页面加载完成    |        ✅         |  ❌（单次）  |
| 资源加载 | `resource`                 | 资源加载完成    |        ✅         |      ✅      |
| 绘制     | `paint`                    | FCP/FP 发生时   |        ✅         | ❌（1-2次）  |
| 渲染     | `event`                    | 用户交互事件    |        ❌         |      ✅      |
| 渲染     | `first-input`              | 首次输入延迟    |        ✅         |  ❌（单次）  |
| 渲染     | `largest-contentful-paint` | LCP 候选更新    |        ✅         |  ✅（多次）  |
| 渲染     | `layout-shift`             | 布局偏移        |        ✅         |  ✅（持续）  |
| 渲染     | `long-animation-frame`     | 长动画帧        |        ✅         |      ✅      |
| 用户时序 | `measure`                  | 手动标记        |        ✅         |      ✅      |
| 用户时序 | `mark`                     | 手动标记        |        ✅         |      ✅      |
| 内存     | `element`                  | 元素曝光/交互   |        ❌         |      ✅      |
| 服务器   | `longtask`                 | 长任务（>50ms） |        ✅         |      ✅      |

### 4.2 PerformanceEntry 基础属性

所有性能条目都继承自 `PerformanceEntry`，包含以下基础字段：

```typescript
interface PerformanceEntry {
  name: string; // 标识名称（含义随 entryType 变化）
  entryType: string; // 条目类型
  startTime: DOMHighResTimeStamp; // 相对于 timeOrigin 的起始时间（ms）
  duration: DOMHighResTimeStamp; // 持续时间（ms）
}
```

---

## 五、各类型指标详解与代码示例

### 5.1 页面加载性能（Navigation Timing）

```javascript
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    console.table({
      "TTFB (首字节)": entry.responseStart,
      "DOM Ready": entry.domContentLoadedEventEnd,
      "Load 完成": entry.loadEventEnd,
      "DNS 解析": entry.domainLookupEnd - entry.domainLookupStart,
      "TCP 连接": entry.connectEnd - entry.connectStart,
      "SSL 握手":
        entry.secureConnectionStart > 0
          ? entry.connectEnd - entry.secureConnectionStart
          : 0,
      内容下载: entry.responseEnd - entry.responseStart,
      "DOM 解析": entry.domInteractive - entry.responseEnd,
    });
  }
}).observe({ type: "navigation", buffered: true });
```

### 5.2 资源加载监控（Resource Timing）

```javascript
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.responseStatus >= 400) {
      reportError({
        type: "resource_error",
        url: entry.name,
        status: entry.responseStatus,
        duration: entry.duration,
      });
    }

    if (entry.transferSize === 0 && entry.decodedBodySize > 0) {
      // 命中缓存（disk/memory cache）
      console.log(`[Cache Hit] ${entry.name}`);
    }

    if (entry.duration > 3000) {
      console.warn(
        `[慢资源] ${entry.initiatorType}: ${entry.name} (${entry.duration}ms)`,
      );
    }
  }
}).observe({ type: "resource", buffered: true });
```

`PerformanceResourceTiming` 额外字段：

| 字段                   | 说明                                                                     |
| ---------------------- | ------------------------------------------------------------------------ |
| `initiatorType`        | 发起类型：`script` / `link` / `img` / `css` / `xmlhttprequest` / `fetch` |
| `responseStatus`       | HTTP 状态码（Chrome 94+）                                                |
| `transferSize`         | 实际传输大小（含 headers），0 表示缓存命中                               |
| `encodedBodySize`      | 编码后大小（gzip 压缩后）                                                |
| `decodedBodySize`      | 解码后大小（原始大小）                                                   |
| `nextHopProtocol`      | 使用的协议：`h2` / `h3` / `http/1.1`                                     |
| `renderBlockingStatus` | 是否阻塞渲染：`blocking` / `non-blocking` / `unknown`                    |

### 5.3 绘制指标（FP / FCP）

```javascript
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.name === "first-paint") {
      console.log("FP（首次绘制）:", entry.startTime.toFixed(1), "ms");
    }
    if (entry.name === "first-contentful-paint") {
      console.log("FCP（首次内容绘制）:", entry.startTime.toFixed(1), "ms");
    }
  }
}).observe({ type: "paint", buffered: true });
```

### 5.4 LCP（最大内容绘制）

```javascript
let LCP = 0;
let LCPEntry = null;

const lcpObserver = new PerformanceObserver((list) => {
  const entries = list.getEntries();
  const lastEntry = entries[entries.length - 1];

  LCP = lastEntry.startTime;
  LCPEntry = lastEntry;

  // 可选：当用户交互（点击/键盘）后 LCP 不再更新
  ["click", "keydown", "pointerdown"].forEach((type) => {
    addEventListener(type, () => lcpObserver.disconnect(), { once: true });
  });
});

lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });

// LCP 条目额外字段：
// - element: 对应的 DOM 元素
// - url: 如果是图片元素，返回图片 URL
// - size: 元素面积（像素）
// - renderStart: 渲染开始时间
// - loadState: "complete" | "loading"（图片加载状态）
```

### 5.5 CLS（累积布局偏移）

```javascript
let CLS = 0;
const clsEntries = [];

new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.hadRecentInput) continue; // 排除用户交互 500ms 内的偏移

    CLS += entry.value;
    clsEntries.push({
      value: entry.value,
      startTime: entry.startTime,
      sources: entry.sources?.map((s) => ({
        node: s.node?.nodeName,
        previousRect: s.previousRect,
        currentRect: s.currentRect,
      })),
    });
  }
}).observe({ type: "layout-shift", buffered: true });

// CLS 条目额外字段：
// - value: 本次偏移的分数（0-1）
// - hadRecentInput: 是否发生在用户输入 500ms 内（应忽略）
// - sources: 偏移源元素数组，包含 node、previousRect、currentRect
```

### 5.6 INP（Interaction to Next Paint）

```javascript
let INP = 0;

new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    // INP = 所有交互中 processing + rendering 耗时的最大值
    // （排除最后一个，因为最后一个可能不完整）
    const allEntries = list.getEntries();
    const sorted = [...allEntries].sort((a, b) => b.duration - a.duration);
    const secondWorst = sorted[1] || sorted[0]; // 排除最后一个不完整交互
    INP = secondWorst.duration;
  }
}).observe({ type: "event", durationThreshold: 40, buffered: true });

// Event Timing 条目额外字段：
// - processingStart / processingEnd: 事件处理器执行时间
// - interactionId: 交互唯一标识
// - interactionTiming: INP 候选值
// - target: 触发事件的 DOM 元素
```

### 5.7 TTFB（首字节时间）

```javascript
// 方式一：从 navigation 条目计算
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    const TTFB = entry.responseStart; // TTFB = responseStart - fetchStart（通常 fetchStart ≈ 0）
    console.log("TTFB:", TTFB.toFixed(1), "ms");
  }
}).observe({ type: "navigation", buffered: true });

// 方式二：直接读取
const nav = performance.getEntriesByType("navigation")[0];
const ttfb = nav ? nav.responseStart - nav.fetchStart : 0;
```

### 5.8 First Input Delay（FID）

```javascript
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    console.log("FID:", entry.duration, "ms");
    // entry.processingStart - entry.startTime = 延迟
    // entry.processingEnd - entry.processingStart = 处理时间
  }
}).observe({ type: "first-input", buffered: true });
```

### 5.9 Long Task（长任务检测）

```javascript
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    console.warn(`[Long Task] ${entry.duration}ms`, {
      name: entry.name,
      startTime: entry.startTime,
      // attribution: 归因信息（Chrome 95+）
      attribution: entry.attribution,
    });
  }
}).observe({ type: "longtask", buffered: true });

// 额外字段：
// - attribution: 归因数组，包含 containerType、containerName、containerId、containerSrc
```

### 5.10 用户自定义度量（Mark / Measure）

```javascript
// 手动打点
performance.mark("start");
doSomethingExpensive();
performance.mark("end");

performance.measure("expensive-task", "start", "end");

// 监听自定义度量
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.entryType === "measure") {
      console.log(`[Measure] ${entry.name}: ${entry.duration}ms`);
    }
  }
}).observe({ type: "measure", buffered: true });
```

---

## 六、完整性能监控 SDK 示例

以下是一个生产级的性能监控 SDK 骨架：

```javascript
class PerformanceMonitor {
  constructor(reportFn) {
    this.reportFn = reportFn;
    this.observers = [];
    this.vitals = {};
    this.init();
  }

  init() {
    this.observePaint();
    this.observeLCP();
    this.observeCLS();
    this.observeINP();
    this.observeTTFB();
    this.observeResource();
    this.observeLongTask();
  }

  // --- 核心 Web Vitals ---

  observeTTFB() {
    this.safeObserve("navigation", (entries) => {
      for (const e of entries) {
        this.vitals.TTFB = e.responseStart;
      }
    });
  }

  observePaint() {
    this.safeObserve("paint", (entries) => {
      for (const e of entries) {
        if (e.name === "first-contentful-paint") {
          this.vitals.FCP = e.startTime;
        }
      }
    });
  }

  observeLCP() {
    let value = 0;
    let lastEntry = null;
    const obs = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      lastEntry = entries[entries.length - 1];
      value = lastEntry.startTime;
    });
    obs.observe({ type: "largest-contentful-paint", buffered: true });

    // 用户交互后停止监听
    ["click", "keydown", "pointerdown", "touchstart"].forEach((evt) => {
      addEventListener(
        evt,
        () => {
          obs.disconnect();
          this.vitals.LCP = value;
          this.report("LCP", value, { element: lastEntry?.element?.tagName });
        },
        { once: true, capture: true },
      );
    });

    this.observers.push(obs);
  }

  observeCLS() {
    let value = 0;
    const obs = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (!e.hadRecentInput) {
          value += e.value;
        }
      }
    });
    obs.observe({ type: "layout-shift", buffered: true });

    // 页面隐藏时上报
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        this.vitals.CLS = value;
        this.report("CLS", value);
      }
    });

    this.observers.push(obs);
  }

  observeINP() {
    const candidates = [];
    const obs = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (e.interactionId) {
          candidates.push(e.duration);
          candidates.sort((a, b) => b - a);
          this.vitals.INP = candidates[0]; // 取最大值（简化版）
        }
      }
    });
    obs.observe({ type: "event", durationThreshold: 40, buffered: true });
    this.observers.push(obs);
  }

  // --- 辅助监控 ---

  observeResource() {
    this.safeObserve("resource", (entries) => {
      for (const e of entries) {
        if (e.responseStatus >= 400) {
          this.report("RESOURCE_ERROR", e.duration, {
            url: e.name,
            status: e.responseStatus,
            initiator: e.initiatorType,
          });
        }
      }
    });
  }

  observeLongTask() {
    this.safeObserve("longtask", (entries) => {
      for (const e of entries) {
        if (e.duration > 100) {
          this.report("LONG_TASK", e.duration, { startTime: e.startTime });
        }
      }
    });
  }

  // --- 工具方法 ---

  safeObserve(type, callback) {
    try {
      const obs = new PerformanceObserver((list) => {
        callback(list.getEntries());
      });
      obs.observe({ type, buffered: true });
      this.observers.push(obs);
    } catch (e) {
      console.warn(`[PerfMonitor] Unsupported type: ${type}`);
    }
  }

  report(name, value, extras = {}) {
    this.reportFn({
      name,
      value: Math.round(value),
      page: location.href,
      timestamp: Date.now(),
      ...extras,
    });
  }

  destroy() {
    this.observers.forEach((obs) => obs.disconnect());
    this.observers = [];
  }
}

// 使用
const monitor = new PerformanceMonitor((data) => {
  // 上报逻辑
  if (navigator.sendBeacon) {
    navigator.sendBeacon("/api/vitals", JSON.stringify(data));
  }
});
```

---

## 七、浏览器兼容性

| 特性                               | Chrome | Firefox | Safari | Edge |
| ---------------------------------- | ------ | ------- | ------ | ---- |
| `PerformanceObserver` 基本支持     | 25+    | 53+     | 11+    | 12+  |
| `observe({ type })` 单类型         | 55+    | 57+     | 11+    | 79+  |
| `observe({ types: [...] })` 多类型 | 60+    | 57+     | 11+    | 79+  |
| `buffered` 选项                    | 65+    | 58+     | 14.1+  | 79+  |
| `largest-contentful-paint`         | 77+    | ❌      | 14.1+  | 79+  |
| `layout-shift` (CLS)               | 77+    | 109+    | ❌     | 79+  |
| `event` (INP)                      | 96+    | ❌      | ❌     | 96+  |
| `long-animation-frame`             | 123+   | ❌      | ❌     | 123+ |
| `responseStatus` (Resource)        | 109+   | ❌      | ❌     | 123+ |

**兼容性处理建议**：

```javascript
// 特性检测
if ("PerformanceObserver" in window) {
  const supportedTypes = PerformanceObserver.supportedEntryTypes;
  console.log(supportedTypes);
  // ["element", "event", "first-input", "layout-shift",
  //  "largest-contentful-paint", "long-animation-frame",
  //  "longtask", "measure", "navigation", "paint", "resource"]

  if (supportedTypes?.includes("largest-contentful-paint")) {
    // 安全使用 LCP 监听
  }
}
```

---

## 八、最佳实践与注意事项

### 8.1 性能相关

| 建议                          | 说明                                                                   |
| ----------------------------- | ---------------------------------------------------------------------- |
| 使用 `buffered: true`         | 确保不因注册延迟丢失关键指标                                           |
| LCP 监听在交互后 disconnect   | 避免不必要的内存占用                                                   |
| `resource` 类型注意缓冲区溢出 | Performance Timeline 有容量限制（默认 250 条），超出后最早条目会被丢弃 |
| 及时 disconnect               | 不再需要时立即断开，避免内存泄漏                                       |
| 避免在回调中做重操作          | 回调节流/批量处理，不要逐条同步上报                                    |

### 8.2 数据准确性

| 注意点                | 说明                                                                    |
| --------------------- | ----------------------------------------------------------------------- |
| `startTime` 基准      | 所有 `startTime` 相对于 `performance.timeOrigin`，非 Unix 时间戳        |
| CLS 排除规则          | `hadRecentInput: true` 的条目必须忽略                                   |
| LCP 多次触发          | LCP 可能多次更新，始终取最后一次                                        |
| INP 最后一个不完整    | 排序后取第二大值，最后一个可能缺少 rendering 阶段                       |
| FCP vs FP             | `first-paint` 可能早于 `first-contentful-paint`，Core Web Vitals 用 FCP |
| Safari 不支持 CLS/INP | 需要做降级方案或用 `web-vitals` 库的 fallback                           |

### 8.3 数据上报策略

```javascript
// 批量合并 + 页面卸载保障
const queue = [];
let timer = null;

function batchReport(data) {
  queue.push(data);

  // 防抖合并
  clearTimeout(timer);
  timer = setTimeout(flush, 2000);
}

function flush() {
  if (queue.length === 0) return;
  const payload = JSON.stringify(queue);

  if (navigator.sendBeacon) {
    navigator.sendBeacon("/api/vitals", payload);
  } else {
    fetch("/api/vitals", {
      method: "POST",
      body: payload,
      keepalive: true,
    });
  }

  queue.length = 0;
}

// 页面卸载时确保上报
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flush();
});
window.addEventListener("pagehide", flush);
```

### 8.4 与 web-vitals 库配合

Google 官方的 `web-vitals` 库已封装了上述所有复杂性，生产环境推荐使用：

```javascript
import { onCLS, onFCP, onLCP, onINP, onTTFB } from "web-vitals";

function sendToAnalytics(metric) {
  const body = JSON.stringify({
    name: metric.name,
    value: metric.value,
    rating: metric.rating, // "good" | "needs-improvement" | "poor"
    delta: metric.delta,
    id: metric.id, // 会话级唯一标识
    page: location.pathname,
  });
  navigator.sendBeacon("/collect", body);
}

onCLS(sendToAnalytics);
onFCP(sendToAnalytics);
onLCP(sendToAnalytics);
onINP(sendToAnalytics);
onTTFB(sendToAnalytics);
```

---

## 九、调试工具

### 9.1 浏览器 DevTools

- **Chrome**: Application → Performance → 录制后在火焰图中查看 Long Task
- **Chrome**: Performance 面板 → Timings → 显示 LCP/CLP/INP 标记
- **Console**: `performance.getEntriesByType("paint")` 快速查看

### 9.2 快速调试代码

```javascript
// 打印所有 Performance Timeline 条目
function dumpAllEntries() {
  const types = PerformanceObserver.supportedEntryTypes || [];
  types.forEach((type) => {
    const entries = performance.getEntriesByType(type);
    if (entries.length > 0) {
      console.group(`[${type}] ${entries.length} entries`);
      console.table(
        entries.map((e) => ({
          name: e.name.slice(0, 50),
          startTime: e.startTime.toFixed(1),
          duration: e.duration?.toFixed(1),
        })),
      );
      console.groupEnd();
    }
  });
}
dumpAllEntries();
```

---

## 十、常见问题

### Q1: PerformanceObserver 没有触发回调？

可能原因：

- 观察的类型当前浏览器不支持（先检查 `supportedEntryTypes`）
- 未设置 `buffered: true`，且事件已在注册前发生
- 页面使用 BFCache 恢复时，Performance Timeline 可能不重置
- 类型拼写错误（如 `largest-contentful-paint` 不能简写）

### Q2: buffered: true 为什么不生效？

- `buffered` 依赖 Performance Timeline 缓冲区，如果条目已被淘汰则无法回放
- `event` 类型不支持 buffered
- 某些指标（如 `first-input`）在触发后缓冲区即清空
- Safari 15 之前对部分类型的 buffered 支持不完整

### Q3: 如何处理 BFCache 恢复？

```javascript
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && document.wasDiscarded) {
    // 从 BFCache 恢复，重新初始化 PerformanceObserver
    initMonitoring();
  }
});
```

### Q4: 性能数据中 duration 为 0 是什么意思？

对于某些指标（如 LCP、CLS、FCP），`duration` 没有实际意义（始终为 0），关键数据在其他专有字段中（`startTime`、`value` 等）。这是规范设计如此，不是异常。

---
