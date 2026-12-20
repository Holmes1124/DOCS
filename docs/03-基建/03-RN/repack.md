# Re.Pack 拆包

> 适用对象：React Native 0.72+ 项目（New Architecture 与旧架构均可），Re.Pack 5.x / 6.x。
> 本教程从 Re.Pack 的安装配置讲起，重点展开「Re.Pack 在 RN 项目中如何拆包」，并附子菜单目录方便快速跳转。

## 一、Re.Pack 是什么

Re.Pack 是 Callstack 开源的 React Native 打包器，本质是**一套围绕 Webpack 5 的插件体系**（`@callstack/repack`），把 Webpack 的模块图、优化能力接到 React Native 上：

- 开发模式：替代 Metro 作为 JS 开发服务器，支持 HMR、源码映射、TypeScript/Babel 自定义管道；
- 生产模式：产出 RN 原生生成的 `main.jsbundle` 等价物，并**原生支持代码拆分（Code Splitting）与按需加载**——这是 Metro 长期不具备、而 Re.Pack 最核心的卖点。

### 1.1 与 Metro 的关系

| 维度     | Metro                                        | Re.Pack                                              |
| -------- | -------------------------------------------- | ---------------------------------------------------- |
| 打包器   | 自研（JS）                                   | Webpack 5（JS 生态）                                 |
| 拆包     | 无官方代码拆分，需手动多入口 + moduleId 协调 | 原生支持 splitChunks、异步 chunk、local/remote chunk |
| 按需加载 | 需自行实现加载器                             | 内置 ChunkManager（原生模块）下载并执行远程 chunk    |
| 缓存     | 文件级缓存                                   | Webpack 持久化缓存 + 内容哈希                        |
| 生态     | RN 官方默认                                  | 大型 App / 热更新 / 动态化场景主流选择               |

两者不是竞争关系而是替代关系：接入 Re.Pack 后，`react-native start` 换成 `react-native webpack-start`，原生工程不需要大改。

### 1.2 为什么需要拆包

单个巨型 bundle 的痛点：

1. **首屏加载慢**：所有业务模块（含低频页面、活动页、AI 模型推理代码）都在一个包里，启动时全部解析执行；
2. **内存占用高**：JS 引擎要一次性装载全部模块；
3. **热更新/动态化受限**：单包无法只下发变化的部分，差量更新粒度粗；
4. **多团队产物无法独立发布**：业务线 A 的页面必须等业务线 B 一起发版。

Re.Pack 的拆包能力正好逐条解决：公共依赖抽成 vendor chunk 长期缓存；低频模块拆成 remote chunk 按需下载；业务包独立构建、独立上线。

---

## 二、环境准备与基础配置

### 2.1 安装依赖

```bash
# 创建项目（已有项目跳过）
npx react-native init RepackDemo --template react-native-template-typescript

# 安装 Re.Pack 及 Webpack 工具链（均为 devDependencies）
npm install -D @callstack/repack webpack webpack-cli \
  babel-loader @babel/core @babel/preset-typescript \
  terser-webpack-plugin @types/react
```

> Re.Pack 5.x 起也提供 Rspack 模式（`@callstack/repack` 搭配 `@rspack/core`），本教程以稳定的 Webpack 模式为主线，Rspack 模式见第六节对比。

### 2.2 注册 Re.Pack 命令

编辑 `react-native.config.js`，把 Re.Pack 的命令挂进 RN CLI：

```js
// react-native.config.js
module.exports = {
  commands: require("@callstack/repack/commands"),
};
```

这样就能使用 `react-native webpack-start` 与 `react-native webpack-bundle` 两个命令。

### 2.3 编写 webpack.config.mjs

最小可用配置（`webpack.config.mjs`，放在项目根目录）：

