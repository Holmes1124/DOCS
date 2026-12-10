# 拆包

# ｜不拆包会碰到什么问题

拆包是把 JS 拆成多份，放进同一个 Hermes：基础包先执行，业务包后执行，按模块 id 调用已经存在的 `react`。不拆包时，业务要么挤在一个应用里，要么分成多个各自完整的 RN 应用。

## 1. 一个或者极少个 RN 应用

整个业务留在一个应用里，`react-native bundle` 打出一份 JS。Hermes 启动时把这份文件执行完，首页才会出来。订单、设置、活动这些当前用不到的代码也在这份文件里。

1. 首屏变慢。首页要等整份 bundle 执行完才出现。用不到的页面越多，首屏越靠后。Hermes 发布包是字节码，解析比以前的 JSC 轻；包已经很大、首屏又只用其中一小块时，多出来的时间主要花在执行那些还没打开的页面上。
2. 内存变高。整份字节码在启动时载入，执行过的模块留在这个 JS 运行时里。页面划走之后对象还在。低端机更容易卡，也更容易被系统杀掉。
3. 启动阶段 JS 线程被占满。执行用不到的页面时，点击、网络回调、定时器都要排队。首屏出来前后的操作会顿一下。
4. 安装包里的 JS 变大。用户第一次下载应用就要带上全部页面。so 和图片是另一部分体积，见「减小包体积」。
5. 热更新要重下全部 JS。改一行文案，用户下载的仍是整包。弱网下更容易中断、失败，流量也按整包计。
6. 热更新生效变慢。包下完之后还要重新载入并执行整份字节码，用户停在旧版本上的时间更长。
7. 灰度和回滚只能整包。一个活动页有问题，回滚会把同一包里其它页面的修复一起撤掉。想只给一部分用户开一个新页面，也得把整份 JS 一起放出去。
8. 多团队绑在同一次发布上。订单和首页在同一份文件里。一个业务要发版，其它业务一起进这个包，一起承担回滚。
9. 开发时编译和刷新变慢。改一个页面，Metro 仍要处理整张依赖图，无关页面的依赖编译完才刷新。包越大，dev server 冷启动和重新加载越久。
10. 打 release 变慢。打包和 Hermes 字节码编译随整张图变长，CI 每次都走完全部页面。
11. 一处故障影响整个应用。某个页面在初始化时抛错或把堆写满，启动和其它页面在同一个运行时里一起受影响。
12. `inlineRequires` 只推迟执行。模块第一次 `require` 才运行，页面文件仍在同一份启动包里。下载、字节码载入、热更新、发版粒度都还是整包。开发时的 `import()` 只拆 dev server 上的请求，release 仍打回一个文件。

## 2. 分更多的 RN 应用

每个业务做成自己的 RN 应用，各自打一份完整 bundle，各自一个 Hermes。原生壳可以仍是一个：进入订单时创建订单的 `ReactHost`（iOS 是 `RCTHost`），执行 `order.bundle`，启动它注册的组件；离开时关掉这个 Host。首页那次启动不执行订单的代码。

```js
// 订单应用 index.js
import { AppRegistry } from "react-native";
import App from "./App";

AppRegistry.registerComponent("Order", () => App);
```

首页因此不再执行订单的代码。不拆包留下的问题换成下面这些：

1. 每次进入业务都是一次冷启动。要新建引擎，再执行该业务自己的那份 `react` 和 `react-native`。业务首屏比「框架已经在内存里、只补页面」更慢。Host 若一直留着不关，内存就按打开过的业务往上叠。
2. 框架重复下载、重复占磁盘。每个 bundle 各带一份 `react`、`react-native` 和公共库。业务越多，同一份依赖存得越多。
3. 同时打开多个业务时内存成倍。每个 Hermes 各有一份 React。两个业务同屏，就是两套运行时。
4. JS 之间不能直接调用。登录态、跳转、共享数据走 TurboModule、路由或本地存储。各业务各写一份缓存时会对不齐。登录单例、长连接要放在原生。
5. 公共组件改一次，各业务各发一次。公共库被打进每个 bundle。改一个按钮，每个业务都要重新构建、重新热更新。
6. 热更新仍是这个业务的整包。业务之间不用一起换模块 id。改该业务里的一行文案，用户仍要下载该业务的全部 JS，生效前也要整份重新执行。
7. 原生体积不变。Hermes、Fabric、权限、TurboModule、so 和图片都在同一个壳里。每个 Host 还会把原生模块再初始化一次。
8. 版本容易岔开。各业务可以带着不同的 React / RN 版本。壳要同时满足这些版本，升级原生时每个业务都要验。
9. 再做成商店里的独立 App 时，原生也各打一份。用户分开安装，业务之间只剩 Deep Link。

