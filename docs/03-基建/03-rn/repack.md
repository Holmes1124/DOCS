# Re.Pack

Re.Pack 用 Rspack 或 Webpack 给 React Native 打包。它接上 Community CLI 的 `start` 和 `bundle`，用 `ScriptManager` 把拆出来的 JS 下载下来，并执行进当前的 Hermes。Metro 在 release 里把业务收成一份文件；Re.Pack 让动态 `import()` 在 release 里仍是独立 chunk，多个团队也可以各自构建，再在运行时加载。

这篇按 Re.Pack 5.5、Rspack 来写。配置模型和 [Rspack](../pack/Rspack.md) 相同，模块联邦的角色见 [模块联邦](../pack/ModuleFederation.md)。Metro 手动拆包和拆包要解决的问题见 [拆包](../../02-跨端/05-ReactNative/04-unpacking.md)。

## 1. 它在运行时做什么

一份 RN 应用拆包之后，启动时只执行主包。页面真正被打开时，下面这条链路才会走：

```mermaid
flowchart LR
  A["import() 或 React.lazy"] --> B["ScriptManager.loadScript"]
  B --> C["解析器给出地址"]
  C --> D["原生模块下载脚本"]
  D --> E["执行进当前 Hermes"]
  E --> F["模块导出给调用方"]
```

`scriptId` 就是 chunk 名。开发时地址指向本机 dev server，发布后指向安装包里的文件，或 CDN 上的文件。主包和这些 chunk 共用同一个 JS 运行时，所以 `react`、导航状态、登录态都可以直接复用。

| 角色 | 做什么 |
| ---- | ------ |
| 主包 `index.bundle` | 启动时执行。里面有框架、入口和首屏 |
| 异步 chunk | 动态 `import()` 生成。文件名默认是 `<name>.chunk.bundle` |
| `ScriptManager` | 按 `scriptId` 找到文件，下载，必要时校验签名，再执行 |
| 解析器 | `addResolver` 注册。根据开发、本地、远程决定 URL |
| 模块联邦 | 主包在运行时加载另一个独立构建的产物 |

适合用 Re.Pack 的情况：页面很多，希望按路由再加载；活动页、按角色出现的界面要单独发；几个团队各自构建 JS，由一个原生壳在运行时拼起来。

原生代码仍然必须在发版时打进安装包。远程 JS 可以调用相机、推送这些能力，前提是对应的原生模块已经在这次商店包里。给已安装的 App 追加商店审核时看不到的新功能，有下架风险。远程脚本适合修复和调整已经随包发布的页面。

## 2. 接入已有项目

### 环境

- Node.js 18 以上，推荐 22。
- React Native 最低 0.74。官方支持当前版本和往前两个版本。
- 裸 React Native 工程，或已经带 `ios/`、`android/` 的工程。Expo 托管流程继续用 Metro。

### 自动接入

在应用根目录执行：

```bash
npx @callstack/repack-init
```

按提示选择 Rspack。命令会装依赖、写 `react-native.config.js` 和 `rspack.config.mjs`，并改 iOS 的打包脚本。完成后重新安装依赖。iOS 使用 CocoaPods 时再装一次原生依赖：

```bash
yarn install
npx pod-install
```

然后重新编译 App，让 `ScriptManager` 的原生模块进包。

### 手动接入

自动脚本改不动工程时，按下面做。

安装依赖：

```bash
yarn add -D @callstack/repack @rspack/core @swc/helpers
```

`react-native.config.js` 注册 Rspack 命令。这样 `react-native start` 和 `react-native bundle` 会交给 Re.Pack：

```js
module.exports = {
  commands: require("@callstack/repack/commands/rspack"),
};
```

项目根目录创建 `rspack.config.mjs`：

