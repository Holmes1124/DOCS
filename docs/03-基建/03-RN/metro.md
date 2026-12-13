# Metro

## 一、Metro 是什么

Metro 是 React Native 官方推出的 JavaScript 打包工具（Bundler），由 Meta（Facebook）开发并开源。它负责把项目中的 JS/TS 代码、图片、字体等资源，按照依赖关系打包成移动端应用可以加载的 bundle 文件。

与 Web 领域的 Webpack、Vite 不同，Metro 专为 React Native 设计，有几个显著特点：

- **多平台打包**：自动处理 `.ios.js`、`.android.js`、`.native.js` 等平台后缀文件，一次配置即可为 iOS 和 Android 分别产出 bundle。
- **深度集成 Babel**：内置 Babel 转译，原生支持 JSX、TypeScript、Flow 类型剥离。
- **极速开发服务器**：基于依赖图的增量构建，配合 Fast Refresh（快速刷新）实现毫秒级热更新。
- **高度可扩展**：transformer（转译器）、resolver（解析器）、serializer（序列化器）、server hooks（服务器钩子）均可自定义。

一个 React Native 项目启动时，Metro 会在本地起一个开发服务器（默认端口 8081），DevEco Studio / Xcode / Android Studio 构建的原生壳应用会从这台服务器拉取 JS bundle，这就是开发模式下"改代码即生效"的原理。

## 二、环境准备与安装

### 2.1 前置条件

- Node.js（建议 LTS 版本，18 及以上）
- npm / yarn / pnpm 任一包管理器
- 一个 React Native 项目（若尚未创建，可用 `npx react-native init MyApp` 或 Expo 创建）

### 2.2 安装 Metro

现代 React Native 项目中，Metro 通常已作为依赖自动安装，无需手动操作。如果需要手动安装或单独使用 Metro CLI：

```bash
# 在 React Native 项目中，Metro 相关包一般已就位，可检查：
npx react-native info

# 若需单独安装 Metro CLI（独立使用场景）
npm install metro-react-native-babel-preset
```

Expo 项目则通过 `expo/metro-config` 使用 Metro，无需单独安装。

### 2.3 启动 Metro 开发服务器

```bash
# React Native CLI 项目（推荐方式，会同时启动原生应用）
npx react-native run-android
npx react-native run-ios

# 只启动 Metro 服务器本身
npx react-native start

# 指定端口与清理缓存
npx react-native start --port 8081 --reset-cache
```

启动成功后，终端会显示类似 `Welcome to Metro!` 的欢迎信息，浏览器访问 `http://localhost:8081` 可以看到打包的 bundle 内容。

常用命令行参数：

| 参数                          | 作用                                        |
| ----------------------------- | ------------------------------------------- |
| `--reset-cache`               | 清空 Metro 缓存，解决"改了配置不生效"的利器 |
| `--port <端口>`               | 指定开发服务器端口，默认 8081               |
| `--no-interactive`            | 非交互模式，适合 CI 环境                    |
| `--watchFolders <目录>`       | 额外监听项目外的目录（monorepo 常用）       |
| `--custom-transformer <路径>` | 指定自定义转译器                            |

## 三、Metro 的工作原理

理解 Metro 的打包流水线，有助于排查问题：

1. **模块解析（Resolution）**：从入口文件（通常是 `index.js`）出发，解析 `import` / `require` 依赖，包括 `node_modules` 第三方包和平台后缀文件，构建出完整的依赖图（Dependency Graph）。
2. **转译（Transformation）**：每个模块交给 transformer 处理——Babel 把 ES6+/TS/JSX 转译成 Hermes 引擎可执行的 JavaScript，并生成 Source Map。
3. **打包（Bundling）**：按依赖顺序把所有模块组装成单一 bundle 文件。开发模式下按模块分块加载以加速首屏；生产模式输出单个文件，如 `index.android.bundle`。
4. **增量更新**：文件变化时只重新构建受影响的部分，配合 Fast Refresh 把更新推送到设备上。

模块用 `require`、静态 `import` 还是 `import()` 引进来，以及 `inlineRequires` 会把执行推到什么时候，见第四节。

