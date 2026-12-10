# StyleSheet

React Native 的样式是 JS 对象，挂在组件的 `style` 上。属性名用驼峰，数字没有单位，布局走 Yoga（Yoga 是 Meta 开源的一套布局引擎，用 C++ 实现了 Flexbox）。没有选择器，也没有层叠：写在这个组件上的样式只作用于它自己。

## StyleSheet.create

```tsx
import { StyleSheet, Text, View } from "react-native";

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 20,
    fontWeight: "600",
  },
});

export function Screen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>标题</Text>
    </View>
  );
}
```

## 和 CSS 的差别

|            | CSS                                                                                                                | RN                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| 写法       | 选择器、层叠、继承                                                                                                 | 对象直接绑到组件，基本上不继承                                                                   |
| 命名       | `background-color`                                                                                                 | `backgroundColor`                                                                                |
| 单位       | `px` `em` `rem` `vh`                                                                                               | 数字的单位是 dp（Android）或 pt（iOS）：逻辑像素（`设备独立像素`），画到屏幕上会乘以 pixel ratio |
| 主轴       | `flex-direction` 默认 `row`                                                                                        | 默认 `column`                                                                                    |
| `flex`     | 默认 `0 1 auto``flex:1 等价于 1 1 0%``flex: auto 等价于1 1 auto``flex: 0 等价于 0 0 0%``flex: none 等价于`0 0 auto | 默认 `0 0 auto`                                                                                  |
| `display`  | block / inline / grid / flex                                                                                       | 只有 `flex` 和 `none`                                                                            |
| `position` | static / relative / absolute / fixed / sticky                                                                      | `relative`（默认）和 `absolute`                                                                  |
| 阴影       | `box-shadow`                                                                                                       | iOS 用 `shadow*`，Android 用 `elevation`。新版本也可以写 `boxShadow`                             |
| 伪类       | `:hover` `:active`                                                                                                 | 没有。按压态用 `Pressable` 的回调                                                                |
| 其他       |                                                                                                                    | 不支持@keyframs, css变量， calc计算，float, 子选择器兄弟选择器等使用Platform和Demensions做响应式 |

继承只发生在 `Text` 嵌套 `Text` 时。`View` 不会把样式传给子节点。

```tsx
<Text style={{ color: "red", fontSize: 16 }}>
  外层
  <Text style={{ fontWeight: "700" }}>内层也是红色 16</Text>
</Text>
```

## 属性按组件分

布局（`View`、`Text`、`Image` 都能用）：

- 方向与分配：`flex`、`flexDirection`、`flexWrap`、`flexGrow`、`flexShrink`、`flexBasis`、`justifyContent`、`alignItems`、`alignSelf`、`alignContent`、`gap`、`rowGap`、`columnGap`
- 尺寸：`width`、`height`、`minWidth`、`maxWidth`、`minHeight`、`maxHeight`、`aspectRatio`
- 间距：`margin`、`marginHorizontal`、`marginVertical`、`padding`，以及单边的 `marginTop` 等
- 定位：`position`、`top`、`right`、`bottom`、`left`、`zIndex`

`margin` / `padding` 写一个数字表示四边相同。水平和垂直要分开时用 `marginHorizontal`、`marginVertical`，没有 CSS 那种 `'10px 20px'` 字符串简写。

文字（只放在 `Text` 上）：

`color`、`fontSize`、`fontWeight`、`fontFamily`、`fontStyle`、`lineHeight`、`letterSpacing`、`textAlign`、`textDecorationLine`、`textTransform`、`textShadowColor`、`textShadowOffset`、`textShadowRadius`

视图外观：

`backgroundColor`、`opacity`、`borderWidth`、`borderColor`、`borderRadius`（单角用 `borderTopLeftRadius` 这类）、`overflow`（`visible` | `hidden` | `scroll`）

阴影两端不是同一套属性：

```tsx
// iOS
{
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.2,
  shadowRadius: 4,
}

// Android。elevation 同时参与绘制顺序
{
  elevation: 4, // 数值越大，视图离「地面」越远
}

// 新版本两端都能用，写法接近 CSS
{
  boxShadow: "0px 2px 4px rgba(0, 0, 0, 0.2)",
}
```

`Image` 用 `resizeMode` 控制图片怎么填进框：`cover`、`contain`、`stretch`、`repeat`、`center`。整体着色用 `tintColor`。`resizeMode` 写成 `Image` 的 prop 效果相同。

变换写在 `transform` 数组里，每一项只放一个。顺序就是应用顺序。