```js
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as Repack from "@callstack/repack";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default Repack.defineRspackConfig({
  context: __dirname,
  entry: "./index.js",
  resolve: {
    ...Repack.getResolveOptions({ enablePackageExports: true }),
  },
  module: {
    rules: [
      {
        test: /\.[cm]?[jt]sx?$/,
        type: "javascript/auto",
        use: {
          loader: "@callstack/repack/babel-swc-loader",
          parallel: true,
          options: {},
        },
      },
      ...Repack.getAssetTransformRules(),
    ],
  },
  plugins: [new Repack.RepackPlugin()],
});
```

`babel-swc-loader` 先按项目的 Babel 配置转换，再把能等价完成的步骤交给 SWC。它和 `Repack.getJsTransformRules()` 功能重叠，两者只留一个。`getResolveOptions` 按 Metro 的习惯解析 `.ios.js`、`.android.js`、`.native.js` 和 `package.json` 的 `exports`。`RepackPlugin` 负责 RN 的输出、资源、开发服务和额外 chunk。

入口文件名跟现有工程走。模板默认 `./index.js`，工程用 `index.ts` 或别的入口时改 `entry`。

Release 构建时，Xcode 默认仍可能调用 Metro。打开工程的 **Bundle React Native code and images**，在脚本里加上 CLI 路径，让这次打包走 Community CLI，从而用上 Re.Pack：

```bash
if [[ -f "$PODS_ROOT/../.xcode.env" ]]; then
  source "$PODS_ROOT/../.xcode.env"
fi
if [[ -f "$PODS_ROOT/../.xcode.env.local" ]]; then
  source "$PODS_ROOT/../.xcode.env.local"
fi

export CLI_PATH="$("$NODE_BINARY" --print "require('path').dirname(require.resolve('@react-native-community/cli/package.json')) + '/build/bin.js'")"
```

改完后执行 `npx pod-install`，再重新编译。

Android 的 release 打包同样走 `react-native bundle`。`react-native.config.js` 注册成功后，Gradle 会调用 Re.Pack。若打出来的仍是 Metro 的单文件，先确认这份配置被 CLI 读到，并且 `commands` 指向 `@callstack/repack/commands/rspack`。

### 启动和出包

```bash
yarn react-native start
yarn ios
yarn android
```

开发服务默认在 `8081`，支持和 Metro 一样的 Fast Refresh。手动打 release 包：

```bash
yarn react-native bundle --platform android --dev false
yarn react-native bundle --platform ios --dev false
```

主包默认输出到 `build/generated/<platform>/index.bundle`。异步 chunk 默认都是远程 chunk，落在 `build/outputs/<platform>/remotes/`。Android 和 iOS 的产物分开存放，上传和解析时按平台分目录。

接入完成后，先不拆页面，确认首页能打开、热更新正常，再加 `import()`。这样可以把「打包器没接上」和「chunk 地址不对」分开查。

### 配置里常用的几项

`defineRspackConfig` 可以写成对象，也可以写成函数。需要按平台改输出目录时用函数，参数 `env` 里有 `mode`、`platform`、`devServer`。

Re.Pack 的默认值里有这些和拆包直接相关的项：

| 项 | 默认 | 作用 |
| -- | ---- | ---- |
| `output.filename` | `index.bundle` | 主包文件名 |
| `output.chunkFilename` | `[name].chunk.bundle` | 异步 chunk 文件名 |
| `optimization.chunkIds` | `named` | 生产环境保留可读的 chunk 名 |
| `output.path` | `build/generated/[platform]` | `[platform]` 会换成 `ios` 或 `android` |

优先级从高到低是：CLI 参数、项目配置、命令默认值、Re.Pack 默认值、打包器默认值。`--dev false` 会把模式收成 production，并打开压缩。

需要按平台写不同文件时，解析扩展名也可以带 `[platform]`，例如 `.[platform].ts`。

## 3. 按页面拆包

同一个仓库、同一次构建里拆页面，用异步 chunk。动态 `import()` 会把目标模块和它独占的依赖放进单独文件。首屏执行主包，用户进入该页面时再加载对应文件。

### 固定 chunk 名

解析器按 `scriptId` 拼 URL，所以生产环境的文件名要稳定。Re.Pack 默认 `chunkIds: "named"`，名字来自路径，例如 `src/screens/Order` 会得到可读名称。更稳妥的做法是在 `import()` 里写魔法注释，把名字钉死，CDN 路径就不会跟着目录调整而变：

