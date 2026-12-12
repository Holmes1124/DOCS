# Sentry 接入

> Sentry 是一款开源的**错误监控（Error Monitoring）与性能监控（Performance Monitoring / Tracing）**平台，能实时捕获运行时异常、记录调用堆栈、追踪请求/渲染链路并告警。本篇只聚焦两类前端场景：**Web（浏览器端：原生 JS / React / Vue）** 与 **React Native（含 Expo）**。

## 1. 核心概念速览

| 概念                     | 说明                                                                                                                                                              |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Project（项目）**      | 一个应用对应一个项目，每个项目有唯一 DSN。建议 Web、RN 各建独立项目，便于分开统计与告警。                                                                         |
| **DSN**                  | 形如 `https://<publicKey>@<host>/<projectId>`，告诉 SDK 把事件发到哪个项目。**前端 DSN 里的 public key 可出现在客户端代码中**（非密钥），但仍建议走环境变量管理。 |
| **Event / Issue**        | Event 是一次上报（一条错误或一个事务）；相似 Event 聚合为 Issue，告警以 Issue 为单位。                                                                            |
| **Breadcrumb（面包屑）** | 错误前的操作轨迹（点击、路由跳转、网络请求、控制台日志等），辅助复现。                                                                                            |
| **Release（发布）**      | 代码版本号，用于把错误关联到版本，并与 Source Map / 符号表匹配。**必须与上传符号时用的 release 名完全一致。**                                                     |
| **Sample Rate**          | `sampleRate` 控制错误采样，`tracesSampleRate` 控制性能链路采样，用于控流量与成本。                                                                                |
| **Tracing / Span**       | 以链路（Trace）+ 操作（Span）模型记录耗时，定位慢接口、慢渲染。                                                                                                   |

## 2. 准备工作：注册并创建项目

1. **注册**：访问 sentry.io（GitHub / Google / 邮箱均可），创建 Organization。
2. **创建项目**：`Projects → Create Project`：
   - Web 端选平台时选 **React / JavaScript / Vue** 等；RN 端选 **React Native**。
   - 初期告警可选 "I'll create my own alerts later"。
3. **复制 DSN**：创建后向导页会给出该项目 **DSN**（也可在 `Project Settings → Client Keys (DSN)` 找到）。

> 上传 Source Map / 符号表需要用 **私有 Auth Token**（`User Settings → Account details → API → Auth Tokens`，勾选 project:release / project:files 等 scope），这与 DSN 是两个东西，Token 必须严格保密、只放 CI 环境变量。

## 3. Web 端接入

### 3.1 React（@sentry/react）

```bash
npm install @sentry/react
```

在入口（`main.tsx` / `index.js`）最先执行 init：

```javascript
import * as Sentry from "@sentry/react";

Sentry.init({
  dsn: "https://examplePublicKey@o0.ingest.sentry.io/0",
  tracesSampleRate: 1.0,
  environment: "production",
  release: "my-react-app@1.0.0",
  integrations: [
    Sentry.browserTracingIntegration(), // 性能链路自动埋点：pageload、navigation、fetch/XHR、Web Vitals、long task
    Sentry.browserApiErrorsIntegration(), // 负责捕获浏览器原生 API 的报错（setTimeout/setInterval 回调、addEventListener 监听器、requestAnimationFrame 等异步上下文里抛出的错误
    Sentry.consoleLoggingIntegration({
      levels: ["log", "warn", "error"],
    }), // 捕获console.log/error的日志
    ,
  ],
});
```

用 `ErrorBoundary` 捕获组件渲染错误：

```jsx
<Sentry.ErrorBoundary
  fallback={<p>页面出错了，请刷新重试</p>}
  onError={(error, errorInfo) => {
    // 可选：自定义处理
  }}
>
  <MyApp />
</Sentry.ErrorBoundary>
```

> React Router v6 可配合 `Sentry.reactRouterTracingIntegration()`，或由 `browserTracingIntegration` 自动识别；Next.js 直接用 `@sentry/nextjs`。

## 4. React Native 接入

### 4.1 @sentry/react-native 基础接入

```bash
npm install @sentry/react-native
cd ios && pod install    # iOS 安装原生依赖
```

在 App 入口（`App.js` / `index.js`）**尽可能早**地 init：

