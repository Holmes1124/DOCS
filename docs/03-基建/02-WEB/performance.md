# WEB性能

## 一、为什么需要前端性能监控基建

在现代Web应用中，前端承载了越来越多的业务逻辑。一次页面白屏、一个未捕获的JS异常、一次接口超时，都可能直接导致用户流失。然而，很多团队的"前端监控"仅停留在安装Sentry抓取JS错误的层面——白屏、资源加载失败、接口异常这些用户真实遇到的问题，根本没有被覆盖。

一套完善的前端性能监控基建，应该具备以下能力：

- **全量错误捕获**：覆盖JS运行时错误、Promise异常、资源加载失败、接口错误、框架级异常
- **白屏主动检测**：不依赖错误日志，主动发现页面无内容的情况
- **核心性能指标采集**：首屏时间、LCP、FCP、CLS、INP等用户体验指标
- **数据上报与告警**：将采集数据聚合分析，异常时及时通知
- **根因定位与自愈**：自动关联上下文定位问题根因，必要时自动恢复

## 二、监控体系整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                    前端监控 SDK（单例）                        │
├─────────────────────────────────────────────────────────────┤
│  采集层                                                      │
│    ├── 错误捕获（JS / Promise / 资源 / 接口 / 框架）           │
│    ├── 白屏检测（关键元素 / FCP 阈值 / DOM快照）               │
│    ├── 性能指标（PerformanceObserver / Navigation Timing）    │
│    └── 行为采集（用户操作路径 / 页面停留）                      │
├─────────────────────────────────────────────────────────────┤
│  处理层                                                      │
│    ├── 错误聚合（指纹去重 / 采样限流）                         │
│    ├── 上下文关联（路由 / 版本 / 设备 / 网络）                  │
│    └── Source Map 映射（压缩栈还原为源码位置）                  │
├─────────────────────────────────────────────────────────────┤
│  上报层                                                      │
│    ├── sendBeacon（页面卸载时保证送达）                        │
│    ├── fetch + keepalive（常规上报）                          │
│    └── 批量合并 + 重试队列（降低请求频次）                      │
├─────────────────────────────────────────────────────────────┤
│  消费层                                                      │
│    ├── 实时告警（分级：P0电话 / P1群通知 / P2日报）             │
│    ├── 多维下钻（页面 / 版本 / 浏览器 / 地域 / 运营商）         │
│    └── 自动自愈（刷新 / 降级 / 回滚）                          │
└─────────────────────────────────────────────────────────────┘
```

## 三、错误捕获：全量覆盖各类异常

### 3.1 JS运行时错误（window.onerror）

`window.onerror` 是最基础的错误捕获方式，能捕获同步代码中未处理的异常：

```javascript
window.onerror = function (message, source, lineno, colno, error) {
  reportError({
    type: "js_error",
    message,
    source,
    lineno,
    colno,
    stack: error?.stack,
  });
  // 返回true可阻止默认错误处理
  return false;
};
```

**注意事项**：

- 跨域脚本错误只能拿到 "Script error"，需要在 `<script>` 标签添加 `crossorigin="anonymous"` 属性，并且服务端返回正确的 `Access-Control-Allow-Origin` 头
- `window.onerror` 不捕获 Promise rejection、资源加载错误和主动 `throw` 在 `try-catch` 中被吞掉的错误

### 3.2 Promise未处理拒绝（unhandledrejection）

```javascript
window.addEventListener("unhandledrejection", (event) => {
  reportError({
    type: "promise_rejection",
    reason: event.reason?.message || String(event.reason),
    stack: event.reason?.stack,
  });
});
```

**最佳实践**：封装统一的 Promise catch 层，在业务代码中主动上报被 catch 处理的异常，而不仅依赖 unhandledrejection。

### 3.3 资源加载失败

JS/CSS/图片等资源加载失败时，`error` 事件不会冒泡，必须在**捕获阶段**监听：

```javascript
window.addEventListener(
  "error",
  (event) => {
    // 区分资源加载错误与JS运行时错误
    if (event.target !== window && event.target !== document) {
      reportError({
        type: "resource_error",
        tagName: event.target.tagName,
        url: event.target.src || event.target.href,
        resourceType:
          event.target.tagName === "SCRIPT"
            ? "js"
            : event.target.tagName === "LINK"
              ? "css"
              : "image",
      });
    }
  },
  true,
); // 注意第三个参数 true，捕获阶段监听
```

也可以通过 `PerformanceObserver` 监听资源加载记录来被动采集：

```javascript
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.responseStatus >= 400 || entry.transferSize === 0) {
      reportError({
        type: "resource_error",
        url: entry.name,
        status: entry.responseStatus, // HTTP 状态码
        duration: entry.duration,
      });
    }
  }
}).observe({ type: "resource", buffered: true });
// type: "resource"： 每次有新的资源加载完成（或被 buffered: true 回放的历史资源），浏览器就会触发这个回调
```

### 3.4 接口异常监控

统一封装请求层（如 axios 拦截器），拦截所有接口的异常：

```javascript
axios.interceptors.response.use(
  (response) => {
    // 业务级错误码检测
    if (response.data.code !== 0) {
      reportError({
        type: "api_business_error",
        url: response.config.url,
        code: response.data.code,
        message: response.data.message,
        duration: response.headers["x-response-time"],
      });
    }
    return response;
  },
  (error) => {
    reportError({
      type: "api_error",
      url: error.config?.url,
      status: error.response?.status,
      message: error.message,
      duration: Date.now() - (error.config?.metadata?.startTime || Date.now()),
    });
    return Promise.reject(error);
  },
);
```

**关键指标**：慢接口（耗时 > 1000ms）、失败接口（4xx/5xx）、超时接口的数量和占比。核心接口失败可能直接导致白屏，需要与白屏事件关联。

### 3.5 框架级错误捕获

**React**：通过 Error Boundary 组件捕获子组件树中的渲染错误：

```javascript
class ErrorBoundary extends React.Component {
  componentDidCatch(error, errorInfo) {
    reportError({
      type: "react_error",
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
    });
  }
  render() {
    if (this.state.hasError) {
      return <FallbackUI />;
    }
    return this.props.children;
  }
}
```

**重要提醒**：如果 React 项目中没有写 Error Boundary，组件渲染错误会被框架内部吞掉，不会冒泡到 `window.onerror`。这是很多"白屏但无错误日志"的常见原因之一。

### 3.6 错误捕获方式总结

| 错误类型          | 捕获方式                | 能否冒泡       | 备注                    |
| ----------------- | ----------------------- | -------------- | ----------------------- |
| JS同步异常        | window.onerror          | —              | 跨域需 crossorigin 属性 |
| Promise未处理拒绝 | unhandledrejection事件  | —              | 已被catch的需主动上报   |
| 资源加载失败      | error事件（捕获阶段）   | 不冒泡         | 必须第三个参数传true    |
| 接口异常          | 请求层拦截器            | —              | 需统一封装请求层        |
| Vue组件错误       | app.config.errorHandler | —              | 全局配置即可            |
| React渲染错误     | Error Boundary          | 不冒泡到window | 必须手动包裹组件树      |
| 主动throw被catch  | catch中手动上报         | —              | 代码规范要求            |

## 四、白屏检测：主动发现无报错的页面空白

### 4.1 白屏的常见原因

白屏不一定伴随JS错误，很多情况下页面直接空白但控制台无任何报错：

1. **静态资源加载失败**：主JS文件CDN返回404、CSS加载失败导致样式丢失
2. **框架渲染错误被吞**：React未写Error Boundary，Vue未配errorHandler
3. **核心接口失败**：首页关键接口401/500/超时，页面无数据渲染
4. **路由匹配失败**：动态路由未注册，匹配到空组件
5. **运行时环境异常**：浏览器禁用JS、内存不足、Webview容器崩溃

### 4.2 白屏检测方法

**方法一：关键元素检测**

- 负责抓“没渲染出来”的白屏, 骨架屏那种不好覆盖
- 页面加载完成后，延迟检查关键DOM节点是否存在子元素：

```javascript
function detectWhiteScreen() {
  setTimeout(() => {
    const appRoot =
      document.getElementById("app") || document.getElementById("root");
    const hasContent = appRoot && appRoot.children.length > 0;

    if (!hasContent) {
      reportWhiteScreen({
        reason: "empty_root_node",
        url: location.href,
        timestamp: Date.now(),
      });
      return;
    }

    // 进一步检测关键业务容器
    const keyElements = document.querySelectorAll(
      '[data-testid="main-content"]',
    );
    const hasKeyContent = Array.from(keyElements).some(
      (el) => el.offsetHeight > 0,
    );

    if (!hasKeyContent) {
      reportWhiteScreen({
        reason: "no_visible_content",
        url: location.href,
      });
    }
  }, 3000); // 给予3秒加载时间
}
```

**方法二：基于FCP阈值检测**

利用***Performance*** API(区别于***IntersectionObserver***)，如果FCP迟迟不出现，可判定为白屏：

```javascript
new PerformanceObserver((list) => {
  const fcpEntry = list
    .getEntries()
    .find((e) => e.name === "first-contentful-paint");
  if (fcpEntry && fcpEntry.startTime > 3000) {
    // FCP超过3秒，可能经历了一段白屏
    reportWhiteScreen({
      reason: "slow_fcp",
      fcpTime: fcpEntry.startTime,
    });
  }
}).observe({ type: "paint", buffered: true });

