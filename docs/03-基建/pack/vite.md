# Vite

Vite 面向现代 Web 项目：开发时用浏览器原生 ES Module 按需提供源码，生产时用 Rolldown 打成带哈希的静态资源。名字来自法语「快」，读作 `/viːt/`。一条命令管两件事：`vite` 起开发服务器，`vite build` 出 `dist/`。

Vite 8 起开发转换、依赖预构建和生产打包走同一套 Rust 工具链：Rolldown 负责打包，Oxc 负责解析、转换和压缩。Node.js 需要 20.19+ 或 22.12+。

## Vite 能做什么，和 Webpack 差在哪

Webpack 把整张依赖图先打进内存再交给浏览器。Vite 把这件事拆开：几乎不变的第三方库预构建一次；自己写的源码等浏览器请求到了再转换。应用再大，开发服务也能很快起来；改一个文件，热更新只碰这一条模块链。

| 能力 | 典型用法 |
| --- | --- |
| 开发服务器 | `vite` 监听 `5173`，按请求转换 TS、JSX、CSS、静态资源 |
| 热更新 | WebSocket 推更新。Vue SFC、React Fast Refresh 由官方插件接好 |
| 依赖预构建 | 把 CommonJS / UMD 库转成 ESM，把 `lodash-es` 这类碎模块合成单个文件 |
| 生产构建 | `vite build` 输出 `dist/`，文件名带内容哈希，适合静态托管 |
| 本地预览 | `vite preview` 起 `4173`，用来验收构建产物 |
| 插件 | 接口沿用 Rollup / Rolldown 约定，再加开发服务器、HTML、HMR 这些钩子 |
| 框架接入 | Vue、React、Svelte、Solid 等由对应插件接到同一套开发与构建流程 |
| 库模式 | `build.lib` 打组件库或 SDK，把 `vue`、`react` 标成外部依赖 |
| 多页应用 | 根目录多个 `.html` 各自当入口 |

和 Webpack 对照时，先记住处理模型不同：

| | Vite | Webpack |
| --- | --- | --- |
| 开发启动 | 源码按需转换，启动时间和模块数量关系较弱 | 从入口递归打包整图，项目越大启动越慢 |
| 改文件 | 只重转变更模块，HMR 更新这一条链 | 增量编译仍要维护打包图 |
| 第三方库 | 开发时预构建到 `node_modules/.vite` | 和应用代码一起进 bundle |
| 生产打包 | Rolldown，插件 API 兼容 Rollup | 自研 Compiler / Compilation，Loader + Plugin |
| 配置量 | 默认约定覆盖 TS、CSS、静态资源、代理 | 入口、Loader、HTML 插件通常要自己配 |
| 入口 | `index.html` 是源码，也是入口 | `entry` 指向 JS，HTML 常由 `html-webpack-plugin` 生成 |
| 常见位置 | 新的 Vue / React 应用、框架底层构建层 | 老项目、复杂定制、大量 Webpack 专有插件 |

Webpack 仍然合适的场合：仓库已经深度绑定 Webpack Loader 和专有插件，或者迁移成本高于开发体验收益。新项目如果是「前端 SPA + 静态托管」，用 Vite 即可。库和 SDK 也可以用 Vite 的库模式；对产物格式要求更细时，直接用 Rolldown 或 Rollup。

## 底层逻辑

### 开发态：浏览器自己拉模块

开发时 Vite 是一台增强过的静态文件服务器。浏览器读到 `index.html` 里的 `<script type="module" src="/src/main.ts">`，按 URL 去要这个文件。Vite 把 TypeScript、JSX、`.vue` 转成浏览器能跑的 JS，再改写其中的 `import`，让下一跳仍然是合法 URL。

浏览器原生 ESM 只认路径或相对 URL。`import { createApp } from "vue"` 这种裸导入会报错。Vite 会：

1. 把裸导入识别为 `node_modules` 里的依赖，改写成 `/node_modules/.vite/deps/vue.js?v=xxxx`。
2. 把源码里的相对路径、别名、带查询参数的资源导入，改写成浏览器能请求的地址。
3. 给 CSS 注入 `<style>`，给图片等资源返回最终 URL。

一次页面打开大致是：

