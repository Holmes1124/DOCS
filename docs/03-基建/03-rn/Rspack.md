# Rspack

Rspack 是用 Rust 写的打包器，配置模型对齐 Webpack：`entry`、`module.rules`、`plugins`、`optimization.splitChunks` 的写法基本可以对照搬过来。解析、转换和产物生成走原生并行，大型项目的冷启动和增量编译通常比 Webpack 快一截。

Web 项目可以直接用 `@rspack/cli`，或者用上层的 Rsbuild。React Native 默认打包器是 Metro；要把 Rspack 接到 RN，走 [Re.Pack](https://re-pack.dev)。Re.Pack 用 Rspack（也可以选 Webpack）替换 Metro，并补上 RN 需要的模块解析、资源规则和运行时加载。

这篇按三部分写：先用一个最小 Web 工程把 Rspack 跑起来，再对照 Webpack 的模块联邦，最后落到 RN 里按页面拆包和按团队拆包。

## 1. 最小工程

Rspack v2 要求 Node.js 20.19+ 或 22.12+。下面这个例子打一个 React 页面，开发时开本地服务，生产时输出到 `dist/`。

```bash
mkdir rspack-demo
cd rspack-demo
npm init -y
npm install react react-dom
npm install -D @rspack/core @rspack/cli
```

`package.json` 加上脚本：

```json
{
  "scripts": {
    "dev": "rspack dev",
    "build": "rspack build",
    "preview": "rspack preview"
  }
}
```

创建 `index.html`、`src/index.jsx`、`src/App.jsx` 和 `rspack.config.mjs`。

```html
<!-- index.html -->
<!doctype html>
<html>
  <body>
    <div id="root"></div>
  </body>
</html>
```

```jsx
// src/App.jsx
export default function App() {
  return <h1>Hello Rspack</h1>;
}
```

```jsx
// src/index.jsx
import { createRoot } from "react-dom/client";
import App from "./App";

createRoot(document.getElementById("root")).render(<App />);
```

```js
// rspack.config.mjs
import { rspack } from "@rspack/core";

export default {
  entry: "./src/index.jsx",
  module: {
    rules: [
      {
        test: /\.(?:js|mjs|jsx|ts|tsx)$/,
        use: {
          loader: "builtin:swc-loader",
          options: {
            detectSyntax: "auto",
            jsc: {
              transform: {
                react: { runtime: "automatic" },
              },
            },
          },
        },
      },
    ],
  },
  plugins: [
    new rspack.HtmlRspackPlugin({
      template: "./index.html",
    }),
  ],
  devServer: {
    port: 3000,
  },
};
```

`builtin:swc-loader` 是 Rspack 内置的 SWC 转换，用来处理 JSX / TSX。`detectSyntax: "auto"` 按扩展名判断语法。`HtmlRspackPlugin` 生成 HTML，并把入口脚本写进去。

```bash
npm run dev
```

浏览器打开 `http://localhost:3000`，能看到 `Hello Rspack`。`npm run build` 会把产物写到 `dist/`。

### 配置和 Webpack 怎么对应

| 事情 | Webpack | Rspack |
| --- | --- | --- |
| 配置文件 | `webpack.config.js` | `rspack.config.mjs` / `.ts` |
| JSX / TS | `babel-loader` 或 `swc-loader` | `builtin:swc-loader` |
| HTML | `html-webpack-plugin` | `HtmlRspackPlugin` |
| 开发服务 | `webpack serve` | `rspack dev` |
| 生产构建 | `webpack` | `rspack build` |
| 代码分割 | `import()`、`splitChunks` | 同样支持 |

从 Webpack 迁过来时，多数 `entry`、`resolve`、`output`、`optimization` 可以原样保留。自定义 Loader 如果是 JavaScript 写的，Rspack 也能跑，只是性能收益主要来自内置能力和原生插件。业务里大量依赖 Webpack 专有插件时，先核对兼容性再切。

### 按路由拆包

动态 `import()` 会生成异步 chunk，首屏只执行入口和当前路由需要的代码。

```jsx
import { lazy, Suspense } from "react";

const Settings = lazy(() => import("./pages/Settings"));

export function App() {
  return (
    <Suspense fallback={<p>加载中</p>}>
      <Settings />
    </Suspense>
  );
}
```

`optimization.splitChunks` 的字段和 Webpack 一致：把 `node_modules` 里的库拆成独立文件，重复引用的模块也可以抽出来。Web 上这些 chunk 由浏览器按 URL 拉取；RN 上还要有人把文件下载下来，并执行进当前的 JS 运行时，这件事由后面的 Re.Pack `ScriptManager` 负责。

## 2. 模块联邦：Rspack 和 Webpack

模块联邦让多个独立构建的应用在运行时互相加载模块。三个角色不变：

| 角色 | 做什么 |
| --- | --- |
| Remote | 用 `exposes` 把模块暴露出去 |
| Host | 用 `remotes` 在运行时加载这些模块 |
| Shared | 把 React 这类库标成共享，避免加载两份 |

Remote 构建后会产出入口清单。Host 在运行时读这份清单，再加载暴露出来的模块。两边都重新部署时，Host 不用因为 Remote 改了一行业务代码就重新构建。Webpack 侧的完整例子见 [模块联邦](../ModuleFederation.md)。

### 能力怎么对齐

| 项 | Webpack | Rspack |
| --- | --- | --- |
| 内置插件 | `webpack.container.ModuleFederationPlugin`，原始联邦接口 | `rspack.container.ModuleFederationPlugin`，实现联邦 1.5 |
| 旧接口 | 就是 Webpack 5 自带的那套 | `rspack.container.ModuleFederationPluginV1` |
| 增强插件 | `@module-federation/enhanced/webpack` | `@module-federation/enhanced/rspack` |
| 运行时 | 增强插件走 `@module-federation/enhanced` 的 runtime | 内置插件依赖 `@module-federation/runtime-tools` |
| 入口 | 常见是 `remoteEntry.js` | 同样可以出 `remoteEntry.js`；增强插件还会出 `mf-manifest.json` |
| 跨打包器 | Host 和 Remote 可以一边 Webpack、一边 Rspack | 同一套联邦 runtime，可以互相加载 |

联邦 1.5 在原来的 `get` / `init` 之上加了 `runtimePlugins`，运行时可以插入加载、解析、预取这些步骤。Rspack 的增强插件内部仍调用 `compiler.webpack.container.ModuleFederationPlugin`，所以配置字段和 Webpack 增强插件保持同一套：`name`、`filename`、`exposes`、`remotes`、`shared`。

生产环境优先用 `@module-federation/enhanced`。它负责清单、远程类型、运行时注册 Remote，以及和另一侧打包器互通。只想用内置插件时，Rspack 要先装运行时：

```bash
npm add @module-federation/runtime-tools
```

```js
import { rspack } from "@rspack/core";

export default {
  output: {
    uniqueName: "remoteApp",
  },
  plugins: [
    new rspack.container.ModuleFederationPlugin({
      name: "remoteApp",
      filename: "remoteEntry.js",
      exposes: {
        "./Button": "./src/Button.jsx",
      },
      shared: {
        react: { singleton: true, requiredVersion: "^18.0.0" },
        "react-dom": { singleton: true, requiredVersion: "^18.0.0" },
      },
    }),
  ],
};
```

`output.uniqueName` 要写死，热更新才能稳定工作。

### 用增强插件各写一份

两边的业务代码可以相同。差别主要在插件从哪里导入，以及 JSX 用哪条 loader。

Remote 暴露按钮：

```js
// remote-app，Rspack
import { ModuleFederationPlugin } from "@module-federation/enhanced/rspack";

export default {
  output: {
    publicPath: "auto",
    uniqueName: "remoteApp",
  },
  plugins: [
    new ModuleFederationPlugin({
      name: "remoteApp",
      filename: "remoteEntry.js",
      exposes: {
        "./Button": "./src/Button.jsx",
      },
      shared: {
        react: { singleton: true, requiredVersion: "^18.0.0" },
        "react-dom": { singleton: true, requiredVersion: "^18.0.0" },
      },
    }),
  ],
};
```

同一份配置放到 Webpack 时，只换导入路径：

```js
import { ModuleFederationPlugin } from "@module-federation/enhanced/webpack";
```

Host 消费远程模块。`remotes` 的值写成 `远端名@清单地址`：

```js
// host-app
import { ModuleFederationPlugin } from "@module-federation/enhanced/rspack";

export default {
  output: {
    publicPath: "auto",
    uniqueName: "hostApp",
  },
  plugins: [
    new ModuleFederationPlugin({
      name: "hostApp",
      remotes: {
        remoteApp: "remoteApp@http://localhost:3002/mf-manifest.json",
      },
      shared: {
        react: { singleton: true, requiredVersion: "^18.0.0" },
        "react-dom": { singleton: true, requiredVersion: "^18.0.0" },
      },
    }),
  ],
};
```

消费方式和 Webpack 一样，用动态导入，配合 `lazy` 和 `Suspense`：

```jsx
import { lazy, Suspense } from "react";

const RemoteButton = lazy(() => import("remoteApp/Button"));

export default function App() {
  return (
    <Suspense fallback={<p>加载中</p>}>
      <RemoteButton />
    </Suspense>
  );
}
```

入口改成动态导入，共享依赖才有机会在业务代码执行前完成协商：

```js
import("./bootstrap");
```

`singleton: true` 保证同一共享作用域里只有一份 React。少了它，Host 和 Remote 各带一份 React，Hook 会报错。`react-dom/client` 这类子路径也要能共享，增强配置里通常再写一条带尾斜杠的 `"react-dom/"`。

### 迁移时怎么拆

已经用 Webpack 联邦的系统，可以让 Host 继续用 Webpack，把某一个 Remote 先换成 Rspack。两边都走 `@module-federation/enhanced` 时，清单格式和共享依赖协商是通的。切过去之后重点核对三件事：

1. Remote 的清单地址，开发指向本机端口，生产指向 CDN。
2. `shared` 里的包名、`singleton`、版本范围，Host 和 Remote 两边一致。
3. 产物的 `publicPath`。联邦的异步 chunk 要能从清单所在目录解析到。

清单和 `remoteEntry.js` 用短缓存。带内容哈希的 chunk 可以长期缓存。跨域加载时，这些响应要带 CORS。

## 3. 在 RN 里用 Rspack 拆包

Metro 打 release 时，动态 `import()` 会回到同一个 bundle。开发服务器上能分开请求，生产包仍是一份文件。RN 要在生产环境按需加载，需要换打包器，并让原生侧把后到的脚本执行进同一个 Hermes。

Re.Pack 做的就是这件事。最低要求是 React Native 0.74，官方支持当前版本和前两个大版本。初始化：

```bash
npx @callstack/repack-init
```

生成的 `rspack.config.mjs` 大致是：

```js
import * as Repack from "@callstack/repack";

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

`getResolveOptions` 按 Metro 的习惯解析 `file.ios.js`、`file.native.js`。React Native 0.87 起，`enablePackageExports: true` 要打开，否则 `@react-native/asset-utils` 这类只声明 `exports` 的包会解析失败。`RepackPlugin` 负责 RN 的输出文件名、平台路径和额外 chunk 的落盘位置。

开发服务和打包仍走 RN CLI：

```bash
npx react-native start
npx react-native bundle --platform android --dev false
```

默认输出文件名是 `index.bundle`，异步 chunk 是 `[name].chunk.bundle`。`optimization.chunkIds` 默认是 `named`，生产环境也会保留可读的 chunk 名，方便后面的解析器按名字找文件。

### 按页面拆：异步 chunk

一个仓库里按页面拆，用动态 `import()` 就够。构建仍是一次，产物是主包加若干 chunk。用户打开对应页面时再加载。

先在入口注册解析器。`scriptId` 就是 chunk 名。开发时从本机 dev server 取，发布后从 CDN 取。`setStorage` 记住已经下载过的地址，同一份文件不用反复下。

```js
// index.js
import { AppRegistry } from "react-native";
import { ScriptManager, Script } from "@callstack/repack/client";
import AsyncStorage from "@react-native-async-storage/async-storage";
import App from "./App";

ScriptManager.shared.setStorage(AsyncStorage);
ScriptManager.shared.addResolver(async (scriptId) => {
  if (__DEV__) {
    return { url: Script.getDevServerURL(scriptId), cache: false };
  }

  return {
    url: Script.getRemoteURL(`https://cdn.example.com/android/${scriptId}`),
  };
});

AppRegistry.registerComponent("Demo", () => App);
```

页面用 `React.lazy`。注释里的名字会成为 chunk 名，解析器和 CDN 上的文件名都按它来对。

```jsx
import { lazy, Suspense } from "react";
import { Text } from "react-native";

const Order = lazy(
  () => import(/* webpackChunkName: "order" */ "./screens/Order"),
);

export function App() {
  return (
    <Suspense fallback={<Text>加载中</Text>}>
      <Order />
    </Suspense>
  );
}
```

如果 Babel 会删掉注释，在 Babel 配置里打开 `comments: true`。也可以依赖 Re.Pack 默认的 `chunkIds: "named"`，此时 `./screens/Order` 会得到稳定名字。魔法注释的优先级更高，适合把文件名固定成业务约定的名字。

用户进入订单页时，`import()` 调用 `ScriptManager.loadScript`，原生模块下载 `order.chunk.bundle`，在当前 Hermes 里执行。`Suspense` 结束后页面出现。`react` 和 `react-native` 仍是主包里的那一份，chunk 通过打包器 runtime 引用它们。

默认所有异步 chunk 都是远程 chunk：不打进安装包，输出到 `build/outputs/<platform>/remotes`。把这个目录上传到 CDN，解析器里的地址与之对应。

大部分用户都会用到的页面，可以标成 local。文件随安装包一起下发，启动时仍推迟到真正用到才执行。Hermes 如果已经把 JS 编成字节码，local chunk 往往比直接放进主包更慢，这种情况把首屏必需代码留在主包里。

```js
import path from "node:path";
import * as Repack from "@callstack/repack";

export default Repack.defineRspackConfig((env) => {
  const { platform } = env;

  return {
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
            outputPath: path.join("build/output", platform, "remote"),
          },
        ],
      }),
    ],
  };
});
```

写了 `extraChunks` 之后，默认的 remote 规则会被替换，remote 的 `outputPath` 要自己写上。名字带 `.local` 的 chunk，例如 `settings.local`，会打进安装包。解析器按名字分流：

```js
ScriptManager.shared.addResolver(async (scriptId) => {
  if (__DEV__) {
    return { url: Script.getDevServerURL(scriptId), cache: false };
  }

  if (/^.+\.local$/.test(scriptId)) {
    return { url: Script.getFileSystemURL(scriptId) };
  }

  return {
    url: Script.getRemoteURL(`https://cdn.example.com/android/${scriptId}`),
  };
});
```

对应的导入写成：

```js
const Settings = lazy(
  () => import(/* webpackChunkName: "settings.local" */ "./screens/Settings"),
);
```

远程 chunk 适合单独修复已经上线的页面。用远程脚本给商店版本追加全新功能，有审核风险。拆包的用途是推迟加载、缩小首包，以及按业务隔离发布。

### 按团队拆：模块联邦

多个团队各自构建、各自发布 JS 时，用 Module Federation。Host 在运行时加载另一个构建产物。RN 里用 Re.Pack 的 `ModuleFederationPluginV2`，它建立在 `@module-federation/enhanced` 之上，并补了移动端默认值：`react` 和 `react-native` 作为单例共享，共享策略是 `loaded-first`，远程脚本通过 `ScriptManager` 加载。

Host 和每个 Remote 都要安装：

```bash
npm install @module-federation/enhanced
```

Host 列出 Remote，地址指向对方构建出的 `mf-manifest.json`：

```js
import * as Repack from "@callstack/repack";