```tsx
const Order = React.lazy(
  () => import(/* webpackChunkName: "order" */ "./screens/Order"),
);
```

魔法注释的优先级高于路径推断。上面这次导入的产物是 `order.chunk.bundle`，解析器里的 `scriptId` 是 `order`。

Babel 默认会删掉注释。在 `babel.config.js` 打开注释，或在 loader 选项里打开：

```js
module.exports = {
  presets: ["module:@react-native/babel-preset"],
  comments: true,
};
```

如果项目改用 `@callstack/repack/babel-loader`，把 `comments: true` 写进该 loader 的 `options`。继续用 `babel-swc-loader` 时，以 `babel.config.js` 为准，改完后重新打一次包，确认输出文件名是 `order.chunk.bundle`。

### 注册解析器

解析器写在入口，并且在 `AppRegistry.registerComponent` 之前执行。`setStorage` 记下已经解析过的地址，同一份 URL 再次出现时跳过下载。

```js
// index.js
import { AppRegistry } from "react-native";
import { ScriptManager, Script } from "@callstack/repack/client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import App from "./App";
import { name as appName } from "./app.json";

ScriptManager.shared.setStorage(AsyncStorage);

ScriptManager.shared.addResolver(async (scriptId) => {
  if (__DEV__) {
    return {
      url: Script.getDevServerURL(scriptId),
      cache: false,
    };
  }

  return {
    url: Script.getRemoteURL(
      `https://cdn.example.com/${Platform.OS}/${scriptId}`,
    ),
  };
});

AppRegistry.registerComponent(appName, () => App);
```

`Script.getRemoteURL` 会在地址后面补上 `.chunk.bundle`，所以传入的是不带扩展名的路径。`scriptId` 为 `order`、平台为 Android 时，实际请求是 `https://cdn.example.com/android/order.chunk.bundle`。

页面用 `React.lazy` 和 `Suspense` 接住加载过程：

```tsx
import React, { Suspense } from "react";
import { ActivityIndicator, Text, View } from "react-native";

const Order = React.lazy(
  () => import(/* webpackChunkName: "order" */ "./screens/Order"),
);

export function OrderScreen() {
  return (
    <Suspense
      fallback={
        <View>
          <ActivityIndicator />
          <Text>加载中</Text>
        </View>
      }
    >
      <Order />
    </Suspense>
  );
}
```

用户第一次进入订单页时，`import()` 调用 `ScriptManager.loadScript`。解析器返回 CDN 地址，原生模块下载 `order.chunk.bundle`，执行进当前 Hermes，`Suspense` 结束，订单页出现。第二次进入时，如果地址没变且已经配置了 storage，会直接用本地缓存。

一个 chunk 还可能依赖另一个异步 chunk。解析器按 `scriptId` 拼路径，这些依赖文件也要放在同一套目录规则下。

### 路由里按需加载

React Navigation 可以把屏幕组件换成懒加载组件。进入该路由时才下载对应 chunk。

```tsx
import React, { Suspense } from "react";
import { Text } from "react-native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

const Stack = createNativeStackNavigator();

const Settings = React.lazy(
  () => import(/* webpackChunkName: "settings" */ "./screens/Settings"),
);
const Order = React.lazy(
  () => import(/* webpackChunkName: "order" */ "./screens/Order"),
);

function LazyScreen({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<Text>加载中</Text>}>{children}</Suspense>;
}

export function Routes() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Home" component={HomeScreen} />
      <Stack.Screen name="Settings">
        {() => (
          <LazyScreen>
            <Settings />
          </LazyScreen>
        )}
      </Stack.Screen>
      <Stack.Screen name="Order">
        {() => (
          <LazyScreen>
            <Order />
          </LazyScreen>
        )}
      </Stack.Screen>
    </Stack.Navigator>
  );
}
```

