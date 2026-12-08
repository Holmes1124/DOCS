# 新架构

| 部分              | 做什么                                                                  |
| ----------------- | ----------------------------------------------------------------------- |
| 新的原生模块      | JavaScript 通过 JSI 直接拿着 C++ 对象调用，模块默认用到才加载           |
| 新的渲染器 Fabric | 界面在 C++ 里做成不可变的树，可以同时存在好几棵，布局可以同步读取       |
| 事件循环          | JavaScript 线程按固定顺序处理任务，紧急的用户操作可以打断正在进行的渲染 |
| 去掉 Bridge       | 启动时不再初始化那座异步桥；旧库如果还在，走互操作层                    |

## ｜js环境

手机上的 JavaScript 由 Hermes 执行。它做两件事：构建时把 JavaScript 编译成字节码，运行时在手机上执行这份字节码。

```
发布构建：
index.js
  → Metro 打成一份 JS bundle          见 metro.md
  → Hermes 把这份 bundle 编译成字节码（.hbc）
  → 字节码打进 App
```

开发时没有这一步。App 从 Metro 拉 JS bundle，由手机上的 Hermes 当场执行。

```
改完的 JS（热更新）
  → Metro 打成一份 JS bundle
  → Hermes 编译成字节码（.hbc）
  → 上传到更新服务器
  → 已安装的 App 启动时拉下来，交给 Hermes 执行
```

- 什么是 JIT （Just-In-Time）
  JIT（Just-In-Time）即使编译，是程序跑起来之后才做的编译。引擎先解释执行；某段代码反复跑，就在【运行过程中把它编译成机器码】，之后这段直接跑机器码。

## ｜关于新架构

### 1.快速的 JavaScript/原生接口

> 旧架构通过 JavaScript 与原生之间的异步桥接 进行通信
> 新架构移除了 JavaScript 与原生之间的异步桥接 ，并用 JavaScript 接口（JSI）取而代之

- 什么是 JSI

JSI（JavaScript Interface）是 JavaScript 和原生之间的接口。

- JavaScript 拿着一个 C++ 对象的引用，直接调用它的方法，同一次调用里拿到返回值。
- C++ 也能反过来调用 JavaScript。它拿到这次的 `jsi::Runtime`，取出函数并调用。这个函数可以是全局上的，也可以是 JavaScript 先前传进来的回调。`jsi::Runtime` 只在 JavaScript 线程上使用，原生线程要先把这次调用排过来。

```
  例如一次点击：UI 线程命中对应的 Shadow 节点，由它发出 `topTouchEnd`。C++ 拿到 `jsi::Runtime`，调用 Fiber 上的触摸监听。`Pressable` 据此调用 `onPress(event)`。Shadow 节点把事件送出，函数在 Fiber 上执行。
```

- 模块默认懒加载。第一次调用才创建，启动时不会把所有原生模块放进内存

### 2. 同步布局与副作用

> 旧架构把 Shadow 树和 Yoga 放在单独的 Shadow 线程上。JavaScript 通过异步桥把样式送过去，布局结果再异步送回来，同一次调用里读不到宽高。
> 同步布局：新架构在 Render 阶段用 JSI 同步建好 Shadow 树，Commit 阶段在这棵树上跑 Yoga，把位置和尺寸写在影子节点上。同一次调用里就能读到布局，`useLayoutEffect` 因此能在绘制前量到视图。
> 副作用useLayoutEffect: 执行时布局已经在，能拿到

- useEffect和useLayoutEffect 执行时机

```
Render      记下回调，这时不执行
Commit      Yoga 算布局
Mount       更新原生视图（宿主视图树）
绘制之前     上一次 useLayoutEffect 的清理，然后这次的 useLayoutEffect
绘制
绘制之后     上一次 useEffect 的清理，然后这次的 useEffect
```

`useLayoutEffect` 跑在绘制之前。这时 `ref` 已经指向挂好的原生视图，`measureInWindow` 能同步读到窗口坐标。这里的 `setState` 会在绘制前再走一遍渲染、提交、挂载；（绘制推迟到这次更新做完），屏幕上只出现最后那棵树。

## ｜Fabric 新渲染系统

Fabric 是新的渲染器，其核心原则是将更多渲染逻辑统一到 C++ 中，改善与宿主平台的互操作性，并为 React Native 解锁新能力

### 优势

