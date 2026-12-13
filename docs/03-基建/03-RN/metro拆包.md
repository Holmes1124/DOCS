# Metro 拆包

## 一、为什么要拆包

默认情况下，Metro 会把整个应用的所有 JS 模块（业务代码、第三方库、UI 组件、工具函数）打包进一个 Bundle 文件（如 `index.android.bundle`），App 启动时由 Native 宿主一次性加载、解析并执行。这会带来几个典型问题：

1. **包体积膨胀**：业务线多了以后主包越来越大，直接影响安装包大小与下载耗时。
2. **首屏加载慢**：启动时必须解析全部模块，白屏时间随包体增长。
3. **热更新粒度粗**：任何一行代码改动都要全量下发整个 Bundle，更新失败风险高、流量大。
4. **多业务线耦合**：各业务线代码混在一个包里，无法独立发布、独立回滚、独立做版本管控。

拆包（Bundle Splitting / Code Splitting）的目标就是：把 JS 依赖图按语义边界切成多个物理分离的子 Bundle，实现**基础包与业务包分离、按需加载、增量更新**。

## 二、Metro 拆包的核心原理

Metro 打包产物本质上是一个大数组，每个模块被分配一个唯一的数字 **moduleId**，运行时通过 `__r(moduleId)`（metroRequire）按需执行模块。拆包的关键只有两件事：

1. **moduleId 分配**：基础包和业务包必须共享同一套 moduleId 映射，且业务包的 ID 不能与基础包冲突，否则运行时 require 会命中错误的模块。
2. **模块过滤（filter）**：打基础包时只纳入公共依赖，打业务包时剔除已存在于基础包中的模块（去重），避免同一模块被重复打进两个包。

Metro 在 `serializer` 层暴露了两个官方扩展点，不需要侵入 Metro 源码即可完成上述两件事：

- `createModuleIdFactory`：自定义 moduleId 生成策略（可持久化映射、可指定起始 ID）。
- `processModuleFilter`（或 `customSerializer`）：在序列化阶段过滤模块、定制输出。

社区方案（携程 moles-packer、58 同城 metro-code-split、react-native-multibundler 等）底层全部基于这套机制。

## 三、方案选型对比

| 方案                              | 原理                                                    | 优点                                                   | 缺点                                        |
| --------------------------------- | ------------------------------------------------------- | ------------------------------------------------------ | ------------------------------------------- |
| 手动配置 Metro（推荐）            | `createModuleIdFactory` + 模块过滤，基础包/业务包分开打 | 不侵入 RN/Metro 源码，维护成本低，兼容性好，可增量更新 | 需要自己维护 moduleId 映射与依赖去重        |
| Metro 官方实验性 Code Splitting   | `experimentalImportBundleSupport` + 动态 `import()`     | 官方能力，按动态导入自动切分 chunk                     | 实验特性，API 可能变动，Native 侧需配合加载 |
| 第三方插件（metro-code-split 等） | 封装好的拆包 CLI + DLL 机制                             | 接入快，带调试与按需加载脚本                           | 依赖社区维护，需核对 RN 版本兼容性          |
| 修改 RN 打包脚本（携程早期方案）  | 定制 CLI 生成多包并分配 ID                              | 定制化高、可做增量加载                                 | 侵入性大、维护成本高、升级 RN 兼容差        |

综合维护成本与兼容性，**多数团队选择第一种「手动配置 Metro」方案**；追求官方能力且能接受实验特性演进的，可评估第二种。下面分别给出实操步骤。

## 四、方案一：手动配置 Metro 拆包（基础包 + 业务包）

### 4.1 准备基础包入口

新建 `common.js`，只引入公共依赖并注册一个空组件，目的是让 Metro 沿依赖图收集全部公共模块：

```js
// common.js
import * as React from "react";
import { AppRegistry } from "react-native";
// 在这里显式引入需要下沉到基础包的公共库，例如：
// import 'axios';
// import 'mobx-react-lite';

const App = () => null;
AppRegistry.registerComponent("COMMON", () => App);
```

### 4.2 基础包 Metro 配置

新建 `metro.common.config.js`。核心是 `createModuleIdFactory`：为每个模块分配递增 ID，并把「模块路径 -> ID」的映射持久化到文件，供业务包配置读取：

```js
// metro.common.config.js
const fs = require("fs");
const path = require("path");

const projectRootPath = __dirname;
const MAP_FILE = path.join(projectRootPath, "fileToIdMap.txt");

module.exports = {
  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
      },
    }),
  },
  serializer: {
    createModuleIdFactory: function () {
      const fileToIdMap = {};
      let nextId = 0;
      if (fs.existsSync(MAP_FILE)) {
        fs.unlinkSync(MAP_FILE);
      }
      return function (p) {
        const modulePath = p.substr(projectRootPath.length + 1);
        let moduleId = fileToIdMap[modulePath];
        if (typeof moduleId !== "number") {
          moduleId = nextId++;
          fileToIdMap[modulePath] = moduleId;
          fs.appendFileSync(MAP_FILE, `${modulePath}:${moduleId}\n`);
        }
        return moduleId;
      };
    },
  },
};
```