// 兜底：如果3秒后连FCP都没有，直接判定白屏
setTimeout(() => {
  const paintEntries = performance.getEntriesByType("paint");
  const hasFCP = paintEntries.some((e) => e.name === "first-contentful-paint");
  if (!hasFCP) {
    reportWhiteScreen({ reason: "no_fcp_at_all" });
  }
}, 3000);
```

**方法三：DOM快照对比**

- 负责抓“渲染了一半卡住了”的白屏（动态趋势）
- 定时截取DOM结构快照，如果长时间没有实质内容变化，判定为白屏：

```javascript
function domSnapshotCheck() {
  const intervalId = setInterval(() => {
    const bodyText = document.body.innerText.trim();
    const visibleNodes = document.querySelectorAll("*:not(style):not(script)");

    if (bodyText.length < 10 && visibleNodes.length < 5) {
      reportWhiteScreen({ reason: "empty_dom_snapshot" });
      clearInterval(intervalId);
    }
  }, 2000);

  // 页面加载8秒后停止检测
  setTimeout(() => clearInterval(intervalId), 8000);
}
```

**方法四：E2E监测白屏**

### 4.3 白屏上报的上下文信息

仅仅知道"白屏了"是不够的，必须携带足够的上下文信息才能快速定位根因：

```javascript
function reportWhiteScreen(extra = {}) {
  const payload = {
    type: "white_screen",
    url: location.href,
    route: getCurrentRoute(),
    version: __APP_VERSION__,
    timestamp: Date.now(),

    // 用户环境
    userAgent: navigator.userAgent,
    screen: `${screen.width}x${screen.height}`,
    networkType: getNetworkType(), // navigator.connection

    // 关联事件
    recentErrors: errorBuffer.slice(-10),
    resourceFailures: resourceErrorBuffer.slice(-5),
    apiFailures: apiErrorBuffer.slice(-5),

    // 性能快照
    performance: {
      ttfb: getTTFB(),
      fcp: getFCP(),
      domContentLoaded:
        performance.timing.domContentLoadedEventEnd -
        performance.timing.navigationStart,
    },

    ...extra,
  };

  navigator.sendBeacon("/api/monitor/white-screen", JSON.stringify(payload));
}
```

### 完整方案

| 层级        | 手段                  | 能捕获的场景                 | 是否会被 JS 错误影响      |
| ----------- | --------------------- | ---------------------------- | ------------------------- |
| **第 1 层** | 内联 `window.onerror` | JS 运行时错误、Promise 错误  | ❌ 不会（已提前注册）     |
| **第 2 层** | 内联白屏定时器        | DOM 未渲染、骨架屏卡死       | ❌ 不会（已提前注册）     |
| **第 3 层** | 独立监控 SDK          | 复杂错误分析、性能采集       | ⚠️ 可能（SDK 加载失败时） |
| **第 4 层** | E2E 巡检              | 所有白屏（包括 SyntaxError） | ❌ 不会（外部浏览器）     |

## 五、核心页面性能指标

### 5.1 Core Web Vitals

Google提出的Core Web Vitals是当前衡量Web页面体验最重要的标准：

| 指标 | 全称                      | 含义                                    | 良好阈值 | 采集方式            |
| ---- | ------------------------- | --------------------------------------- | -------- | ------------------- |
| LCP  | Largest Contentful Paint  | 最大内容绘制时间                        | ≤ 2.5s   | PerformanceObserver |
| INP  | Interaction to Next Paint | 交互到下次绘制                          | ≤ 200ms  | Event Timing API    |
| CLS  | Cumulative Layout Shift   | 累积布局偏移                            | ≤ 0.1    | PerformanceObserver |
| FCP  | First Contentful Paint    | 首次内容绘制                            | ≤ 1.8s   | PerformanceObserver |
| TTFB | Time to First Byte        | 首字节时间 ，衡量的是“服务器响应有多快” | ≤ 800ms  | Navigation Timing   |

> **注**：FID（First Input Delay）已被INP替代，INP覆盖整个页面生命周期的交互延迟，而不仅仅是首次交互。

- 如果TTFB过高导致LCP过高，首先应该怀疑的是“服务端响应能力”和“网络传输链路”，而不仅仅是用户端的网络加载问题
- INP过高，意味着页面出现了明显的“卡顿”或“无响应”
  | 场景 | 可能原因 | 优化手段 |
  | :--- | :--- | :--- |
  | **点击按钮后卡顿** | 按钮的 `click` 事件里有复杂的同步逻辑 | 将复杂逻辑放入 Web Worker，或使用 `setTimeout` 拆分任务 |
  | **输入框输入卡顿** | `input` 事件触发了频繁的 DOM 更新或搜索请求 | 使用**防抖（Debounce）**或**节流（Throttle）** |
  | **页面加载后首次点击慢** | 页面加载时主线程被 JS 初始化任务占满 | 延迟加载非关键 JS（`defer`/`async`），代码分割（Code Splitting） |
  | **列表滚动/点击慢** | 列表 DOM 节点过多，渲染压力大 | 使用**虚拟滚动（Virtual Scroll）**，只渲染可视区域 |
  | **移动端 INP 普遍差** | 手机 CPU 性能弱，JS 执行慢 | 减少 JS 体积，避免复杂的 CSS 动画，使用 `transform` 代替 `position` |

### 5.2 其他重要指标

- **TTI（Time to Interactive）**：页面完全可交互的时间
- **页面完全加载时间**：`loadEventEnd - fetchStart`
- **DNS解析耗时**：`domainLookupEnd - domainLookupStart`
- **TCP连接耗时**：`connectEnd - connectStart`
- **DOM解析耗时**：`domInteractive - domContentLoadedEventStart`
- **资源加载瀑布图**：各资源的请求时序和耗时分布

## 六、性能指标的采集方式

### 6.1 Navigation Timing API

`performance.getEntriesByType("navigation")[0]`
获取页面从请求到加载完成的各阶段耗时：

```javascript
function getNavigationTiming() {
  const nav = performance.getEntriesByType("navigation")[0];
  if (!nav) return null;

  return {
    // 首字节时间，从发出 HTTP 请求到接收到服务器响应的第一个字节所消耗的时间
    ttfb: nav.responseStart - nav.requestStart,
    // DNS解析耗时
    dns: nav.domainLookupEnd - nav.domainLookupStart,
    // TCP连接耗时，如果是 HTTPS，这个时间包含了 SSL 握手时间
    tcp: nav.connectEnd - nav.connectStart,
    // SSL/TLS 握手耗时：安全连接（HTTPS）协商密钥所消耗的时间
    ssl: nav.connectEnd - nav.secureConnectionStart,
    // 内容传输耗时 (Response Time)：浏览器从服务器接收完整 HTTP 响应（HTML文档）所消耗的时间
    // 也就是下载 HTML 文档本身的时间
    response: nav.responseEnd - nav.responseStart,
    // DOM解析耗时
    domParse: nav.domInteractive - nav.domContentLoadedEventStart,
    // 资源加载耗时 (Resource Load)：加载页面中所有子资源（图片、CSS、JS等）所消耗的时间
    // // 从 DOMContentLoaded 事件结束，到 window.onload 触发前（所有资源加载完毕）
    domComplete: nav.domComplete - nav.domContentLoadedEventEnd,
    // 页面总加载耗时：从开始 fetch 资源到页面完全加载（包括所有子资源）的总时间
    total: nav.loadEventEnd - nav.fetchStart,
  };
}