- **同步测量 React 视图。** 原生页面里嵌着一块 React Native 根视图时，外层布局问这块要宽高，同一次布局里就能拿到，并按这个尺寸摆好。  
  旧架构的布局在 Shadow 线程上异步算，结果要过桥回来。这次布局等不到，先按错误尺寸摆上，再跳一次。
- **多优先级。** 事件分优先级。滑动、滑块是连续的低优先级事件：JavaScript 线程上的渲染会被打断，新状态合并进去，渲染继续在 JavaScript 线程上跑。中间值不必各画一帧。
  旧架构一次渲染不能停。下一次滑动回调要等这次渲染和过桥都结束。
- **同步事件。** 点击、按键是高优先级事件。处理函数和它引起的 Render、Commit、Mount 留在 UI 线程上，这次事件里做完，界面当次更新。已经有渲染在进行时，这次点击会把它停掉。  
  旧架构点击只把消息推进 Bridge。Render 在 JavaScript 线程，Commit 在 Shadow 线程，Mount 要等 UI 线程的下一次循环。
- **Suspense。** 数据还没到时，用组件声明等待中的界面，到了再换成内容。等待可以标成低优先级，不挡住已经在屏幕上的交互。
  旧架构的渲染不能中途停。加载中要自己用 state 在转圈和内容之间切换。
- **并发特性。** `startTransition` 把一次更新标成低优先级。渲染进行到一半，来了更新的输入，React 丢掉已经过时的那次，转去处理新的。滑块从 1 拖到 800，中间那些棵树不会都画出来；途中的点击可以先画。
  旧架构渲染一旦开始就做完，不能把这次渲染让给更高优先级的点击。
- **类型安全。** 组件和模块的接口写在 Spec 里，Codegen 据此生成 C++ 结构。JavaScript 和宿主对不上时，编译失败。
  旧架构参数过桥时是一份动态的 JSON，类型不对要到运行时才暴露。
- **共享 C++ 核心。** Shadow 树、Yoga、视图扁平化是一份 C++，Android 和 iOS 用同一套。
  旧架构的阴影节点和布局调度两边各写一份，行为容易不一致。
- **宿主平台互操作性。** 布局计算同步，并且线程安全。把原生控件嵌进 React Native，或者原生框架要求当场拿到尺寸时，这次调用里就能给。
  旧架构要等异步布局回来，嵌进去的控件会先按错误尺寸摆，再跳一次。
- **视图扁平化。** 只做布局、自己不画内容的节点，在挂载时被合并掉，少创建底层宿主视图。屏幕上的像素不变。
  旧架构里一个节点往往对应一个原生视图。层级深时，Android 上创建视图的开销明显。
- **更快的启动。** 宿主组件和 Turbo 模块默认第一次用到才创建，启动时不把全部放进内存。
  旧架构启动时初始化 Bridge，并把原生模块注册进来。
- **减少序列化。** JavaScript 通过 JSI 直接读写 C++对象。props 按 Spec 放进 C++ 结构，调用里直接传递。
  旧架构每次通信都要把参数收成 JSON，拷到另一侧再解析。

### 渲染流水线

**1. Render**

- 执行组件得到元素树。元素只在这次调用里存在，`workLoop` 把它收成 `workInProgress` 这棵 Fiber。
- 宿主组件（`View`、`Text`）在 `completeWork` 里通过 JSI 同步建出 Shadow 节点，指针留在 `stateNode.node`。函数组件不建。这一步还没有布局，`frame` 要等 Commit。
- 更新时，没变的 Fiber 和 Shadow 节点由旧树和新树共用，只克隆变了的那一条到根的路径。

```js

{ // View 的 Fiber
  tag: 5,
  type: "RCTView",
  memoizedProps: { style: { flex: 1 } },
  stateNode: { node: viewShadowNode }, // JSI 握着的 C++ 指针
  child: textFiber,
  return: screenFiber,
}


{ // ViewShadowNode。children_ 里是 Text 的影子节点
  props_: { flex: 1 },
  children_: [textShadowNode],
  layoutMetrics_: { frame: { width: -1, height: -1 } },
  yogaNode_: {},
  family_: { tag, eventEmitter, instanceHandle }, // instanceHandle 指回这个 View 的 Fiber
}

workLoop(hostRoot); // 得到 workInProgress。宿主组件在 completeWork 里同步建 Shadow 节点
```

**2. Commit**