## 四、require、import() 与 inlineRequires

这三者决定模块的顶层代码何时执行。`react-native bundle` 打出的 release 仍是一份文件，页面代码和 Hermes 字节码都在这份启动包里。要把 release 拆成多份文件，用 [拆包] 。

### 4.1 `require()`

`require()` 是打包后的加载函数，行为接近 Node。Metro 在打包时把每次调用收进依赖图，并换成模块 id；运行时按 id 执行对应的工厂函数，把 `module.exports` 缓存下来。同一个 id 再 `require`，直接返回缓存。

```javascript
const Button = require("./Button");
const { View } = require("react-native");
const logo = require("./logo.png"); // 图片、字体得到资源 id
const data = require("./data.json");
```

参数写成编译期常量，也就是字符串字面量，Metro 才知道要收哪些文件。`require(name)`、`` require(`./screens/${name}`) `` 以及 `require("./images/" + name + ".png")` 在业务代码里会构建失败。`node_modules` 内部的动态参数由 `resolver.dynamicDepsInPackages` 控制，要么构建失败，要么留到运行时再报错。

运行时按名字选页面时，先把每个文件写成字面量：

```javascript
const screens = {
  Home: require("./screens/Home"),
  Order: require("./screens/Order"),
};

function open(name) {
  const Screen = screens[name];
  return Screen ? <Screen /> : null;
}
```

`Home` 和 `Order` 都在模块顶层。这个文件一加载，两个页面的顶层都会执行。

循环依赖时读到的是当时的 `exports`。对方模块还没执行完，缺的字段就是当时的值。

### 4.2 静态 `import` / `export`

`@react-native/babel-preset` 把静态 `import` / `export` 转成 `require` 和 `exports`。转译之后与手写 `require()` 走同一条路径：同步、有缓存、进入同一张依赖图。

```javascript
import Button from "./Button";
import { View } from "react-native";
import "./polyfill"; // 没有绑定，加载时执行该文件顶层

export default function App() {}
```

`import "./polyfill"` 留在顶层。polyfill、`AppRegistry.registerComponent`、修改全局，都用这种写法，加载该文件时就会跑。

`experimentalImportSupport` 改为用 Metro 自己的插件降级静态 `import` / `export`，默认关闭。动态 `import()` 由运行时的 `asyncRequire` 处理。

### 4.3 动态 `import()`

```tsx
const Order = React.lazy(() => import("./screens/Order"));

function Root() {
  return (
    <Suspense fallback={null}>
      <Order />
    </Suspense>
  );
}
```

`import()` 返回 Promise，导出在 Promise 完成之后使用。参数同样写成字符串字面量，目标文件才会进依赖图。

| | 开发服务器 | release（`react-native bundle`） |
| --- | --- | --- |
| 产物 | 目标模块留在另一次请求里。React Native 的开发 URL 带 `lazy=true`，调用时由 `__loadBundleAsync` 再拉取 | 收进入口那一个 bundle |
| 执行 | 调用 `import()` 时才向 dev server 要这段代码并执行 | 字节码已在整包中。调用 `import()` 时才执行该模块顶层 |
| 效果 | 刷新首页时，未打开页面的依赖可以先不编译 | 启动阶段少执行一段当前用不到的顶层。下载、热更新、发版粒度仍是整包 |

同一模块只要在别处被顶层 `require` 或静态 `import` 引到，启动时仍会执行。

### 4.4 `inlineRequires`

`inlineRequires` 是 Metro 的 Babel 插件。它把赋给变量、并且使用点在函数内部的顶层 `require`，挪到每一处使用点。被挪走的模块改成第一次执行到那里才跑顶层。

```javascript
// 源码
const Order = require("./screens/Order");

export function openOrder() {
  return Order;
}

// 变换之后
export function openOrder() {
  return require("./screens/Order");
}
```

能被搬移的形式：`const Foo = require("foo")`、`const Bar = require("foo").bar`、`const { Baz, qux: Qux } = require("foo")`。解构带默认值、rest、嵌套或计算属性时，这条 `require` 留在顶层。

