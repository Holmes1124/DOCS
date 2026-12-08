# 开发 Android

给写过 React / Vue 的人。新项目用 **Kotlin + Jetpack Compose**：界面是函数，状态一变就重绘，和组件式前端最接近。XML 布局是旧写法，入门可以先不管。

工具只装一个：**Android Studio**。它自带 JDK、Android SDK、模拟器，不用单独装 Kotlin。

新建项目：`New Project` → `Empty Activity` → Language 选 Kotlin，Build configuration 选 Kotlin DSL（`.kts`）。Minimum SDK 选 API 24（Android 7）就够覆盖绝大多数手机。

点绿色三角运行。第一次会下载模拟器系统镜像，比较慢。桌面图标能打开、屏幕上有 Hello 字样，环境就通了。

## 和 Web 怎么对应

| Web | Android |
| --- | --- |
| HTML + React 组件 | `@Composable` 函数 |
| CSS / `style` / `className` | `Modifier`（尺寸、间距、背景、点击叠在一起） |
| `useState` | `remember { mutableStateOf(...) }` |
| 状态提到组件外、旋转不丢 | `ViewModel` |
| `package.json` + 构建配置 | `build.gradle.kts` + `libs.versions.toml` |
| `npm install` | Android Studio 的 Sync（或 `./gradlew`） |
| `index.html` 入口 | `AndroidManifest.xml` 里带 `MAIN` / `LAUNCHER` 的 Activity |
| 路由 | Navigation Compose（一个页面一个 `@Composable`） |
| `fetch` / axios | Retrofit 或 Ktor，配协程 |
| `localStorage` | DataStore（简单键值）；老代码里常见 SharedPreferences |
| 静态图、文案 | `res/`，代码里用 `R.drawable.xxx`、`R.string.xxx` |
| 浏览器刷新 | 改 Kotlin 要重新编译安装；只改 Compose 有时能用 Live Edit |

一个 App 在系统里是一个进程。用户从桌面点进来，系统创建 **Activity**（一块全屏窗口），Activity 里再调用 `setContent { }` 画出 Compose 界面。Activity 相当于「这个窗口的宿主」，真正的 UI 写在 `@Composable` 里。

## Kotlin：只记和 JS 不一样的

类型写在名字后面，语句末尾分号可省。

```kotlin
val name: String = "ada"   // 像 const，不能重新赋值
var count: Int = 0         // 像 let，可以改
count = 1

fun greet(name: String): String {
    return "Hello $name"   // 字符串模板，相当于 `Hello ${name}`
}
```

能推断类型时可以不写：`val name = "ada"`。

空值必须声明。这是和 JS 差别最大的一点。

```kotlin
var title: String = "ok"
// title = null            // 编译不过

var titleOrNull: String? = "ok"
titleOrNull = null
val length = titleOrNull?.length ?: 0   // 空就用 0，像 ?? 
```

`?.` 是可选链，`?:` 是默认值，`!!` 是「我保证不是空」（空了就崩，少用）。

函数是 `fun`。只有一个表达式时可以省掉函数体：

```kotlin
fun double(n: Int) = n * 2
```

`if` 是表达式，能当返回值。分支用 `when`，覆盖枚举时编译器会检查有没有漏。

```kotlin
val label = when (count) {
    0 -> "空"
    in 1..9 -> "几个"
    else -> "很多"
}
```

数据类用来装字段，自动有 `equals`、`copy`、解构。接口和类型用 `data class` 代替 TS 的 `type` / `interface`（行为接口仍用 `interface`）。

```kotlin
data class Todo(val id: String, val title: String, val done: Boolean = false)

val next = todo.copy(done = true)   // 不改原来的，像展开对象
```

集合默认不可变，要改就用 `mutableListOf`。

```kotlin
val items = listOf("a", "b")
val editable = mutableListOf("a")
editable.add("b")

val upper = items.map { it.uppercase() }   // it 是单个参数的默认名字
```

Lambda 用花括号。作为最后一个参数时，可以放到括号外面，读起来像 React 的 `children`：

```kotlin
Button(onClick = { count++ }) {
    Text("加一")
}
```

没有 `new`。`object` 是单例。`companion object` 里的东西用类名调用，接近静态方法。

异步不用 Promise，用**协程**。`suspend` 函数只能在协程里调用，写法是同步的，线程会被挂起而不是卡住。

```kotlin
viewModelScope.launch {
    val user = api.getUser()   // suspend，看起来像同步
    name = user.name
}
```

网络、数据库不要直接写在点击回调里硬等。点一下启动协程，结果写回状态，界面自己刷新。

## 最小应用里这几行在干什么

Android Studio 生成的入口大致是这样（包名随你填的应用名变）：

```kotlin
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MyAppTheme {
                Greeting(name = "Android")
            }
        }
    }
}

@Composable
fun Greeting(name: String) {
    Text(text = "Hello $name!")
}
```

