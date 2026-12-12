# 微前端

微前端把一个站点拆成多个可独立构建、独立发布的前端应用，再在浏览器里拼回同一页面。它解决的是多团队被同一条发布流水线卡住的问题。下面按生产落地的顺序写：先判断要不要拆，再选组合方式，然后用模块联邦或 qiankun 接到可上线的形态。

## 什么时候拆

满足下面几条再上微前端：

- 两个以上团队各自拥有一块业务，并且需要按自己的节奏发版。
- 业务边界清楚，页面之间的耦合主要落在导航、登录态和少量共享数据上。
- 团队能接受多套构建、运行时加载、跨应用排障和版本约定。

一个小组维护全部页面时，路由加动态 `import()` 就够。公共组件走 monorepo 内部包或 npm 包，那是构建时组合，发版仍跟着主应用走。

```mermaid
flowchart TD
  start["有没有多个团队需要独立发版？"]
  start -->|没有| spa["单应用：路由拆包或内部组件包"]
  start -->|有| grain{"要组合的是页面模块，还是整站应用？"}
  grain -->|模块、路由页、组件| mf["统一技术栈：Module Federation"]
  grain -->|整站，且框架或大版本不同| qk["异构存量：qiankun"]
  grain -->|需要硬隔离的第三方页| iframe["iframe"]
```

| 情况                                    | 做法                  |
| --------------------------------------- | --------------------- |
| 统一 React / Vue，按业务域独立发版      | Module Federation 2.0 |
| 老系统渐进接入，React、Vue、jQuery 同页 | qiankun               |
| 完全不可信的第三方页面                  | iframe                |
| 只复用组件，发版可以一起走              | 内部包                |
| 还没有独立部署诉求                      | 保持单体              |

模块联邦把远端模块当作 `import` 进来，适合共享一份 React。qiankun 按 HTML 入口挂载整个子应用，带 JS 沙箱，允许不同框架并存。iframe 隔离最强，路由、弹层和登录态都要额外打通。

## 先定边界

基座只负责壳：布局、导航、登录、权限、埋点和错误上报。业务页归各自应用。跨应用只传稳定契约：用户标识、权限、当前路由前缀、主题。

```text
portal/                 基座
  src/layout            顶栏、侧栏、登录态
  src/routes            顶层路由，按前缀交给业务应用
shop/                   商品，独立仓库、独立流水线
order/                  订单
account/                账号
```

约定几件事，后面的配置都围着它们转：

- 每个应用有固定名字，例如 `shop`、`order`。
- 生产地址走 HTTPS 和独立路径或独立域名，例如 `https://cdn.example.com/shop/`。
- 顶层路径按前缀切开：`/shop/*` 归商品，`/order/*` 归订单。
- 登录 Cookie 由基座写入；业务请求继续带同一套凭证。
- 设计系统、日期库、请求封装如果要共用，版本范围写成团队契约，CI 检查漂移。

## 用模块联邦上线

模块联邦让已经部署的应用在运行时加载另一个应用暴露的模块。构建期只约定名字和共享依赖，远端重新部署后基座不用重新构建。的模块联邦一节。生产环境用 `@module-federation/enhanced`，入口清单用 `mf-manifest.json`。

### 商品应用暴露页面

```bash
cd shop
npm install --save-dev @module-federation/enhanced
```

```js
// shop/webpack.config.js
import { ModuleFederationPlugin } from "@module-federation/enhanced/webpack";

export default {
  output: {
    publicPath: "auto",
    uniqueName: "shop",
  },
  plugins: [
    new ModuleFederationPlugin({
      name: "shop",
      filename: "remoteEntry.js",
      exposes: {
        "./App": "./src/App.tsx",
        "./Cart": "./src/Cart.tsx",
      },
      shared: {
        react: { singleton: true, requiredVersion: "^19.0.0" },
        "react-dom": { singleton: true, requiredVersion: "^19.0.0" },
        "react-dom/": { singleton: true, requiredVersion: "^19.0.0" },
      },
    }),
  ],
};
```