// 需要在load事件后采集，确保数据完整
window.addEventListener("load", () => {
  setTimeout(() => {
    const timing = getNavigationTiming();
    if (timing) reportPerformance(timing);
  }, 0);
});
```

### 6.2 PerformanceObserver采集LCP

LCP在页面持续渲染过程中会不断更新，需取最后一次上报的值：

```javascript
let lcpValue = 0;

const lcpObserver = new PerformanceObserver((list) => {
  const entries = list.getEntries();
  const lastEntry = entries[entries.length - 1];
  lcpValue = lastEntry.startTime;
});

lcpObserver.observe({ type: "largest-contentful-paint", buffered: true });

// 在页面不可见时上报，本质上是为了“等数据准了再发，趁页面还没死赶紧发”。
// 这样既能保证数据的准确性（最终值），又能保证数据的完整性
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    lcpObserver.disconnect();
    reportMetric({ name: "LCP", value: lcpValue });
  }
});
```

### 6.3 PerformanceObserver采集FCP

```javascript
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.name === "first-contentful-paint") {
      reportMetric({ name: "FCP", value: entry.startTime });
    }
  }
}).observe({ type: "paint", buffered: true });
```

### 6.4 CLS累积布局偏移

CLS采用会话窗口算法（Session Window），取一段时间窗口内偏移值的累加：

```javascript
let clsValue = 0;
let sessionStart = 0;
let sessionMax = 0;
let lastShiftTime = 0;