```js
import path from "path";
import { fileURLToPath } from "url";
import webpack from "webpack";
import TerserPlugin from "terser-webpack-plugin";
import * as Repack from "@callstack/repack";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default (env = {}) => {
  const platform = env.platform ?? "ios";
  const mode = env.mode ?? "development";

  return {
    mode,
    context: __dirname,
    entry: "./index.js",
    output: {
      path: path.join(__dirname, "build", platform),
      filename: "main.bundle",
      clean: true,
    },
    resolve: {
      extensions: [".ts", ".tsx", ".js", ".jsx", ".json"],
      alias: {
        "react-native": "react-native-web", // 仅 Web 目标需要，RN 目标删除此行
      },
    },
    module: {
      rules: [
        {
          test: /\.(js|jsx|ts|tsx)$/,
          exclude: /node_modules/,
          use: {
            loader: "babel-loader",
            options: {
              presets: [
                "@babel/preset-typescript",
                ["@babel/preset-react", { runtime: "automatic" }],
              ],
            },
          },
        },
      ],
    },
    optimization: {
      minimize: mode === "production",
      minimizer: [new TerserPlugin()],
      // 拆包配置见第三节
    },
    plugins: [
      new Repack.RepackPlugin({
        platform,
        // extraChunks 配置见第三节方案三
      }),
      new Repack.OutputPlugin({
        platform,
        // localChunks 配置见第三节方案三
      }),
    ],
    devServer: {
      host: "127.0.0.1",
      port: 8081,
    },
    cache: {
      type: "filesystem",
      buildDependencies: { config: [import.meta.url] },
    },
  };
};
```

要点说明：

- `RepackPlugin`：接入 RN 的模块解析、平台后缀（`.ios.ts` / `.android.ts`）等能力；
- `OutputPlugin`：生产构建时把产物复制到 RN CLI 指定的输出目录，并负责把 local chunk 拷进原生工程、把 remote chunk 放到待上传目录；开发模式下是 no-op；
- `cache.type: 'filesystem'`：开启持久化缓存，二次构建速度显著提升。

### 2.4 启动与打包命令

```jsonc
// package.json scripts
{
  "scripts": {
    "start": "react-native webpack-start",
    "bundle:ios": "react-native webpack-bundle --platform ios --mode production",
    "bundle:android": "react-native webpack-bundle --platform android --mode production",
  },
}
```

- 开发：`npm start` 启动 Webpack 开发服务器（替代 Metro），RN 客户端从该服务器加载 JS；
- 生产：`bundle:ios` 产出主 bundle 及全部拆分包，remote chunk 默认落在 `build/<platform>/remote/`，上传到 CDN 即可被端上按需拉取。

---

## 三、Re.Pack 拆包核心：三种方案

> 本节是教程核心。三种方案由浅入深，可以叠加使用：方案一解决「公共依赖重复」，方案二解决「页面级懒加载」，方案三解决「动态下发与包体瘦身」。

### 3.1 方案一：splitChunks + cacheGroups 拆公共依赖（推荐起步）

原理：Webpack 的 `SplitChunksPlugin` 会分析模块图，把**被多个 chunk 共享的模块**提取成独立 chunk。Re.Pack 完整支持这套配置。

在 `webpack.config.mjs` 的 `optimization` 中加入：

```js
optimization: {
  splitChunks: {
    chunks: 'all',
    minSize: 20000,          // 小于 20KB 的模块不值得单独拆
    maxInitialRequests: 30,  // 初始并行请求上限（RN 场景可适当调大）
    cacheGroups: {
      // 1) React 核心：最稳定，单独成包，长期缓存
      react: {
        test: /[\\/]node_modules[\\/](react|react-native|scheduler)[\\/]/,
        name: 'react-core',
        chunks: 'all',
        priority: 30,
        reuseExistingChunk: true,
      },
      // 2) 导航与状态库
      infra: {
        test: /[\\/]node_modules[\\/](react-navigation|zustand|axios)[\\/]/,
        name: 'infra',
        chunks: 'all',
        priority: 20,
        reuseExistingChunk: true,
      },
      // 3) 其余第三方依赖统一进 vendor
      vendors: {
        test: /[\\/]node_modules[\\/]/,
        name: 'vendors',
        chunks: 'all',
        priority: 10,
        reuseExistingChunk: true,
      },
      // 4) 业务公共模块：被 >=2 个业务包引用的代码
      commons: {
        test: /[\\/]src[\\/](components|utils|hooks)[\\/]/,
        name: 'commons',
        minChunks: 2,
        chunks: 'all',
        priority: 5,
        reuseExistingChunk: true,
      },
    },
  },
},
```

