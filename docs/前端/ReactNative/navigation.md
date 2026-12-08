# React Navigation

React Native 没有浏览器那种历史栈。页面进出、标题栏、底部标签、返回手势都由 React Navigation 管。整棵导航树只挂一个 `NavigationContainer`。

## 安装

```bash
npm install
@react-navigation/native
@react-navigation/native-stack
react-native-screens
react-native-safe-area-context
```

Expo 用 `npx expo install` 装后三个，版本会跟 SDK 对齐。iOS 再跑 `npx pod-install ios`。

`react-native-screens` 在 Android 上要给 `MainActivity` 换 Fragment 工厂，否则 Activity 重建时会崩：

```kotlin
import android.os.Bundle
import com.swmansion.rnscreens.fragment.restoration.RNScreensFragmentFactory

override fun onCreate(savedInstanceState: Bundle?) {
  supportFragmentManager.fragmentFactory = RNScreensFragmentFactory()
  super.onCreate(savedInstanceState)
}
```

库还不支持 Android 预测性返回。在 `AndroidManifest.xml` 的 `<application>` 上设 `android:enableOnBackInvokedCallback="false"`，系统返回才能交给导航。

## 怎么选

| 导航器            | 包                                    | 适用                                                                               |
| ----------------- | ------------------------------------- | ---------------------------------------------------------------------------------- |
| Native Stack      | `@react-navigation/native-stack`      | 默认。iOS 用 `UINavigationController`，Android 用 Fragment，转场和返回手势是原生的 |
| Bottom Tabs       | `@react-navigation/bottom-tabs`       | 底部或侧边的几个主入口                                                             |
| Material Top Tabs | `@react-navigation/material-top-tabs` | 页面内的顶部标签，左右滑动切换还要 Reanimated 和 Gesture Handler                   |
| Drawer            | `@react-navigation/drawer`            | 侧滑菜单                                                                           |
| Stack             | `@react-navigation/stack`             | 转场要自己插值时再用。手势在 JS 里，不如原生栈顺                                   |

## ｜根导航

```tsx
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";

// ParamList 必须是 type，不能写成 interface
type HomeStackParamList = {
  HomeList: { post?: string } | undefined;
  Details: { id: string };
};

type RootTabParamList = {
  home: NavigatorScreenParams<HomeStackParamList>;
  my: NavigatorScreenParams<ProfileStackParamList>;
};
// Bottom Tabs 路由
const Tab = createBottomTabNavigator<RootStackParamList>();

type HomeStackParamList = {
  Home: undefined;
  Details: { id: string };
};
// Native Stack 路由
const Stack = createNativeStackNavigator<HomeStackParamList>();

function App() {
  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: "#111",
        }}
        Ï
      >
        <Tab.Screen
          options={{
            tabBarLabel: "首页",
            tabBarIcon: ({ color, size }) => (
              <HomeIcon color={color} size={size} />
            ),
            tabBarBadge: unread > 0 ? unread : undefined,
          }}
          name="home"
          component={HomeStack}
        />
        <Tab.Screen name="my" component={ProfileStack} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

function HomeStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="HomeList" component={HomeScreen} />
      <Stack.Screen name="Details" component={DetailsScreen} />
    </Stack.Navigator>
  );
}
```

## ｜嵌套

`HomeList` 和 `Details` 在同一层栈里，直接跳，参数给 `Details`：

```tsx
navigation.push("Details", { id: "1" });
navigation.navigate("Details", { id: "1" });
```

`Details` 用自己的 `route.params.id` 读取。回到 `HomeList` 并带结果，也停在这一层栈里：`navigation.popTo("HomeList", { post })`。

从 `my` 这个 tab，或者从别的导航器，要先写 tab 的 `name`，再写栈里的页面。