- **布局计算。** Yoga 给每个 Shadow 节点算出位置和尺寸，写进 `layoutMetrics_.frame`。多数计算在 C++ 里做完。`Text`、`TextInput` 的尺寸跟平台字体有关，Yoga 会同步调回宿主去量。
- **树提升（新树 → 下一棵树）。** 新的 Shadow 树写成「下一棵要挂上的树」。同一次提交里，Fiber 的 `root.current` 随后换成 `finishedWork`。这一步一旦开始就会做完。
  > 提交在 Js线程时，挂载排到 UI 线程的下一轮；提交已经在 UI 线程时，挂载在同一条线程上接着做完。

**3. Mount**

把已经带好布局的 Shadow 树落到宿主视图上（这里的树都指shadow树）：

1. **树差异比较：**在 C++ 里对比「先前渲染的树」和「下一棵树」，得到 `createView`、`updateView`、`removeView`、`deleteView`。
   > 视图扁平化发生在这一步。
2. **树提升（下一棵树 → 已渲染树）：**把「下一棵树」提升成「先前渲染的树」，下一次 diff 对着它比。
3. **视图挂载：**在 UI 线程上把这组操作应用到 `UIView` 或 Android `View`。只能在ui线程处理

第一次渲染没有「已经画出来的树」，diff 的结果是把整棵宿主树创建出来。

> Commit 在 Js线程时，Mount 排到 UI 线程的下一次循环。Commit 已经在 UI 线程时，Mount 就在同一条线程上接着做完。

### React Native 渲染器状态更新

影子节点上的 `props_` 来自 React。`state_` 由宿主视图自己写，不经过 `setState`，也不改 Fiber。滚动、文本输入才有，普通 `View` 没有。

渲染器会多次重试该 _C++ State_ 更新，直到某次提交成功。这可以防止事实来源冲突和竞态

它【跳过 Render】，但影子树不可变，仍要克隆这个节点再提交，`measure` 和列表裁剪才能读到新值。手指把 `ScrollView` 滑到 `y: 120` 时，UI 线程把 `contentOffset` 写成这个值。屏幕已经由原生视图移好了，这次提交不再重画滑过的内容

`setNativeProps` 改的是 props，同样跳过 Render 并提交，让视图现在就变。另一份记在 `ShadowNodeFamily` 上，避免下次 `setState` 用元素里的旧值盖掉。

### 线程模型

- UI 线程 （通常称为主线程）：唯一可以操作宿主视图的线程。响应宿主视图交互事件
- JavaScript 线程 ：React 的渲染阶段以及布局都在此线程上执行

| 渲染场景                                               | 走法                                                             |
| ------------------------------------------------------ | ---------------------------------------------------------------- |
| JS 线程中渲染：平时                                    | Render 和 Commit 在 Js 线程，Mount 排到 UI 线程的下一次循环      |
| 离散事件（高优先级事件）中断：点击、按键               | 整条流水线留在 UI 线程上做完，界面当次更新                       |
| 默认事件或者连续事件（低优先级事件）中断：滑动中的滑块 | 打断正在进行的 Render，把状态合并进去，Render 继续在 Js 线程上跑 |
| C++ 状态更新（渲染器状态更新）：滚动、文本输入         | 从 UI 线程直接改 Shadow 节点，跳过 React 的 Render               |

## ｜原生部分

业务里要新增的原生能力分两种。没有界面的，做成 Turbo 原生模块。有界面、要出现在组件树里的，做成 Fabric 原生组件。两边都从一份 Spec 出发，由 Codegen 在编译 App 时生成胶水代码。

### Spec

Spec 是用 TypeScript 或 Flow 写的接口，描述模块或组件的 API。Codegen 以它为准生成样板，手写的原生代码去实现生成出来的基类或协议。

Codegen 的脚本在 `react-native` 包里，编 iOS 或 Android 时自动跑。它从 `package.json` 的 `codegenConfig.jsSrcsDir` 往下找 Spec 文件，先生成 C++胶水，再生成 Android 的 Java 和 iOS 的 Objective-C++。

`RnDemo` 的配置：

```json
"codegenConfig": {
  "name": "NativeLocalStorageSpec",
  "type": "modules",
  "jsSrcsDir": "specs",
  "android": {
    "javaPackageName": "com.nativelocalstorage"
  },
  "ios": {
    "modulesProvider": {
      "NativeLocalStorage": "RCTNativeLocalStorage"
    }
  }
}
```

