# Expo

Expo 是基于 React Native 的开源框架与工具集，用于使用 JavaScript 和 React 构建可原生运行在 **iOS、Android 和 Web** 上的跨平台应用

| 名字        | 是什么                                              |
| ----------- | --------------------------------------------------- |
| Expo SDK    | 装在项目里的库，提供相机、字体、启动图这些现成能力  |
| Expo CLI    | 电脑上的命令，用来启动项目、生成 iOS / Android 工程 |
| Expo Router | 按文件路径做页面跳转的库。`expoDemo` 正在用         |
| Expo Go     | 应用商店里的一个 App，用来在手机上预览              |
| EAS         | expo.dev 上的云服务，负责打包、上传商店、热更新     |

[expo.dev](https://expo.dev) 是账号和后台网站。登录之后能看到项目、打包记录和热更新记录。`app.json` 里的 `extra.eas.projectId` 指向这里的一个项目。

## Expo Go

Expo Go 是 Expo 官方上架到 App Store 和 Google Play 的 App。手机应用商店里可以搜到并安装。

开发时在项目目录执行：

```bash
npx expo start
```

终端会给出一个二维码。用 Expo Go 扫码，它会连上你电脑上的开发服务器，把项目的 JavaScript 下载下来执行。屏幕上看到的界面是你写的，相机、字体这些原生能力用的是 Expo Go 自己带的那一套。

这套原生能力是固定的，所以 Expo Go 适合看界面、改文字和逻辑。下面这些情况要另外打一个安装包，不能继续用 Expo Go：

- 安装了 Expo Go 里没有的原生库
- 在 `app.json` 里改了权限、图标、启动图
- 要交给测试或上架

## Expo SDK

SDK 就是项目依赖里那些 `expo` 开头的包。`expoDemo` 用的是 SDK 58，对应 `package.json` 里的 `"expo": "~58.1.0"`。旁边的 `expo-font`、`expo-router`、`expo-splash-screen` 版本都跟着 58 走。

每个这样的包通常包含两层：

- JavaScript 接口，业务代码里直接 `import`
- 对应的 iOS 和 Android 实现

例如 `app/_layout.tsx` 里的 `useFonts` 来自 `expo-font`，`SplashScreen` 来自 `expo-splash-screen`。你调用的是 JavaScript，真正加载字体、控制启动图的是原生代码。

升级时用 `npx expo install 包名`，它会装上和当前 SDK 匹配的版本。不要自己随便写一个版本号，对不齐时原生层和 JavaScript 会对不上。

SDK 主要给手机用。`expoDemo` 也能跑网页，网页走 `react-native-web`。相机、推送这类能力在网页上往往没有同等实现。

## Expo Router

Expo Router 是 SDK 里的一个库，按 `app/` 目录里的文件来决定有哪些页面。`package.json` 的 `"main": "expo-router/entry"` 表示应用从这里启动。

`expoDemo` 里现在的对应关系：

| 文件                   | 打开后的页面                                 |
| ---------------------- | -------------------------------------------- |
| `app/_layout.tsx`      | 所有页面外面的那一层，管字体、启动图、导航栈 |
| `app/(tabs)/index.tsx` | 第一个标签页                                 |
| `app/(tabs)/two.tsx`   | 第二个标签页                                 |
| `app/modal.tsx`        | 从底部弹出的页面                             |
| `app/+not-found.tsx`   | 地址不存在时的页面                           |

括号目录 `(tabs)` 只用来分组，不会出现在地址里。新增一个页面，就在 `app/` 下加一个文件。

不用 Expo Router 也可以用 Expo。换成 React Navigation 自己配路由即可。这个 demo 选择了文件路由。

## Expo CLI

Expo CLI 是装在项目里的本地命令，通过 `npx expo` 调用。它不负责上架。

常用的两个：

```bash
npx expo start
npx expo prebuild
```

`start` 打开开发服务器，供 Expo Go 或开发包连接。

`prebuild` 读取 `app.json`，生成 `ios/` 和 `android/`。图标、启动图、权限都写在 `app.json` 的 plugin 里，由这次生成写进原生工程。这两个目录是生成结果，下次 prebuild 会盖掉手改的内容。要改原生行为，就改 `app.json`，然后重新 prebuild。

`eas-cli` 是另一条命令，用 `npm install -g eas-cli` 安装。它登录 expo.dev，把打包和上传交给云端。本地准备项目用 `npx expo`，出安装包用 `eas`。

## EAS

EAS（Expo Application Services）是 Expo 的云端发布服务。手机上最终运行的是你自己签名的安装包。EAS 负责在服务器上打出这个包、把它传到商店，以及之后只更换里面的 JavaScript。

本地不用安装完整的 Xcode 或 Android SDK 也能出包。命令通过 `eas login` 交到 expo.dev 上 `projectId` 为 `ca19dbdf-71a6-4ca6-8b02-8bc7d87f633d` 的项目。

### 安装包里的两层

一个安装包可以分成两层：

- 原生层：二进制、SDK、权限、图标、签名。改变它就要重新 `eas build`，再上传商店。
- 更新层：JavaScript、图片、字体。用 `eas update` 就能换，用户不用去商店更新，也没有商店审核。

这种只换 JavaScript 的发布叫 OTA（over-the-air，空中更新）。已经装在手机上的 App 自己去服务器拉一份新代码，下次冷启动时用新界面。

只改组件、文案、样式、接口地址时，发 OTA。下面这些改动要重新打包：

- 升级 SDK，或新增带原生代码的库
- 改 `app.json` 里的权限、图标、启动图、包名
- 改签名、推送这类原生配置

已安装的 App 要收到 OTA，打包时必须写上 channel。`eas.json` 里四个 profile 已经各有一条：`development`、`development-simulator`、`preview`、`production`。

`channel` 在打包时写进安装包。改过 channel 之后要重新 `eas build`，旧包仍然听旧通道。

### 开发构建

yarn ios ｜ yarn android 构建本地开发包，可安装到模拟器，

- 通过metro fast refresh 来热更替开发,
- 不能接收ota热更新

### EAS Build

> 1. eas build:configure

生产eas.json配置

```ts
{
  "cli": {
    "version": ">= 27.11.0",
    "appVersionSource": "remote"
  },
  "build": {
    "development": {
      "developmentClient": true, // 会构建包含开发工具的自定义客户端
      "distribution": "internal", // 构建的是内部版本
      "channel": "development"
    },
    "preview": {
      "distribution": "internal",
      "channel": "preview",
      "ios": { // eas build 相当于ios目录下fastlane gym， 默认构建的是.ipa
        "simulator": true // 是否模拟器
      },
      "android": {
        "buildType": "apk" // 构建的是apk包; eas build 相当于android目录下执行./gradlew assembleRelease
        "buildType": "app-bundle" // 默认构建的是.abb; eas build 相当于android目录下执行./gradlew bundleRelease
      }
    },
    "production": {
      "channel": "production",
      // versionCode是否自增版本号,只给 App Store 看的构建号，和商店app版本无关。
      // 商店版本显示的是 `app.json` 里的 `expo.version`，OTA也按这个匹配，例如 `1.0.0`，只有准备让商店显示新版本时才改它
      "autoIncrement": true,
    }
  },
  "submit": {
    "production": {}
  }
}
```

> 2. eas build --platform ios --profile production

根据eas.json, 云端编译出 iOS 的 `.ipa` 或 Android 的 `.aab`

`eas.json` 里已经有三个 profile：

| profile       | 打出来的包                                            | 给谁用                                           |
| ------------- | ----------------------------------------------------- | ------------------------------------------------ |
| `development` | developmentClient:true,带开发菜单，能连电脑上的 Metro | 自己调试。装了自定义原生库时用它，不再用 Expo Go |
| `preview`     | 内测包                                                | 把安装链接发给同事                               |
| `production`  | 商店包                                                | TestFlight、Google Play、App Store               |

### EAS Update

只上传新的 JavaScript 和图片到服务器上,不产生新的安装包，也没有商店审核，已安装的 App 下次打开时换上

> rn热更新具体流程:

#### 1. 先集成expo-updates

用于app冷启动时，去请求 `updates.url` ，进行OTA更新

对于非expo项目，要先集成expo-updates原生模块，第一次接上之后要重新 `eas build`，把这个模块和 `channel` 打进安装包

```bash
npx expo install expo-updates
```

#### 2. eas update:configure

`eas update:configure` 会写入 `runtimeVersion` 和 `updates.url`，并给 `eas.json` 的构建 profile 加上 `channel`。

```ts
// app.json
{
  "runtimeVersion": {
      // appVersion 表示App版本跟着 expo.version 走,用户可见版本不变，旧包就能继续收 OTA。升版本号之后，旧包不再接收新的更新
      "policy": "appVersion"
    },
    "updates": {
      // 后面拼的是expo当前项目的projectId
      "url": "https://u.expo.dev/ca19dbdf-71a6-4ca6-8b02-8bc7d87f633d"
    }
}
```

#### 3. eas update

```bash
eas update --channel production --message "修复订单列表空状态"
```

这条命令先在本地导出工程，再上传两样东西：

| 上传内容         | 是什么                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 清单（manifest） | 一份 JSON。说明这次更新的 id、`runtimeVersion`、代码文件的地址和哈希、图片字体的地址                                       |
| 文件             | 一个 Hermes 字节码包（`launchAsset`），加上这次用到的图片、字体注：打包时 Hermes 先把 JS 编译成自己的字节码，文件是 `.hbc` |

服务器上的清单示例（字段名是真实协议里的，地址和哈希是示意）：

```json
{
  "id": "7c1e2a40-9b3d-4f6a-8c21-0d5e6f7a8b9c",
  "createdAt": "2026-12-03T03:12:00.000Z",
  "runtimeVersion": "1.0.0",
  // 要执行的代码，现代 Expo 导出的是 Hermes 字节码（`.hbc`），`contentType` 仍写 `application/javascript`。`assets` 是图片和字体
  "launchAsset": {
    "hash": "a1b2c3d4e5f6789012345678901234567890abcd",
    "key": "a1b2c3d4e5f6789012345678901234567890abcd",
    "contentType": "application/javascript",
    "url": "https://assets.eascdn.net/a1b2c3d4e5f6789012345678901234567890abcd"
  },
  // 图片和字体
  "assets": [
    {
      "hash": "ff00aa11bb22cc33dd44ee55ff6677889900aabb",
      "key": "ff00aa11bb22cc33dd44ee55ff6677889900aabb",
      "contentType": "image/png",
      "fileExtension": ".png",
      "url": "https://assets.eascdn.net/ff00aa11bb22cc33dd44ee55ff6677889900aabb"
    }
  ],
  "metadata": {},
  "extra": {
    // JS 读的app.json快照，改它不会改已经装在手机上的原生二进制
    "expoClient": {
      "name": "expoDemo",
      "slug": "expoDemo",
      "version": "1.0.0"
    },
    "scopeKey": "@holmes1124/expoDemo",
    "eas": {
      "projectId": "ca19dbdf-71a6-4ca6-8b02-8bc7d87f633d"
    }
  }
}
```

没有新更新时，第一次响应不是上面这份清单，而是一条指令：

```json
{ "type": "noUpdateAvailable" }
```

回退到安装包里自带的那份代码时是：

```json
{ "type": "rollBackToEmbedded" }
```

#### 4. App 两次拉取

取的时候分两次：先拿清单，再按清单里的地址下载代码

OTA 由 App 来取，不是服务器推送。

冷启动时 `expo-updates` 先请求 `updates.url` ，服务器上有匹配的新包就下载，下次冷启动换上。

请求头带上平台、`runtimeVersion` 和打包时写入的 `channel` ，匹配的话就可以拿到上面的清单 JSON（bundle信息，不是字节码）

```http
GET /ca19dbdf-71a6-4ca6-8b02-8bc7d87f633d
expo-protocol-version: 1
expo-platform: ios
expo-runtime-version: 1.0.0
expo-channel-name: production
accept: multipart/mixed
```

协议版本 1 的响应是 `multipart/mixed`

第二次才按 `launchAsset.url` 去 CDN 下载 Hermes 包，并下载本地还没有的 `assets`。哈希对得上才保存。默认这次只下载，下次冷启动才换成新界面。

| 次序   | 拿到的东西                   | 用来做什么                             |
| ------ | ---------------------------- | -------------------------------------- |
| 第一次 | 清单，或 `noUpdateAvailable` | 判断有没有匹配的更新，以及代码文件在哪 |
| 第二次 | `.hbc` 和缺的图片、字体      | 存到本地，下次冷启动执行               |

原生代码、权限、图标、新的原生模块不在这两次里面。那些改动仍然要 `eas build` 再提交商店。

## EAS Submit

把包上传到 App Store Connect 或 Google Play

### TestFlight 和 App Store

TestFlight 用的就是准备上 App Store 的那个 `.ipa`。上传之后它先出现在 TestFlight，供测试；同一份构建以后才可以提交审核，变成商店里的正式版。

`app.json` 里已经写了 iOS 包名 `com.holmes1124.expodemo`。包名一旦上架就不要改。`ITSAppUsesNonExemptEncryption: false` 表示只用系统自带的 HTTPS，每次上传不用再填出口合规问卷。

步骤：

1. 加入 Apple Developer Program（每年 99 美元）。
2. 打包并上传：

```bash
eas build --platform ios --profile production
eas submit --platform ios --profile production --latest
```

3. 第一次上传时，用 App Store Connect 的 API 密钥（`.p8` 文件）登录。应用如果还不存在，提交过程会在 App Store Connect 里创建它。
4. 等大约 10 到 15 分钟，构建出现在 TestFlight。团队内部的测试员可以直接安装。外部测试员第一次要先过 Beta 审核。
5. 要正式上架时，在 App Store Connect 补上介绍、截图和隐私信息，选中这个构建，提交审核。审核通过后再发布。

审核被拒如果只是文案或界面逻辑，可以对同一个构建发一条 `eas update`。权限、崩溃出在原生模块时，要改配置后重新 `eas build` 再上传。

### Google Play

Android 包名写在 `app.json`，当前是 `com.holmes1124.expodemo`。上架后不要改：

```json
"android": {
  "package": "com.holmes1124.expodemo"
}
```

Play Console 账号是一次性 25 美元。先在网页上创建应用，然后：

```bash
eas build --platform android --profile production
eas submit --platform android --profile production --latest
```

上传的是 `.aab`。第一次会进内部测试轨道。在 Play Console 里把服务账号加入「用户和权限」，密钥 JSON 放在本机，写进 `eas.json` 的 `serviceAccountKeyPath`，并且不要提交进 git。内部测试通过后，在网页上把版本提升到正式轨道。

JavaScript 的修改同样用 `eas update`，不必为了一处文案再传一个新包。 |

## 对于非Expo RN应用使用EAS

用 `react-native` 命令自己建的项目也能用 EAS。这类项目仓库里已经有 `ios/` 和 `android/`，界面仍然是 React Native。EAS 不要求改成 Expo Router，也不要求丢掉这两个原生目录。

1. 先把 Expo 的原生模块接进现有工程：

```bash
npx install-expo-modules@latest
npm install -g eas-cli
eas login
eas init
```

`install-expo-modules` 会安装 `expo` 包，并改 `ios/`、`android/` 里的启动代码，让后面的 Expo 模块能被原生工程编进去。`eas init` 在 expo.dev 上建立项目，把 `projectId` 写进 `app.json`。

2. 打包

```bash
eas build:configure # 生产eas.json配置
eas build --platform ios
eas build --platform android
```

`eas build:configure` 生成 `eas.json`。因为 `ios/` 和 `android/` 已经在仓库里，云端编译用的就是这两份工程，不会再按 `app.json` 重新生成。这两个目录要提交进 git，EAS 才能拿到它们。

3. 热更新

OTA 同样走 EAS Update。在项目里执行：

```bash
npx expo install expo-updates
eas update:configure
```

`eas update:configure` 会写入 `runtimeVersion` 和 `updates.url`，并给 `eas.json` 的构建 profile 加上 `channel`。`expo-updates` 是原生模块，第一次接上之后要重新 `eas build`，把这个模块和 `channel` 打进安装包。旧的安装包里没有它，收不到更新。

之后只改 JavaScript 时：

```bash
eas update --channel production --message "修复订单列表空状态"
```

已经装上新包的用户下次冷启动会来取。原生代码、权限、图标变了，仍然要重新 `eas build` 再提交商店。

## Fast Refresh

React Native 开发时也有同样的机制，叫 Fast Refresh。`yarn start` 开着 Metro，模拟器连上之后一保存，界面就更新。它走的是开发服务器，不经过 `eas update`，也不会出现在开发包的 Updates 页。

Metro: exp+expodemo://?expo_url=http%3A%2F%2F192.168.1.152%3A8081

Metro 另外维持一条 WebSocket。你保存文件时，它只把改过的模块推给已经在跑的运行时。能热替换的就换掉那个组件，换不了就整页重载

## expo项目updates列表

Updates 页能列出并打开旧更新，是因为开发包用的是另一条接口
它先用你的 Expo 账号调 GraphQL，按分支把历史更新拉下来，每条都带自己的 manifestPermalink；
点 Open 时，开发包打开的是这条永久链接，请求头里带 Expo-Updates-Environment: DEVELOPMENT，服务器按这个地址返回那一次的清单，再下载对应的 Hermes 包

## app加载RN bundle的一些问题

### bundle加载时机

- 没有预热

打开壳只画原生首页。这时还没有 RN 清单、实例和界面。用户点进某个业务之后：

1. 壳准备创建这一份 RN 实例。
2. `expo-updates` 只请求这一份的更新清单。
3. 按本地有没有字节码决定能不能马上画：
   - 本地已有 `.hbc`：不等清单返回，用这份启动 Hermes。清单里有新包就在后台下载，这次仍显示旧界面，下次再进才换上。
   - 本地没有 `.hbc`：等清单返回并下完字节码，再用它启动 Hermes。没网或下载失败时，这个页面出不来。
4. 原生把 RootView 挂上屏幕，调用 `runApplication`，根组件执行，界面画出来。

```js
const App = () => <Text>App</Text>;
// index.js。bundle 执行到这里只做登记，App 不会被调用
AppRegistry.registerComponent("my-app", () => App);

// RootView 已经挂在屏幕上，里面还是空的，带一个数字 rootTag。
// Android：ReactRootView（FrameLayout）｜ iOS 旧架构：RCTRootView（UIView）

// 原生调用 runApplication。名字要和 "my-app"、云配里的 moduleName 一致。
// 内部拼出 <AppContainer><App userId="u1" /></AppContainer>，用 rootTag 建 Fiber 根。
// Fiber 根的子节点是 AppContainer，App 在它里面。App 这时才执行。
AppRegistry.runApplication("my-app", {
  rootTag: 1,
  initialProps: { userId: "u1" },
});

// commit 算出布局，mount 生成原生子视图，加到这个 RootView 里，界面才出现。
```

- 预热

壳先拿一份云配的业务名单，知道有哪些 RN 包、要不要提前下载。`expo-updates` 不会自己列出全部业务。

```json
{
  "bundles": [
    {
      "id": "mall",
      "moduleName": "MallApp",
      "updatesUrl": "https://u.expo.dev/mall-project-id",
      "preload": true
    },
    {
      "id": "orders",
      "moduleName": "OrdersApp",
      "updatesUrl": "https://u.expo.dev/orders-project-id",
      "preload": false
    }
  ]
}
```

`updatesUrl` 是该业务自己的更新地址。`moduleName` 是点进去之后 `runApplication` 要用的组件名。`preload: true` 的项在启动时下载，`false` 的等用户点进去再下。

启动之后：

1. 壳请求这份云配。本地留着上次的结果，这次没网就用旧名单。
2. 对 `preload: true` 的业务，只请求它的更新清单并下载 `.hbc` 到本地。这一步不创建 RN 实例，不挂 RootView，根组件不执行。
3. 用户点进该业务时，再创建实例，把本地 `.hbc` 交给 Hermes，挂上 RootView。这时根组件才执行并画出界面。

### 一次性拉完全部业务的清单和 `.hbc` 会怎样？

- 占用带宽和请求：清单本身很小，几十个请求仍会占满到更新服务器的连接，和壳的首页接口抢网络。用户一冷启动就各打一遍，更新服务器也会被集中打到。
- 如果把 `.hbc` 也一起下载：每个业务一份字节码，流量和磁盘都堆在闪屏上，蜂窝网络下首页更慢。文件落盘后先不占运行时内存；将这些包都建起 Hermes 实例执行，内存才按实例个数涨上去。
