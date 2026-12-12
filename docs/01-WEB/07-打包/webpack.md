# Webpack

## 1. Webpack 打包原理全解析

Webpack 的本质是一个 **静态模块打包工具**。它的核心工作流程可以概括为：**从入口出发，递归解析依赖，通过 Loader 转换模块，通过 Plugin 扩展流程，最终输出 Bundle。**

### 1.1 核心构建流程 (Lifecycle)

Webpack 的构建过程是基于事件流（Event Stream）的，底层依赖 `Tapable` 库。整个生命周期主要分为三个阶段：

1.  **初始化阶段 (Initialization)**
    - **合并配置**：读取 `webpack.config.js` 与 CLI 参数，合并为最终配置。
    - **初始化 Compiler**：创建 `Compiler` 实例。`Compiler` 保存了 Webpack 的全部配置信息，并在整个生命周期中唯一存在。
    - **注册插件**：遍历配置中的 `plugins`，调用每个插件实例的 `apply(compiler)` 方法，挂载生命周期钩子。

2.  **编译阶段 (Compilation)**
    - **触发 `compile` 钩子**：准备开始编译。
    - **创建 Compilation**：创建 `Compilation` 对象。它代表**一次**版本的构建过程，包含了当前的模块、依赖、生成文件和变更信息。
    - **从入口开始构建 (Make)**：
      - 从 `entry` 出发，调用 `NormalModuleFactory` 创建模块。
      - **Loader 执行**：根据 `module.rules` 匹配 Loader，对文件内容进行转换（如 ES6 -> ES5, Sass -> CSS）。Loader 执行顺序是 **从右到左，从下到上**。
      - **AST 解析与依赖收集**：使用 `acorn` 等库将代码转换为 AST（抽象语法树），分析 `import`、`require` 等语句，找到依赖模块。
      - **递归**：对依赖模块重复上述步骤，直到所有依赖都被处理。

3.  **封装与输出阶段 (Seal & Emit)**
    - **触发 `seal`**：编译完成，开始封装。
    - **代码块生成 (Chunk)**：将相互依赖的模块组合成 Chunk。
    - **代码优化**：执行 Tree Shaking、SplitChunks 等优化逻辑。
    - **资源生成 (Assets)**：将 Chunk 转换为最终的文件资源（Asset），并计算 Hash。
    - **触发 `emit`**：这是写入文件前的最后一步，插件常在此阶段修改输出文件（如 `HtmlWebpackPlugin` 注入 script 标签）。
    - **写入文件系统**：将资源写入 `output.path` 指定的目录。

---

## 2. 核心机制：模块与依赖

### 2.1 模块机制 (Module Mechanism)

Webpack 支持多种模块化规范（CommonJS, AMD, ES Module）。在打包后，Webpack 会生成一个运行时（Runtime），用来模拟模块加载环境。

一个简化的 Webpack 输出产物结构如下：

```javascript
// bundle.js (简化版)
(function (modules) {
  // 缓存已加载的模块
  var installedModules = {};

  // __webpack_require__ 函数
  function __webpack_require__(moduleId) {
    if (installedModules[moduleId]) {
      return installedModules[moduleId].exports;
    }
    var module = (installedModules[moduleId] = {
      i: moduleId,
      l: false,
      exports: {},
    });
    // 执行模块代码
    modules[moduleId].call(
      module.exports,
      module,
      module.exports,
      __webpack_require__,
    );
    module.l = true;
    return module.exports;
  }

  // 入口模块执行
  return __webpack_require__(0);
})([
  /* 0 */ function (module, exports, __webpack_require__) {
    // 入口文件代码
    var dep = __webpack_require__(1);
    console.log(dep);
  },
  /* 1 */ function (module, exports) {
    // 依赖模块代码
    module.exports = "Hello World";
  },
]);
```

### 2.2 依赖图 (Dependency Graph)

Webpack 会构建一张有向无环图（DAG）。

- **节点**：文件（Module）。
- **边**：文件之间的引用关系（import/require）。

---

## 3. 核心功能：SplitChunks 分包策略

随着应用变大，单个 Bundle 会非常庞大，导致加载慢且缓存失效频繁。`optimization.splitChunks` 是 Webpack 4+ 引入的强力分包工具（替代了旧的 `CommonsChunkPlugin`）。

### 3.1 默认策略