`type` 为 `modules` 表示这些 Spec 是 Turbo 模块。`jsSrcsDir` 指向 `specs/`。Android 生成的类放在包名 `com.nativelocalstorage` 下。iOS 的 `modulesProvider` 把模块名 `NativeLocalStorage` 对应到类 `RCTNativeLocalStorage`。

`specs/NativeLocalStorage.ts`：

```ts
import type { TurboModule } from "react-native";
import { TurboModuleRegistry } from "react-native";

export interface Spec extends TurboModule {
  setItem(value: string, key: string): void;
  getItem(key: string): string | null;
  removeItem(key: string): void;
  clear(): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>("NativeLocalStorage");
```

`TurboModuleRegistry.getEnforcing` 按名字取出模块。原生侧没注册这个名字时，调用会直接失败。

Android 上生成的抽象类在 `android/app/build/generated/source/codegen/.../NativeLocalStorageSpec.java`。`getItem` 因为返回值不是 `void` 也不是 `Promise`，被标成同步方法。业务模块 `NativeLocalStorageModule` 继承这个类，实现四个方法。

### Turbo 原生模块

Turbo 原生模块是没有界面的原生库。持久存储、通知、网络状态这类能力，在 JavaScript 里就是函数和对象。

> 示例：开发原生持久化存储 NativeLocalStorage:

1. 编写接口规范Spec；

```tsx
// specs/NativeLocalStorage.ts
import type { TurboModule } from "react-native";
import { TurboModuleRegistry } from "react-native";

export interface Spec extends TurboModule {
  setItem(value: string, key: string): void;
  getItem(key: string): string | null;
  removeItem(key: string): void;
  clear(): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>("NativeLocalStorage");
```

2. Codegen工具根据此生成平台特定的【协议接口】和样板代码

- 首先修改packadge.json里的codegenConfig

```tsx
{
  "codegenConfig": { // Codegen工具根据此生成平台特定的接口和样板代码
  "name": "NativeLocalStorageSpec",
  "type": "modules",
  "jsSrcsDir": "specs",
  "android": {
  "javaPackageName": "com.nativelocalstorage"
  }
  },
  "dependencies": {}
}
```

- ios端生成代码 NativeLocalStorageSpec：

```bash
cd ios
bundle install
bundle exec pod install
```

```h
/ios/build/generated/ios/ReactCodegen/NativeLocalStorageSpec/NativeLocalStorageSpec.h
// 头文件，给原生实现看的契约。声明协议 NativeLocalStorageSpec（setItem / getItem / removeItem / clear），
// 业务类 RCTNativeLocalStorage 实现它。同时声明 C++ 类 NativeLocalStorageSpecJSI，供 JSI 侧持有这个模块。

/ios/build/generated/ios/ReactCodegen/NativeLocalStorageSpec/NativeLocalStorageSpec-generated.mm
// 实现文件，JS 到 ObjC 的接线。构造函数把方法名登记进 methodMap_（方法名、参数个数、host function），
// host function 再经 invokeObjCMethod 按 selector 调到协议方法上。这段样板由 Codegen 生成，不用手写。
```

- android端生成代码 NativeLocalStorageSpec

```bash
cd android
./gradlew generateCodegenArtifactsFromSchema
```

```java
/android/app/build/generated/source/codegen/java/com/nativelocalstorage/NativeLocalStorageSpec.java
// 抽象基类，对应 specs/NativeLocalStorage.ts。业务模块继承它，实现 setItem / getItem / removeItem / clear。
// getName() 固定返回 "NativeLocalStorage"。getItem 标了 isBlockingSynchronousMethod，因为 Spec 直接返回 string | null，不是 Promise。

/android/app/build/generated/source/codegen/java/com/nativelocalstorage/NativeSampleModuleSpec.java
// 同一套生成结果里的另一个模块，对应 specs/NativeSampleModule.ts，只声明 reverseString。
// Android 按模块各出一个 Java 文件；iOS 把两个 Spec 收进同一个伞头文件。
```

3. 使用 Turbo Native Module 编写应用程序代码

```tsx
// App.tsx
import NativeLocalStorage from "./specs/NativeLocalStorage";
const storedValue = NativeLocalStorage?.getItem("myKey");
```

4. 编写你的原生平台代码，【实现上面的协议接口】
   > 4.1 ios （NSUserDefaults来实现）