const clsObserver = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    if (entry.hadRecentInput) continue; // 有用户输入时的偏移不计入

    const gap = entry.startTime - lastShiftTime;
    const sessionDuration = entry.startTime - sessionStart;

    // 超过5秒间隔或会话窗口超过1秒，开始新会话
    if (gap > 5000 || sessionDuration > 1000) {
      sessionStart = entry.startTime;
      sessionMax = entry.value;
    } else {
      sessionMax += entry.value; // 累加
    }

    lastShiftTime = entry.startTime;
    clsValue = Math.max(clsValue, sessionMax);
  }
});

clsObserver.observe({ type: "layout-shift", buffered: true });

// 页面不可见时上报
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    reportMetric({ name: "CLS", value: clsValue });
  }
});
```

### 6.5 INP交互到下次绘制

INP通过Event Timing API采集，关注页面整个生命周期内最慢交互的响应时间：

```javascript
let inpValue = 0;

const inpObserver = new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    // 计算交互处理时长
    const duration = entry.processingEnd - entry.startTime;
    if (duration > inpValue) {
      inpValue = duration;
    }
  }
});

// Event Timing API: 监听所有可交互元素的事件
inpObserver.observe({
  type: "event",
  buffered: true,
  durationThreshold: 40, // 只采集处理超过40ms的交互
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    reportMetric({ name: "INP", value: inpValue });
  }
});
```

### 6.6 降级兼容方案（Safari等）

Safari不支持Event Timing API，可用双requestAnimationFrame近似估算交互响应时间：

```javascript
// 降级INP采集
let maxInteractionDelay = 0;