文件仍在同一份 bundle 里，发布包的字节码仍随整包载入，产物体积与关闭这项变换时相同。Hermes 的函数体本来就在第一次调用时编译，这里省下的是模块顶层：副作用、对象构造、初始化。第一次进入该页面时，这段时间从冷启动挪到进页面。

`@react-native/metro-config` 的 `getDefaultConfig` 默认开启。自定义 `transformer.getTransformOptions` 会换掉这个默认函数，要保留推迟行为就在返回值里写上：

```javascript
const config = {
  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
      },
    }),
  },
};
```

插件匹配的是裸 `require()`。静态 `import` 经过 Babel 之后，结果分成下面几种：

| 源码 | 变换 |
| --- | --- |
| `const Foo = require("./Foo")`，且只在函数里使用 | 挪到使用点 |
| `import { x } from "./mod"` | 转成裸 `require` 后，使用点在函数里时会被挪走 |
| `import Foo from "./Foo"`、`import * as Foo from "./Foo"` | 包在 interop 包装里，留在顶层，加载当前文件时执行 |
| `import "./polyfill"` | 副作用调用，留在顶层 |

业务代码若大量使用 `import Foo from`，只打开开关，这些模块在启动时仍会执行。页面要推迟时，改成 `require()`，或在函数里手写：

```javascript
let Order;

export function openOrder() {
  if (Order == null) {
    // export default 取 .default；module.exports = 则直接用返回值
    Order = require("./screens/Order").default;
  }
  return <Order />;
}
```

下面这些 `require` 在加载文件时执行：

- `nonInlinedRequires` 的默认名单：`React`、`react`、`react/jsx-dev-runtime`、`react/jsx-runtime`、`react-compiler-runtime`、`react-native`。它们几乎每次渲染都会用到。
- `inlineRequires.blockList` 的键。键是写出这条 `require` 的那个文件的绝对路径。
- 在模块顶层就已经读到绑定的 `require`。

初始化顺序必须保持原样时，把该文件放进 `blockList`。写成对象就会开启内联，名单之外的文件仍会推迟：

```javascript
getTransformOptions: async () => ({
  transform: {
    inlineRequires: {
      blockList: {
        [require.resolve("./src/setup.js")]: true,
      },
    },
    // 省略时使用默认名单。要追加包名时把默认项一起写上
    nonInlinedRequires: [
      "React",
      "react",
      "react/jsx-dev-runtime",
      "react/jsx-runtime",
      "react-compiler-runtime",
      "react-native",
    ],
  },
}),
```

执行顺序会变。只出现在从未调用的函数里的模块，整个进程里都不会执行。顶层会改全局、订阅事件或注册单例的模块，用副作用 `import "./xxx"`，或把所在文件放进 `blockList`。

Expo 里的 `require` 默认在加载文件时执行。要推迟的话，在 `getTransformOptions` 里把 `inlineRequires` 设为 `true`。

核对产物时看 release bundle：被推迟的 `require` 出现在业务函数内部；留在工厂函数顶上的，启动时就会执行。

### 4.5 怎么选

| 写法 | 何时执行 | release 产物 |
| --- | --- | --- |
| 顶层 `require`、静态 `import` | 加载当前文件时，并顺着同步依赖继续 | 一份 bundle |
| 被 `inlineRequires` 挪走的 `require` | 第一次执行到使用点 | 一份 bundle |
| 动态 `import()` | 调用时。开发环境会另发一次请求，编译并拉取 | 一份 bundle |
| 手动拆包、Re.Pack 异步 chunk | 对应文件下载并执行之后 | 多份文件 |

入口保留导航壳、polyfill 和必须先注册的模块。页面用函数内部的 `require`，交给默认的 `inlineRequires`。需要 `Suspense`，或希望开发时先不编译未打开的页面，再用 `import()`。

## 五、配置文件 metro.config.js 详解

项目根目录下的 `metro.config.js` 是 Metro 的核心配置文件。它有两种导出形式：