- 新建文件
  - /ios/NativeLocalStorage/RCTNativeLocalStorage.h  
    头文件object c 集成NativeLocalStorageSpec接口协议
  - /ios/NativeLocalStorage/RCTNativeLocalStorage.mm
    object c++ ,实现RCTNativeLocalStorage.h， 借助原生NSUserDefaults实现
- 在在应用中注册原生模块

```tsx
// packadge.json
 "codegenConfig": {
     "name": "NativeLocalStorageSpec",
     "type": "modules",
     "jsSrcsDir": "specs",
     "android": {
       "javaPackageName": "com.nativelocalstorage"
     },
     "ios": {
        "modulesProvider": { // 新增
          "NativeLocalStorage": "RCTNativeLocalStorage"
        }
     }
   }
```

```bash
bundle exec pod install # 再次codgen生成
```

/ios/build/generated/ios/ReactCodegen/RCTModuleProviders.mm

```tsx
// 模块登记
// TurboModuleRegistry.getEnforcing的name调用,会查找RCTModuleProviders.mm 里的 moduleMapping
   NSDictionary<NSString *, NSString *> * moduleMapping = @{
      		@"NativeLocalStorage": @"RCTNativeLocalStorage",
    }
```

> 4.2 android （SharedPreferences来实现）
> 新建修改文件

- /android/app/src/main/java/com/nativelocalstorage/NativeLocalStorageModule.kt
  实现NativeLocalStorageSpec
- /android/app/src/main/java/com/nativelocalstorage/NativeLocalStoragePackage.kt
  ```java
   // 模块登记
   // TurboModuleRegistry.getEnforcing的name调用，会查找packageModuleInfos里的ReactModuleInfo表
   override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      NativeLocalStorageModule.NAME to ReactModuleInfo(
        name = NativeLocalStorageModule.NAME,  // TurboModuleRegistry.getEnforcing 用的名字
        className = NativeLocalStorageModule.NAME,
        canOverrideExistingModule = false,
        needsEagerInit = false,
        isCxxModule = false,
        isTurboModule = true
      )
    )
  }
  ```
- android/app/src/main/java/com/turobmoduleexample/MainApplication.kt

```java
import com.nativelocalstorage.NativeLocalStoragePackage

class MainApplication : Application(), ReactApplication {
  override val reactNativeHost: ReactNativeHost =
      object : DefaultReactNativeHost(this) {
        override fun getPackages(): List<ReactPackage> =
            PackageList(this).packages.apply {
              // 应用启动时 MainApplication, 执行add(NativeLocalStoragePackage())，ReactPackageTurboModuleManagerDelegate 遍历包列表，调用 getReactModuleInfoProvider()，把返回的表放进 packageModuleInfos
              add(NativeLocalStoragePackage())
            }
      }
}
```

### c++模块

纯 C++ 模块把同一份实现交给 iOS 和 Android。Spec 和 Codegen 不变，业务类继承生成的 `NativeXxxCxxSpec`。JavaScript 调进来走这个类的 `methodMap_`，直接进 C++ 方法，不经过 ObjC 协议，也不经过 Java 抽象类。

`RnDemo` 用已有的 `specs/NativeSampleModule.ts`（`reverseString`）。`codegenConfig.name` 是 `NativeLocalStorageSpec`，所以这个类和 `NativeLocalStorageCxxSpec` 写在同一个生成头里。

```h
/ios/build/generated/ios/ReactCodegen/NativeLocalStorageSpecJSI.h
// NativeSampleModuleCxxSpec 的构造函数把 reverseString 登记进 methodMap_（1 个参数，__reverseString）。
// __reverseString 经 bridging::callFromJs 调到子类的 reverseString。第一个参数是 jsi::Runtime&，后面才是 Spec 里的 input。
```

- 新建文件
  - /shared/NativeSampleModule.h
  - /shared/NativeSampleModule.cpp

```cpp
// NativeSampleModule.h
#pragma once

#include <NativeLocalStorageSpecJSI.h>
#include <ReactCommon/CallInvoker.h>
#include <memory>
#include <string>

namespace facebook::react {

class NativeSampleModule : public NativeSampleModuleCxxSpec<NativeSampleModule> {
 public:
  NativeSampleModule(std::shared_ptr<CallInvoker> jsInvoker);

  std::string reverseString(jsi::Runtime& rt, std::string input);
};

} // namespace facebook::react
```