["click", "keydown", "pointerdown"].forEach((eventType) => {
  document.addEventListener(
    eventType,
    () => {
      const start = performance.now();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const delay = performance.now() - start;
          if (delay > maxInteractionDelay) {
            maxInteractionDelay = delay;
          }
        });
      });
    },
    { passive: true },
  );
});

// 页面隐藏时上报
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    reportMetric({ name: "INP_degraded", value: maxInteractionDelay });
  }
});
```

## 七、数据上报策略

### 7.1 上报方式选择

| 场景               | 推荐方式             | 原因                             |
| ------------------ | -------------------- | -------------------------------- |
| 页面卸载/隐藏时    | navigator.sendBeacon | 浏览器保证送达，不受页面卸载影响 |
| 常规数据采集       | fetch + keepalive    | 支持自定义header和重试逻辑       |
| 高频数据（如心跳） | sendBeacon批量合并   | 减少请求次数                     |
| 关键错误实时上报   | fetch立即发送        | 保证时效性                       |

### 7.2 批量合并与限流

```javascript
class ReportQueue {
  constructor({ batchSize = 10, flushInterval = 5000, maxRetry = 3 }) {
    this.queue = [];
    this.batchSize = batchSize;
    this.flushInterval = flushInterval;
    this.maxRetry = maxRetry;
    this.timer = setInterval(() => this.flush(), this.flushInterval);
  }

