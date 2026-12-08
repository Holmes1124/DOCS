# 工程

以 `DEMOS/RnDemo`（React Native 0.88.1）为准。目录里 `#` 后面是说明。第三方库不展开。`ios/build/`、`android/**/build/`、`Pods/` 是编译时生成的，不进 git。

手机上跑的不是一份 JS 文件。JS 画界面，外面有一个原生壳子负责启动、权限和调用系统。这个壳子要在电脑上先编译出来，分成两个工程：

- **iOS** 在 `ios/`。用 Mac 上的 Xcode 编译，装到 iPhone。
- **Android** 在 `android/`。用 Gradle 编译，产物是 apk，装到安卓手机。Android Studio 是调用 Gradle 的界面。

# ｜JS

```text
RnDemo/
├── package.json                 # 依赖清单。JS 库和带原生代码的库都写在这里
├── package-lock.json            # 锁住每个库的版本。iOS / Android 扫描时会看它变没变
├── app.json                     # 应用名。index.js 用里面的 name 注册根组件
├── index.js                     # JS 入口
├── App.tsx                      # 根组件
├── src/                         # 业务代码
│   └── Root.tsx
├── specs/                       # 自己写的原生能力的 JS 接口，给代码生成用
│   ├── NativeLocalStorage.ts
│   └── NativeSampleModule.ts
├── metro.config.js              # 开发服务器 / 打包器 Metro 的配置
├── babel.config.js              # 把 TSX 编译成 JS
├── tsconfig.json
├── Gemfile                      # 声明要装哪些 Ruby 工具。这里主要是 CocoaPods
└── Gemfile.lock                 # 锁住这些 Ruby 工具的版本
```

JS 依赖写在 `package.json` 里。Metro 从 `index.js` 顺着 `import` 打成一个包，手机加载这一份。

带原生代码的库也写在 `package.json` 里。`npm install` 之后 JS 可以 `import`，Xcode 和 Gradle 还不知道要编译库里的 Swift / Kotlin。这一步是下一节的 autolinking。

`bundle` 是 Bundler 的命令，随 Ruby 一起装。没有的话执行 `gem install bundler`。`bundle install` 按 `Gemfile` 装上 CocoaPods，于是有了 `pod` 命令。`bundle exec pod install` 再读 `ios/Podfile`。这个工程真正把库编进 iOS App 的方式见 autolinking，不靠这次 `pod install`。

`specs/` 是自己写的原生能力的接口说明，在 `package.json` 的 `codegenConfig` 里登记。autolinking 只扫 npm 装进来的库，扫不到这里。对应的原生代码要自己放进 `ios/` 和 `android/app/src`。

# ｜ autoLinking

`npm install` 只负责下载。Autolinking 接着做一件事：找出哪些库带了原生代码，告诉 Xcode 和 Gradle 把那些代码一起编译进 App。

两边用同一条命令扫描，各跑一次，各写一份 `autolinking.json`：

```bash
npx @react-native-community/cli config
```

一个库会被记上，是因为它的目录里有这些标记之一：`react-native.config.js`、iOS 用的 `*.podspec` 或 `Package.swift`、Android 用的 `android/build.gradle`。可以在工程根目录放 `react-native.config.js`，把某一端写成 `null`，那一端就当这个库不存在。这个工程没有这份文件。

自己放在 `ios/NativeLocalStorage` 和 `android/app/src/.../NativeLocalStoragePackage` 里的代码不在 npm 库中，扫不到。iOS 用上面的 `codegenConfig` 登记。Android 在 `MainApplication.kt` 里手写 `add()`。

**iOS 怎么接上。** Xcode 每次编译前先跑 `ios/ReactNativeSPM/Scripts/sync-autolinking.sh`。`package.json`、锁文件和已安装的库都没变，就跳过。变了就执行：

```bash
node node_modules/react-native/scripts/setup-apple-spm.js sync
```

脚本根据扫描结果重写 `ios/build/generated/autolinking/Package.swift`。这是一份清单，Xcode 用它把自己的打包机制（Swift Package Manager）接到第三方库上。App 只依赖这份清单里的一个名字 `Autolinked`，里面再挂上 CodePush 和 SafeAreaContext。

React Native 自己不在这份清单里。它是已经编译好的二进制，放在 `ios/build/xcframeworks`，Xcode 另外链接。

| 生成出来的目录                    | Xcode 里的名字    | 是什么                            |
| --------------------------------- | ----------------- | --------------------------------- |
| `ios/build/xcframeworks`          | `ReactHeaders` 等 | 已经编译好的 React Native、Hermes |
| `ios/build/generated/autolinking` | `Autolinked`      | 第三方原生库                      |
| `ios/build/generated/ios`         | `ReactCodegen`    | 按 `specs/` 生成的粘合代码        |

库的 iOS 目录里要有 `Package.swift`，Xcode 才把它当成一个可编译的包。没有这份文件，上面的脚本失败，编译停住。库只带了旧格式的 `*.podspec` 时，先运行 `npx react-native spm scaffold` 生成 `Package.swift`，再用 `patch-package` 把生成的文件留住，否则重装依赖会丢。

`ios/Podfile` 是 CocoaPods 的清单，`pod install` 也会扫一遍库。这个工程编译前会删掉 CocoaPods 写进 Xcode 的脚本，实际编进 App 的是上面的 `Package.swift`。