```mermaid
flowchart TD
  html["浏览器请求 / 或 index.html"] --> script["解析 script type=module"]
  script --> src["请求 /src/main.ts"]
  src --> transform["Vite 转换 TS / JSX / Vue"]
  transform --> rewrite["改写 import：裸导入、别名、资源"]
  rewrite --> dep["依赖走 /node_modules/.vite/deps"]
  rewrite --> next["子模块继续按 URL 请求"]
  next --> run["模块执行，页面渲染"]
```

源码请求带 `Cache-Control` 协商缓存；预构建依赖的 URL 带版本查询，并加上长时间强缓存。锁文件没变时，刷新页面不会再下载这些依赖。

### 依赖预构建

预构建只发生在开发态，产物在 `node_modules/.vite`。它解决两件事：

1. **格式**：许多 npm 包仍发 CommonJS 或 UMD。开发时整站按 ESM 提供，这些包要先转成 ESM。React 这类动态挂导出的 CJS 包，转换后 `import React, { useState } from "react"` 仍然可用。
2. **请求数**：`lodash-es` 内部有几百个模块。直接按 ESM 加载会打出几百个 HTTP 请求。预构建把这类库收成一个模块，浏览器只拉一次。

Vite 第一次启动时扫描源码里的裸导入，用 Rolldown 做预构建。缓存失效条件包括：锁文件内容、补丁目录时间、相关 `vite.config` 字段、`NODE_ENV`。强制重建用 `vite --force`，或删掉 `node_modules/.vite`。

扫描漏掉的导入要写进 `optimizeDeps`：

```ts
import { defineConfig } from "vite";

export default defineConfig({
  optimizeDeps: {
    include: ["some-cjs-pkg", "big-esm-lib"],
    exclude: ["already-esm-and-tiny"],
  },
});
```

插件转换后才出现的导入、体积大或仍是 CJS 的包，放进 `include`。已经是合法 ESM、体积又小的包，可以放进 `exclude`，让浏览器直接加载。

Monorepo 里 `workspace` 链过来的包，Vite 当作源码处理，默认不做预构建。这个包需要以 ESM 导出；若仍是 CJS，把它加进 `optimizeDeps.include`。改了链接包之后，用 `--force` 重启。

### 生产态：Rolldown 打包

未打包的 ESM 适合开发，上线后嵌套 `import` 会带来大量往返。生产构建从 `index.html` 出发，沿模块图打包、拆 chunk、压缩，输出到 `dist/`。

```mermaid
flowchart TD
  entry["index.html 与其中的脚本、样式"] --> moduleGraph["解析模块图"]
  moduleGraph --> transform["插件与 Oxc 转换"]
  transform --> chunk["按动态 import 和拆包规则生成 chunk"]
  chunk --> hash["文件名写入内容哈希"]
  hash --> html["改写 HTML 里的资源路径"]
  html --> dist["写入 dist/"]
```

Vite 7 及以前，开发转换和预构建用 esbuild，生产打包用 Rollup。两套管道要对齐语法、插件和边界情况。Vite 8 收成 Rolldown + Oxc 一条链。多数现有 `esbuild`、`rollupOptions` 配置会被兼容层转成 Oxc / Rolldown 选项；新配置直接写 `oxc`、`optimizeDeps.rolldownOptions`、`build.rolldownOptions`。

### 一次改文件怎么更新

```mermaid
flowchart TD
  save["保存源码"] --> watch["开发服务器发现文件变化"]
  watch --> moduleGraph["在模块图里定位该模块"]
  moduleGraph --> boundary["沿导入链找 HMR 边界"]
  boundary --> push["WebSocket 通知浏览器"]
  push --> fetch["浏览器再请求这个模块"]
  fetch --> apply["框架或 import.meta.hot 替换模块"]
```

Vue SFC、React Fast Refresh 自己就是 HMR 边界，改组件通常能保住页面状态。某个模块没有边界，更新会往上冒，直到整页刷新。CSS 导入默认自接受，改样式一般不丢状态。

## 最小工程

下面用官方脚手架起一个 React + TypeScript 项目。Vue、Svelte 把模板名换成 `vue-ts`、`svelte-ts` 即可。

```bash
npm create vite@latest my-app -- --template react-ts
cd my-app
npm install
npm run dev
```

`yarn create vite`、`pnpm create vite`、`bun create vite` 同样可用。浏览器打开 `http://localhost:5173`。