页面属于同一个流程、要共享导航和同一棵 React 树时，这些应用收回一个运行时，再用下面的方式拆 JS。

## metro拆包

Metro 自己有两层行为，生产环境要的是下面第二层。

## 开发时的 `import()`

dev server 看到动态 `import()`，会把目标文件留在另一个请求里，由运行时的 `__loadBundleAsync` 再去拉。首页的刷新不用等设置页的依赖编译完。

```tsx
const Settings = React.lazy(() => import("./screens/Settings"));

function Root() {
  return (
    <Suspense fallback={<Text>加载中</Text>}>
      <Settings />
    </Suspense>
  );
}
```

打 release 时，这些模块会回到同一个 bundle。所以上面的写法不能当成生产拆包。

## 生产环境手动拆

Release 要自己打两个 bundle，并且保证同一份源文件在两边拿到同一个模块 id。业务包里再把基础包已经包含的模块滤掉，只留下 `__r(id)` 这种引用。基础包先执行，业务包后执行，后执行的代码才能按 id 找到 `react`。

基础包入口只负责把公共依赖放进包里，不注册组件：

```js
// base.js
import "react";
import "react-native";
```

业务包入口就是平时的 `index.js`：

```js
// index.js
import { AppRegistry } from "react-native";
import App from "./App";

AppRegistry.registerComponent("Demo", () => App);
```

两份 Metro 配置共用一张「路径 → id」表。基础包把公共模块写进表。业务包遇到表里已有的路径就沿用那个 id，遇到自己的页面就从表的末尾继续编号，不写回这张表。

```js
// moduleIds.js
const fs = require("fs");
const path = require("path");

function createModuleIdFactory(projectRoot, mapFile, { write }) {
  const map = fs.existsSync(mapFile)
    ? JSON.parse(fs.readFileSync(mapFile, "utf8"))
    : {};
  let nextId =
    Math.max(-1, ...Object.values(map).filter((id) => typeof id === "number")) +
    1;

  return (absolutePath) => {
    const key = path.relative(projectRoot, absolutePath);
    if (typeof map[key] === "number") return map[key];

    map[key] = nextId++;
    if (write) fs.writeFileSync(mapFile, JSON.stringify(map));
    return map[key];
  };
}

module.exports = { createModuleIdFactory };
```

```js
// metro.base.config.js
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");
const { createModuleIdFactory } = require("./moduleIds");

const projectRoot = __dirname;

module.exports = mergeConfig(getDefaultConfig(projectRoot), {
  serializer: {
    createModuleIdFactory: () =>
      createModuleIdFactory(projectRoot, "./dist/module-ids.json", {
        write: true,
      }),
  },
});
```

```js
// metro.biz.config.js
const fs = require("fs");
const path = require("path");
const { getDefaultConfig, mergeConfig } = require("@react-native/metro-config");
const { createModuleIdFactory } = require("./moduleIds");

const projectRoot = __dirname;
const map = JSON.parse(fs.readFileSync("./dist/module-ids.json", "utf8"));

module.exports = mergeConfig(getDefaultConfig(projectRoot), {
  serializer: {
    createModuleIdFactory: () =>
      createModuleIdFactory(projectRoot, "./dist/module-ids.json", {
        write: false,
      }),
    // 函数体已经在基础包里，业务包只保留对那个 id 的引用
    processModuleFilter: (module) =>
      typeof map[path.relative(projectRoot, module.path)] !== "number",
    getPolyfills: () => [],
    getModulesRunBeforeMainModule: () => [],
  },
});
```

`processModuleFilter` 读的是磁盘上那份基础包的表，所以 `react` 会被拿掉，订单页这种只属于业务包的文件会留下来。业务包给新文件编的号只活在这一次构建里，不会写回基础包的表。

先打基础包，再打业务包：