```cpp
// NativeSampleModule.cpp
#include "NativeSampleModule.h"

namespace facebook::react {

NativeSampleModule::NativeSampleModule(std::shared_ptr<CallInvoker> jsInvoker)
    : NativeSampleModuleCxxSpec(std::move(jsInvoker)) {}

std::string NativeSampleModule::reverseString(jsi::Runtime& /*rt*/, std::string input) {
  return std::string(input.rbegin(), input.rend());
}

} // namespace facebook::react
```

构造函数转给 `NativeSampleModuleCxxSpec`，那里把模块名固定成 `kModuleName`（`"NativeSampleModule"`），并填好 `methodMap_`。`reverseString` 返回 `std::string`，bridging 再把它变成 JavaScript 字符串。

> 4.1 ios

`shared` 加进 Xcode 工程，`.cpp` 才会编进 App。登记方式和 `RCTNativeLocalStorage` 一样，仍走 `modulesProvider`。Provider 自己不实现 `reverseString`，`getTurboModule:` 里创建 C++ 对象。

```objc
// ios/NativeSampleModuleProvider.h
@interface NativeSampleModuleProvider : NSObject <RCTModuleProvider>
@end

// ios/NativeSampleModuleProvider.mm
- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params {
  return std::make_shared<facebook::react::NativeSampleModule>(params.jsInvoker);
}
```

```json
"ios": {
  "modulesProvider": {
    "NativeLocalStorage": "RCTNativeLocalStorage",
    "NativeSampleModule": "NativeSampleModuleProvider"
  }
}
```

```bash
bundle exec pod install
```

`pod install` 再生成 `RCTModuleProviders.mm`，`moduleMapping` 里多一对 `"NativeSampleModule": @"NativeSampleModuleProvider"`。`TurboModuleRegistry.getEnforcing("NativeSampleModule")` 找到这个 Provider，`getTurboModule:` 返回 `NativeSampleModule`，随后 `reverseString` 进 C++。

> 4.2 android

Android 用 CMake 编 `shared/NativeSampleModule.cpp`。把 `react-native` 里的 `ReactAndroid/cmake-utils/default-app-setup/CMakeLists.txt` 和 `OnLoad.cpp` 拷到 `android/app/src/main/jni/`，CMake 加上这份源码，`android/app/build.gradle` 的 `android` 块指向它：

```cmake
# android/app/src/main/jni/CMakeLists.txt
target_sources(${CMAKE_PROJECT_NAME} PRIVATE ../../../../../shared/NativeSampleModule.cpp)
target_include_directories(${CMAKE_PROJECT_NAME} PUBLIC ../../../../../shared)
```

```groovy
externalNativeBuild {
    cmake {
        path "src/main/jni/CMakeLists.txt"
    }
}
```

模块登记写在 `OnLoad.cpp` 的 `cxxModuleProvider`。`JNI_OnLoad` 把这个函数交给 `DefaultTurboModuleManagerDelegate::cxxModuleProvider`。

```cpp
// android/app/src/main/jni/OnLoad.cpp
if (name == NativeSampleModule::kModuleName) {
  return std::make_shared<NativeSampleModule>(jsInvoker);
}
return autolinking_cxxModuleProvider(name, jsInvoker);
```

`TurboModuleRegistry.getEnforcing("NativeSampleModule")` 进 `TurboModuleManager::getTurboModule`，先问 `cxxModuleProvider`。这里按 `kModuleName` 返回 C++ 对象。找不到才落到 `packageModuleInfos` 里的 Kotlin 模块。

### Fabric 原生 UI 组件

Fabric 原生组件是一块原生平台视图，在 JavaScript 里当成 React 组件来用。`View`、`Text` 就是框架自己的 Fabric 组件。业务要包一个原生控件（地图、视频画面、某个只有原生才有的视图）时，走这一条。

它和 Turbo 模块的差别在于要进入渲染流水线：有 Shadow 节点、参与 Yoga 布局、在 Mount 时变成宿主视图。Turbo 模块只有函数调用，不出现在这棵树上。

Spec 用 `codegenNativeComponent` 声明，`codegenConfig.type` 写成 `components`。props 生成 C++ 结构体，和 JavaScript 对不上时编译失败。事件用回调 props 从原生送回 JavaScript。需要主动调原生视图的方法（类似 `scrollTo`）时，在 Spec 里声明命令。

一块只显示文字、并能把点击送回 JavaScript 的组件，Spec 长这样：