脚手架写入的脚本：

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview"
  }
}
```

`vite`、`vite dev`、`vite serve` 都是起开发服务。`vite build` 出生产包。`vite preview` 用本地静态服务打开 `dist/`，用来确认路径、分包和资源都能加载。开发服务能打开页面，只说明源码转换是通的。

已有仓库也可以只装 Vite：

```bash
npm install -D vite
```

根目录放 `index.html`，里面用 `<script type="module" src="/src/main.ts">` 指向入口，然后 `npx vite`。

## 工程目录与入口

一个常见的 Vite 应用：

```text
my-app/
├── index.html              # 入口 HTML，开发时就是页面
├── vite.config.ts          # Vite 配置
├── tsconfig.json           # TypeScript；客户端类型加 vite/client
├── package.json
├── public/                 # 原样拷贝到 dist 根目录
│   └── favicon.ico
├── src/
│   ├── main.tsx            # JS 入口
│   ├── App.tsx
│   ├── assets/             # 会被 import 的图片、字体
│   └── vite-env.d.ts       # 可选：补 import.meta.env 类型
└── dist/                   # 构建产物，不提交
```

`index.html` 放在项目根目录。Vite 把它当源码：解析其中的模块脚本、样式链接和图片路径，构建时改写成带哈希的产物地址。绝对路径以项目根为基准，所以开发时可以写 `/src/main.tsx`。

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>My App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

多页时，根目录多个 HTML 在开发阶段按路径直接访问：`about.html` 对应 `/about.html`，`blog/index.html` 对应 `/blog/`。构建时在配置的 `input` 里列出这些 HTML，开发和构建会共用这份入口。

`public/` 里的文件按原名出现在站点根路径。`public/robots.txt` 用 `/robots.txt` 引用。需要哈希、需要被打包进资源图的文件，放进 `src/` 再 `import`。

## 常用配置

Vite 会读项目根下的 `vite.config.ts`（也支持 `.js`、`.mjs`）。用 `defineConfig` 可以拿到类型提示。

```ts
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
  build: {
    sourcemap: true,
    outDir: "dist",
  },
});
```

`@` 别名让 `import App from "@/App"` 落到 `src/App.tsx`。TypeScript 项目还要在 `tsconfig.json` 的 `compilerOptions.paths` 里写同样的映射，编辑器才能跳转。Vite 8 也可以开 `resolve.tsconfigPaths: true`，让打包解析直接读 `tsconfig` 的 `paths`；这项有一点性能开销，默认关闭。

按命令或模式分支时，配置导出一个函数：

```ts
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const isServe = command === "serve";

  return {
    server: {
      port: Number(env.PORT) || 5173,
    },
    build: {
      sourcemap: !isServe,
    },
  };
});
```

`command` 在开发时是 `serve`，构建时是 `build`。`loadEnv` 会读 `.env*`；第三参传 `""` 表示不按 `VITE_` 前缀过滤，配置文件里才能读到服务端口这类变量。应用代码里仍然只暴露 `VITE_` 开头的变量。

改 `vite.config.ts` 之后要重启开发服务。

### 常用字段

| 字段 | 作用 |
| --- | --- |
| `root` | 项目根，默认当前目录；`index.html` 从这里找 |
| `base` | 部署时的公共前缀，例如 `/admin/`；影响 HTML、JS、CSS 里的资源 URL |
| `publicDir` | 原样拷贝的静态目录，默认 `public` |
| `plugins` | 插件列表，假值会被忽略 |
| `resolve.alias` | 路径别名 |
| `server.port` / `server.host` | 开发端口；`host: true` 允许局域网访问 |
| `server.proxy` | 把指定前缀转到后端，解决开发跨域 |
| `server.warmup` | 启动时预先转换常用文件，减轻首屏瀑布 |
| `build.outDir` | 产物目录，默认 `dist` |
| `build.sourcemap` | 生产 source map |
| `build.target` | 语法降级目标，默认 Baseline 广泛可用的浏览器 |
| `preview.port` | `vite preview` 端口，默认 `4173` |

部署在子路径时设 `base: "/myapp/"`。运行时拼 URL 用 `import.meta.env.BASE_URL`，并且必须写成这一整段，不能改成下标访问。

## TypeScript、CSS、静态资源

### TypeScript

Vite 能直接 `import` `.ts`、`.tsx`。Oxc 只做语法转换，**不做类型检查**。类型检查交给编辑器，以及构建脚本里的 `tsc --noEmit` 或 `vue-tsc`。把类型检查塞进每次按需转换，会把开发速度拖回去。

`tsconfig.json` 里把 `isolatedModules` 设为 `true`。单文件转换拿不到完整类型信息，`const enum`、隐式的仅类型导入会出问题，用 `import type` / `export type` 写类型导入导出。

客户端代码引用 `vite/client`，才能识别资源导入、`import.meta.env`、`import.meta.hot`：

```json
{
  "compilerOptions": {
    "types": ["vite/client"],
    "isolatedModules": true
  }
}
```

JSX 默认由 Oxc 转换。Vue 项目用 `@vitejs/plugin-vue-jsx`。自定义 JSX 工厂用配置里的 `oxc.jsx`。

### CSS

`import "./app.css"` 会把样式注入页面，并带热更新。`.module.css` 当作 CSS Modules，导入结果是类名映射。Sass、Less、Stylus 装上对应预处理器即可，不必再装 Vite 专用插件：

```bash
npm add -D sass-embedded
```

项目里有 `postcss.config.js` 时，导入的 CSS 会走 PostCSS。生产构建默认用 Lightning CSS 压缩 CSS。

### 静态资源

`import logo from "./logo.png"` 得到最终 URL。小于 `build.assetsInlineLimit`（默认 4KB）的资源会打成 base64。强制行为用查询参数：

| 写法 | 结果 |
| --- | --- |
| `import url from "./a.png"` | 资源 URL |
| `import url from "./a.png?url"` | 显式拿 URL |
| `import raw from "./shader.glsl?raw"` | 文件内容字符串 |
| `import Worker from "./worker.ts?worker"` | Worker 构造器 |
| `import inline from "./a.png?inline"` | 强制 base64 |

JSON 可以直接导入，也支持按根字段具名导入，方便 Tree Shaking。

一批同类文件用 `import.meta.glob`。默认懒加载，构建时拆成独立 chunk：

```ts
const pages = import.meta.glob("./pages/*.tsx");