`publicPath: "auto"` 让异步 chunk 按清单所在目录解析。`react-dom/` 带尾斜杠，才会拦截 `react-dom/client` 这类子路径导入。`exposes` 只放出稳定入口，页面内部实现可以继续改。

共享依赖默认异步加载，入口改成动态导入，避免「共享模块还没就绪就同步执行」：

```js
// shop/src/index.ts
import("./bootstrap");
```

```tsx
// shop/src/bootstrap.tsx
import { createRoot } from "react-dom/client";
import App from "./App";

createRoot(document.getElementById("root")!).render(<App />);
```

商品应用单独打开时走 `bootstrap`。被基座加载时，基座导入的是 `./App` 或 `./Cart`，不会再挂一次根节点。

`App` 自己管 `/shop` 下面的子路由。路由器用 `basename` 或相对路径，避免和基座抢同一段 URL。

```tsx
// shop/src/App.tsx
import { BrowserRouter, Route, Routes } from "react-router";
import Cart from "./Cart";
import List from "./List";

export default function App() {
  return (
    <BrowserRouter basename="/shop">
      <Routes>
        <Route index element={<List />} />
        <Route path="cart" element={<Cart />} />
      </Routes>
    </BrowserRouter>
  );
}
```

### 基座加载远程模块

```js
// portal/webpack.config.js
import { ModuleFederationPlugin } from "@module-federation/enhanced/webpack";

const shopManifest =
  process.env.SHOP_MANIFEST ?? "http://localhost:3001/mf-manifest.json";

export default {
  output: {
    publicPath: "auto",
    uniqueName: "portal",
  },
  plugins: [
    new ModuleFederationPlugin({
      name: "portal",
      remotes: {
        shop: `shop@${shopManifest}`,
      },
      shared: {
        react: { singleton: true, requiredVersion: "^19.0.0" },
        "react-dom": { singleton: true, requiredVersion: "^19.0.0" },
        "react-dom/": { singleton: true, requiredVersion: "^19.0.0" },
      },
    }),
  ],
};
```

`remotes` 的值是 `远端名@清单地址`，键 `shop` 是业务代码里的导入名。开发指向本地服务，生产指向 CDN 上的 `mf-manifest.json`。

```tsx
// portal/src/index.ts
import("./bootstrap");
```

```tsx
// portal/src/ShopPage.tsx
import { Component, lazy, Suspense, type ReactNode } from "react";

const ShopApp = lazy(() => import("shop/App"));

class RemoteBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return <p>商品页暂时不可用，请稍后重试。</p>;
    }
    return this.props.children;
  }
}

export function ShopPage() {
  return (
    <RemoteBoundary>
      <Suspense fallback={<p>商品页加载中</p>}>
        <ShopApp />
      </Suspense>
    </RemoteBoundary>
  );
}
```

远端超时、清单 404、脚本执行失败都会进错误边界。每个远程区域单独包一层，一块挂了，导航和其它业务还能用。

清单地址如果要跟随后台配置切换，用运行时注册，基座构建产物可以保持不变：

```ts
import {
  loadRemote,
  registerRemotes,
} from "@module-federation/enhanced/runtime";

registerRemotes([
  {
    name: "shop",
    entry: "https://cdn.example.com/shop/mf-manifest.json",
  },
]);

const mod = await loadRemote<{ default: React.ComponentType }>("shop/App");
```

### 共享依赖和类型

`singleton: true` 让同一共享作用域里只保留一份 React。版本对不上时，运行时会给出警告并选用可用版本，页面可能在 Hook 处失败。各应用的 `react`、`react-dom` 版本范围要事先对齐。

`eager: true` 会把共享依赖打进入口，入口体积会明显变大。入口已经改成动态导入后，保持默认的按需加载即可。

`@module-federation/enhanced` 默认生成并拉取类型。基座的 `tsconfig.json` 加上：

```json
{
  "compilerOptions": {
    "paths": {
      "*": ["./@mf-types/*"]
    }
  }
}
```