- **导出对象（推荐）**：与 Metro 内部默认配置自动合并。
- **导出函数（高级）**：自行管理最终配置，Metro 不再应用任何内部默认值，适合需要动态计算配置的场景。

在 React Native 项目中，配置应基于 `@react-native/metro-config` 的 `getDefaultConfig` 扩展；Expo 项目则使用 `expo/metro-config`。

### 5.1 模板默认配置

React Native 模板项目生成的 `metro.config.js` 长这样：

```javascript
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

/**
 * Metro 配置
 * https://metrobundler.dev/docs/configuration
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = {};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
```

需要自定义的选项写进 `config` 对象即可，`mergeConfig` 会把它与默认配置深合并。

### 5.2 核心配置项一览

| 配置项         | 说明                                                                           |
| -------------- | ------------------------------------------------------------------------------ |
| `watchFolders` | 除项目根目录外，Metro 额外监听的文件目录（数组）                               |
| `assetPlugins` | 资源处理插件数组，默认 `['metro-asset-resolver']`                              |
| `cacheStores`  | 缓存存储方式，默认磁盘 + 内存双缓存                                            |
| `transformer`  | 转译器配置：`babelTransformerPath`、`minifierPath`、`assetTransformerPath` 等  |
| `resolver`     | 解析器配置：`sourceExts`、`assetExts`、`resolveRequest`、`extraNodeModules` 等 |
| `serializer`   | 序列化器配置，控制 bundle 输出格式（dev / prod / export）                      |
| `server`       | 开发服务器配置：`port`、`host`、`rewriteRequestUrl` 等                         |
| `watcher`      | 文件监听器配置（如 `jsc`、`watchman`、`node`）                                 |

### 5.3 实战一：支持 SVG 文件

默认情况下 Metro 把 `.svg` 当作静态资源。若想以 React 组件方式使用 SVG（配合 `react-native-svg`），需要把 `svg` 从资源后缀移到源码后缀，并启用专用转译器：

```javascript
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

const defaultConfig = getDefaultConfig(__dirname);

const config = {
  transformer: {
    babelTransformerPath: require.resolve("react-native-svg-transformer"),
  },
  resolver: {
    assetExts: defaultConfig.resolver.assetExts.filter((ext) => ext !== "svg"),
    sourceExts: [...defaultConfig.resolver.sourceExts, "svg"],
  },
};

module.exports = mergeConfig(defaultConfig, config);
```

之后即可直接 `import Icon from './assets/icon.svg'` 当组件使用。

### 5.4 实战二：添加自定义资源后缀

需要打包 SQLite 数据库、Lottie 动画等非常规资源时，把后缀加入 `assetExts`（注意不带点号）：

```javascript
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

const defaultConfig = getDefaultConfig(__dirname);

const config = {
  resolver: {
    assetExts: [...defaultConfig.resolver.assetExts, "db", "json", "lottie"],
  },
};

module.exports = mergeConfig(defaultConfig, config);
```

> 提示：覆盖 `sourceExts` / `assetExts` 时，推荐基于默认值展开（如上例），而不是凭空写死一个数组，否则会丢失默认后缀导致图片、字体加载失败。

### 5.5 实战三：配置模块别名（Alias）

Metro 官方推荐使用自定义 `resolver.resolveRequest` 实现别名，而不是 `extraNodeModules`：

```javascript
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

const defaultConfig = getDefaultConfig(__dirname);

const ALIASES = {
  "@utils": require.resolve("./src/utils"),
  "@components": require.resolve("./src/components"),
};

const config = {
  resolver: {
    resolveRequest: (context, moduleName, platform) => {
      // 命中别名则替换，否则原样透传
      const resolvedName = ALIASES[moduleName] ?? moduleName;
      // 务必调用默认解析逻辑
      return context.resolveRequest(context, resolvedName, platform);
    },
  },
};

module.exports = mergeConfig(defaultConfig, config);
```

如果只想在特定平台生效，可以判断 `platform` 参数（`'ios'` / `'android'` / `'web'` / `'native'`）。

### 5.6 实战四：Monorepo 支持