首页、登录这类启动必经的页面留在主包，用静态 `import`。低频页面、大体积编辑器、按角色出现的界面改成动态导入。

### 按角色加载

同一入口也可以按运行时条件选择 chunk。学员和教师看到的界面不同，各自的代码进各自的文件：

```tsx
const StudentSide = React.lazy(
  () => import(/* webpackChunkName: "student" */ "./StudentSide"),
);
const TeacherSide = React.lazy(
  () => import(/* webpackChunkName: "teacher" */ "./TeacherSide"),
);

export function Home({ user }: { user: { role: "student" | "teacher" } }) {
  const Side = user.role === "student" ? StudentSide : TeacherSide;

  return (
    <Suspense fallback={<Text>加载中</Text>}>
      <Side user={user} />
    </Suspense>
  );
}
```

只有被渲染的那一侧会触发下载。

### 预取

`prefetchScript` 只下载，不执行。首页出来之后，可以提前把用户下一步很可能打开的页面拉下来：

```js
import { ScriptManager } from "@callstack/repack/client";

export function prefetchOrder() {
  return ScriptManager.shared.prefetchScript("order");
}
```

预取走同一个解析器，所以开发环境仍从 dev server 取，生产环境从 CDN 取。

### 加载失败

远程 chunk 会遇到断网、404、签名失败。用错误边界包住 `Suspense`，失败时给出重试入口，主流程留在当前页。

```tsx
import React from "react";
import { Button, Text, View } from "react-native";

type State = { failed: boolean };

export class ChunkBoundary extends React.Component<
  { children: React.ReactNode; onRetry?: () => void },
  State
> {
  state: State = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <View>
          <Text>页面加载失败</Text>
          <Button
            title="重试"
            onPress={() => {
              this.setState({ failed: false });
              this.props.onRetry?.();
            }}
          />
        </View>
      );
    }
    return this.props.children;
  }
}
```

`React.lazy` 在失败后会记住这次拒绝。重试时换一个新的 lazy 组件，或者先调用 `invalidateScripts` 清掉失败缓存，再重新进入页面。

## 4. 本地 chunk 和远程 chunk

动态 `import()` 生成的文件默认是远程 chunk：不打进 apk / ipa，构建后放到 `build/outputs/<platform>/remotes/`，由发布流程上传到 CDN。安装包因此可以更小，只有用到该功能的用户才下载这份代码。

本地 chunk 会和主包一起打进安装包。执行仍然推迟到第一次用到的时候，所以启动阶段可以少执行一部分代码。文件已经在设备上，弱网时不用等下载。

官方说明里有一条和 Hermes 有关的限制：发布包会编成 Hermes 字节码时，本地 chunk 的收益不稳定，这些代码更适合直接留在主包。需要离线可用、又必须拆出去的页面，用远程 chunk 加缓存，让用户在有网时下载一次，之后从本地读取。

要把一部分 chunk 标成本地，配置 `RepackPlugin` 的 `extraChunks`。一旦自己写了这个数组，默认的远程规则会被替换，远程 chunk 要重新声明输出目录。

```js
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as Repack from "@callstack/repack";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default Repack.defineRspackConfig((env) => {
  const { platform } = env;

  return {
    context: __dirname,
    entry: "./index.js",
    resolve: {
      ...Repack.getResolveOptions({ enablePackageExports: true }),
    },
    module: {
      rules: [
        {
          test: /\.[cm]?[jt]sx?$/,
          type: "javascript/auto",
          use: {
            loader: "@callstack/repack/babel-swc-loader",
            parallel: true,
            options: {},
          },
        },
        ...Repack.getAssetTransformRules(),
      ],
    },
    plugins: [
      new Repack.RepackPlugin({
        extraChunks: [
          {
            include: /^.+\.local$/,
            type: "local",
          },
          {
            exclude: /^.+\.local$/,
            type: "remote",
            outputPath: path.join("build/outputs", platform, "remotes"),
          },
        ],
      }),
    ],
  };
});
```

名字以 `.local` 结尾的 chunk，例如 `webpackChunkName: "checkout.local"`，会打进安装包。解析器按同样的规则分流：

