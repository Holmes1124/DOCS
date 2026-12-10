# React-Native API

## AccessibilityInfo

设备当前是否启用了读屏器

## Alert

启动一个提示对话框

```ts
Alert.alert("Alert Title", "My Alert Msg", [
  {
    text: "Ask me later",
    onPress: () => console.log("Ask me later pressed"),
  },
  {
    text: "Cancel",
    onPress: () => console.log("Cancel Pressed"),
    style: "cancel",
  },
  { text: "OK", onPress: () => console.log("OK Pressed") },
]);
```

## Animated

useAnimatedValue ｜ Animated.timing ｜ Animated.Value ｜ Animated.ValueXY

动画

```ts
const fadeAnim = useAnimatedValue(0);

const fadeIn = () => {
  Animated.timing(fadeAnim, {
    toValue: 1,
    duration: 5000,
    useNativeDriver: true, // 是否原生驱动
  }).start();
};
```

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

运行所有 React Native 应用程序的 JS 入口点,应用程序根组件应使用“AppRegistry.registerComponent”注册自身，然后本机系统可以加载应用程序的捆绑包，然后在准备就绪时通过调用“AppRegistry.runApplication”实际运行该应用程序

```ts
// 1. 原生先创建一个空的根视图：Android 是 ReactRootView，旧架构 iOS 是 RCTRootView.这个视图带一个数字RootTag

const App = () => <Text>App</Text>;
// index.js.bundle 执行到这里只做登记
AppRegistry.registerComponent("my-app", () => App);


// runApplication(); JS 用它建立 Fiber 根，commit 之后生成的子视图也挂回这一个 RootView
AppRegistry.runApplication("my-app", {
  rootTag: 1,
  initialProps: { userId: "u1" },
});

// 页面关掉时，原生用同一个数字调用 unmountApplicationComponentAtRootTag，只拆这一棵树
```

## RootTag

RootTag 是原生根视图的实例编号。它把一棵 JS 组件树钉到屏幕上那一个具体的 RootView 上

一个 JS 运行时里如果同时有多块 RN 界面，每块 RootView 各有自己的 RootTag。挂载、更新 initialProps、卸载都靠这个数字找对那一块，不会拆到另一块上。你笔记里那种按业务进页面再挂 RootView 的做法，每次挂上的就是一个新的 RootTag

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

## Linking

提供了一个通用的接口来与传入和传出的 App 链接进行交互

## PanResponder

手势库

```ts
const App = () => {
  const pan = useRef(new Animated.ValueXY()).current;

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: () => true, // 要求成为响应者：
      onPanResponderMove: Animated.event([null, {dx: pan.x, dy: pan.y}], {
        useNativeDriver: false,
      }),
      // 用户放开了所有的触摸点，且此时视图已经成为了响应者。一般来说这意味着一个手势操作已经成功完成
      onPanResponderRelease: () => {
        pan.extractOffset();
      },
    }),
  ).current;

  return (
        <Animated.View
          style={{ transform: [{translateX: pan.x}, {translateY: pan.y}]}}
          {...panResponder.panHandlers}>
          <View style={styles.box} />
        </Animated.View>
  );
};
```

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