  push(data) {
    this.queue.push(data);
    if (this.queue.length >= this.batchSize) {
      this.flush();
    }
  }

  flush() {
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0, this.batchSize);
    this.send(batch);
  }

  send(data, retryCount = 0) {
    navigator
      .sendBeacon("/api/monitor/batch", JSON.stringify(data))
      .catch(() => {
        if (retryCount < this.maxRetry) {
          setTimeout(
            () => this.send(data, retryCount + 1),
            1000 * (retryCount + 1),
          );
        }
      });
  }

  destroy() {
    clearInterval(this.timer);
    this.flush(); // 确保最后的数据发出
  }
}
```

### 7.3 页面卸载时的上报

```javascript
// 优先使用visibilitychange而非beforeunload/unload
// 移动端很多场景不触发beforeunload
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    // 上报本次会话的最终性能数据
    flushAllPendingMetrics();
    // 上报用户行为路径
    flushUserJourney();
  }
});
```

## 八、Source Map与错误还原

### 8.1 Source Map管理

线上代码经过打包压缩混淆后，错误堆栈中的行列号没有意义。需要配合Source Map还原到源码位置：

**构建配置**（Webpack示例）：

```javascript
// webpack.config.js
module.exports = {
  devtool: "hidden-source-map", // 生成source map但不注入引用注释
};
```

**关键原则**：

- Source Map文件上传到内网监控服务器（如Sentry），**绝对不能部署到公网**
- 上报时携带版本号/commit hash，后台用对应版本source map还原堆栈
- 构建完成后自动上传source map到监控系统

### 8.2 错误指纹去重

海量错误上报中，同一问题可能触发成千上万次。通过错误指纹进行聚合：

```javascript
function generateFingerprint(error) {
  // 取错误类型 + 堆栈前5层作为指纹
  const stackLines = (error.stack || "").split("\n").slice(1, 6).join("\n");
  return hash(`${error.message}|${stackLines}`);
}
```

## 九、告警与自愈

### 9.1 分级告警规则

| 等级       | 触发条件                              | 通知方式             |
| ---------- | ------------------------------------- | -------------------- |
| P0（致命） | 白屏率 > 1% 或核心页面白屏            | 电话 + 短信 + 工作群 |
| P1（严重） | JS错误率 > 0.1% 或核心接口失败率 > 5% | 工作群               |
| P2（一般） | 性能指标劣化或非核心页面少量错误      | 邮件/日报            |

### 9.2 多维下钻

告警必须带维度信息，帮助快速缩小范围：

- 哪个页面？哪个版本？哪个浏览器？哪个地区？哪个运营商？
- 示例：「首页白屏率从0.1%升至3%，仅影响iOS16用户，版本v2.3.1」

### 9.3 灰度发布监控

新版本灰度发布时，自动监控错误率、白屏率和性能指标：

- 超过阈值自动告警
- 严重时自动暂停灰度或回滚

### 9.4 前端自愈策略

- **偶发白屏**：自动刷新页面（限制最多1次，避免死循环）
- **核心接口失败**：展示缓存数据或兜底内容 + 重试按钮
- **资源加载失败**：自动切换备用CDN地址重试
- **新版本异常**：自动回滚到上一个稳定版本

## 十、完整SDK设计示例

```javascript
class WebMonitorSDK {
  constructor(options) {
    this.config = {
      dsn: options.dsn,
      appId: options.appId,
      version: options.version,
      userId: options.userId,
      sampleRate: options.sampleRate || 1,
      ...options,
    };

    this.reportQueue = new ReportQueue();
    this.errorBuffer = []; // 最近10条错误缓存

    this.init();
  }