### 4.3 打基础包

```bash
npx react-native bundle \
  --platform android \
  --config metro.common.config.js \
  --dev false \
  --entry-file common.js \
  --bundle-output ./android/app/src/main/assets/common.android.bundle \
  --assets-dest ./android/app/src/main/res \
  --minify false
```

说明：

- `--minify false` 便于查看产物结构、排查问题；正式包可去掉该参数启用压缩。
- 执行完成后会生成 `fileToIdMap.txt`，内容形如 `common.js:0`、`node_modules/react/index.js:1`，这就是基础包的模块 ID 字典。
- iOS 同理，把 `--platform` 换成 `ios`、产物名换成 `common.ios.bundle`。

### 4.4 业务包入口与配置

业务入口 `business.js`（即原 `index.js` 的业务部分）：

```js
// business.js
import { AppRegistry } from "react-native";
import App from "./App";
AppRegistry.registerComponent("BusinessApp", () => App);
```

业务包配置 `metro.business.config.js`：读取基础包映射，**已存在于基础包的模块直接复用其 ID，新模块从基础包 ID 总数之后继续分配**，从而保证两个包 ID 不冲突且公共依赖不重复打包：

```js
// metro.business.config.js
const fs = require("fs");
const path = require("path");

const projectRootPath = __dirname;
const MAP_FILE = path.join(projectRootPath, "fileToIdMap.txt");
const commonFileToIdMap = {};

fs.readFileSync(MAP_FILE, "utf8")
  .toString()
  .split("\n")
  .forEach((line) => {
    if (!line) return;
    const idx = line.lastIndexOf(":");
    const modulePath = line.slice(0, idx);
    commonFileToIdMap[modulePath] = parseInt(line.slice(idx + 1), 10);
  });

module.exports = {
  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
      },
    }),
  },
  serializer: {
    createModuleIdFactory: function () {
      const businessFileToIdMap = {};
      let nextId = Object.keys(commonFileToIdMap).length;
      return function (p) {
        const modulePath = p.substr(projectRootPath.length + 1);
        let moduleId =
          commonFileToIdMap[modulePath] || businessFileToIdMap[modulePath];
        if (typeof moduleId !== "number") {
          moduleId = nextId++;
          businessFileToIdMap[modulePath] = moduleId;
        }
        return moduleId;
      };
    },
    // 可选：配合 processModuleFilter 进一步剔除基础包已有模块，
    // 或在 customSerializer 中定制输出格式。
  },
};
```

### 4.5 打业务包

```bash
npx react-native bundle \
  --platform android \
  --config metro.business.config.js \
  --dev false \
  --entry-file business.js \
  --bundle-output ./business.android.bundle \
  --assets-dest ./business_assets
```

多个业务线时，为每条业务线复制一份业务配置（共享同一份 `fileToIdMap.txt`，但各自使用独立的 `nextId` 起始段，例如业务 A 从 100000 起、业务 B 从 200000 起），即可产出多个互不冲突的业务包。

### 4.6 Native 侧加载多个 Bundle

**Android**：基础包放在 `assets` 中随壳工程加载；业务包通过 `ReactInstanceManager` 拿到已存在的 `ReactContext`，再创建 `ReactRootView`：

```java
// 1. 主 Application 的 ReactNativeHost 中，getBundleAssetName 返回基础包名
@Override
protected String getBundleAssetName() {
    return "common.android.bundle";
}

// 2. 业务页面（继承 AsyncReactActivity 或自行管理生命周期）
ReactInstanceManager rim =
    ((ReactApplication) getApplication())
        .getReactNativeHost()
        .getReactInstanceManager();

// 确保基础包已加载（未加载时会自动加载）
ReactContext context = rim.getCurrentReactContext();

ReactRootView rootView = new ReactRootView(this);
rootView.startReactApplication(
    rim,
    "BusinessApp",   // 与 AppRegistry.registerComponent 的名字一致
    null);
setContentView(rootView);
```

**iOS**：先用基础包 URL 初始化 `RCTBridge`，再读取业务包源码交给 bridge 执行，最后用业务 moduleName 创建 `RCTRootView`：

```objc
// 1. 基础包随主工程加载
NSURL *commonURL = [[NSBundle mainBundle] URLForResource:@"common.ios"
                                            withExtension:@"bundle"];
RCTBridge *bridge = [[RCTBridge alloc] initWithBundleURL:commonURL
                                            moduleProvider:nil
                                             launchOptions:nil];

// 2. 业务包可以来自本地沙箱 / CDN 下载目录，读取后注入
NSData *bizSource = [NSData dataWithContentsOfFile:bizBundlePath];
[bridge executeSourceCode:bizSource sync:NO];

// 3. 绑定业务模块
RCTRootView *rootView = [[RCTRootView alloc] initWithBridge:bridge
                                                  moduleName:@"BusinessApp"
                                           initialProperties:nil];
self.view = rootView;
```

要点：

