# 模块联邦

模块联邦是 Webpack 5 引入的一项革命性功能，它允许你在多个独立构建的应用之间，在**运行时**动态共享代码。简单来说，它让应用 A 可以直接加载并使用应用 B 的组件，而不需要通过 NPM 发包或重新构建。

## 1. 核心概念

在开始编码前，我们需要理解三个关键角色：

| 角色       | 说明     | 动作                                         |
| :--------- | :------- | :------------------------------------------- |
| **Remote** | 远程应用 | **暴露 (Expose)** 模块供他人使用             |
| **Host**   | 宿主应用 | **消费 (Consume)** 远程模块                  |
| **Shared** | 共享依赖 | 双方共同依赖的库（如 React），确保只加载一份 |

**工作原理：**
Remote 应用构建时会生成一个特殊的入口文件 `remoteEntry.js`。Host 应用在运行时加载这个文件，从而获得访问 Remote 内部模块的能力。

---

## 2. 环境准备

我们将创建两个简单的 React 应用：

- **remote-app** (端口 3002)：负责暴露一个按钮组件。
- **host-app** (端口 3001)：负责加载并显示这个按钮。

**前置要求：**

- Node.js >= 16
- Webpack 5

**初始化项目结构：**

```bash
mkdir module-federation-demo
cd module-federation-demo

# 创建两个项目目录
mkdir remote-app host-app
```

---

## 3. 实战：构建 Remote 应用

### 步骤 3.1：安装依赖

在 `remote-app` 目录下：

```bash
cd remote-app
npm init -y
npm install react react-dom
npm install -D webpack webpack-cli webpack-dev-server html-webpack-plugin babel-loader @babel/core @babel/preset-react
```

### 步骤 3.2：编写暴露的组件

创建 `src/Button.jsx`：

```jsx
import React from "react";

export const RemoteButton = () => {
  return (
    <button style={{ padding: "10px", backgroundColor: "#61dafb" }}>
      我是来自 Remote 的按钮！
    </button>
  );
};
```

### 步骤 3.3：配置 Webpack

创建 `webpack.config.js`，这是最关键的一步：

```javascript
const path = require("path");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const { ModuleFederationPlugin } = require("webpack").container;

module.exports = {
  mode: "development",
  devServer: {
    port: 3002,
    historyApiFallback: true,
  },
  output: {
    publicPath: "http://localhost:3002/", // 必须指定绝对路径
  },
  module: {
    rules: [
      {
        test: /\.jsx?$/,
        use: "babel-loader",
        exclude: /node_modules/,
      },
    ],
  },
  plugins: [
    new ModuleFederationPlugin({
      name: "remoteApp", // 全局变量名，必须唯一
      filename: "remoteEntry.js", // 暴露给 Host 的入口文件名
      exposes: {
        "./Button": "./src/Button", // 暴露的模块：key是引用名，value是文件路径
      },
      shared: {
        react: { singleton: true, requiredVersion: "^18.0.0" },
        "react-dom": { singleton: true, requiredVersion: "^18.0.0" },
      },
    }),
    new HtmlWebpackPlugin({ template: "./public/index.html" }),
  ],
};
```

### 步骤 3.4：启动服务

```bash
npx webpack serve
```

此时，访问 `http://localhost:3002/remoteEntry.js` 应该能看到生成的代码。

---

## 4. 实战：构建 Host 应用

### 步骤 4.1：安装依赖

回到根目录，进入 `host-app`：

```bash
cd ../host-app
npm init -y
npm install react react-dom
npm install -D webpack webpack-cli webpack-dev-server html-webpack-plugin babel-loader @babel/core @babel/preset-react
```

### 步骤 4.2：配置 Webpack

创建 `webpack.config.js`，配置 `remotes` 字段：

```javascript
const path = require("path");
const HtmlWebpackPlugin = require("html-webpack-plugin");
const { ModuleFederationPlugin } = require("webpack").container;

module.exports = {
  mode: "development",
  devServer: {
    port: 3001,
  },
  output: {
    publicPath: "http://localhost:3001/",
  },
  module: {
    rules: [
      {
        test: /\.jsx?$/,
        use: "babel-loader",
        exclude: /node_modules/,
      },
    ],
  },
  plugins: [
    new ModuleFederationPlugin({
      name: "hostApp",
      remotes: {
        // key是引用时的别名，value是 '远程应用名@远程入口文件URL'
        remoteApp: "remoteApp@http://localhost:3002/remoteEntry.js",
      },
      shared: {
        react: { singleton: true, requiredVersion: "^18.0.0" },
        "react-dom": { singleton: true, requiredVersion: "^18.0.0" },
      },
    }),
    new HtmlWebpackPlugin({ template: "./public/index.html" }),
  ],
};
```

### 步骤 4.3：消费远程组件

创建 `src/App.jsx`。注意，由于是异步加载，我们需要使用 `React.lazy` 或动态 `import`。

```jsx
import React, { Suspense, lazy } from "react";

// 像导入本地组件一样导入远程组件
// 格式：import('远程应用名/暴露的模块名')
const RemoteButton = lazy(() => import("remoteApp/Button"));

const App = () => {
  return (
    <div>
      <h1>Host 应用</h1>
      <p>下面加载的是远程组件：</p>
      <Suspense fallback={<div>加载中...</div>}>
        <RemoteButton />
      </Suspense>
    </div>
  );
};

export default App;
```

### 步骤 4.4：启动并验证

```bash
npx webpack serve
```

打开浏览器访问 `http://localhost:3001`，你应该能看到 Host 应用成功渲染出了 Remote 应用中的蓝色按钮。

---

## 5. 进阶：共享依赖 (Shared)

如果不配置 `shared`，Host 和 Remote 会分别加载一份 React，这会导致 Hook 报错（如 `Invalid hook call`）以及体积浪费。

在上面的配置中，我们已经添加了 `shared` 配置：

```javascript
shared: {
  react: {
    singleton: true,    // 确保全局只使用一份 React 实例
    requiredVersion: '^18.0.0', // 版本要求
    eager: false,       // 是否立即加载（通常设为 false 以利用异步加载）
  },
  'react-dom': {
    singleton: true,
    requiredVersion: '^18.0.0',
  },
}
```

**机制说明：**

1. **版本协商**：Host 和 Remote 启动时会检查 `shared` 依赖的版本。
2. **复用**：如果 Host 已经加载了 React 18.2.0，而 Remote 需要 React 18.x，Remote 会直接复用 Host 的实例，而不再次下载。
3. **降级/回退**：如果版本不兼容，Webpack 会根据配置决定是加载新版本还是回退到旧版本。

---

## 6. 总结

**模块联邦的优势：**

- **独立部署**：子应用可以独立上线，主应用无需重新构建。
- **性能优化**：通过 `shared` 避免重复加载大型库（如 lodash, antd）。
- **技术栈无关**：理论上 Vue 应用可以加载 React 组件（只要构建工具支持）。
- **增量升级**：老项目可以逐步拆分，无需一次性重构。

**常见问题排查：**

- **CORS 错误**：确保 Remote 的 `devServer` 或 Nginx 配置了跨域允许。
- **Singleton 冲突**：如果控制台警告 React 多实例，检查 `shared` 配置是否在所有项目中都正确添加。
- **路径错误**：`remoteEntry.js` 的地址必须是完整的 URL（包含 `http://...`）。