```js
ScriptManager.shared.addResolver(async (scriptId) => {
  if (__DEV__) {
    return { url: Script.getDevServerURL(scriptId), cache: false };
  }

  if (/^.+\.local$/.test(scriptId)) {
    return { url: Script.getFileSystemURL(scriptId) };
  }

  return {
    url: Script.getRemoteURL(
      `https://cdn.example.com/${Platform.OS}/${scriptId}`,
    ),
  };
});
```

`extraChunks` 还可以按名字把不同业务放到不同远程目录，例如教师相关的 chunk 放到 `remotes/teacher`。匹配规则和 loader 相同：`test`、`include` 必须命中，`exclude` 必须不命中。

## 5. 缓存和版本

`setStorage` 之后，`ScriptManager` 会比较这次解析出的 `url`、查询参数和请求头。这些值和上次相同，就复用已经下载的文件。

要让客户端换新文件，改 URL 即可。常见做法是把版本号或内容目录放进路径：

```js
ScriptManager.shared.addResolver(async (scriptId) => {
  if (__DEV__) {
    return { url: Script.getDevServerURL(scriptId), cache: false };
  }

  const { chunkVersion } = await fetch(
    "https://api.example.com/rn/chunk-version",
  ).then((res) => res.json());

  return {
    url: Script.getRemoteURL(
      `https://cdn.example.com/${Platform.OS}/v${chunkVersion}/${scriptId}`,
    ),
    verifyScriptSignature: "strict",
  };
});
```

新版本的 chunk 必须和当前正在运行的主包兼容。主包的模块图、共享依赖和 chunk 要来自同一次发布，或者来自明确兼容的版本组合。只更新 chunk、主包仍是旧模块图时，页面可能在执行阶段失败。

需要强制重新下载时：

```js
await ScriptManager.shared.invalidateScripts(["order"]);
```

这会删掉本地文件和 storage 里的记录。本地 chunk 也能被这个接口删掉，调用时只传入确实要失效的远程脚本。

清单和版本接口用短缓存。带版本目录或内容哈希的 chunk 可以长期缓存。CDN 需要允许 App 发起的跨域请求；原生下载走的是设备网络，地址必须是手机能访问的 HTTPS，开发时的 `localhost` 在真机上要换成电脑的局域网地址，或给 Android 做端口转发。

## 6. 多个团队各自发包

页面都在一个仓库里构建时，异步 chunk 就够用。订单、营销由不同团队独立构建、独立发布时，用模块联邦。

三个角色和 Web 上相同：Remote 用 `exposes` 暴露模块，Host 用 `remotes` 在运行时加载，Shared 保证 `react` 和 `react-native` 只有一份。

Host 和每个 Remote 都安装：

```bash
yarn add @module-federation/enhanced
```

Remote 暴露入口组件。`name` 必须是合法的 JavaScript 标识符，`order`、`miniApp` 可以，`mini-app` 会在构建时报错。

```js
// 订单应用 rspack.config.mjs 的 plugins
new Repack.RepackPlugin(),
new Repack.plugins.ModuleFederationPluginV2({
  name: "order",
  filename: "order.container.js.bundle",
  exposes: {
    "./App": "./src/App",
  },
  shared: {
    react: { singleton: true, eager: false },
    "react-native": { singleton: true, eager: false },
  },
}),
```

同时写上 `output.uniqueName: "order"`，热更新才能稳定。

Host 登记 Remote 的清单地址。开发时指向 Remote 的 dev server，并带上平台目录：

```js
// Host 的配置函数里
const { platform } = env;