for (const path in pages) {
  pages[path]().then((mod) => {
    console.log(path, mod);
  });
}
```

需要立刻执行时加 `{ eager: true }`。排除文件用 `!` 前缀，例如 `["./pages/*.tsx", "!./pages/debug.tsx"]`。

## 环境变量与模式

应用代码读 `import.meta.env`。内置常量包括 `MODE`、`BASE_URL`、`PROD`、`DEV`、`SSR`。`.env` 文件里，只有 `VITE_` 开头的变量会进客户端包。

```bash
# .env
VITE_API_BASE=https://api.example.com
DB_PASSWORD=secret
```

```ts
console.log(import.meta.env.VITE_API_BASE); // 有值
console.log(import.meta.env.DB_PASSWORD); // undefined
```

`VITE_*` 会在构建时写进前端产物，密钥、数据库密码放在这里会被人从 JS 里读出来。密钥留在后端。

加载顺序：进程里已有的环境变量优先，然后是 `.env.[mode].local`、`.env.[mode]`、`.env.local`、`.env`。`vite` 默认 `development` 模式，`vite build` 默认 `production` 模式。预发环境可以用 `vite build --mode staging`，并准备 `.env.staging`。

`NODE_ENV` 和 `mode` 是两套概念。`vite build --mode development` 时，模式是 `development`，`NODE_ENV` 仍是 `production`，`import.meta.env.PROD` 仍为 `true`。

模式相关的 `.env` 不会在 `vite.config.ts` 求值时自动进 `process.env`，配置里要用 `loadEnv`。改了 `.env` 文件要重启开发服务。

HTML 里可以用 `%VITE_API_BASE%` 这种占位符替换 `import.meta.env` 里的值。

## 开发服务器与代理

默认端口 `5173`。端口被占用时，Vite 会试下一个端口；要固定端口就加 `strictPort: true`。手机或其他电脑要访问时：

```ts
export default defineConfig({
  server: {
    host: true,
  },
});
```

开发接口转到本机后端，浏览器只看到同源的 `/api`：

```ts
export default defineConfig({
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:3000",
        changeOrigin: true,
      },
    },
  },
});
```

`changeOrigin: true` 会把请求头里的 `Host` 改成后端地址。需要去掉 `/api` 前缀时加 `rewrite`。WebSocket 代理把 `ws` 设为 `true`。

前面若再挂一层 Nginx 反代开发服务，要同时转发 WebSocket，否则热更新连不上。此时可配 `server.ws.clientPort`，或让 Nginx 把 Upgrade 头转给 Vite。

`server.allowedHosts` 默认只放行 `localhost` 和 IP。用自定义域名访问开发服务时，把该域名加进列表。把这项设成 `true` 会放大 DNS 重绑定风险，源码可能被外部页面读走。

## 热更新

日常改 Vue / React 组件时，官方插件已经接好 HMR，业务代码不用手写。框架或工具要自己接管模块替换时，用 `import.meta.hot`，并且整段包在条件里，生产构建才能把它摇掉：

```ts
export const count = 1;