在 Yarn / pnpm Workspace 的 monorepo 中，需要让 Metro 监听工作区内的其他包，并正确解析依赖：

```javascript
const path = require("path");
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

const defaultConfig = getDefaultConfig(__dirname);
const root = path.resolve(__dirname, "../.."); // 仓库根目录

const config = {
  watchFolders: [root],
  resolver: {
    extraNodeModules: {
      // 将依赖统一解析到仓库根目录的 node_modules
      react: path.resolve(root, "node_modules/react"),
      "react-native": path.resolve(root, "node_modules/react-native"),
    },
    nodeModulesPaths: [
      path.resolve(__dirname, "node_modules"),
      path.resolve(root, "node_modules"),
    ],
  },
};

module.exports = mergeConfig(defaultConfig, config);
```

### 5.7 实战五：替换转译器为 SWC（提速）

Babel 转译较慢，SWC 是 Rust 编写的高性能替代方案：

```bash
npm install --save-dev @swc/core @swc/jest metro-react-native-babel-preset
```

```javascript
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

const defaultConfig = getDefaultConfig(__dirname);

const config = {
  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        inlineRequires: true, // 推迟 require 的执行。覆盖 getTransformOptions 时要显式保留
      },
    }),
    // 使用 SWC 替代 Babel（需配合对应适配包，按所用适配层文档配置）
  },
};

module.exports = mergeConfig(defaultConfig, config);
```

> 说明：SWC 与 Babel 的插件生态不完全兼容，替换前请确认所有 Babel 插件（如 `react-native-reanimated` 的插件）都有对应替代方案，否则保留 Babel 更稳妥。

## 六、生产环境打包

开发服务器只用于开发调试，发布应用时需要把 JS 打包成离线 bundle 打进原生安装包。

### 6.1 React Native CLI 项目

```bash
# Android：生成 JS bundle（AGP 构建流程会自动调用 Metro）
npx react-native bundle --platform android --dev false \
  --entry-file index.js --bundle-output android/app/src/main/assets/index.android.bundle

# iOS：类似地输出 index.ios.bundle
npx react-native bundle --platform ios --dev false \
  --entry-file index.js --bundle-output ios/main.js.bundle --assets-dest ios
```

参数说明：`--dev false` 关闭开发模式（启用压缩、去掉 dev 注释）；`--entry-file` 指定入口；`--assets-dest` 指定图片等资源的输出目录。

日常发布更推荐直接运行 `npx react-native build-android` / `build-ios`，构建脚本内部会自动完成 Metro 打包。

### 6.2 关闭 Hermes 的字节码编译（可选）

Hermes 引擎默认会把 bundle 编译成字节码。如遇兼容问题，可在 `android/app/build.gradle` 中设置 `hermesEnabled = false` 回退到 JSC（不推荐，性能会下降）。

## 七、调试与常见问题

### 7.1 打开开发者菜单与 DevTools

- 模拟器中按 `Cmd + D`（iOS）/ `Ctrl + D`（Android）打开开发者菜单，可访问 React DevTools、网络请求面板等。
- 浏览器直接访问 `http://localhost:8081/debugger-ui/` 可打开源码调试界面（配合 Chrome DevTools 使用）。

### 7.2 常见问题速查

| 问题                                | 原因与解决办法                                                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 改了 `metro.config.js` 不生效       | Metro 缓存了依赖图，重启时加 `--reset-cache`                                                                                |
| 报错 `Unable to resolve module xxx` | 依赖未安装、路径错误，或 monorepo 未配置 `watchFolders`；检查 `node_modules` 与别名配置                                     |
| 图片/字体打包后 404                 | 自定义 `assetExts` 时覆盖了默认值，改为基于默认值展开                                                                       |
| Metro 启动报端口占用                | 8081 被其他进程占用，`lsof -i :8081` 找到进程杀掉，或 `--port` 换端口                                                       |
| 新增依赖后红屏                      | 原生依赖需要重新编译，执行 `npx react-native run-android` / `run-ios` 完整重建                                              |
| 打包产物过大                        | 检查开发依赖、重复模块、未压缩资源是否进了 bundle。`inlineRequires` 和 `import()` 不改变这份 release 文件的体积。用 `npx react-native bundle --dev false` 查看产物 |
| 模块顶层在启动时没有执行            | `inlineRequires` 把 `require` 挪到了使用点，或该模块只出现在未调用的函数里。副作用改为 `import "./xxx"`，或把所在文件放进 `blockList`。默认导入 `import Foo from` 通常仍在启动时执行，见第四节 |
| Windows 上监听不到文件变化          | 检查 `watcher` 配置，必要时安装 watchman 或改用 `node` 监听器                                                               |

