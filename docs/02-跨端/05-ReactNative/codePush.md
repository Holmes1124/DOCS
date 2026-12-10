# CodePush

CodePush 是给已经安装的 React Native App 换 JavaScript 的热更新。它和 `eas update` 做同一件事：换界面和逻辑，不换原生二进制。用户不用去商店更新，也没有商店审核。

一个安装包分两层：

- 原生层：二进制、权限、图标、签名、原生模块。改了就要重新打包。
- 更新层：JavaScript、图片。CodePush 只换这一层。

App 自己去服务器拉包，不是服务器推送。默认在冷启动时检查。下到的包要等下一次启动才换上；demo 里把安装方式改成立刻重启，方便马上看到结果。

调试时 `yarn start` 开着 Metro，保存就刷新，那是 Fast Refresh，不经过 CodePush。要看到 CodePush，必须装一个 **Release** 包，并且关掉 Metro。

## 和 EAS Update 的对应

| EAS Update                        | CodePush                                                           |
| --------------------------------- | ------------------------------------------------------------------ |
| `channel`（`production`）         | deployment（`Staging` / `Production`）                             |
| `runtimeVersion`                  | 安装包版本号，iOS 的 `MARKETING_VERSION`，Android 的 `versionName` |
| `updates.url`                     | 服务器地址，例如 `https://api.revopush.org`                        |
| `eas update --channel production` | `revopush release-react <app> ios -d Production`                   |
| `expo-updates`                    | `@revopush/react-native-code-push`                                 |

`channel` 和 deployment key 都是打包时写进安装包的。换钥匙或换服务器地址，要重新打包。旧包仍然听旧钥匙。

iOS 和 Android 各建一个应用。bundle 和钥匙都不通用。

## 现在用哪一家

微软 App Center 已在 2025 年 3 月停止，`appcenter codepush` 发不出去。微软开源的 CodePush Server 也在 2025 年 5 月归档。

`RnDemo` 是 React Native `0.88.1`，新架构。微软的 `react-native-code-push` 接不上。用 Revopush 托管服务，客户端是 `@revopush/react-native-code-push@2.6`。`codePush(App)` 的写法和以前一样，服务器地址换成 `https://api.revopush.org`。

| React Native                   | 客户端                                                      |
| ------------------------------ | ----------------------------------------------------------- |
| 0.76 之前，且是旧架构          | 微软的 `react-native-code-push`，服务器改成 Revopush 或自建 |
| 0.76 – 0.82                    | `@revopush/react-native-code-push@2.5`                      |
| 0.83 及以上（`RnDemo` 在这里） | `@revopush/react-native-code-push@2.6`                      |

下面这条教程按 `DEMOS/rnDemo` 写。Expo 项目继续用 `eas update`，见 `expo.md`。

只改组件、文案、样式、接口地址时发 CodePush。下面这些要重新打包：

- 升级 React Native，或新增、升级带原生代码的库
- 改权限、图标、包名、签名
- 改 deployment key 或服务器地址

## 流程

### 1. 账号和两个应用