```javascript
import * as Sentry from "@sentry/react-native";

Sentry.init({
  dsn: "https://examplePublicKey@o0.ingest.sentry.io/0",
  sampleRate: 1.0,
  tracesSampleRate: 0.2, // RN 生产建议 0.1~0.2 起步
  environment: __DEV__ ? "development" : "production",
  release: "my-rn-app@1.0.0",
  enableNativeCrashHandling: true, // 原生崩溃
  enableAutoPerformanceTracing: true, // 自动性能埋点
  enableAppStartTracking: true, // App 启动耗时
  enableNativeFramesTracking: true, // 帧率 FPS/慢帧
});

// 用 Sentry.wrap 包裹根组件，捕获渲染期 JS 错误（推荐显式写）
export default Sentry.wrap(RootComponent);
```

> 请确保 `Sentry.init` 在任何业务代码之前执行；`Sentry.wrap` 返回包裹后的根组件，作为 App 默认导出。

### 4.3 手动 wrap 与原生崩溃捕获

- **JS 错误**：`Sentry.wrap(App)` 捕获渲染期错误；未捕获的全局 JS 错误 / Promise rejection 由 SDK 自动处理。
- **原生崩溃**：`enableNativeCrashHandling: true`（默认开启）捕获 iOS / Android 原生崩溃；iOS 依赖 dSYM、Android 依赖 mapping 还原堆栈。
- **测试上报**：

```javascript
Sentry.captureException(new Error("RN 测试错误"));
Sentry.nativeCrash(); // 仅测试环境，用于验证原生崩溃上报与符号还原
```

## 5. 共用配置项详解

Web 与 RN 通用（标注 RN 的为移动端专属）：

| 配置项                                                        | 说明                                                                   |
| ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `dsn`                                                         | 必填。缺失则尝试读 `SENTRY_DSN`，再无则不上报。                        |
| `environment`                                                 | 环境标识（production / staging / development）。                       |
| `release`                                                     | 发布版本号，用于版本关联及 Source Map / 符号匹配，**须与上传时一致**。 |
| `sampleRate`                                                  | 错误事件采样率（0.0~1.0）。                                            |
| `tracesSampleRate`                                            | 性能链路采样率（0.0~1.0）。                                            |
| `tracesSampler`                                               | 自定义函数，按上下文决定是否采样某条 trace（健康检查等返回 0）。       |
| `sendDefaultPii`                                              | 是否附带用户 IP、请求头等 PII（注意个人信息合规）。                    |
| `debug`                                                       | 开启 SDK 调试日志，排查"事件没上报"最有用。                            |
| `maxBreadcrumbs`                                              | 面包屑保留条数。                                                       |
| `beforeSend`                                                  | 事件发送前改写或返回 `null` 丢弃（脱敏、忽略噪音异常）。               |
| `beforeBreadcrumb`                                            | 面包屑过滤器。                                                         |
| `integrations`                                                | 集成列表（Tracing、Replay、框架自动埋点等）。                          |
| `enabled`                                                     | 总开关，可仅 production 上报。                                         |
| `enableNativeCrashHandling`（RN）                             | 原生崩溃捕获开关。                                                     |
| `enableAppStartTracking` / `enableNativeFramesTracking`（RN） | 启动性能 / 帧率(FPS、慢&冻结帧)监控。                                  |

事件过滤与脱敏（Web / RN 同构）：

```javascript
Sentry.init({
  dsn: "...",
  beforeSend(event, hint) {
    if (hint.originalException instanceof AbortError) return null; // 丢弃无害异常
    if (event.user?.email) event.user.email = "[redacted]"; // 脱敏
    return event;
  },
});
```

## 6. Source Map 与符号表（还原堆栈）

打包/编译后堆栈是 `bundle.min.js:1:2345` 这类不可读位置。

- 符号：所有能帮你把“压缩/编译后的代码”还原成“源代码”的映射文件（web: .map | RN: Hermes 映射和原生符号表 | Android: Mapping.txt | iOS: dSYM 文件）

```js
// .map 文件 ≈ 拿到整个未压缩、带原始变量名和注释的源代码
{
  "version": 3,
  // 原始文件路径列表
  "sources": ["/src/index.js", "/src/utils/crypto.js"],
  // ← 源码原文
  "sourcesContent": ["export default function() {...}", "const key = 'xxx'..."],
  // 压缩代码与原始代码之间的行列映射关系
  "mappings": "AAAA,SAAS,CAAC..."
}
```