```tsx
// 只切到首页 tab，栈停在上次离开的那一页
navigation.navigate("home");

// 切到首页 tab，并打开 Details
navigation.navigate("home", {
  screen: "Details",
  params: { id: "1" },
  // 栈还没建过时，默认会把 Details 当成栈的第一页，返回会直接离开这个 tab
  // false：底下仍然先放 HomeList，返回回到列表
  initial: false,
});

// 极端情况3层 Main/home/DetailsÏ
navigation.navigate("Main", {
  screen: "home",
  params: {
    screen: "Details",
    params: { id: "1" },
    initial: false,
  },
});
```

## navigation 和 route

`Stack.Screen` 的 `component` 会收到 `navigation` 和 `route` 两个 prop。页面自己的逻辑用 props。

子组件、标题栏按钮拿不到这两个 prop，用 `useNavigation()` 和 `useRoute()`。

```tsx
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from "@react-navigation/native";

type Props = NativeStackScreenProps<RootStackParamList, "Details">;

function DetailsScreen({ route, navigation }: Props) {
  return <Text>{route.params.id}</Text>;
}

function HomeScreen(props: NativeStackScreenProps<RootStackParamList, "Home">) {
  // `push`、`pop`、`popTo`、`replace` 是栈才有的方法。默认的 `useNavigation()` 不带这些
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList, "Home">>();
  // route = {name, params, key, path}
  // params 变化时（setParams、popTo 带参数回来），调用了 useRoute 的组件会重新渲染。没调用的子组件不会因为参数变了而渲染
  const route = useRoute<RouteProp<RootStackParamList, "Home">>();
  return (
    <Pressable onPress={() => navigation.push("Details", { id: "1" })}>
      <Text>打开</Text>
    </Pressable>
  );
}
Ï;
```

## 跳转

```tsx
navigation.navigate("Details", { id: "1" });
navigation.goBack();
```

| 方法                               | 行为                                                                                                            |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `navigate`                         | 当前已经是这个页面就只更新参数。否则往栈上再压一页。不会退回到栈里更早的同名页面                                |
| `push`                             | 总是再压一页，同名页面可以叠多份                                                                                |
| `popTo(name,params,{merge: true})` | 退到栈里已有的那一页，并可带上新参数。栈里没有时，弹出当前页再放上目标页`merge: true`，新参数与这一页已有的合并 |
| `popToTop`                         | 弹到栈的第一页                                                                                                  |
| `pop(n)`                           | 弹出 n 页，默认 1                                                                                               |
| `goBack`                           | 退一页。栈底调用没有效果，先看 `canGoBack()`                                                                    |
| `replace`                          | 用新页面换掉当前页，登录成功、提交完成常用                                                                      |
| `preload`                          | 先在屏幕外渲染目标页，连同它的副作用一起跑，真正 `navigate` 时再播动画                                          |
| `reset`                            | 用一份新的 state 换掉当前栈                                                                                     |
| `setOptions`                       | 改当前页的标题栏等选项                                                                                          |
| `setParams`                        | 把新参数合并进当前页。整份替换用 `replaceParams`                                                                |

## ｜页面间参数传递

跳转的第二个参数就是目标页的 `route.params`。类型写在 `ParamList` 里。`navigate` 到当前已经打开的这一页时，只更新参数；`push` 会再压一页，参数只属于新的那一页。

```tsx
type RootStackParamList = {
  // 参数可有可无时和 undefined 组成联合类型
  Home: { post?: string } | undefined;
  Details: { id: string };
};

navigation.navigate("Details", { id: "1" });

function DetailsScreen({
  route,
  navigation,
}: NativeStackScreenProps<RootStackParamList, "Details">) {
  // 必填参数可以直接取。写成 A | undefined 时先判断 route.params
  const { id } = route.params;

  return (
    <Pressable
      onPress={() => {
        // goBack() 带不了参数。退回已有页面并带上结果用 popTo
        // 第三个参数 { merge: true } 时，新参数与 Home 已有的合并
        navigation.popTo("Home", { post: id });
      }}
    >
      <Text>{id}</Text>
    </Pressable>
  );
}

function HomeScreen({
  route,
}: NativeStackScreenProps<RootStackParamList, "Home">) {
  useEffect(() => {
    if (route.params?.post) {
      save(route.params.post);
    }
  }, [route.params?.post]);
}
```