export default Repack.defineRspackConfig((env) => {
  const { platform } = env;

  return {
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
  };
});
```

Remote 暴露模块，并给容器文件起名：

```js
import * as Repack from "@callstack/repack";

export default Repack.defineRspackConfig({
  output: {
    uniqueName: "order",
  },
  plugins: [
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
  ],
});
```

容器名必须是合法的 JavaScript 标识符，`order`、`miniApp` 可以，`mini-app` 不行。

Host 用动态导入加载暴露出来的模块：

```jsx
import { Component, lazy, Suspense } from "react";
import { Text } from "react-native";

const OrderApp = lazy(() => import("order/App"));

class RemoteBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <Text>订单页暂时不可用</Text>;
    }
    return this.props.children;
  }
}

export function OrderScreen() {
  return (
    <RemoteBoundary>
      <Suspense fallback={<Text>加载中</Text>}>
        <OrderApp />
      </Suspense>
    </RemoteBoundary>
  );
}
```

联邦插件自带解析器，会读清单再去拉 Remote 的容器和 chunk。这种场景不用再为联邦模块写 `addResolver`。页面自己的异步 chunk 仍然要解析器。

`react` 和 `react-native` 必须是单例。Host 用 `eager: true`，这两份库留在主包里，启动时就能用。Remote 用 `eager: false`，运行时复用 Host 的那一份。自己填写 `shared` 会替换默认的 `react` / `react-native`，所以新增共享库时要把这两项一起写上。默认的 `requiredVersion` 是 `*`，版本不一致会拖到运行时才暴露。钉成 Host 实际带的版本：

```js
const reactPkg = require("react/package.json");
const reactNativePkg = require("react-native/package.json");