逐项讲解：

| 参数                                      | 作用                                        | 调参建议                               |
| ----------------------------------------- | ------------------------------------------- | -------------------------------------- |
| `chunks`                                  | 优化哪些 chunk：`all` / `async` / `initial` | RN 场景用 `all`，同步异步都拆          |
| `minSize`                                 | 拆出 chunk 的最小体积（字节）               | 默认 20000；网络好的内网场景可调小     |
| `maxAsyncRequests` / `maxInitialRequests` | 并行加载的 chunk 数上限                     | RN 没有浏览器 6 连接限制，可放宽到 30+ |
| `test`                                    | 匹配模块路径（正则/函数）                   | 按库精细分组时写精确正则               |
| `priority`                                | 多组命中时的优先级，越大越先                | 核心库 > 基础设施 > 通用 vendor        |
| `minChunks`                               | 被引用次数达到阈值才拆                      | 业务公共代码用 2，避免过度拆分         |
| `reuseExistingChunk`                      | 复用已拆出的相同模块集合                    | 一律开 true，避免重复打包              |
| `enforce`                                 | 忽略 minSize 强制成包                       | 对必须独立的包（如合规隔离模块）使用   |

按库精细分组还可以用函数式 `name` 自动命名：

```js
vendors: {
  test: /[\\/]node_modules[\\/]/,
  name(module) {
    const packageName = module.context.match(
      /[\\/]node_modules[\\/](.*?)(?:[\\/]|$)/
    )[1];
    return `npm.${packageName.replace('@', '')}`;
  },
  chunks: 'all',
},
```

这样 `@react-navigation/native` 会拆成 `npm.react-navigation__native`，每个库独立缓存，升级某个库不会使其他库缓存失效。

**验证效果**：执行 `npm run bundle:ios`，查看 `build/ios/` 下产物：

```text
build/ios/
├── main.bundle        # 入口 + 业务代码
├── react-core.bundle  # React / RN 核心
├── infra.bundle       # 导航、状态、网络
├── vendors.bundle     # 其余三方依赖
└── commons.bundle     # 业务公共模块
```

### 3.2 方案二：动态 import() 异步 Chunk（页面级懒加载）

原理：Re.Pack 识别 `import()` 动态语法，把被动态引入的模块图单独打成 **async chunk**。配合 `React.lazy` + `Suspense`，页面在首次渲染时才加载对应包。

第一步，业务页面照常写动态引入：

```tsx
// src/App.tsx
import React, { Suspense, lazy } from "react";
import { View, Text, ActivityIndicator } from "react-native";
import { NavigationContainer } from "@react-navigation/native";

const HomeScreen = lazy(() => import("./screens/HomeScreen"));
const OrderScreen = lazy(() => import("./screens/OrderScreen"));
// 低频页面：只有用户进入才下载
const CouponCenter = lazy(() => import("./screens/CouponCenter"));

export default function App() {
  return (
    <NavigationContainer>
      <Suspense
        fallback={
          <View style={{ flex: 1, justifyContent: "center" }}>
            <ActivityIndicator size="large" />
          </View>
        }
      >
        {/* 路由渲染省略，按路由 name 渲染对应 lazy 组件 */}
      </Suspense>
    </NavigationContainer>
  );
}
```

第二步，把动态模块登记为额外 chunk。推荐在 `app.json` 中集中管理名单：

