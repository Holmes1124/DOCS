# Metro

Metro 是 React Native 的打包器，也是开发时电脑上的那台服务器。`npx react-native start` 和 `npx expo start` 起的都是它。

手机上的 JS 引擎不认识你项目里的几百个文件。Metro 从入口 `index.js` 顺着 `import` 把用到的文件收成一份 bundle，手机只加载这一份。

它做两件事：

| 场景 | 做什么                                                               |
| ---- | -------------------------------------------------------------------- |
| 开发 | 监听文件。改完代码，把变化推给已经连上的 App（Fast Refresh）         |
| 发布 | 打出一份静态 JS。之后 Hermes 再把它编成字节码，这一步不是 Metro 做的 |

# ｜一次打包经过哪几步

```
index.js
  → 顺着 import 找出全部文件      解析
  → 每个文件过 Babel              转换
  → 编上数字 id，合成一份 bundle   序列化
```

**解析。** 从入口出发，读每一条 `import` / `require`，决定它指向磁盘上的哪个文件。平台后缀在这里选：打 iOS 包时 `Button.ios.tsx` 优先于 `Button.tsx`，Android 用 `Button.android.tsx`。`.native.tsx` 两边都认，排在纯 `.tsx` 前面。

**转换。** 每个文件单独过 Babel。JSX、TypeScript、Flow 在这里变成普通 JS。图片走另一条路：`require("./a.png")` 在 bundle 里变成一个数字，真正的文件被拷到资源目录，运行时用这个数字去取。

**序列化。** 每个文件得到一个数字 id，包成可以用这个 id 调用的函数。业务里的 `import React from "react"` 最后就是按 id 去取已经执行过的模块。拆包要保证基础包和业务包对同一个文件用同一个 id，见 [unpacking.md](./unpacking.md)。

# ｜开发时

开发服务器默认端口 `8081`。App 启动后请求一份完整 bundle，地址形如：

```
http://localhost:8081/index.bundle?platform=ios&dev=true&minify=false
```

`platform` 决定用哪套后缀，`dev=true` 带上开发信息，`minify=false` 不压缩，方便看报错。

第一次请求是整包。之后改文件，Metro 只重新转换受影响的模块，通过 WebSocket 推给 App，这就是 Fast Refresh：

- 改组件的渲染，界面会更新，组件里的 state 还在。
- 改了非组件的导出，或者文件在加载时就有副作用，会退回整页重载。
- 改 `metro.config.js`、装了新的原生库，要重启服务器；原生代码有变动还要重新编译 App。

缓存放在本机（常见位置是 `/tmp/metro-*` 和 `node_modules/.cache`）。依赖或配置乱掉时，带上清空缓存重启：

```bash
npx react-native start --reset-cache
```

# ｜发布时

Release 不走开发服务器。Xcode / Gradle 打包时会调 Metro，产出一个文件再交给 Hermes。自己打可以这样：

```bash
npx react-native bundle \
  --entry-file index.js \
  --platform ios \
  --dev false \
  --minify true \
  --bundle-output ios/main.jsbundle \
  --assets-dest ios
```

和开发的差别：

- `dev false`：去掉开发警告和调试代码。
- `minify true`：用 Terser 压缩。
- `inlineRequires` 默认打开：模块第一次被 `require` 才执行。页面文件仍在同一份 bundle 里，只是启动时少跑一些暂时用不到的代码。要按页面拆文件，看拆包笔记。

Android 把 `platform` 换成 `android`，产物一般是 `android/app/src/main/assets/index.android.bundle`。

# ｜配置

项目根目录的 `metro.config.js`。在默认配置上改，不要整份手写：

```js
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

const config = {
  resolver: {},
  transformer: {},
  serializer: {},
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
```

三个常改的位置：

| 字段          | 管什么                                                 |
| ------------- | ------------------------------------------------------ |
| `resolver`    | 文件怎么被找到：后缀、别名、排除哪些目录               |
| `transformer` | 单个文件怎么编译，比如换 Babel、让 SVG 当组件          |
| `serializer`  | 最后怎么合成 bundle：模块 id、滤掉哪些模块。拆包改这里 |

**路径别名。** 想写 `import Button from "@/components/Button"`，除了 Babel / TypeScript 的 paths，Metro 也要认：

```js
const path = require("path");
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");

const config = {
  resolver: {
    extraNodeModules: {
      "@": path.resolve(__dirname, "src"),
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
```

`extraNodeModules` 只替换包名那一段。`@/components/Button` 会到 `src/components/Button` 去找。

**SVG。** 默认 `.svg` 算图片资源。要当成组件，用 `react-native-svg-transformer`，把它从 `assetExts` 挪到 `sourceExts`，并换上 transformer。装完改配置，重启时加 `--reset-cache`。

**Monorepo。** 源码在仓库别的目录时，Metro 默认只盯项目根。把那些目录放进 `watchFolders`，再在 `resolver.nodeModulesPaths` 里写上实际的 `node_modules`，否则改了公共包不会刷新，也找不到包。

# ｜常见问题

**Unable to resolve module。** 路径或后缀不对，或者新装的包还在旧缓存里。先看报错里的文件名，再 `--reset-cache`。平台文件只在对应平台存在时，另一个平台会报这个错。

**改了代码手机没变。** 服务器没盯到文件。macOS 上 Metro 用 Watchman，Watchman 状态坏了会漏掉变更：`watchman watch-del-all`，再重启 Metro。

**8081 已被占用。** 上一次的服务器还在。关掉那个进程，或换端口：`npx react-native start --port 8082`。真机和模拟器里的打包地址要一起改。

**Duplicate haste module。** 两个文件被登记成同一个模块名，常见于拷贝了 `package.json` 的 `name`，或 `node_modules` 里装出两份同名包。改掉重名，清缓存。

**刚改完配置仍是旧行为。** Metro 把配置和转换结果都缓存了。重启并加 `--reset-cache`。