```tsx
{
  transform: [
    { translateX: 10 },
    { scale: 1.1 },
    { rotate: "45deg" },
  ],
}
```

## 组合

同一个 `style` 从左到右合并，右边覆盖左边的同名属性。数组里的 `false`、`null`、`undefined` 会被跳过，条件样式可以直接写进去。

```tsx
<View style={[styles.box, isActive && styles.active, { width }]} />
```

`StyleSheet.compose(a, b)` 做同一件事：两个都有值时返回 `[a, b]`，有一个为空就直接返回另一个，少分配一次数组。库在合并「外部传入的 style」和「内部 style」时常用它。

`StyleSheet.flatten` 把数组收成一个普通对象，后面的覆盖前面的。需要读合并后的某个值时再用。渲染时不要为了传给组件去 flatten，直接传数组，flatten 每次都会产生新对象。

```tsx
const flat = StyleSheet.flatten([styles.box, styles.active]);
// { padding: 12, backgroundColor: "#1677ff", ... }
```

## absoluteFill 和 hairlineWidth

铺满父节点的遮罩不用每次写四个边。

```tsx
<View style={StyleSheet.absoluteFill} />;

const styles = StyleSheet.create({
  mask: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
});
```

两者内容一样：`{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }`。`absoluteFill` 是现成的样式引用，`absoluteFillObject` 是可以展开进 `create` 的普通对象。

`StyleSheet.hairlineWidth` 是当前屏幕能画出来的最细线，大约 `1 / pixelRatio`（@2x 上是 0.5）。分割线用它，避免高分屏上 `1` 显得偏粗。

```tsx
{
  borderBottomWidth: StyleSheet.hairlineWidth,
  borderBottomColor: "#e5e5e5",
}
```

## 动态样式

静态部分放进 `StyleSheet.create`，只有会变的字段留在渲染里。

```tsx
function Box({ width, active }: { width: number; active: boolean }) {
  return (
    <View
      style={[
        styles.box,
        active && styles.active,
        { width, backgroundColor: active ? "#1677ff" : "#f5f5f5" },
      ]}
    />
  );
}
```

颜色、尺寸来自 props 或主题时，内联对象是正常写法。代价是每次渲染都是一个新对象。子组件包了 `React.memo` 时，会因为 `style` 引用变了而重新渲染。热点路径可以把不变的部分继续留在 `styles` 里，或把动态样式用 `useMemo` 包住。

整套颜色会跟着主题换时，按主题各建一份 `StyleSheet`，切换时换引用，而不是在每个组件里拼颜色。

## 平台差异

阴影、字重这类两端不一致的值收进 `Platform.select`。没写到的平台走 `default`。

```tsx
const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 6,
      },
      android: {
        elevation: 3,
      },
      default: {},
    }),
  },
});
```

单个属性用 `Platform.OS`。Android 对 `fontWeight: '600'` 经常不生效，除非这个字重有对应的字体文件，所以字重常常按平台分开写。

```tsx
fontWeight: Platform.OS === "ios" ? "600" : "bold",
```

差异大到要换结构时，用 `Component.ios.tsx` / `Component.android.tsx`，打包只会带当前平台那份。只差几条样式时不必拆文件。

## 常见布局

`aspectRatio: 16 / 9` 在只知道一边长度时推出另一边，图片容器、视频封面常用。

## 性能

每次渲染都新建样式对象，比较和往原生传都会更贵，也让 `memo` 失效。

1. `StyleSheet.create` 放在模块作用域，不要写进函数组件体内。
2. 按下、选中、禁用做成具名样式，用数组按条件拼接。
3. 内联对象只留真正随数据变化的字段。
4. 渲染时不要调用 `StyleSheet.flatten`。
5. 长列表里行组件的 `style` 保持稳定引用。

## 调试

开发菜单里的 Element Inspector 可以点选组件，看盒模型和合并后的样式。

代码里看合并结果：

```tsx
console.log(StyleSheet.flatten([styles.box, styles.active]));
```

常见现象：

- 百分比高度是 0：父节点没有确定高度。
- 文字样式不生效：写到了 `View` 上，挪到 `Text`。
- 子节点竖着排：没写 `flexDirection: 'row'`，默认是 `column`。
- 右侧内容被挤出屏幕：子节点 `flexShrink` 默认是 0。
- Android 没有阴影：只写了 iOS 的 `shadow*`，补 `elevation` 或改用 `boxShadow`。
- 分割线偏粗：`borderWidth: 1` 换成 `StyleSheet.hairlineWidth`。