```ts
import type { ViewProps, HostComponent } from "react-native";
import type { DirectEventHandler } from "react-native/Libraries/Types/CodegenTypes";
import codegenNativeComponent from "react-native/Libraries/Utilities/codegenNativeComponent";

type PressEvent = { value: string };

export interface NativeProps extends ViewProps {
  text?: string;
  onPress?: DirectEventHandler<PressEvent>;
}

export default codegenNativeComponent<NativeProps>(
  "RNDemoCustomView",
) as HostComponent<NativeProps>;
```

`RnDemo` 里还没有这种组件，上面只是 Spec 的形状。真正落地时，Android 实现生成出来的 ViewManager 规格，iOS 实现生成出来的组件协议，并在 `codegenConfig` 里改成 `components`。编译时 Codegen 会再生一份 C++ 和平台侧的样板，和 Turbo 模块是同一套流程。

## ｜ RN里合成事件

`onTouchStart`、`onScroll` 写在 JSX 里，协调之后留在宿主 Fiber 的 `memoizedProps` 上。换成新函数不用重新绑到宿主视图，下次事件读的就是这份。

|                  | Web                               | RN                                                                       |
| ---------------- | --------------------------------- | ------------------------------------------------------------------------ |
| 监听放哪         | 宿主 Fiber 的 `memoizedProps`     | 同样在 `memoizedProps`                                                   |
| 原生事件从哪进来 | 浏览器冒泡到 `#root` 上唯一的监听 | 根视图做命中测试，由那块 Shadow 的 `family_.eventEmitter` 发出           |
| 沿哪棵树派发     | 顺着 Fiber `return`，先捕获再冒泡 | 冒泡类同样走 `return`。直接类只调命中的那个 Fiber                        |
| 点击那一下       | `onClick` 就是这次合成事件        | 原生发出 `topTouch*`。`onPress` 由 `Pressable` 在 responder 协商之后调用 |
| 拦住外层         | `stopPropagation`                 | `onTouch*` 用 `stopPropagation`。外层 `onPress` 靠 responder，内层先认领 |
| 默认行为         | `preventDefault` 取消跳转、提交   | 滚动接手是 `ScrollView` 成为 responder                                   |

根视图接住这次触摸（iOS 上是 `RCTSurfaceTouchHandler`）。命中测试找到那块宿主视图，用 tag 找到 Shadow 节点。`family_.eventEmitter` 交出一份 `RawEvent`：类型、`nativeEvent`、类别（离散或连续）。`family_.instanceHandle` 指回这块 View 的 Fiber，派发从这里开始。

平台把这次触摸交给命中的那块视图。捕获和冒泡是派发时顺着 `return` 收集出来的。`onScroll`、`onLayout` 只调命中的那个 Fiber。

挂载时只做布局的节点会被扁平化，命中落在还留着的宿主视图上。带触摸监听的节点会留在宿主树上，tag 才能指回这块 Fiber。

旧架构把这份触摸推进 Bridge，JS 里 `receiveTouches` 再交给 EventPluginHub。新架构由 `EventEmitter` 交到 `instanceHandle`。离散事件留在 UI 线程上，把这次监听和它引起的渲染一起做完。

```
手指落下
  → 根视图命中这块宿主视图
  → family_.eventEmitter 发出 topTouchStart（离散）
  → family_.instanceHandle 找到 Fiber
  → 收集 onTouchStartCapture、onTouchStart
  → 先捕获（外到内），再冒泡（内到外）
  → responder 协商，Pressable 调用 onPress

滚动
  → ScrollView 的 eventEmitter 发出 topScroll（连续）
  → 只调用这块 Fiber 的 onScroll
  → contentOffset 同时写进影子节点的 state_，不经过 onScroll 里的 setState
```

### 派发

组件在 ViewConfig 里登记事件。冒泡类给出捕获、冒泡两个 prop 名。直接类只有一个 `registrationName`。自定义 Fabric 组件 Spec 里的 `DirectEventHandler` 走直接类：原生侧自己 `dispatchEvent`，只调用这个组件 props 里的函数，不经过 `Pressable`。