Webpack 默认会进行以下拆分：

1.  **node_modules 中的代码**：被拆分为 `vendors` 块。
2.  **被重复引用的代码**：如果一个模块被至少 2 个 chunk 引用，且大小超过 20kb，会被拆分为 `common` 块。

### 3.2 核心配置详解

```javascript
module.exports = {
  optimization: {
    splitChunks: {
      chunks: "all", // 可选值: 'async'(异步加载的块), 'initial'(初始加载的块), 'all'(所有)
      minSize: 20000, // 拆分出的新块的最小大小（字节）
      minChunks: 1, // 拆分出的块被引用的最少次数
      maxAsyncRequests: 30, // 按需加载时最大并行请求数
      maxInitialRequests: 30, // 入口点最大并行请求数
      automaticNameDelimiter: "~", // 文件名连接符
      cacheGroups: {
        // 缓存组：定义具体的拆分规则
        vendors: {
          test: /[\\/]node_modules[\\/]/, // 匹配 node_modules
          priority: -10, // 优先级，越高越先匹配
          name: "vendors", // 生成的文件名
        },
        default: {
          minChunks: 2, // 至少被引用 2 次
          priority: -20,
          reuseExistingChunk: true, // 如果当前 chunk 包含来自另一个 chunk 的模块，可将其重用
        },
      },
    },
  },
};
```

### 3.3 实践建议

- **提取第三方库**：将 `react`, `lodash` 等库单独打包，利用浏览器长缓存。
- **提取公共组件**：项目中复用的 UI 组件提取为 `common`。
- **路由懒加载**：配合 `import()` 动态导入，每个路由生成一个独立的 chunk。

---

## 4. 核心功能：HMR 热更新原理

HMR (Hot Module Replacement) 允许在不刷新页面的情况下替换、添加或删除模块，极大提升了开发体验。

### 4.1 HMR 工作流程

HMR 的实现依赖于 `webpack-dev-server` (WDS) 和 `HotModuleReplacementPlugin`。

1.  **建立连接**：
    - WDS 启动后，会在浏览器端注入一个客户端脚本。
    - 客户端与 WDS 之间通过 **WebSocket** 建立长连接。

2.  **文件监听与编译**：
    - 开发者修改代码，Webpack 监听到文件变化。
    - Webpack 进行**增量编译**，生成两个关键文件：
      - **Manifest (JSON)**：记录了新的编译 Hash 和变更的 Chunk 列表。
      - **Updated Chunk (JS)**：变更模块的新代码（补丁包）。

3.  **通知与下载**：
    - WDS 通过 WebSocket 向浏览器发送消息：`{ action: 'hash', data: 'new_hash' }`。
    - 浏览器端 Runtime 收到消息，发起 HTTP 请求获取 Manifest。
    - 对比 Hash，发现更新，接着下载 Updated Chunk。

4.  **模块替换**：
    - Runtime 执行 Updated Chunk 中的代码。
    - 调用 `module.hot.accept()` 回调，替换旧模块。
    - 如果模块没有定义 `accept`，更新会向父级冒泡，直到入口文件（导致页面刷新）。

### 4.2 简易代码演示

```javascript
// index.js
import "./index.css";

if (module.hot) {
  // 监听 ./index.css 模块的更新
  module.hot.accept("./index.css", function () {
    console.log("CSS 更新了，无需刷新页面");
  });
}
```

---

## 5. 工程化实战：编写 Webpack Loader

Loader 本质上是一个 **导出为函数的 Node.js 模块**。它接收源文件内容作为参数，并返回转换后的 JavaScript 代码。

### 5.1 Loader 的分类

- **同步 Loader**：直接返回结果。
- **异步 Loader**：使用 `this.async()` 返回 callback。
- **Pitching Loader**：在正常执行（Normal）之前执行，顺序是从左到右。

### 5.2 编写一个 Markdown Loader

目标：将 `.md` 文件转换为 HTML 字符串并导出。

**安装依赖**：

```bash
npm install marked --save-dev
```

**编写 `markdown-loader.js`**：

```javascript
const marked = require("marked");

module.exports = function (source) {
  // this 是 loader 上下文
  // source 是源文件内容（字符串）

  // 1. 转换 Markdown 为 HTML
  const html = marked.parse(source);

  // 2. 返回符合 ES Module 规范的代码
  // 注意：需要对字符串进行转义处理，这里简单使用 JSON.stringify
  return `export default ${JSON.stringify(html)}`;
};
```