没传参数时用 `initialParams`，和这次传入的做浅合并。当前页改自己的参数用 `setParams`，也是浅合并；整份换掉用 `replaceParams`。`params` 变了，读了 `route` 的组件会重新渲染。

```tsx
<Stack.Screen
  name="Details"
  component={DetailsScreen}
  initialParams={{ id: "0" }}
/>;

navigation.setParams({ id: "2" });
```

跨 tab 打开里面某一页时，参数放在 `params` 字段里，tab 的名字和页面名分开写。同一层栈里仍然直接 `navigate("Details", { id: "1" })`。`screen`、`params`、`initial`、`state` 是保留名，自己的参数不要用。写法见「嵌套」。

## `Screen`页面`options`

写在 `<Stack.Screen options>` 或 `<Stack.Navigator screenOptions>` 上。跟路由参数、主题有关时写成函数，参数是 `{ route, navigation, theme }`。页面内部改当前页用 `navigation.setOptions`，放在 `useLayoutEffect` 里，避免标题栏先画一帧再变。

```tsx
<Stack.Screen
  name="Details"
  component={DetailsScreen}
  options={({ route }) => ({
    // 标题。跟参数有关时写成函数，参数是 { route, navigation, theme }
    title: route.params.id,
    // 要不要原生标题栏
    headerShown: true,
    // 只有 backgroundColor 生效
    headerStyle: { backgroundColor: "#fff" },
    // 标题栏浮在内容上。内容要自己让出高度，用 useHeaderHeight()
    headerTransparent: true,
    // 模糊标题栏。headerTransparent 要同时打开
    headerBlurEffect: "regular",
    // default、fade、fade_from_bottom、slide_from_bottom、slide_from_right、slide_from_left、simple_push、flip、none
    animation: "default",
    // iOS 侧滑返回，默认开
    gestureEnabled: true,
    // iOS 整屏都可侧滑返回
    fullScreenGestureEnabled: false,
    statusBarStyle: "dark",
  })}
/>
```

```tsx
useLayoutEffect(() => {
  navigation.setOptions({
    title: route.params.id,
    headerRight: ({ tintColor }) => (
      <Pressable onPress={save} hitSlop={8}>
        <Text style={{ color: tintColor }}>保存</Text>
      </Pressable>
    ),
  });
}, [navigation, route.params.id, save]);
```

## ｜生命周期

栈里的页面被盖住后仍然挂着，`useEffect` 只在挂载时跑一次。回到这个页面要刷新，听 `focus`。

| 事件           | 触发时机               | 常见用途           |
| -------------- | ---------------------- | ------------------ |
| `focus`        | 页面获得焦点           | 刷新数据、开始任务 |
| `blur`         | 页面失去焦点           | 暂停任务、保存状态 |
| `beforeRemove` | 页面即将从导航树里移除 | 确认离开、保存草稿 |
| `state`        | 这一层导航器的状态变了 | 调试、统计         |

切 tab、上面再压一页都会 `blur`，页面还在。返回、`pop`、侧滑把这一页关掉，才会 `beforeRemove`。

```tsx
useEffect(() => {
  // 订阅时页面已经聚焦，这次 focus 不会补发
  const unsubFocus = navigation.addListener("focus", () => {});
  const unsubBlur = navigation.addListener("blur", saveDraft);
  return () => {
    unsubFocus();
    unsubBlur();
  };
}, [navigation, saveDraft]);
```

每次聚焦都要拉数据时用 `useFocusEffect`。它在聚焦时跑，失焦、卸载、依赖变化时跑清理。回调要用 `useCallback` 包住，否则聚焦期间每次渲染都会重跑。重活放进 `InteractionManager.runAfterInteractions`，等转场结束再做。

```tsx
useFocusEffect(
  useCallback(() => {
    let active = true;

    fetchUser(id).then((user) => {
      if (active) setUser(user);
    });

    return () => {
      active = false;
    };
  }, [id]),
);
```