把 `@mf-types` 当作构建产物，加入 `.gitignore`。Webpack 的 `watchOptions.ignored` 加上 `**/@mf-types/**`，避免类型热更新触发循环编译。

Vite 项目用 `@module-federation/vite`。远端的 `server.origin` 要写成自己的开发地址，否则基座解析不到 chunk。生产构建要单独验收 CSS 和 chunk 路径，开发服务器正常不能代替这一步。

## 用 qiankun 接入整应用

qiankun 按 HTML 入口加载子应用。主应用给出地址和容器节点，框架取回 HTML，执行入口脚本，再调用子应用导出的生命周期。下面按 qiankun 3 写。它要求现代浏览器；样式隔离依赖原生 CSS `@scope`。

### 子应用导出生命周期

Vite 子应用安装 `@qiankunjs/bundler-plugin`，在配置里加上 `qiankun()`。插件会给开发和预览服务带上 CORS，并在生产构建里给入口脚本加上唯一的 `entry` 标记。

```ts
// shop/vite.config.ts
import { qiankun } from "@qiankunjs/bundler-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/shop/",
  plugins: [react(), qiankun()],
  server: { port: 7101, strictPort: true },
});
```

`base` 要和实际部署路径一致，构建出的资源地址才能从浏览器访问到。

```tsx
// shop/src/main.tsx
import { createRoot, type Root } from "react-dom/client";
import App from "./App";

type MountProps = {
  container: HTMLElement;
  userId?: string;
};

let root: Root | undefined;

function render(scope: ParentNode, userId?: string) {
  const node = scope.querySelector("#root");
  if (!node) throw new Error("#root not found");
  root = createRoot(node);
  root.render(<App userId={userId} />);
}

export async function bootstrap() {}

export async function mount({ container, userId }: MountProps) {
  render(container, userId);
}

export async function unmount() {
  root?.unmount();
  root = undefined;
}

if (!window.__POWERED_BY_QIANKUN__) {
  render(document);
}
```

生命周期用模块导出，挂到 `props.container` 里面查找节点。`mount` 里创建框架根和路由，`unmount` 里拆掉根、订阅、定时器和挂到容器外的弹层。独立打开时 `__POWERED_BY_QIANKUN__` 为空，入口自己渲染。

Webpack 子应用使用 `QiankunWebpackPlugin`，并在入口最前面把运行时公共路径接到子应用自己的地址：

```ts
declare let __webpack_public_path__: string;

if (
  window.__POWERED_BY_QIANKUN__ &&
  window.__INJECTED_PUBLIC_PATH_BY_QIANKUN__
) {
  __webpack_public_path__ = window.__INJECTED_PUBLIC_PATH_BY_QIANKUN__;
}
```

这段要先于业务代码执行，懒加载的 chunk 才会从子应用的源去取。

### 基座挂载和卸载

```tsx
// portal/src/ShopHost.tsx
import { loadMicroApp, type MicroApp } from "qiankun";
import { useEffect, useRef } from "react";

export function ShopHost({ userId }: { userId: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;

    const microApp: MicroApp = loadMicroApp(
      {
        name: "shop",
        entry:
          location.hostname === "localhost"
            ? "http://localhost:7101/"
            : "https://cdn.example.com/shop/",
        container,
        props: { userId },
      },
      { sandbox: { styleIsolation: true } },
    );

    return () => {
      void microApp.unmount();
    };
  }, [userId]);

  return <div ref={ref} />;
}
```

`loadMicroApp` 适合由页面自己决定挂载时机。路由完全决定激活时，再用 `registerMicroApps` 和 `start`。离开页面时等待 `unmount` 完成，再移除容器。

`sandbox.styleIsolation` 默认关闭。打开后，子应用样式被限制在 `[data-name="应用名"]` 内，宿主样式仍可能流入子应用。弹层如果挂到 `document.body`，会落到作用域外面，弹层根节点放进 `props.container`。外部样式表需要 CORS，否则隔离开启后这份样式会被丢掉。