到 [revopush.org](https://revopush.org) 注册。命令行：

```bash
npm install -g @revopush/code-push-cli
revopush login
revopush app add RnDemo-ios
revopush app add RnDemo-android
```

每个应用自带 `Staging` 和 `Production`。demo 用 Staging。`-k` 才会打印钥匙，名字 `Staging` 不能写进安装包。

```bash
revopush deployment ls RnDemo-ios -k
revopush deployment ls RnDemo-android -k
```

记下两把 **Staging** 的 Key。iOS 和 Android 各一把。

### 2. 装客户端

```bash
cd DEMOS/rnDemo
npm install @revopush/react-native-code-push@2.6
cd ios && bundle exec pod install && cd ..
```

`CodePush.podspec` 要求 iOS 15.5，而 `RnDemo` 原来是 15.1。`ios/Podfile` 写成 `platform :ios, '15.5'`，`project.pbxproj` 里的 `IPHONEOS_DEPLOYMENT_TARGET` 也改成 `15.5`，否则 `pod install` 会报 deployment target 不够。改完再执行一次 `bundle exec pod install`。

`RnDemo` 的 iOS 工程用 Swift Package Manager 链原生库。CodePush 只带 podspec，没有 `Package.swift`，`yarn ios` 会停在 `it ships no Swift Package Manager support`。在项目根目录执行 `npx react-native spm scaffold`，它会在 `node_modules/@revopush/react-native-code-push/Package.swift` 写出一份清单。这份清单还缺压缩、JWT 和 `DiffUpdates.xcframework`，需要补进同一个文件，否则编过 SPM 检查后会在编译或链接阶段失败。`npm install` 会清掉 `node_modules` 里的这份修改。

### 3. 让 Release 包从 CodePush 读 JS

Debug 继续连 Metro。Release 才问 CodePush 要最新的包。

`RnDemo` 的入口在 `ios/RnDemo/SceneDelegate.swift`，不在 `AppDelegate.swift`。文件顶部加 `import CodePush`，把 `bundleURL()` 换成：

```swift
override func bundleURL() -> URL? {
  #if DEBUG
  RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
  #else
  CodePush.bundleURL()
  #endif
}
```

`ios/RnDemo/Info.plist` 不写钥匙明文，只留编译时要替换的名字：

```xml
<key>CodePushServerURL</key>
<string>$(CODEPUSH_SERVER_URL)</string>
<key>CodePushDeploymentKey</key>
<string>$(CODEPUSH_IOS_DEPLOYMENT_KEY)</string>
```

钥匙放在项目根目录的 `.env.staging` 和 `.env.production`，这两个文件不进 git。`.env.example` 只留键名。iOS 在编译前跑 `ios/scripts/generate-env-xcconfig.sh`，把选中的文件写成 `ios/tmp.xcconfig`，`Config.xcconfig` 再把它引进来。Debug 用 `.env.staging`，Release 用 `.env.production`。要让 Release 包听 Staging，编译时加上 `ENVFILE=.env.staging`，脚本是 `yarn ios:staging` 和 `yarn android:staging`。听 Production 用 `yarn ios:production` 和 `yarn android:production`。

Android 的 `strings.xml` 里也不写钥匙。`android/app/build.gradle` 引入 `dotenv.gradle` 之后，环境变量会变成同名的 string resource。所以 Android 的键名必须是 `CodePushServerUrl` 和 `CodePushDeploymentKey`。`debug` 读 `.env.staging`，`release` 读 `.env.production`，同样可以用 `ENVFILE` 覆盖。

Android 在 `android/app/build.gradle` 最上面三行 `apply plugin` 后面加：

```gradle
apply from: "../../node_modules/@revopush/react-native-code-push/android/codepush.gradle"
```

`android/app/src/main/java/com/rndemo/MainApplication.kt` 增加 import，并给 `getDefaultReactHost` 加上 `jsBundleFilePath`。`NativeLocalStoragePackage()` 留着：

```kotlin
import com.microsoft.codepush.react.CodePush

override val reactHost: ReactHost by lazy {
  getDefaultReactHost(
    context = applicationContext,
    packageList =
      PackageList(this).packages.apply {
        add(NativeLocalStoragePackage())
      },
    jsBundleFilePath = CodePush.getJSBundleFile(),
  )
}
```

`android/app/src/main/res/values/strings.xml` 只留 `app_name`。`CodePushServerUrl` 和 `CodePushDeploymentKey` 由 `.env.staging` / `.env.production` 在编译时写入。

### 4. 启动时检查更新

`App.tsx` 最下面现在是 `export default App`。改成包一层。`ON_NEXT_RESUME` 表示包下好之后，下次切回前台再生效。

```tsx
import codePush from "@revopush/react-native-code-push";

// function App() { ... } 保持不动

export default codePush({
  checkFrequency: codePush.CheckFrequency.ON_APP_START,
  installMode: codePush.InstallMode.ON_NEXT_RESUME, // 下一次冷启动再生效
})(App);
```

`pod install`、`SceneDelegate`、`MainApplication` 和两把钥匙都是原生改动。`codePush(App)` 也要打进这一次 Release。之后只改 `src/` 里的 JavaScript，就不用再打包。

### 5. 装 Release，确认基线

先停掉 Metro（跑着 `yarn start` 的那个终端 Ctrl+C）。Debug 包连的是电脑，看不到服务器上的包。

iOS 模拟器：

```bash
yarn ios:staging
```

Android 模拟器：

```bash
yarn android:staging
```

装好后屏幕上是现在的 `src/Root.tsx`：`Current stored value is: ...`。这行字已经打进安装包。先不要改代码。完全划掉 App 再打开一次，界面应和刚才一样。这一步确认 Release 能自己跑，不依赖 Metro。

### 6. 只改 JavaScript，发出去

改 `src/Root.tsx` 里那行文案，例如改成 `CodePush 已生效：`。保存。不要再执行 `run-ios` / `run-android`。

iOS：

```bash
revopush release-react RnDemo-ios ios -d Staging --description "改一行文案"
```

Android：

```bash
revopush release-react RnDemo-android android -d Staging --description "改一行文案"
```

命令会在本地打出 JS bundle，按安装包版本 `1.0` 上传。手机上的版本必须也是 `1.0`。看发布记录：

```bash
revopush deployment history RnDemo-ios Staging
```

### 7. 在手机上收包

Release 的 App 完全划掉，再点开。它会向 `api.revopush.org` 要 Staging 上针对 `1.0` 的包。`IMMEDIATE` 下完会自己重启，文案变成刚改的那句。

再改一个词，再执行一次 `release-react`，再划掉重开。第二次能收到，说明环路是通的。原生代码完全没再编译。

回滚上一条：

```bash
revopush rollback RnDemo-ios Staging
```

**对不上时先看这几条:**

| 现象                         | 原因                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------- |
| 保存文件界面就变了           | 还在 Debug + Metro。那不是 CodePush                                                   |
| 划掉重开仍是旧文案           | 装的是改文案之前重新编译的包，JS 被打进了二进制。Release 装好之后不要再 `run-ios`     |
| 历史里有发布，App 没反应     | 钥匙贴错应用，或贴成了 Production；二进制版本不是 `1.0`                               |
| iOS 编译找不到 `CodePush`    | `pod install` 没跑，或 `import CodePush` 没加                                         |
| Android 仍从 `assets` 读旧包 | `jsBundleFilePath = CodePush.getJSBundleFile()` 没写上，或 `codepush.gradle` 没 apply |
| 只有一边更新                 | iOS、Android 要各发一次 `release-react`                                               |

deployment key 会进安装包，解包能读到。它只标明「听哪一个 deployment」，真正发布还要登录 CLI。不要把它当成服务端密钥。