### 6.1 Web：上传 Source Map

推荐用构建插件在打包时自动上传：

```bash
npm install --save-dev @sentry/webpack-plugin   # Vite 用 @sentry/vite-plugin
```

```javascript
// webpack.config.js
const { sentryWebpackPlugin } = require("@sentry/webpack-plugin");

module.exports = {
  devtool: "source-map",
  plugins: [
    sentryWebpackPlugin({
      org: "my-org",
      project: "my-web-project",
      authToken: process.env.SENTRY_AUTH_TOKEN, // 私有令牌，放 CI 环境变量
      release: { name: "my-web-app@1.0.0" }, // 需与 init 的 release 一致
      include: "./dist",
    }),
  ],
};
```

手动上传（sentry-cli）：

```bash
npm install -g @sentry/cli
sentry-cli releases files my-web-app@1.0.0 upload-sourcemaps ./dist
```

> Source Map 建议**不随 bundle 公开到线上**，只上传到 Sentry（插件默认会处理），避免源码泄露。

### 6.2 RN：Hermes / iOS dSYM / Android mapping

**Hermes JS Source Map（还原 JS 堆栈）**——构建时生成并上传：

```bash
# 生成 Android bundle + sourcemap（iOS 改 --platform ios）
npx react-native bundle \
  --platform android --dev false \
  --entry-file index.js \
  --bundle-output ./android/app/src/main/assets/index.android.bundle \
  --sourcemap-output ./index.android.bundle.map

# 上传 sourcemap 到 Sentry
sentry-cli uploads sourceloc ./index.android.bundle.map \
  --org my-org --project my-rn-project
```

> 更省事的方式：用 Sentry 的 Gradle 插件 / Expo EAS 集成，构建时自动完成 Hermes 映射上传。

**原生符号表：**

```bash
# iOS dSYM（还原 OC/Swift 原生崩溃）
sentry-cli upload-dif --org my-org --project my-rn-project ./myapp.app.dSYM

# Android ProGuard/R8 mapping.txt（开启混淆时）
sentry-cli upload-proguard --org my-org --project my-rn-project \
  ./android/app/build/outputs/mapping/release/mapping.txt
```

> 所有上传都必须带上与 init 一致的 **release**，否则堆栈仍不可读。

## 7. 手动上报、面包屑与性能监控

Web 与 RN 上报 API 基本一致（把包名换成对应 SDK 即可）：

```javascript
import * as Sentry from "@sentry/react"; // RN 换成 @sentry/react-native

try {
  riskyOperation();
} catch (e) {
  Sentry.captureException(e);
}

Sentry.captureMessage("配置缺失，使用默认值", "warning");

Sentry.addBreadcrumb({ category: "navigation", message: "进入结算页" });
Sentry.setUser({ id: "123", email: "u@example.com" });
Sentry.setTag("plan", "premium");
Sentry.setContext("order", { orderId: "o_9527", amount: 99.9 });
```

**性能监控（Tracing）**：开启 `tracesSampleRate` 后，Web 的 fetch/XHR、路由导航，RN 的 App 启动、网络请求、帧率等会自动生成 span。也可手动包自定义 span：

```javascript
Sentry.startSpan({ name: "nightly-report", op: "task" }, () => {
  doWork();
});
```

> 采样建议：生产先小流量（如 0.1~0.2）验证性能开销与配额，再逐步调大；用 `tracesSampler` 对无价值请求返回 0。

**Session Replay（Web 可选）**：`Sentry.replayIntegration()` 开启后，可在 Issue 上回放错误发生时的真实前端画面，配合错误定位极有帮助。

## 企业不让 Source Map 上传 Sentry

### 合规上为什么会禁

| 顾虑                    | 说明                                                                                |
| ----------------------- | ----------------------------------------------------------------------------------- |
| **源码出域**            | 核心资产离开公司可控边界，进入第三方 SaaS。金融、政企、军工、涉密项目直接过不了合规 |
| **审计不可控**          | 无法证明"谁在什么时候看过我的源码"，等保/ISO/SOC2 审计时说不清                      |
| **数据驻留**            | Sentry SaaS 服务器在境外，涉及数据跨境传输限制                                      |
| **Auth Token 权限过大** | 上传用的 token 是 org 级凭证，泄露后可读全部项目数据，不只是上传                    |
| **供应链风险**          | 第三方被攻破时，源码成为连带损失，且无法自证清白                                    |
| **历史事故**            | 很多团队吃过"map 被误发到 CDN"的亏，安全部门一刀切禁止                              |

