# 核心API

## AccessibilityInfo

设备当前是否启用了读屏器

## Appearance

提供了用户外观偏好相关的信息，例如用户偏好的配色方案（浅色或深色）

```ts
const colorScheme = Appearance.getColorScheme(); // dark | light
Appearance.setColorScheme("light" | "dark" | "auto" | "unspecified");
Appearance.addChangeListener((colorScheme) => {});

// hook, useColorScheme
const colorScheme = useColorScheme();
```

## AppRegistry

JS 入口。根组件先登记名字，原生准备好后再启动，视图才挂上去。

```mermaid
flowchart TD
  create["原生创建空 RootView，分配 rootTag<br/>Android ReactRootView<br/>旧架构 iOS RCTRootView"]
  reg["registerComponent<br/>只登记名字"]
  run["runApplication<br/>传入同一个 rootTag 和 initialProps"]
  fiber["JS 建 Fiber 根<br/>HostRoot 记下这个 rootTag"]
  mount["commit 后<br/>子视图挂回这块 RootView"]
  close["页面关闭<br/>unmountApplicationComponentAtRootTag<br/>只拆这一棵树"]
  create --> reg --> run --> fiber --> mount --> close
```

- **RootView**：原生容器，加进 Window 或 Activity。可以有多个实例。
- **rootTag**： RootView实例编号。JS 和原生靠它认同一RootView实例。
- **HostRoot**：Fiber 根。`stateNode.containerInfo.rootTag` 持有这个数字。

```ts
const App = () => <Text>App</Text>;

AppRegistry.registerComponent("my-app", () => App);

AppRegistry.runApplication("my-app", {
  rootTag: 1,
  initialProps: { userId: "u1" },
});
```

## AppState

应用当前是在前台还是在后台

```ts
const appState = useRef(AppState.currentState);
const [appStateVisible, setAppStateVisible] = useState(appState.current);

useEffect(() => {
  const subscription = AppState.addEventListener("change", (nextAppState) => {
    appState.current = nextAppState; // inactive切换中 | background后台 | active前台
    setAppStateVisible(appState.current);
  });

  return () => {
    subscription.remove();
  };
}, []);
```

## DevSettings

模块可以对开发者菜单进行一些自定义

```ts
// 添加菜单
DevSettings.addMenuItem("Show Secret Dev Screen", () => {
  Alert.alert("Showing secret dev screen!");
});

DevSettings.reload();
```

## Dimensions

获取应用窗口或屏幕的宽度和高度

```ts
const [dimensions, setDimensions] = useState({
  window: Dimensions.get("window"),
  screen: Dimensions.get("screen"),
});

useEffect(() => {
  const subscription = Dimensions.addEventListener(
    "change",
    ({ window, screen }: DimensionsPayload) => {
      setDimensions({ window, screen });
    },
  );
  return () => subscription?.remove();
});

// hook
const { height, width } = useWindowDimensions();
```

## I18nManager

提供了管理从右到左（RTL）布局方向的工具方法，适用于阿拉伯语、希伯来语等 RTL 语言

```ts
const [rtl, setRTL] = useState(I18nManager.isRTL);
const onChange = (isRTL) => {
  setRTL(isRTL);
  I18nManager.forceRTL(isRTL);
};

static allowRTL: (allowRTL: boolean) => void; // 启用或禁用应用的 RTL 布局支持
static forceRTL: (forced: boolean) => void; // 强制应用使用 RTL 布局
static swapLeftAndRightInRTL: (swapLeftAndRight: boolean) => void; // 在 RTL 模式下交换 left 和 right 样式属性。启用后，RTL 布局中 left 变为 right，right 变为 left

```

## Keyboard

控制键盘相关的事件

```ts
static addListener: (eventType,listener) => EventSubscription;
Keyboard.dismiss();
```

## LayoutAnimation

在下一次布局发生时，自动为视图添加动画效果以过渡到新位置

## PixelRatio

获取到设备的像素密度和字体缩放比

```ts
const image = getImage({
  // 获取这个尺寸的图片（逻辑像素宽高*像素密度）
  width: PixelRatio.getPixelSizeForLayoutSize(200),
  height: PixelRatio.getPixelSizeForLayoutSize(100),
});
<Image source={image} style={{width: 200, height: 100}} />

PixelRatio.get() === 1 // 获取像素密度
```

## Platform

```ts
Platform.OS; // 'android' | 'ios'
Platform.select({
  android: {
    backgroundColor: "green",
  },
  ios: {
    backgroundColor: "red",
  },
  default: {
    backgroundColor: "blue", // 其他平台，例如 Web
  },
});
```

## Share

打开一个对话框来分享文本内容

```ts
const result = await Share.share({
  message: "React Native | A framework for building native apps using React",
});
if (result.action === Share.sharedAction) {
  if (result.activityType) {
    // shared with activity type of result.activityType
  } else {
    // shared
  }
} else if (result.action === Share.dismissedAction) {
  // dismissed
}
```

## 变换Transform

```ts
<View style={[styles.box,{transform: [{scaleX: 2}]}]}>
    <Text style={styles.text}>ScaleX by 2</Text>
</View>
```

## Vibration

设备振动

```ts
Vibration.vibrate(10 * ONE_SECOND_IN_MS);
```