需要跨子应用改 props 时，让子应用额外导出 `update`，再调用句柄上的 `update`。同一 `name` 和 `entry` 卸载后可能复用实例，顶层模块代码不会再执行一遍，依赖挂载位置的初始化放在 `mount` 里。

## 路由、通信和样式

基座拥有浏览器地址栏。业务应用只处理自己前缀下的路径，刷新时由站点把未知路径回退到基座的 `index.html`。

| 事项       | 做法                                                                   |
| ---------- | ---------------------------------------------------------------------- |
| 登录态     | 基座写入 Cookie 或短期 token，子应用请求沿用                           |
| 一次性数据 | 模块联邦用组件 props；qiankun 用 `mount` 的 `props`                    |
| 后续变更   | 回调函数，或子应用的 `update`                                          |
| 广播       | `CustomEvent`，事件名带应用前缀，卸载时移除监听                        |
| 样式       | CSS Modules、带应用前缀的类名，避免改 `body`、`:root` 和全局标签选择器 |

跨应用共享一份可变的全局 store，会把发布重新绑在一起。需要同步的数据保持少，并且由基座定义字段。

模块联邦没有 JS 沙箱，多个应用共用同一个 `window`。子应用改全局变量、往 `document` 挂监听、注册 Service Worker，都会影响整页。这类副作用要在卸载路径上收回；模块联邦按路由切换时，由导出组件自己的 `useEffect` 清理函数负责。

## 发布

每个应用单独构建、单独上传。目录按应用和版本分开，旧版本保留，回滚时把入口指回上一份。

```text
https://cdn.example.com/portal/index.html
https://cdn.example.com/shop/mf-manifest.json
https://cdn.example.com/shop/index.html
https://cdn.example.com/order/
```

浏览器从基座页面去拉另一源的清单、HTML 和脚本，因此这些响应都要带 CORS：

```nginx
# 商品应用的静态资源
location /shop/ {
  add_header Access-Control-Allow-Origin "https://portal.example.com";
  add_header Access-Control-Allow-Methods "GET, OPTIONS";
}

# 入口文件保持可更新
location = /shop/mf-manifest.json {
  add_header Access-Control-Allow-Origin "https://portal.example.com";
  add_header Cache-Control "no-cache";
}

location = /shop/index.html {
  add_header Access-Control-Allow-Origin "https://portal.example.com";
  add_header Cache-Control "no-cache";
}

location = /shop/remoteEntry.js {
  add_header Access-Control-Allow-Origin "https://portal.example.com";
  add_header Cache-Control "no-cache";
}
```

带内容哈希的 JS、CSS 可以长期缓存。`mf-manifest.json`、`remoteEntry.js` 和 `index.html` 使用短缓存或 `no-cache`，否则子应用已经发布，基座仍会拿到旧入口。需要带 Cookie 时，`Access-Control-Allow-Origin` 写成具体源，并加上 `Access-Control-Allow-Credentials: true`。

灰度可以只替换某一个应用的入口地址：先让内部账号或少量流量读新清单，确认错误率和核心流程后再改全量地址。基座和其它子应用保持当前版本。

监控按应用名和版本号打标。远程加载失败、子应用渲染失败、接口失败分开统计，才能判断是哪一次独立发布引入的问题。

## 上线检查

1. 用生产构建验收，开发服务器通过不算完成。
2. 从基座页面打开每个远程入口，确认清单、HTML、JS、CSS 的地址、状态码和 CORS。
3. 断开某一个子应用的 CDN，对应区域显示降级内容，其余页面继续可用。
4. 在子应用内部跳转后刷新，确认仍回到该业务页。
5. 反复进入和离开同一子应用，确认没有重复根节点、重复监听和残留弹层。
6. 核对共享依赖实际生效的版本，以及首屏 JS 体积。
7. 发布一个子应用后，不重新构建基座，确认页面加载到新版本。
8. 回滚该子应用的入口，确认页面回到上一版本。

试点选有真实流量、边界清楚的业务页。登录、下单、支付留在已经稳定的链路里，等独立发布和降级都跑通后再迁。