new Repack.plugins.ModuleFederationPluginV2({
  name: "host",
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
});
```

开发时每个应用开自己的端口。上面的 Host 指向 `8082`，Remote 就要跑在这个端口：

```bash
npx react-native start
npx react-native start --port 8082
```

生产环境把清单放到 CDN，按平台分目录。清单地址变更时，可以在运行时注册 Remote，Host 的构建产物保持不变。远程加载失败、脚本执行失败都要落在错误边界里，一块业务挂了，壳和其他页面还能用。

### 和 Webpack 联邦在 RN 上的差别

Web 上，浏览器负责按 URL 拉 `remoteEntry.js` 和后续 chunk。RN 没有这套浏览器加载模型，脚本由 `ScriptManager` 下载，再执行进当前 JS 运行时。因此 RN 的联邦配置要走 `ModuleFederationPluginV2`，由它接上 `ScriptManager`。

Re.Pack 也可以选 Webpack 作为底层打包器，联邦配置仍然是这一套。选 Rspack 时，构建速度更好，配置文件换成 `rspack.config.mjs`，插件选项与 Webpack 路径相同。

| 项 | Web 上的 Webpack / Rspack 联邦 | RN 上的 Re.Pack 联邦 |
| --- | --- | --- |
| 插件 | `enhanced/webpack` 或 `enhanced/rspack` | `Repack.plugins.ModuleFederationPluginV2` |
| 入口清单 | `mf-manifest.json` 或 `remoteEntry.js` | `mf-manifest.json`，按平台分目录 |
| 加载方式 | 浏览器插入脚本 | `ScriptManager` 下载并执行 |
| 共享依赖 | 常见是 `react`、`react-dom` | `react`、`react-native`，并处理 RN 的深层导入 |
| Host 的 eager | Web 入口通常先动态导入，共享依赖按需就绪 | Host 把 `react`、`react-native` 设为 `eager: true` |
| 失败表现 | 页面局部报错 | 同样要错误边界，避免整棵 RN 树崩掉 |

### 怎么选拆法

| 情况 | 做法 |
| --- | --- |
| 仍用 Metro，只想把公共库和业务分成两包 | 自己维护模块 id，release 时打两份 bundle |
| 一个团队，页面多，希望进入后再加载 | Re.Pack 异步 chunk |
| 首屏之后很快会用到、又希望离线可用 | 把这些 chunk 标成 local |
| 多个团队各自发 JS，Host 运行时组装 | Module Federation |
| 页面很少，启动瓶颈不在 JS 体积 | 保持单包，先看启动和渲染 |

异步 chunk 解决的是同一个构建里的按需加载。联邦解决的是多个构建之间的运行时组合。两者可以叠在一起：Host 自己按页面拆 chunk，进入订单后再加载 `order` 这个 Remote，Remote 内部还可以继续拆自己的页面。

## 4. 上线前核对

1. 用 release 包验收拆包。开发服务能打开某个页面，只说明 dev server 的地址是通的。
2. 打开 Network 或原生日志，确认首次进入页面时才请求对应的 `.chunk.bundle`。
3. 断网进入一个 remote chunk 页面，确认有失败提示，主流程还能继续。
4. 再进同一个页面，确认缓存命中，没有重复下载。
5. 发布一个 Remote 后，不重新构建 Host，确认加载到新版本。
6. 核对 `react`、`react-native` 实际只有一份，版本和 Host 一致。
7. 清单文件保持可更新；带哈希的 chunk 可以长期缓存。
8. 远程 chunk 的地址、平台目录和解析器里的路径对得上。Android 和 iOS 的产物分开存放。