### 解决方式

| 安全口径                             | 做法                                                  |
| ------------------------------------ | ----------------------------------------------------- |
| 源码不能出公司，但内网可以自建       | 自建 类Sentry平台，符号只上传到内网                   |
| 可以出去文件名和行列，不能出源码正文 | 上传不含 `sourcesContent` 的 map，需安全书面同意      |
| 任何符号文件都不准出公司             | map / dSYM / mapping.txt 进内部制品库，堆栈在内网还原 |
| 只有生产环境不能传                   | 预发项目上传，生产项目不传                            |

**2. 只上传行列，不上传源码正文**

安全如果接受「Sentry 上只能看到文件名和行号」，构建时关掉 `sourcesContent`：

```javascript
// webpack：生成 map，但 map 里没有源码正文，bundle 里也不写 sourceMappingURL
module.exports = {
  devtool: "hidden-nosources-source-map",
};
```

线上堆栈能还原成 源码文件`src/pages/Pay.tsx:88:3`，但拿不到源码。残留风险是原始路径本身，评审时要单独说明。`hidden-source-map` 和 `source-map` 仍包含全文，满足不了这条口径。

**3. 符号留在内部制品库，堆栈在内网还原**

- 生产 Sentry 只接收压缩后的堆栈，不上传任何符号。CI 按 release 把 Web 的 `.map`、RN 的 Hermes map、iOS dSYM、Android `mapping.txt` 存到内部制品库，权限和代码仓库对齐，并设保留周期。

- 从“内部制品库”下载对应版本（v1.0.1）的 main.js.map 文件, 输入“乱码堆栈”, 自建源码解析工具进行解析

**4. 预发上传，生产不上传**

预发使用独立 Sentry 项目和独立 DSN，可以上传符号，数据用脱敏环境。生产项目不传 map、dSYM、`mapping.txt`。两套 DSN 不要混到同一个构建里。生产 Issue 靠 release、路由、接口和错误码缩小范围，需要源码位置时走第 3 种。

## Sentry告警接入lark

- 方案一：使用“飞书捷径”（零代码，推荐）
  1. 获取飞书机器人 Webhook：进入 设置 -> 群机器人 -> 添加机器人 -> 自定义机器人
  2. 配置飞书捷径: 触发器选择 “Sentry” -> “新事件”(生成一个 Sentry 专用的 Webhook 地址)
  3. 配置 Sentry:在 Sentry 项目中，进入 Settings -> Alerts -> Webhooks

- 方案二：自建“中继服务”（最灵活，适合企业级）

Sentry -> 你的中继服务 (解析/转换 JSON) -> 飞书机器人 Webhook

```ts
// 部署这个服务后，只需在 Sentry 的 Webhook 设置中填入你中继服务的公网地址即可
// 接收 Sentry 的 POST 请求
app.post("/sentry-webhook", (req, res) => {
  const sentryData = req.body;

  // 1. 提取 Sentry 数据中的关键信息
  const title = sentryData.issue_title;
  const url = sentryData.event?.event_id
    ? `${sentryData.sentry_url}?query=${sentryData.event.event_id}`
    : sentryData.sentry_url;

  // 2. 组装成飞书要求的 JSON 格式 (支持交互式卡片)
  const larkPayload = {
    msg_type: "interactive",
    card: {
      header: { title: { tag: "plain_text", content: "🚨 Sentry 错误告警" } },
      elements: [
        {
          tag: "div",
          text: { tag: "lark_md", content: `**错误详情：** ${title}` },
        },
        {
          tag: "action",
          actions: [
            {
              tag: "button",
              text: { tag: "plain_text", content: "查看详情" },
              url: url,
              type: "primary",
            },
          ],
        },
      ],
    },
  };

  // 3. 转发给飞书机器人
  axios.post("你的飞书机器人Webhook地址", larkPayload);
  res.status(200).send("OK");
});
```

- 方案三：使用第三方监控平台中转（如阿里云 ARMS）