```tsx
const viewConfig = {
  bubblingEventTypes: {
    topTouchStart: {
      phasedRegistrationNames: {
        bubbled: "onTouchStart",
        captured: "onTouchStartCapture",
      },
    },
  },
  directEventTypes: {
    topLayout: { registrationName: "onLayout" },
    topScroll: { registrationName: "onScroll" },
  },
};

function propNames(topLevelType) {
  const bubbling = viewConfig.bubblingEventTypes[topLevelType];
  if (bubbling) return bubbling.phasedRegistrationNames; // { bubbled, captured }
  const direct = viewConfig.directEventTypes[topLevelType];
  if (direct) return { direct: direct.registrationName };
  return null;
}

function SyntheticEvent(nativeEvent) {
  return {
    nativeEvent, // 沿途复用这一份。locationX / locationY 相对被命中的组件，pageX / pageY 相对屏幕
    target: nativeEvent.target, // 命中组件的 tag，沿途不变
    type: nativeEvent.type,
    currentTarget: null, // 每次调用前改成这一层
    stopped: false,
    stopPropagation() {
      this.stopped = true; // 这次派发里，后面的父 Fiber 不再调用
    },
    preventDefault() {
      // 标记留在事件上。滚动不靠它停
    },
  };
}

function collect(fiber, propName) {
  const list = [];
  while (fiber) {
    const listener = fiber.memoizedProps?.[propName];
    // stateNode 在上面的 Fiber 草稿里是 { node }。坐标读 event.nativeEvent
    if (listener) list.push({ listener, currentTarget: fiber.stateNode });
    fiber = fiber.return; // 从命中的组件走到外层，队列里是内到外
  }
  return list;
}

function run(event, list, fromOutside) {
  const start = fromOutside ? list.length - 1 : 0;
  const step = fromOutside ? -1 : 1;
  for (let i = start; i >= 0 && i < list.length && !event.stopped; i += step) {
    event.currentTarget = list[i].currentTarget;
    list[i].listener(event);
  }
}

function dispatch(nativeEvent, fiber, names) {
  const event = SyntheticEvent(nativeEvent);
  if (names.direct) {
    const listener = fiber.memoizedProps?.[names.direct];
    if (!listener) return;
    event.currentTarget = fiber.stateNode;
    listener(event); // onScroll、onLayout 不到父节点
    return;
  }
  run(event, collect(fiber, names.captured), true); // 外到内
  run(event, collect(fiber, names.bubbled), false); // 内到外。捕获里 stopPropagation 后，stopped 让这段停住
}

function onNativeEvent(shadowNode, topLevelType, nativeEvent) {
  // 调用方由类别选定，这里不再分支：
  //   离散 topTouchStart：UI 线程上进来。返回前 Render、Commit、Mount 已做完
  //   连续 topScroll：排到 JS 线程。同目标的前一笔被丢掉，进行中的 Render 被打断
  const fiber = shadowNode.family_.instanceHandle;
  const names = propNames(topLevelType);
  if (!names || !fiber) return;
  dispatch(nativeEvent, fiber, names);
}
```

### stopPropagation 和 responder

`stopPropagation` 停的是这次 `onTouch*` 沿 Fiber 还没走到的监听。平台上的手势还在。外层 `Pressable` 的 `onPress` 也不是靠这段冒泡调到的。

谁拿到手指，由 responder 在同一条 `return` 链上协商。捕获阶段外层先被问。没有人认领时，再从内向外问。

```tsx
function claimResponder(fiber, nativeEvent) {
  const chain = [];
  for (let node = fiber; node; node = node.return) chain.push(node); // 内到外

  for (let i = chain.length - 1; i >= 0; i--) {
    const ask = chain[i].memoizedProps?.onStartShouldSetResponderCapture;
    if (ask?.(nativeEvent)) return chain[i]; // 外层先认领，内层不再问
  }
  for (let i = 0; i < chain.length; i++) {
    const ask = chain[i].memoizedProps?.onStartShouldSetResponder;
    if (ask?.(nativeEvent)) return chain[i]; // 内层先认领
  }
  return null;
}

// 成为 responder 之后，移动和抬起先给这块 Fiber。Pressable 在这里调用 props
function onResponderGrant(event) {
  props.onPressIn?.(event);
}
function onResponderRelease(event) {
  props.onPressOut?.(event);
  if (inside && !longPressed) props.onPress?.(event); // 长按已经触发时，松手不再调用 onPress
}
```

`Pressable` 可用时让 `onStartShouldSetResponder` 返回 true。嵌套两层时内层先被问到，这次 `onPress` 由内层调用。外层要先拿走，写 `onStartShouldSetResponderCapture`。

手指移动超过滚动阈值，`ScrollView` 用 `onMoveShouldSetResponder` 申请成为 responder。当前这块的 `onResponderTerminationRequest` 返回 true，手势转走，这次按下不再调用 `onPress`。