```jsonc
// app.json
{
  "name": "RepackDemo",
  "localChunks": ["src_screens_HomeScreen_tsx"],
  "remoteChunks": ["src_screens_CouponCenter_tsx"],
}
```

第三步，在 Webpack 配置中声明 extraChunks：

```js
import appJson from './app.json';

new Repack.RepackPlugin({
  platform,
  extraChunks: [
    {
      include: appJson.localChunks,
      type: 'local',   // 随主包一起打进 ipa/apk
    },
    {
      include: appJson.remoteChunks,
      type: 'remote',  // 上传 CDN，端上按需下载
      outputPath: path.join('build/output', platform, 'remote'),
    },
  ],
}),
```

说明：

- chunk 名默认由模块路径生成（如 `src_screens_CouponCenter_tsx`），也可在 `import()` 处用注释魔法字符串指定名字（ webpack `/* webpackChunkName: "coupon" */`，Re.Pack 沿用 Webpack 语义）；
- 高频首页建议登记为 `local`，避免首屏多一次网络请求；低频活动页登记为 `remote`，主包只留入口壳。

### 3.3 方案三：local / remote Chunk 划分 + ChunkManager 按需下载

这是 Re.Pack 相对 Metro 最大的增量能力：**远程 chunk 的动态下发**。

两类 chunk 的定义：

| 类型         | 存放位置                 | 加载方式                         | 适用                         |
| ------------ | ------------------------ | -------------------------------- | ---------------------------- |
| local chunk  | 打进 ipa/apk，随安装下载 | 启动时/进入时本地读取            | 大多数用户都会用到的模块     |
| remote chunk | 托管在 CDN/远端服务器    | 运行时由 ChunkManager 下载并执行 | 低频模块、活动页、动态化业务 |

> 默认情况下所有 async chunk 都是 remote。要用 `OutputPlugin` 的 `localChunks` 选项把某些 chunk 标记为 local。

第一步，配置 ChunkManager（入口文件 `index.js`）：

```js
import { AppRegistry } from "react-native";
import { ChunkManager } from "@callstack/repack/client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import App from "./src/App";
import { name as appName } from "./app.json";

ChunkManager.configure({
  // 可选：缓存已解析的 URL，URL 未变化时复用已下载 chunk，避免重复下载
  storage: AsyncStorage,
  // 核心：告诉 ChunkManager 远程 chunk 的下载地址
  resolveRemoteChunk: async (chunkId) => {
    // 这里可以请求远端配置中心，动态拿到 base URL 与版本号
    const baseUrl = "https://cdn.example.com/apps/repack-demo";
    return {
      url: `${baseUrl}/${chunkId}`,
    };
  },
});

AppRegistry.registerComponent(appName, () => App);
```

第二步，业务侧手动加载（不经过 React.lazy 的场景，如原生路由跳转前预加载）：

```js
import { ChunkManager } from "@callstack/repack/client";

async function openCouponCenter() {
  try {
    // loadChunk 会下载并执行 chunk，之后其中的模块即可被 require 到
    await ChunkManager.loadChunk("src_screens_CouponCenter_tsx");
    const { default: CouponCenter } = require("./screens/CouponCenter");
    navigation.navigate("CouponCenter");
  } catch (err) {
    // 下载失败兜底：提示用户或降级到内置简化版页面
    console.warn("chunk 加载失败", err);
  }
}
```

第三步，生产构建与上传：

```bash
npm run bundle:ios
```

- remote chunk 默认被复制到 `build/ios/remote/`（可用 `OutputPlugin` 的 `remoteChunksOutput` 改目录），把该目录整体上传到 CDN；
- local chunk 不会进 remote 目录，`OutputPlugin` 会自动把它拷到 RN CLI 指定的原生资源位置，随包发布；
- 上传后可在远端配置中心维护 `chunkId -> 版本化文件名` 的映射，`resolveRemoteChunk` 里拼接带哈希的文件名，实现**不发版更新 JS 逻辑**。

**合规红线（务必注意）**：