  init() {
    this.initErrorCapture();
    this.initResourceMonitor();
    this.initWhiteScreenDetection();
    this.initPerformanceObserver();
    this.initBehaviorTrack();
  }

  initErrorCapture() {
    // JS错误
    window.onerror = (...args) => this.captureJsError(...args);
    // Promise错误
    window.addEventListener("unhandledrejection", (e) =>
      this.capturePromiseError(e),
    );
    // 框架错误由各自config配置
  }

  initResourceMonitor() {
    // 资源加载错误（捕获阶段）
    window.addEventListener(
      "error",
      (e) => {
        if (e.target !== window) this.captureResourceError(e);
      },
      true,
    );
  }

  initWhiteScreenDetection() {
    // 延迟3秒检测
    setTimeout(() => this.detectWhiteScreen(), 3000);
  }

  initPerformanceObserver() {
    // LCP / FCP / CLS / INP 采集
    // ...（详见第六章）
  }

  initBehaviorTrack() {
    // 路由变化记录
    // 页面停留时长
    // 关键交互事件
  }

  // 统一上报方法
  report(type, payload) {
    const data = {
      type,
      appId: this.config.appId,
      version: this.config.version,
      userId: this.config.userId,
      url: location.href,
      ua: navigator.userAgent,
      timestamp: Date.now(),
      ...payload,
    };

    this.reportQueue.push(data);
  }
}

// 使用
new WebMonitorSDK({
  dsn: "https://monitor.example.com/api",
  appId: "my-app",
  version: __APP_VERSION__,
  userId: getCurrentUserId(),
});
```

## 十一、总结

前端性能监控基建不是"装一个Sentry"就完事的事情。一个真正能用的系统需要：

1. **全量捕获**：JS错误、Promise异常、资源失败、接口错误、框架错误——一个都不能漏
2. **主动检测**：白屏不能等用户反馈，要主动发现
3. **精准采集**：Core Web Vitals各指标需要正确的API和上报时机
4. **上下文丰富**：光知道出了问题不够，要带够信息让开发者不用复现就能定位
5. **智能聚合**：去重、分级、下钻，让告警真正有效而非噪音
6. **自动自愈**：发现问题后尽量自动恢复，减少用户感知

从基建视角看，这套系统应该以SDK的形式封装，通过一行代码接入，对业务零侵入，同时为上层的数据平台、告警系统和发布平台提供可靠的数据支撑。

---