### 7.3 查看依赖图

Metro 提供了依赖图查询接口，可用于分析打包内容：

```bash
# 查看某模块的依赖信息（JSON）
curl "http://localhost:8081/dependency-graph?entryFile=index.js" | head -c 2000
```

也可以直接访问 `http://localhost:8081/index.bundle?platform=android&dev=true` 查看原始 bundle 输出，确认某个模块是否被打入。

## 八、性能优化建议

1. **保持默认缓存**：不要随意清空缓存或关闭磁盘缓存，增量构建依赖它。
2. **保留 inlineRequires**：`getDefaultConfig` 已默认开启，它推迟符合条件的 `require`，缩短冷启动。产物体积不变。覆盖 `getTransformOptions` 时把 `inlineRequires: true` 留在返回值里。细则见第四节。
3. **收紧入口的同步依赖**：入口只留导航壳。大页面放进函数内 `require` 或 `import()`。release 仍是一个文件；要拆文件见 [拆包](../../02-跨端/05-ReactNative/04-unpacking.md) 或 [Re.Pack](./repack.md)。
4. **图片资源压缩**：打包前压缩图片，或改用 `expo-image` 等带缓存能力的组件。
5. **生产构建关闭 dev 模式**：`--dev false` 会启用压缩与死代码消除，务必在发布构建中使用。
6. **谨慎使用装饰器等实验性语法**：需要额外 Babel 插件支持，配置不当会拖慢转译。

## 九、与 Expo 的关系

Expo 项目同样使用 Metro，只是配置入口换成了 `expo/metro-config`：

```javascript
// Expo 项目的 metro.config.js
const { getDefaultConfig } = require("expo/metro-config");
const config = getDefaultConfig(__dirname);
module.exports = config;
```

Expo 里的 `require` 默认在加载文件时执行。要推迟执行，在 `getTransformOptions` 里把 `inlineRequires` 设为 `true`，见第四节。

Expo 托管的打包服务（Application Services）底层也是 Metro，因此本教程中的 resolver、资产后缀等概念同样适用；区别是 Expo 项目通常无需手动执行 bundle 命令，由 `eas build` 等流程代劳。

## 十、总结

- Metro 是 React Native 的官方打包器，负责依赖解析、Babel 转译与多平台 bundle 输出。
- 日常开发只需 `npx react-native run-android` / `run-ios`，Metro 自动随行；改配置后记得 `--reset-cache`。
- 自定义能力集中在 `metro.config.js` 的 `transformer`、`resolver`、`serializer`、`watchFolders` 四大板块。
- 发布打包用 `--dev false`，优先走官方构建命令，不要手工拷贝 bundle。
- `require` 与静态 `import` 在加载时同步执行。`import()` 在调用时执行：开发环境会拆请求，release 仍在同一个文件里。`inlineRequires` 把符合条件的 `require` 挪到使用点，缩短冷启动，产物体积不变。

## 参考资料

- Metro 官方文档（配置）：https://metrobundler.dev/docs/configuration
- Metro 官方文档（Module API）：https://metrobundler.dev/docs/module-api
- React Native（Optimizing JavaScript loading）：https://reactnative.dev/docs/optimizing-javascript-loading
- React Native 官方文档（Metro 配置）：https://reactnative.cn/docs/metro
- Expo 官方文档（Customizing Metro）：https://docs.expo.dev/guides/customizing-metro/
- React Native 官方文档（构建与打包）：https://reactnative.cn/docs/running-on-device

---