1. iOS 端动态下发**纯 JS 解释执行代码**（不含可执行原生码、不 JIT 编译原生指令）目前属于 App Store 允许的「解释型脚本」范畴，但**不得下发包含原生二进制的动态库**；
2. 远程 chunk 建议走 HTTPS + 签名校验（可在 `resolveRemoteChunk` 返回 URL 前做完整性校验），防止中间人篡改；
3. 涉及支付、账户等敏感模块不建议动态下发；
4. 弱网/离线场景必须有兜底：下载失败时给出重试与降级路径，避免白屏。

---

## 四、拆包原理：Re.Pack 是怎么做到的

理解 Re.Pack 拆包，抓住四个环节：

1. **模块图分析（Webpack Compilation）**
   Webpack 从入口出发构建模块依赖图。`splitChunks` 在优化阶段遍历模块图，按 cacheGroups 规则把共享模块归组成新 chunk；`import()` 则天然产生异步模块子图，被单独切成 async chunk。

2. **产物输出与平台适配（RepackPlugin / OutputPlugin）**
   每个 chunk 被输出为独立的 `.bundle` 文件。`OutputPlugin` 负责把 local chunk 复制到原生工程资源目录（Android assets / iOS bundle resources），把 remote chunk 集中到待上传目录。

3. **运行时注册与加载（ChunkManager 原生模块）**
   Re.Pack 在原生侧注册了 chunk 加载能力：`ChunkManager.loadChunk(chunkId)` 经 `resolveRemoteChunk` 拿到 URL，由原生代码下载文件并写入沙箱，然后通过 JSI 在 JS 引擎中执行该 chunk。执行后 chunk 内的模块进入全局模块注册表，`require` 即可命中。

4. **缓存与差量更新**
   - Webpack 持久化缓存（`cache.type: 'filesystem'`）加速构建；
   - ChunkManager 的 `storage` 缓存已解析 URL，URL 不变则复用本地已下载文件；
   - 结合内容哈希文件名 + 配置中心映射，可实现只下发变化 chunk 的细粒度热更新。

与 Metro 手动拆包的本质区别：Metro 需要开发者自己协调多入口、手工拼接加载顺序、自行实现下载器；Re.Pack 把「拆图 → 输出 → 下载 → 执行 → 缓存」做成了一条自动化流水线。

---

## 五、调试与常见坑

1. **chunk 名对不上 / 404**
   现象：`loadChunk` 报找不到 chunk。
   排查：chunk 名由模块路径生成（`src_screens_X_tsx` 形态），改动文件路径会改名。以构建产物目录实际文件名为准，或在配置中固定 `name`；`resolveRemoteChunk` 拼 URL 前先打印 chunkId 核对。

2. **主包依然巨大**
   原因：静态 `import` 的依赖不会被异步拆分，`splitChunks` 只拆「共享」模块。
   解法：把低频模块改为 `import()`；用 `webpack-bundle-analyzer` 可视化模块图，定位大依赖。

3. **公共依赖被重复打包**
   原因：cacheGroups 的 `test` 正则没覆盖到（如 monorepo 的 `packages/` 路径不是 `node_modules`）。
   解法：`test` 用函数判断 `module.resource`；pnpm/monorepo 场景注意符号链接路径，必要时配置 `resolve.symlinks` 与 `snapshot.managedPaths`。

4. **HMR 在开发模式不生效**
   原因：`devServer` 端口与 RN 客户端配置不一致，或仍连着 Metro。
   解法：确认 `react-native webpack-start` 已启动且客户端从 8081 加载；Android 用 `adb reverse tcp:8081 tcp:8081`。

5. **TypeScript 语法报错**
   原因：babel-loader 的 `exclude: /node_modules/` 误伤了未编译的 TS 依赖。
   解法：对这类包单独放行 rule，或改用 `swc-loader`（速度更快，注意 Flow 语法包仍需 babel）。