- `MainActivity`：这个窗口。`onCreate` 在窗口第一次创建时跑，相当于页面加载。
- `setContent { }`：把 Compose 树挂到这个窗口上，相当于 `root.render(<App />)`。
- `@Composable`：这个函数是 UI。里面可以再调别的 `@Composable`。不要在里面做耗时工作，它会因为状态变化反复执行，和 React 函数组件一样。
- `MyAppTheme`：颜色、字体。对应全局 CSS 变量。
- `Greeting` 是普通函数，参数就是 props。

改成一个计数器就能把状态跑通。可以直接替换 `Greeting`：

```kotlin
@Composable
fun Counter() {
    var count by remember { mutableStateOf(0) }

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(text = "$count", style = MaterialTheme.typography.displayMedium)
        Button(onClick = { count++ }) {
            Text("加一")
        }
    }
}
```

`remember` 让这个值在重组（重绘）之后还在。没有它，每次点按钮函数重跑，`count` 又变回 0。`by` 是委托，这样 `count++` 会改到状态上并触发重绘；不用 `by` 就要写 `count.value++`。

`Column` 是纵向 flex，`Row` 是横向，`Box` 是叠在一起（类似 `position` 叠层）。`Modifier` 链式调用，顺序有意义：先 `padding` 再 `clickable`，点的是含内边距的区域。

在 `setContent` 里把 `Greeting(...)` 换成 `Counter()` 再运行。

旋转屏幕时 Activity 会销毁重建，`remember` 里的数字会丢。要活过旋转，用 `rememberSaveable { mutableIntStateOf(0) }`。真正的业务状态放到 `ViewModel`：界面被系统杀掉重建时，ViewModel 还在，直到用户离开这个页面。

```kotlin
class CounterViewModel : ViewModel() {
    var count by mutableIntStateOf(0)
        private set

    fun inc() {
        count++
    }
}

@Composable
fun Counter(vm: CounterViewModel = viewModel()) {
    Button(onClick = { vm.inc() }) {
        Text("${vm.count}")
    }
}
```

依赖里需要 `androidx.lifecycle:lifecycle-viewmodel-compose`。模板工程一般已经带了。

## 目录结构

新建完是这种形状（无关紧要的 IDE 文件略掉）：

```text
MyApp/
├── settings.gradle.kts          # 这个工程包含哪些模块
├── build.gradle.kts             # 根工程：声明用哪些插件，一般不写依赖
├── gradle.properties            # Gradle 内存、AndroidX 开关等
├── gradle/
│   ├── libs.versions.toml       # 依赖版本表，相当于集中管理的 package 版本
│   └── wrapper/                 # 固定 Gradle 版本，同事不用自己装
├── gradlew                      # 命令行构建入口（macOS / Linux）
├── local.properties             # 本机 SDK 路径，已在 .gitignore，不要提交
├── app/
│   ├── build.gradle.kts         # 这个 App 的 SDK 版本、applicationId、依赖
│   ├── proguard-rules.pro       # 发布包混淆规则，入门先不用改
│   └── src/
│       ├── main/
│       │   ├── AndroidManifest.xml
│       │   ├── kotlin/com/example/myapp/
│       │   │   ├── MainActivity.kt
│       │   │   └── ui/theme/    # 颜色、字体、Theme
│       │   └── res/             # 资源，会生成 R 类
│       │       ├── drawable/    # 矢量图、普通图片
│       │       ├── mipmap-*/    # 应用图标（多分辨率）
│       │       └── values/      # strings.xml、colors.xml、themes.xml
│       ├── test/                # 单元测试，跑在电脑上，不需要手机
│       └── androidTest/         # 装到设备上跑的 UI 测试
└── build/                       # 编译产物，不要改，不要提交
```

源码目录有的模板叫 `java/`，有的叫 `kotlin/`。两边 Gradle 都会编译，新项目用 `kotlin/` 即可。后面的 `com/example/myapp` 必须和包名一致，这是目录，不是随便起的文件夹。

### 三个 Gradle 文件各管一件事

`settings.gradle.kts` 决定「仓库去哪拉、工程名叫什么、包含哪个模块」。默认只有 `:app`。以后加一个纯 Kotlin 的公共库，会再 `include(":core")`，类似 monorepo 里多一个 package。

根上的 `build.gradle.kts` 只声明插件（Android、Kotlin、Compose），并且 `apply false`，意思是「版本在这里定，真正用插件的是子模块」。

真正决定这个 App 的是 `app/build.gradle.kts`：

```kotlin
android {
    namespace = "com.example.myapp"     // 生成 R 类、BuildConfig 用的包名
    compileSdk = 35                      // 用哪一版 Android API 编译

    defaultConfig {
        applicationId = "com.example.myapp"  // 装到手机上的唯一 ID
        minSdk = 24                      // 低于这个系统版本的手机装不了
        targetSdk = 35                   // 按这个版本的系统行为来跑
        versionCode = 1                  // 整数，商店靠它判断谁新
        versionName = "1.0"              // 给人看的版本号
    }
}

dependencies {
    implementation(libs.androidx.ui)
    implementation(libs.androidx.material3)
    // ...
}
```