```bash
npx react-native bundle \
  --config metro.base.config.js \
  --entry-file base.js \
  --platform android \
  --dev false \
  --bundle-output dist/base.android.bundle

npx react-native bundle \
  --config metro.biz.config.js \
  --entry-file index.js \
  --platform android \
  --dev false \
  --bundle-output dist/biz.android.bundle
```

启动顺序固定：

1. 原生创建 Hermes。
2. 执行 `base.bundle`，公共模块按 id 注册好。
3. 执行 `biz.bundle`，`AppRegistry.registerComponent` 在这里发生。
4. 原生启动这个组件。

日常 `yarn start` 继续用默认的 Metro 配置。上面两份配置只用于打 release。Metro 没有官方的「生产环境再加载一个 bundle」接口，第二份脚本要自己接到 Hermes 上执行。旧架构里是 `CatalystInstance` 连续加载两个脚本；新架构要接 `ReactHost` 所在的那次 JS 执行。热更新也得按包分别发，基础包一变，依赖它的业务包要一起换，因为 id 表变了。

## re-pack拆包

[Re.Pack](https://re-pack.dev) 用 Rspack 替换 Metro。动态 `import()` 在 release 里会变成独立 chunk，由 `ScriptManager` 下载并在同一个 JS 运行时里执行。一个仓库里按页面拆，用 async chunk 就够。多个团队各自发自己的包，再用 Module Federation。

## 按页面拆

入口注册一次解析器。`scriptId` 来自 import 上的 chunk 名。开发时指向本机 dev server，发布后指向 CDN 或包内文件。`setStorage` 用来记住已经下过的地址，同一份 chunk 不重复下载。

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

页面用 `React.lazy`。魔法注释把 chunk 固定成可读的名字，否则生产构建会收成 `137` 这种数字，解析器对不上文件。Babel 要保留注释（`comments: true`），否则这段注释在转换时被删掉。

```tsx
const Order = React.lazy(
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

Rspack 会打出主包，再加上 `order.chunk.bundle`。默认放在 `build/output/<platform>/remote`。用户点进订单页时，`import()` 走到 `ScriptManager.loadScript`，原生模块把这份脚本执行进当前 Hermes，`Suspense` 结束，订单页出现。

chunk 可以打进安装包（本地），也可以放在 CDN（远程）。远程 chunk 适合单独修一个已有页面。用远程脚本给商店版追加全新功能，有审核风险，上架材料里要能打开这些页面。

## 多团队各自发包

Module Federation 让主包在运行时加载另一个构建产物。主包和子包把 `react`、`react-native` 标成单例，避免两份 React。主包 `eager: true`，这两份库留在主包里；子包 `eager: false`，运行时用主包的那份。

```js
// 主包 rspack.config.js
new Repack.plugins.ModuleFederationPluginV2({
  name: "host",
  remotes: {
    order: "order@https://cdn.example.com/order/mf-manifest.json",
  },
  shared: {
    react: { singleton: true, eager: true },
    "react-native": { singleton: true, eager: true },
  },
});
```

```js
// 订单包 rspack.config.js
new Repack.plugins.ModuleFederationPluginV2({
  name: "order",
  filename: "order.container.js.bundle",
  exposes: { "./App": "./src/App" },
  shared: {
    react: { singleton: true, eager: false },
    "react-native": { singleton: true, eager: false },
  },
});
```

```tsx
const OrderApp = React.lazy(() => import("order/App"));
```

插件自带解析器，会读 `mf-manifest.json` 再去拉子包，这种场景不用再写 `addResolver`。子包加载失败时用错误边界接住，避免整页崩掉。

## 对照

|              | Metro 手动拆                             | Re.Pack                                  |
| ------------ | ---------------------------------------- | ---------------------------------------- |
| 生产包       | 自己打多份 bundle，自己滤掉重复模块      | `import()` 直接产出 chunk                |
| 模块怎么对上 | 自己维护路径到 id 的表                   | Rspack 的 runtime，Federation 再共享依赖 |
| 何时加载     | 启动时按顺序执行，按需加载要自己写       | `React.lazy` 触发 `ScriptManager`        |
| 开发         | 日常仍走 Metro；拆包配置只用于 release   | dev server 和 release 是同一套 chunk     |
| 适合         | 已经是 Metro，只想把公共库和业务分成两包 | 页面很多要按需加载，或几个团队独立发 JS  |