if (import.meta.hot) {
  import.meta.hot.accept((mod) => {
    if (mod) {
      console.log("updated", mod.count);
    }
  });
}
```

`import.meta.hot.accept(` 这串字符要按原样出现，Vite 靠静态扫描决定这个模块是不是 HMR 边界。清理定时器、事件监听放在 `import.meta.hot.dispose`。跨更新要记住的数据写在 `import.meta.hot.data` 的属性上。

语法错误时，浏览器里会出现错误遮罩。改回合法语法后，遮罩消失，页面继续热更新。

## 插件

Vite 插件在 Rollup / Rolldown 插件接口上增加了开发服务器、HTML、配置解析等钩子。同一份插件可以同时服务开发和构建。先查官方特性和社区插件，再决定是否自写。

安装后放进 `plugins`：

```ts
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
});
```

常用官方插件：

| 插件 | 用途 |
| --- | --- |
| `@vitejs/plugin-vue` | Vue 单文件组件 |
| `@vitejs/plugin-vue-jsx` | Vue JSX |
| `@vitejs/plugin-react` | React Fast Refresh；v6 用 Oxc 做转换 |
| `@vitejs/plugin-legacy` | 为缺少原生 ESM 的旧浏览器额外打一份 legacy 包 |

一个最小插件长这样。`resolveId` + `load` 组成虚拟模块，`transform` 改源码，`configureServer` 挂开发中间件：

```ts
import type { Plugin } from "vite";

function htmlBanner(): Plugin {
  return {
    name: "html-banner",
    transformIndexHtml(html) {
      return html.replace(
        "</body>",
        "  <!-- built with vite -->\n  </body>",
      );
    },
  };
}

export default htmlBanner;
```

```ts
import { defineConfig } from "vite";
import htmlBanner from "./plugins/html-banner";