`applicationId` 上架之后不要改，一改就是另一个应用。`namespace` 可以和它不同，但入门保持一样。

版本号不散落在各个 gradle 里，而在 `gradle/libs.versions.toml`：

```toml
[versions]
composeBom = "2024.10.01"

[libraries]
androidx-compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
androidx-ui = { group = "androidx.compose.ui", name = "ui" }
```

`app/build.gradle.kts` 里写 `libs.androidx.ui`。改依赖后点编辑器上的 **Sync Now**，等同于改完 `package.json` 再装一次。

### Manifest 是注册表

`AndroidManifest.xml` 告诉系统：图标、应用名、有哪些页面、要哪些权限。桌面点图标之所以能打开，是因为这个 Activity 带了启动过滤器：

```xml
<activity
    android:name=".MainActivity"
    android:exported="true">
    <intent-filter>
        <action android:name="android.intent.action.MAIN" />
        <category android:name="android.intent.category.LAUNCHER" />
    </intent-filter>
</activity>
```

`.` 开头表示补上 manifest 里的包名。没有这段，系统不知道启动谁，桌面上也不会有图标。

上网要在 `<manifest>` 下声明，不声明的请求会被系统拒绝：

```xml
<uses-permission android:name="android.permission.INTERNET" />
```

普通权限声明了就有。定位、相机、相册属于运行时权限，还要在代码里再问一次用户。

### res 里的东西不能当普通文件读

放进 `res/` 的文件名只能是小写、数字和下划线。编译后通过 `R` 引用：

```kotlin
Text(stringResource(R.string.app_name))
Image(painterResource(R.drawable.logo), contentDescription = "logo")
```

文案放 `values/strings.xml`，以后做多语言就加 `values-zh/strings.xml`，系统按语言自己选。图标放 `mipmap-*`，不要和界面里的小图混在 `drawable`。

不想被编译、想原样带走的文件（例如一份 json）放 `app/src/main/assets/`，用 `assets.open("data.json")` 读。

`build/` 和 `.gradle/` 是缓存和产物。出了诡异编译错误，菜单 `Build` → `Clean Project`，再 Sync。

## 一个屏幕里再放列表

长列表用 `LazyColumn`，只组合可见的那几行，相当于虚拟列表。

```kotlin
@Composable
fun TodoList(items: List<Todo>, onToggle: (Todo) -> Unit) {
    LazyColumn {
        items(items, key = { it.id }) { todo ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onToggle(todo) }
                    .padding(16.dp),
            ) {
                Text(todo.title)
            }
        }
    }
}
```

`key` 像 React 的 `key`，让增删时对应到同一行。

## 页面跳转

Compose 里页面不是新的 Activity，是同一个 Activity 里换一棵子树。加依赖 `navigation-compose` 后：

```kotlin
@Composable
fun AppNav() {
    val nav = rememberNavController()
    NavHost(navController = nav, startDestination = "list") {
        composable("list") {
            Button(onClick = { nav.navigate("detail/1") }) {
                Text("打开")
            }
        }
        composable("detail/{id}") { entry ->
            Text("id = ${entry.arguments?.getString("id")}")
        }
    }
}
```

系统返回键会回到上一页。只有「这个窗口本身要单独存在」（例如从通知直接打开一个全屏页）才再写一个 Activity。

## 命令行

Android Studio 按钮背后就是 Gradle。在项目根目录：

```bash
./gradlew :app:assembleDebug     # 打出一个可安装的 debug APK
./gradlew :app:installDebug      # 装到已连接的模拟器或手机
./gradlew :app:test              # 单元测试
```

第一次会下载依赖。手机要打开开发者选项里的 USB 调试。

Debug 包可调试、体积大。上架用 `Build` → `Generate Signed App Bundle`，产出 AAB 交给 Play。签名文件和密码不要进 git。

## 从 Web 过来容易踩的

- 改了 `*.gradle.kts` 或 toml 却没 Sync，代码里的依赖会一直红。
- `@Composable` 会反复执行。不要在函数体里直接发请求、不要 `println` 当业务日志用。请求放 `ViewModel`，用 `LaunchedEffect(userId) { }` 表达「这个 id 变了就重新拉」。
- 界面跑在主线程。在点击里做重计算或阻塞 IO，会掉帧甚至 ANR（系统弹出「应用无响应」）。
- 模拟器和真机的网络不是你电脑的 `localhost`。模拟器里访问电脑本机服务用 `10.0.2.2`，不是 `127.0.0.1`。
- 资源文件名大写或带横线，编译直接失败。
- 看到 `findViewById`、`RecyclerView`、XML 里的 `ConstraintLayout`，那是视图系统的旧代码。新界面继续用 Compose 即可，两套可以共存，但不要在同一个新页面里混写。