output: {
  uniqueName: "host",
},
plugins: [
  new Repack.RepackPlugin(),
  new Repack.plugins.ModuleFederationPluginV2({
    name: "host",
    remotes: {
      order: `order@http://localhost:8082/${platform}/mf-manifest.json`,
    },
    shared: {
      react: { singleton: true, eager: true },
      "react-native": { singleton: true, eager: true },
    },
  }),
],
```

插件自带的解析器会读 `mf-manifest.json`，再加载容器和它的 chunk。只做联邦加载时，不必再为这些远程模块手写 `addResolver`。异步 chunk 和联邦模块同时存在时，自己的解析器继续处理本应用拆出来的 `scriptId`。

Host 用动态导入消费暴露出来的模块：

```tsx
import React, { Suspense } from "react";
import { Text } from "react-native";
import { ChunkBoundary } from "./ChunkBoundary";

const OrderApp = React.lazy(() => import("order/App"));

export function OrderScreen() {
  return (
    <ChunkBoundary>
      <Suspense fallback={<Text>加载中</Text>}>
        <OrderApp />
      </Suspense>
    </ChunkBoundary>
  );
}
```

`import("order/App")` 里的 `order` 对应 Host `remotes` 的键，`App` 对应 Remote `exposes` 里的 `./App`。

### 共享依赖

`react` 和 `react-native` 必须是单例，否则 Hook 会报错，组件状态也对不上。Host 使用 `eager: true`，这两份库留在主包里，启动时就绪。Remote 使用 `eager: false`，运行时拿 Host 已经加载的那一份。

自己写了 `shared` 之后，默认的 `react`、`react-native` 会被替换掉，这两项要一起写回去。还要共享的库，例如 `react-native-safe-area-context`、导航库，也标成 `singleton: true`。

默认的 `requiredVersion` 是 `*`，版本不一致会拖到运行时才暴露。把版本钉在 Host 实际安装的版本上：

```js
import reactPkg from "react/package.json";
import reactNativePkg from "react-native/package.json";

shared: {
  react: {
    singleton: true,
    eager: true,
    requiredVersion: reactPkg.version,
  },
  "react-native": {
    singleton: true,
    eager: true,
    requiredVersion: reactNativePkg.version,
  },
},
```

插件默认还会共享 `react-native/` 和 `@react-native/` 下的深层导入，避免 Host 和 Remote 各自拿到一份资源注册表。

### 开发时一起跑

每个应用开自己的 dev server，端口错开。Host 用默认的 `8081`，订单应用用清单地址里的 `8082`：

```bash
# Host
yarn react-native start