**配置 `webpack.config.js`**：

```javascript
module.exports = {
  module: {
    rules: [
      {
        test: /\.md$/,
        use: [
          "html-loader", // 可选：如果需要进一步处理 HTML
          "./loaders/markdown-loader.js",
        ],
      },
    ],
  },
};
```

---

## 6. 工程化实战：编写 Webpack Plugin

Plugin 是 Webpack 的扩展引擎。它基于 **发布订阅模式**（Tapable），通过监听 Webpack 生命周期中的钩子（Hooks）来介入构建过程。

### 6.1 Plugin 结构

一个 Plugin 必须是一个包含 `apply` 方法的类（或函数）。

```javascript
class MyPlugin {
  apply(compiler) {
    // compiler 对象提供了对 webpack 编译环境的访问
    console.log("MyPlugin 初始化");
  }
}
module.exports = MyPlugin;
```

### 6.2 编写一个“生成文件清单”插件

目标：在打包完成后，生成一个包含所有输出文件名的 `manifest.json`。

```javascript
const { RawSource } = require("webpack-sources");

class AssetsManifestPlugin {
  apply(compiler) {
    // 监听 emit 钩子（在资源写入磁盘前触发）
    compiler.hooks.emit.tapAsync(
      "AssetsManifestPlugin",
      (compilation, callback) => {
        // 1. 获取所有资源文件名
        const assets = Object.keys(compilation.assets);

        // 2. 构造 JSON 内容
        const manifestContent = JSON.stringify(
          {
            buildAt: new Date().toISOString(),
            assets: assets,
          },
          null,
          2,
        );

        // 3. 将 manifest.json 添加到 compilation.assets 中
        compilation.assets["manifest.json"] = new RawSource(manifestContent);

        // 4. 必须调用 callback 通知 Webpack 继续
        callback();
      },
    );
  }
}

module.exports = AssetsManifestPlugin;
```

**使用**：

```javascript
const AssetsManifestPlugin = require("./plugins/AssetsManifestPlugin");

module.exports = {
  plugins: [new AssetsManifestPlugin()],
};
```

---

## 7. 工程化实战：Babel 原理与插件开发

Babel 是 JavaScript 编译器，用于将 ES6+ 代码转换为 ES5。其核心是 **AST（抽象语法树）转换**。

### 7.1 Babel 编译流程

1.  **Parse (解析)**：将代码字符串解析为 AST（通常是 ESTree 规范）。
2.  **Transform (转换)**：遍历 AST，根据插件规则修改节点。
3.  **Generate (生成)**：将修改后的 AST 重新生成代码字符串。

### 7.2 编写一个 Babel 插件

目标：将代码中所有的 `console.log` 替换为 `window.debugLog`。

**编写 `babel-plugin-transform-log.js`**：

```javascript
module.exports = function (babel) {
  const { types: t } = babel;

  return {
    name: "transform-log",
    visitor: {
      // 访问 CallExpression 节点（函数调用）
      CallExpression(path) {
        // 判断是否是 console.log
        // callee 是调用的函数，object 是 console，property 是 log
        if (
          t.isMemberExpression(path.node.callee) &&
          t.isIdentifier(path.node.callee.object, { name: "console" }) &&
          t.isIdentifier(path.node.callee.property, { name: "log" })
        ) {
          // 替换为 window.debugLog
          path.node.callee = t.memberExpression(
            t.identifier("window"),
            t.identifier("debugLog"),
          );
        }
      },
    },
  };
};
```

**配置 `.babelrc` 或 `babel.config.js`**：

```json
{
  "plugins": ["./babel-plugin-transform-log"]
}
```

**转换效果**：

```javascript
// 输入
console.log("Hello");

// 输出
window.debugLog("Hello");
```

---

## 总结

Webpack 的强大之处在于其**插件化架构**。

- **Loader** 解决了“模块是什么”的问题（文件转换）。
- **Plugin** 解决了“构建流程如何控制”的问题（生命周期介入）。
- **Babel** 解决了“代码如何兼容”的问题（AST 转换）。

掌握这些原理，不仅能让你更好地配置 Webpack，更能让你在遇到复杂工程问题时，具备从底层解决问题的能力。

---

内容由 AI 生成