**Android 怎么接上。** Gradle 开始配置工程时，`android/settings.gradle` 里的 `autolinkLibrariesFromCommand()` 跑同一条扫描命令，结果写到 `android/build/generated/autolinking/autolinking.json`。`package.json` 和锁文件没变就用上次的结果。清单里每个库的 `android/` 目录被加进 Gradle，变成一个小工程。

`android/app/build.gradle` 里的 `autolinkLibrariesWithApp()` 读这份清单，声明 App 依赖这些小工程，并生成 `PackageList.java`。当前名单是 CodePush 和 SafeAreaContext。App 启动时 `MainApplication.kt` 读这个名单，JS 才能调用这些原生模块。

React Native 自己不在名单里。它从 Maven 下载，Maven 是 Android 的包仓库，作用类似 npm。坐标写在 `app/build.gradle`：`com.facebook.react:react-android`。CodePush 还有一份 `codepush.gradle`，autolinking 不会自动执行它，要在 `app/build.gradle` 里写 `apply from`，用来把 deployment key 写进 App 资源。

# ｜iOS

`ios/` 是 Xcode 工程。用 Xcode 打开 `RnDemo.xcworkspace`，不要只开旁边的 `xcodeproj`。点编译后，Xcode 把这里的 Swift 代码和 autolinking 接上的库编成一个 App。

```text
ios/
├── Podfile                      # CocoaPods 的依赖清单。pod install 读它
├── Podfile.lock                 # 锁住 pod install 装过的版本
├── .xcode.env                   # 告诉 Xcode 去哪找 node，可提交
├── .xcode.env.local             # 自己电脑上的 node 路径，不提交
├── Config.xcconfig              # 编译配置
├── scripts/generate-env-xcconfig.sh   # 按 Debug / Release 选 .env，写成 tmp.xcconfig
├── RnDemo.xcodeproj/project.pbxproj   # Xcode 工程本体：有哪些源文件、要链接哪些包
├── RnDemo.xcworkspace/          # 用 Xcode 打开这个
├── RnDemo/                      # App 自己的源码
│   ├── AppDelegate.swift        # 启动后第一个执行的代码
│   ├── SceneDelegate.swift      # 管窗口和场景
│   ├── Info.plist               # App 的名字、权限、能打开的链接
│   ├── LaunchScreen.storyboard  # 启动画面
│   └── PrivacyInfo.xcprivacy    # 提交 App Store 用的隐私声明
├── NativeLocalStorage/          # 自己写的原生模块，autolinking 扫不到
├── ReactNativeSPM/Scripts/
│   ├── sync-autolinking.sh          # 编译前：依赖变了就重新生成 Package.swift
│   └── embed-flavored-frameworks.sh # 把已经编译好的 React Native 放进 App
└── build/                       # 编译生成的，不提交。内容见 autolinking
```

`generate-env-xcconfig.sh` 在 Debug 时读 `.env.staging`，Release 时读 `.env.production`，写成 `ios/tmp.xcconfig`。`Info.plist` 从这里拿 CodePush 的 key。

# ｜Android

`android/` 是 Gradle 工程。在仓库里执行 `cd android && ./gradlew assembleDebug` 就会编译，不必先打开 Android Studio。`./gradlew` 是仓库自带的 Gradle 启动脚本，用来固定 Gradle 版本。

```text
android/
├── settings.gradle              # 声明这个工程包含哪些目录。autolinking 在这里把第三方库加进来
├── build.gradle                 # 整个 Android 工程的版本：系统 SDK、编译工具、Kotlin
├── gradle.properties            # 开关：JS 引擎、新架构、要打哪些 CPU
├── gradlew                      # 编译命令
├── app/
│   ├── build.gradle             # 这个 App 依赖谁、包名、版本号。autolinking 的结果也加在这里
│   ├── debug.keystore           # 调试签名。Android 安装前要给包签名
│   ├── proguard-rules.pro       # 发布包压缩代码时，哪些类要保留
│   └── src/main/
│       ├── AndroidManifest.xml  # 权限、启动页、进程入口类
│       ├── java/com/rndemo/
│       │   ├── MainApplication.kt   # 进程启动时执行，读取原生模块名单
│       │   └── MainActivity.kt      # 用户看到的页面，负责加载 JS
│       ├── java/com/nativelocalstorage/  # 自己写的原生模块，autolinking 扫不到
│       └── res/                 # 图标、应用名、样式
└── app/build/generated/autolinking/.../PackageList.java
                                 # 扫描生成的原生模块名单，不提交
```

`android/build.gradle` 里写最低支持的 Android 版本（`minSdk`）、用哪套编译工具（`compileSdk`）、原生 C++ 工具链（`ndkVersion`）和 Kotlin 版本。`gradle.properties` 里三个开关：

- `hermesEnabled`：JS 引擎用 Hermes。关掉就换 JSC。
- `newArchEnabled`：用新架构（TurboModule、Fabric）。
- `reactNativeArchitectures`：apk 里带哪些 CPU，例如手机常用的 `arm64-v8a`。

React Native 本体在 `app/build.gradle` 里，从 Maven 拉，版本由 React Native 的 Gradle 插件决定：

```gradle
implementation("com.facebook.react:react-android")
implementation("com.facebook.react:hermes-android")
```

`implementation` 的意思是：编译这个 App 时把后面这个库打进去。