6. **本地 chunk 没打进 apk**
   原因：只写了 `extraChunks` 没在 `OutputPlugin.localChunks` 中登记，或混淆了两处配置。
   解法：`extraChunks`（RepackPlugin）声明拆分，`localChunks`（OutputPlugin）声明拷贝，两处都要配。

7. **远程 chunk 下载失败无兜底**
   解法：`loadChunk` 外层必加 try/catch + 重试（指数退避）+ 降级 UI；首屏关键路径不要依赖 remote chunk。

8. **混淆后堆栈不可读**
   解法：生产构建保留 `source-map`（TerserPlugin 开启 sourceMap），把 map 文件随 chunk 一起上传，崩溃平台可还原堆栈。

9. **升级 Re.Pack 大版本行为变化**
   v2 → v4/v5 的 API 有破坏性变更（如 ScriptManager → ChunkManager 的演进），升级时先读官方迁移指南，小步升级并回归拆包加载链路。

---

## 六、与 Metro / Rspack 方案对比选型

| 维度       | Metro 手动拆包      | Re.Pack（Webpack）                      | Re.Pack（Rspack 模式）           |
| ---------- | ------------------- | --------------------------------------- | -------------------------------- |
| 拆包能力   | 多入口 + 人工协调   | splitChunks + 异步 chunk + local/remote | 同左（Rspack 兼容 splitChunks）  |
| 按需下载   | 自行实现            | 内置 ChunkManager                       | 内置 ChunkManager                |
| 构建速度   | 中                  | 中（有持久化缓存）                      | 快（Rust 多线程 + SWC）          |
| 配置复杂度 | 高（moduleId 协调） | 中（标准 Webpack 心智）                 | 中                               |
| 生态成熟度 | 官方默认            | 成熟，大型 App 验证                     | 较新，演进中                     |
| 适用团队   | 不想引入 Webpack    | 需要拆包/动态化的大多数团队             | 构建性能敏感、已用 Rspack 的团队 |

选型建议：

- 只需要「公共依赖抽离 + 首屏瘦身」：Metro 手动拆包或 Re.Pack 方案一均可，Re.Pack 维护成本更低；
- 需要「页面懒加载 + 远程动态下发 + 细粒度热更新」：直接选 Re.Pack，方案二 + 方案三组合；
- 构建耗时是主要矛盾（千个模块以上的大型工程）：评估 Re.Pack 的 Rspack 模式，注意锁定版本并回归验证。

---

## 七、落地 Checklist

- [ ] 安装 `@callstack/repack` 及 Webpack 工具链，注册 CLI 命令
- [ ] `webpack.config.mjs` 跑通开发服务器与生产打包
- [ ] cacheGroups 拆出 react-core / infra / vendors / commons，验证产物体积
- [ ] 低频页面改 `import()` + React.lazy，登记 extraChunks
- [ ] 首页等高频模块标记 local，低频模块标记 remote
- [ ] `ChunkManager.configure` 接入配置中心，resolveRemoteChunk 支持版本化 URL
- [ ] loadChunk 增加重试 + 降级兜底
- [ ] remote 目录产物上传 CDN，验证端上按需下载与缓存命中
- [ ] 弱网、离线、下载失败场景回归测试
- [ ] iOS 动态下发内容合规自查（纯 JS、HTTPS、完整性校验）
- [ ] source-map 上传崩溃平台，验证堆栈还原

---

## 八、参考资料

1. Callstack 官方博客：Implementing Code Splitting in React Native with Re.Pack
   https://www.callstack.com/blog/implementing-code-splitting-in-react-native-with-re-pack
2. Re.Pack 官方文档（v2 归档）：Guide - Async chunks
   https://v2.re-pack.dev/docs/code-splitting/guide-async-chunks
3. LogRocket：Using Re.pack for large-scale React Native projects
   https://blog.logrocket.com/repack-large-scale-react-native-apps/
4. Webpack 官方文档：SplitChunksPlugin
   https://docs.webpack.js.org/plugins/split-chunks-plugin

---