export default defineConfig({
  plugins: [htmlBanner()],
});
```

插件可以用 `apply: "serve"` 或 `apply: "build"` 限定只在开发或只在构建时生效。`enforce: "pre"` / `"post"` 控制相对核心插件的顺序。调试转换过程可以用 `vite-plugin-inspect`，开发时打开 `/__inspect/`。

只在开发服务器上加接口时：

```ts
function mockApi(): Plugin {
  return {
    name: "mock-api",
    configureServer(server) {
      server.middlewares.use("/api/ping", (_req, res) => {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({ ok: true }));
      });
    },
  };
}
```

## 生产构建与上线

```bash
npm run build
npm run preview
```

默认浏览器目标对应当前大版本的 Baseline 广泛可用范围（Vite 8 大约是 Chrome 111、Edge 111、Firefox 114、Safari 16.4）。可用 `build.target` 调整，下限是 `es2015`。Vite 默认只做语法降级，运行时 polyfill 要另配。需要兼容更老浏览器时用 `@vitejs/plugin-legacy`。

产物里，带哈希的 `assets/*` 适合长期缓存；`index.html` 用短缓存或 `no-cache`，否则用户会拿着旧 HTML 去请求已经删掉的旧 chunk。动态导入失败时，Vite 会在 `window` 上派发 `vite:preloadError`，应用可以在这里刷新页面拿到新 HTML。

```ts
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  window.location.reload();
});
```

按路由拆包用动态 `import()`。React 里常见写法：

```tsx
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

需要手工控制 chunk 时，用 `build.rolldownOptions.output.codeSplitting`。对象形式的 `manualChunks` 在 Vite 8 已去掉。

静态托管时，SPA 要把未知路径回退到 `index.html`，否则刷新 `/settings` 会 404。Nginx 示例：

```nginx
server {
  listen 80;
  server_name app.example.com;
  root /var/www/my-app/dist;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }

  location /assets/ {
    expires 1y;
    add_header Cache-Control "public, immutable";
  }

  location /api/ {
    proxy_pass http://127.0.0.1:3000/;
  }
}
```

`root` 指向 `dist/`。`/assets/` 用长缓存；`index.html` 保持可更新。接口不要被 `try_files` 收成 HTML。

### 多页构建

```ts
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  input: {
    main: resolve(import.meta.dirname, "index.html"),
    admin: resolve(import.meta.dirname, "admin/index.html"),
  },
});
```

### 库模式

打组件库时，开发阶段仍用 `index.html` 当演示页；发布时打开 `build.lib`，并把框架本身标成外部依赖：

```ts
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    lib: {
      entry: resolve(import.meta.dirname, "src/index.ts"),
      name: "MyLib",
      fileName: "my-lib",
    },
    rolldownOptions: {
      external: ["vue"],
      output: {
        globals: {
          vue: "Vue",
        },
      },
    },
  },
});
```

单入口默认产出 `es` 和 `umd`。`vue`、`react` 打进库文件后，业务应用会装上两份框架，运行时容易出错。

## 和 Webpack 项目怎么迁

迁移时按这条顺序核对：

1. 入口从 `entry` + `html-webpack-plugin` 改成根目录 `index.html` 里的模块脚本。
2. `babel-loader` / `ts-loader` 换成 Vite 内置的 Oxc 转换；Vue 加 `@vitejs/plugin-vue`，React 加 `@vitejs/plugin-react`。
3. `file-loader`、`url-loader` 换成静态资源 `import` 或 `public/`。
4. `DefinePlugin`、`process.env.XXX` 改成 `import.meta.env`；给客户端的变量加 `VITE_` 前缀。
5. `devServer.proxy` 改到 `server.proxy`。
6. `resolve.alias` 保留，同时改 `tsconfig` 的 `paths`。
7. Webpack 专有 Loader、只挂 Compiler 钩子的插件，要换成 Vite / Rolldown 插件，或留在原构建里。

`require()`、`module.exports`、`require.context` 在应用源码里改成 ESM 和 `import.meta.glob`。依赖包里的 CJS 由预构建处理，一般不用改依赖源码。

## 常见故障

| 现象 | 处理 |
| --- | --- |
| `npm run dev` 报 Node 版本不够 | 升到 20.19+ 或 22.12+ |
| 端口不是 5173 | 默认端口被占用，Vite 顺延了。要固定就设 `strictPort: true` |
| 页面空白，控制台报模块 MIME 或 404 | 脚本没用 `type="module"`，或 `src` 路径和文件对不上 |
| `Failed to resolve import "xxx"` | 包没装、别名没配，或大小写和磁盘不一致 |
| 改了 `vite.config.ts` 或 `.env` 没生效 | 这两类改动要重启开发服务 |
| 依赖改了本地 `node_modules` 却还是旧代码 | 依赖被强缓存。DevTools 关掉缓存，或 `vite --force` |
| 热更新整页刷新 | 该模块没有 HMR 边界。Vue / React 插件是否装上；不要在入口文件里做无法恢复的副作用 |
| 接口跨域 | 开发用 `server.proxy`；生产由 Nginx 或网关反代。浏览器里的 `VITE_` 地址应写成同源路径 `/api` |
| 生产刷新子路由 404 | 托管没把未知路径回退到 `index.html` |
| 静态资源 404，页面却出来了 | `base` 和实际部署路径不一致；或 `root` 指到了源码目录 |
| `import.meta.env.XXX` 是 `undefined` | 变量没有 `VITE_` 前缀，或改完 `.env` 没重启 |
| 类型报错但页面能跑 | Vite 不做类型检查。看 `tsc` 或编辑器；给 `vite/client` 补类型 |
| 构建后动态导入失败 | 新发布删了旧 chunk，用户还开着旧页面。HTML 用短缓存，并处理 `vite:preloadError` |
| 局域网打不开开发服务 | 设 `server.host: true`，并确认防火墙放行端口 |
| 自定义域名访问被拒绝 | 把该域名写入 `server.allowedHosts` |

上线前用 `vite preview` 打开构建产物，点一遍主要路由，再看 Network：首屏 JS 体积、路由 chunk 是否按需出现、`index.html` 的缓存头是否合理。
