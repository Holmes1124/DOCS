# Rspack

Rspack 是用 Rust 写的打包器，配置模型对齐 Webpack：`entry`、`module.rules`、`plugins`、`optimization.splitChunks` 的写法基本可以对照搬过来。解析、转换和产物生成走原生并行，大型项目的冷启动和增量编译通常比 Webpack 快一截。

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

| 事情     | Webpack                        | Rspack                      |
| -------- | ------------------------------ | --------------------------- |
| 配置文件 | `webpack.config.js`            | `rspack.config.mjs` / `.ts` |
| JSX / TS | `babel-loader` 或 `swc-loader` | `builtin:swc-loader`        |
| HTML     | `html-webpack-plugin`          | `HtmlRspackPlugin`          |
| 开发服务 | `webpack serve`                | `rspack dev`                |
| 生产构建 | `webpack`                      | `rspack build`              |
| 代码分割 | `import()`、`splitChunks`      | 同样支持                    |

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

| 角色   | 做什么                                |
| ------ | ------------------------------------- |
| Remote | 用 `exposes` 把模块暴露出去           |
| Host   | 用 `remotes` 在运行时加载这些模块     |
| Shared | 把 React 这类库标成共享，避免加载两份 |

Remote 构建后会产出入口清单。Host 在运行时读这份清单，再加载暴露出来的模块。两边都重新部署时，Host 不用因为 Remote 改了一行业务代码就重新构建。Webpack 侧的完整例子见 [模块联邦](../ModuleFederation.md)。

### 能力怎么对齐

| 项       | Webpack                                                  | Rspack                                                         |
| -------- | -------------------------------------------------------- | -------------------------------------------------------------- |
| 内置插件 | `webpack.container.ModuleFederationPlugin`，原始联邦接口 | `rspack.container.ModuleFederationPlugin`，实现联邦 1.5        |
| 旧接口   | 就是 Webpack 5 自带的那套                                | `rspack.container.ModuleFederationPluginV1`                    |
| 增强插件 | `@module-federation/enhanced/webpack`                    | `@module-federation/enhanced/rspack`                           |
| 运行时   | 增强插件走 `@module-federation/enhanced` 的 runtime      | 内置插件依赖 `@module-federation/runtime-tools`                |
| 入口     | 常见是 `remoteEntry.js`                                  | 同样可以出 `remoteEntry.js`；增强插件还会出 `mf-manifest.json` |
| 跨打包器 | Host 和 Remote 可以一边 Webpack、一边 Rspack             | 同一套联邦 runtime，可以互相加载                               |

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

## 3. 上线前核对

1. 用 release 包验收拆包。开发服务能打开某个页面，只说明 dev server 的地址是通的。
2. 打开 Network 或原生日志，确认首次进入页面时才请求对应的 `.chunk.bundle`。
3. 断网进入一个 remote chunk 页面，确认有失败提示，主流程还能继续。
4. 再进同一个页面，确认缓存命中，没有重复下载。
5. 发布一个 Remote 后，不重新构建 Host，确认加载到新版本。
6. 核对 `react`、`react-native` 实际只有一份，版本和 Host 一致。
7. 清单文件保持可更新；带哈希的 chunk 可以长期缓存。
8. 远程 chunk 的地址、平台目录和解析器里的路径对得上。Android 和 iOS 的产物分开存放。