# 订单应用
yarn react-native start --port 8082
```

只把 Host 装到模拟器或手机上。Remote 只需要 dev server 在跑。真机访问电脑时，把 `localhost` 换成局域网 IP，并确认 `8082` 能从手机访问。

生产环境把清单地址改成 CDN：

```js
order: `order@https://cdn.example.com/order/${platform}/mf-manifest.json`,
```

清单用短缓存，这样发布 Remote 之后，Host 不用重新构建也能读到新清单。容器文件和 chunk 的版本要和这份清单对得上。

### 从 V1 迁到 V2

`ModuleFederationPluginV1` 会在下一个大版本移除。迁移时：

1. 安装 `@module-federation/enhanced`，把插件换成 `ModuleFederationPluginV2`。
2. `remotes` 改为指向 `mf-manifest.json`。
3. 去掉 `Federated.SHARED_REACT`、`Federated.createRemote`、`Federated.createURLResolver`、`Federated.importModule`。远程模块改用普通的 `import()`。
4. 把带连字符的容器名改成合法标识符。

## 7. 发布前要补上的能力

### Hermes 字节码

主包 `index.bundle` 会由 React Native 自己编成字节码。额外的 chunk 如果也要编成字节码，加上 `HermesBytecodePlugin`，并排除主包，避免处理两次：

```js
new Repack.plugins.HermesBytecodePlugin({
  enabled: mode === "production",
  test: /\.bundle$/,
  exclude: /index\.bundle$/,
}),
```

### 给远程脚本签名

远程下载的 JS 会在设备上执行，发布前应签名，并在解析器里要求校验。

```bash
ssh-keygen -t rsa -b 4096 -m PEM -f code-signing.pem
openssl rsa -in code-signing.pem -pubout -outform PEM -out code-signing.pem.pub
```

私钥不要设置密码，也不要提交到仓库。

```js
new Repack.plugins.CodeSigningPlugin({
  enabled: mode === "production",
  privateKeyPath: "./code-signing.pem",
  publicKeyPath: "./code-signing.pem.pub",
}),
```

提供 `publicKeyPath` 后，插件会把公钥写进 iOS 的 `Info.plist` 和 Android 的 `strings.xml`，键名是 `RepackPublicKey`。解析器返回 `verifyScriptSignature: "strict"` 时，签名缺失或校验失败的脚本不会执行。开发环境可以返回 `"off"`。

不同团队使用不同密钥时，解析器可以返回该脚本对应的 `publicKey`。这把公钥必须来自可信接口。脚本和公钥如果都能从同一个可被替换的地址拿到，校验就失去意义。

### 资源和原生依赖

Remote 里的图片如果打进 Host 的安装包，联邦模块更新图片时 Host 也要重发。联邦场景更适合把资源放到 CDN，由运行时按 URL 加载。具体配置见 Re.Pack 的 remote assets 说明。

Remote 新增一个带原生代码的库时，Host 必须在下一次商店发版里带上这个原生模块，并且两端版本兼容。只更新 JS 无法让手机上出现新的原生实现。

### 上传

一次 release 构建之后：

1. 主包进入安装包，或进入你们现有的热更新通道。
2. 把 `build/outputs/<platform>/remotes/` 里的 chunk 上传到解析器写的目录，iOS 和 Android 分开。
3. 联邦应用再上传 `mf-manifest.json`、容器文件和 Remote 自己的 chunk。
4. 用 release 包验证：第一次进入页面时才出现对应请求；断网时有失败提示；再次进入时命中缓存。

## 8. 怎么选拆法

| 场景 | 做法 |
| ---- | ---- |
| 同一仓库，按路由推迟加载 | 动态 `import()`，生成异步 chunk |
| 大部分用户都会用、又希望启动时先不执行 | 评估本地 chunk；Hermes 字节码发布时优先把这段留在主包 |
| 少数用户才用的功能 | 远程 chunk，放到 CDN，并打开缓存和签名 |
| 多个团队独立构建、独立发布 | Module Federation，Host 按清单加载 Remote |
| 仍使用 Metro，只想把公共库和业务分成两包 | 按 [拆包](../../02-跨端/05-ReactNative/04-unpacking.md) 里的 Metro 手动拆法，自己维护模块 id |

## 9. 对不上时先看这些

| 现象 | 先检查 |
| ---- | ------ |
| 启动仍在请求 Metro | `react-native.config.js` 的 `commands`，以及是否重新执行了 `start` |
| Release 包是单文件，页面 `import()` 没有网络请求 | iOS 打包脚本是否改成走 Community CLI；Android 是否调用了 `react-native bundle` |
| 开发能打开页面，release 提示找不到脚本 | 生产 chunk 名是否稳定；解析器 URL 是否包含平台目录；文件是否已上传 |
| 请求地址变成 `137.chunk.bundle` | 生产环境 chunk 名被收成数字。保持 `chunkIds: "named"`，或写 `webpackChunkName`，并确认 Babel 留下了注释 |
| 页面一直停在加载中 | 解析器是否在注册组件之前执行；`scriptId` 和文件名是否一致 |
| `Invalid hook call` | Host 和 Remote 各有一份 React。检查 `singleton`，以及自定义 `shared` 时有没有写回 `react` |
| 联邦模块 404 | 清单地址是否带平台目录；Remote 的 dev server 端口是否和 `remotes` 一致 |
| 真机加载失败，模拟器正常 | `localhost` 在真机上指向手机自己。改成开发机 IP，或使用 `adb reverse` |
| 改了 chunk，手机仍执行旧代码 | URL 没变，缓存继续命中。把版本放进路径，或调用 `invalidateScripts` |
| 新页面调用原生模块时报错 | 该原生模块没有打进当前安装包。需要重新发商店包 |

拆包是否生效，以 release 包为准。开发服务能打开某个页面，只说明 dev server 的地址是通的。