清理函数在依赖变化时也会跑，不适合拿来保存。保存放在 `blur` 里。只按聚焦状态改 UI 用 `useIsFocused()`。

Native Stack 上拦住返回、侧滑和 `pop` 用 `usePreventRemove`。确认后再把原来的动作派发出去。上面再压一页，或者切到别的 tab，不会触发。

```tsx
// 监听beforeRemove也可以
usePreventRemove(dirty, ({ data }) => {
  Alert.alert("放弃修改？", "", [
    { text: "留下", style: "cancel" },
    {
      text: "放弃",
      style: "destructive",
      onPress: () => navigation.dispatch(data.action),
    },
  ]);
});
```

`state` 看的是整层导航器，不是单个页面。统计页面浏览写在 `NavigationContainer` 的 `onStateChange` 上。只看当前这一层就 `navigation.addListener("state", ...)`。

## ｜深层链接

路径配在 `NavigationContainer` 的 `linking` 上。`screens` 的结构和 `Screen` 的 `name` 一致。

```tsx
<NavigationContainer
  linking={{
    prefixes: ["myapp://", "https://example.com"],
    config: {
      screens: {
        Home: "",
        Details: "details/:id",
      },
    },
  }}
>
```

`details/1` 会打开 `Details`，`route.params.id` 是 `"1"`。嵌套导航把子页面写在父级的 `screens` 里。整站挂在某个子路径下时，在 `config` 顶层加 `path`。

冷启动的地址还没解析完时，`NavigationContainer` 可以收 `fallback` 显示启动页。

## ｜静态配置

7.x 还可以把页面写成对象，再用 `createStaticNavigation` 生成根组件。页面列表是固定的时候，参数类型能从组件推出来，少写一份 `ParamList`。页面要按运行时数据增减时，还是用上面的 `<Stack.Screen>`。

```tsx
const RootStack = createNativeStackNavigator({
  screens: {
    Home: HomeScreen,
    Details: {
      screen: DetailsScreen,
      options: { title: "详情" },
      linking: "details/:id",
    },
  },
});

const Navigation = createStaticNavigation(RootStack);

export function App() {
  return <Navigation />;
}
```

登录分流在静态配置里用 `if` 挂一个 hook，返回 `true` 的页面才会注册。另一套独立导航（例如小程序里的导航）包在 `NavigationIndependentTree` 里，再放自己的 `NavigationContainer`。

## ｜react-native-safe-area-context使用

刘海、状态栏、底部横条的距离从这里拿。用这个库的 `SafeAreaView`，不要用 `react-native` 自带的那个：自带的只在 iOS 上缩进，也不能指定留哪几条边。

`react-native` 的 `Modal` 是独立的原生层，里面还要再放一个 `SafeAreaProvider`。导航器的 `modal`、`formSheet` 仍在原来的树上，不用再包。

```tsx
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
  initialWindowMetrics,
} from "react-native-safe-area-context";

function App() {
  return (
    // initialMetrics 让第一帧就有数值，避免刘海区域先闪一下
    // Stack.Navigator内部已经使用了SafeAreaProvider，没有开关可以关掉。它只在上面还没有安全区数据时才会渲染，在 Stack.Navigator 外面自己包一层，里面的那层就会跳过
    <SafeAreaProvider
      edges={["top", "bottom"]} // 默认四边都加
      mode="padding" // or margin
      initialMetrics={initialWindowMetrics}
    >
      <Stack.Navigator>
         <Screen>
      </Stack.Navigator>
    </SafeAreaProvider>
  );
}

```

按钮、绝对定位的条要自己对齐时，用 `useSafeAreaInsets()`。返回 `{ top, right, bottom, left }`。和 `SafeAreaView` 不要在同一条边上各加一次。

```tsx
function CloseButton() {
  const insets = useSafeAreaInsets();

  return (
    <Pressable style={{ position: "absolute", top: insets.top + 8, right: 16 }}>
      <Text>关闭</Text>
    </Pressable>
  );
}
```