- 业务包路径可指向沙箱目录，配合下载逻辑即可实现**业务包远程下发、独立更新回滚**。
- 多业务包共用同一个 Bridge/ReactContext 时，moduleId 全局唯一是硬性前提（4.4 的 ID 分段策略就是为此服务）。
- 若需要完全隔离（一个业务一个 JS 引擎实例），可创建多个 ReactInstance，代价是内存与初始化开销，一般不推荐。

## 五、方案二：Metro 官方实验性 Code Splitting

较新版本 Metro 提供了实验性的动态加载能力，思路是：开启 `experimentalImportBundleSupport`，代码中的动态 `import()` 会被拆成独立 chunk，运行时通过 `importBundle` 异步加载。

### 5.1 开启开关

```js
// metro.config.js
module.exports = {
  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: true,
        inlineRequires: true,
      },
    }),
  },
  // 具体 serializer / chunk 输出配置以项目所用 Metro 版本文档为准
};
```

### 5.2 业务代码使用动态导入

```js
// 静态导入：进入主包
import { StyleSheet } from "react-native";

// 动态导入：被拆分为独立 chunk，按需加载
export async function openDetailPage() {
  const { DetailScreen } = await import("./pages/Detail");
  return DetailScreen;
}
```

### 5.3 运行时加载 chunk

Metro 运行时（`metro-runtime`）提供 `importBundle`，Native 侧需要实现对应的宿主回调，把 chunk 文件读出来交给 JS 引擎执行；不同 RN/Metro 版本的宿主实现细节差异较大，接入前务必核对当前版本官方文档与示例工程。

**适用建议**：该能力适合「页面级、功能级按需加载」的场景，且团队能跟进实验 API 的演进；对稳定性要求高、需要严格版本管控的企业级多业务线场景，仍建议方案一。

## 六、方案三：第三方插件 metro-code-split

58 同城开源的 `metro-code-split` 把拆包流程封装成了 CLI，支持 DLL（公共包）+ 业务包 + 按需加载包的构建：

```bash
npm i metro-code-split -D
```

```json
// package.json scripts
{
  "scripts": {
    "start": "mcs-scripts start -p 8081",
    "build:dllJson": "mcs-scripts build -t dllJson -od public/dll",
    "build:dll": "mcs-scripts build -t dll -od public/dll",
    "build": "mcs-scripts build -t busine -e index.js"
  }
}
```

- `build:dllJson`：分析并生成公共模块清单；
- `build:dll`：构建公共包；
- `build`：构建业务包与按需加载包。

优点是不用手写 moduleId 工厂与过滤逻辑；注意核对插件支持的 RN 版本范围，并评估其维护活跃度后再引入。

## 七、调试与常见坑

1. **moduleId 冲突**：业务包 require 到基础包模块时报「模块不存在」或行为异常，多半是 ID 映射没对齐。排查时打开两个包的产物（`--minify false`），搜索冲突 ID 对应的模块路径。
2. **公共依赖重复打包**：业务包里又出现了一份 React/RN 源码，体积翻倍。原因是业务配置没读到基础包映射文件，或模块路径解析不一致（monorepo、软链接场景尤其注意路径归一化）。
3. **打包顺序**：必须先打基础包生成映射文件，再打业务包；基础包依赖变更后要重新打基础包并同步重打所有业务包。
4. **Hermes 引擎**：Hermes 对字节码与模块加载有自身优化，拆包后建议对比开启/关闭 Hermes 的启动耗时与内存；远程下发业务包时注意 Hermes 字节码与引擎版本的对应关系。
5. **图片等静态资源**：`--assets-dest` 要把基础包与业务包的资源分目录管理，避免同名覆盖；业务包资源同样可以随包远程下发。
6. **开发调试**：拆包后 Metro Dev Server 默认只服务主入口，调试业务包可参照 multibundler 的 multiDebug 思路——把待调试业务入口聚合到一个 debug 入口文件中加载。
7. **与热更新平台集成**：拆包与 CodePush 类方案可以叠加——基础包走内置/全量通道，业务包走独立更新通道，各自保留版本与回滚能力。

## 八、效果验证

拆包完成后建议用以下指标验证收益：

- **包体积**：对比拆包前后主包与业务包体积（`ls -l *.bundle`），确认公共依赖只存在于基础包一份。
- **首屏时间**：用 `react-native-performance` 或原生埋点统计 App 启动到首屏可交互耗时。
- **更新流量**：模拟一次仅改业务 A 的发布，确认只需下发业务 A 的增量包。
- **稳定性**：覆盖「基础包已加载/未加载」「业务包加载失败重试」「多业务包切换」等路径的回归测试。

## 九、小结

Metro 拆包的本质是**统一 moduleId 分配 + 模块过滤去重**。掌握 `createModuleIdFactory` 与模块过滤这两个官方扩展点后，就可以在不侵入 RN/Metro 源码的前提下，搭建出「基础包内置、业务包按需加载与远程更新」的架构；实验性 Code Splitting 与第三方插件则是不同取舍下的备选。建议先用方案一在小范围业务试点，验证体积与首屏收益后再逐步推广。
