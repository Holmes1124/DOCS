# 点击相关

点击回调是 `onPress`。手指从按下到抬起由 responder 系统决定交给哪个组件，组件再触发回调。`View` 本身不接收点击。

新代码用 `Pressable`。`Touchable*` 是更早的一套：按压样式是写死的，并且只能有一个子节点。

`Text` 自己带 `onPress` / `onLongPress`，文字链接不必再包一层触摸组件。iOS 上按下会出一块灰色高亮，不要这层就设 `suppressHighlighting`。

## 怎么选

| 组件                       | 按下时                                    | 适用                         |
| -------------------------- | ----------------------------------------- | ---------------------------- |
| `Pressable`                | 按 `pressed` 自己改样式；Android 可加波纹 | 默认选择                     |
| `TouchableOpacity`         | 整块透明度降到 `activeOpacity`            | 简单按钮、旧代码             |
| `TouchableHighlight`       | 子节点变淡，底下露出 `underlayColor`      | 需要一块纯色按压底           |
| `TouchableWithoutFeedback` | 没有视觉变化                              | 只适合外面已经做了反馈的容器 |
| `TouchableNativeFeedback`  | Android 原生波纹                          | 见下方 Android 特有          |

## 共有的回调和命中

一次点击的顺序是 `onPressIn` →（按住超过 `delayLongPress`）`onLongPress` → `onPressOut` → `onPress`。长按已经触发时，松手不会再走 `onPress`，`onPressOut` 仍会调用。

- `onPress`：在组件范围内按下并抬起。手指移出去再抬起不会触发。
- `onLongPress`：按住不动超过 `delayLongPress`（默认 500ms）。
- `onPressIn` / `onPressOut`：按下、抬起或被取消的瞬间。
- `disabled`：为 true 时整段回调都不走。外观不会自动变灰，禁用态要自己写。
- `delayPressIn` / `delayPressOut`：推迟按下、抬起回调，默认 0。列表里略加大 `delayPressIn` 能减少滑动误触，反馈也会变慢。
- `hitSlop`：可点区域向外扩，不改变布局。数字表示四边，对象可以只扩某一边。
- `pressRetentionOffset`：手指已经移出组件后，仍算作这次按压的额外距离。

事件是 responder 事件。坐标在 `nativeEvent` 上：`locationX` / `locationY` 相对组件，`pageX` / `pageY` 相对屏幕。

```tsx
<Pressable
  hitSlop={8}
  onPress={(e) => {
    const { locationX, locationY } = e.nativeEvent;
  }}
  onLongPress={openMenu}
>
  <Icon name="more" />
</Pressable>
```

`hitSlop={8}` 是四边各扩 8。只加高垂直热区写成 `{ top: 12, bottom: 12, left: 0, right: 0 }`。

可点击的控件给读屏一个角色。按钮写 `accessibilityRole="button"`，禁用时同步 `accessibilityState={{ disabled: true }}`。

## TouchableOpacity

按下时把自身透明度动画到 `activeOpacity`，抬起后回到原值。默认 `0.2`，淡得比较狠，按钮常用 `0.6` 到 `0.7`。

只能有一个子节点，多个子节点先包一层 `View`。透明度在外层，文字和图标会一起变淡。只想改背景色时用 `Pressable`。

```tsx
<TouchableOpacity
  activeOpacity={0.7}
  disabled={loading}
  onPress={submit}
  style={styles.button}
>
  <Text style={styles.label}>{loading ? "提交中" : "提交"}</Text>
</TouchableOpacity>
```

## TouchableHighlight

按下时子节点透明度降到 `activeOpacity`（默认 `0.85`），外层同时垫上 `underlayColor`。底色从子节点后面透出来，子节点如果是不透明背景，看到的就还是原来的颜色。

只能有一个子节点。`onShowUnderlay` / `onHideUnderlay` 对应对底色出现和消失。不写 `underlayColor` 就没有按压底色。

```tsx
<TouchableHighlight underlayColor="#e6e6e6" onPress={onPress}>
  <View style={styles.row}>
    <Text>列表项</Text>
  </View>
</TouchableHighlight>
```

列表行、设置项适合这种整行变色。普通按钮要换背景时用 `Pressable`。

## TouchableWithoutFeedback

按下没有视觉变化，回调和命中规则与上面相同。没有反馈的点击区域，读屏也得不到状态变化。外面的组件已经自己表现按压态时才用它包一层；新代码直接写 `Pressable`。

只能有一个子节点，点击范围等于这个子节点布局出来的大小。子节点没有宽高时，热区是 0。

## Pressable

0.63 加入，用来替换上面三个。子节点可以有多个，也可以是函数。`style` 同样可以是函数，参数里有 `pressed`：手指还按在响应范围内时为 true。按压样式放在这个回调里，不用自己 `setState`。

```tsx
<Pressable
  disabled={!canSubmit}
  accessibilityRole="button"
  accessibilityState={{ disabled: !canSubmit }}
  android_ripple={{ color: "rgba(0, 0, 0, 0.12)" }}
  style={({ pressed }) => [
    styles.button,
    pressed && styles.buttonPressed,
    !canSubmit && styles.buttonDisabled,
  ]}
  onPress={submit}
>
  {({ pressed }) => (
    <Text style={[styles.label, pressed && styles.labelPressed]}>提交</Text>
  )}
</Pressable>
```

只改容器时，函数子节点可以不写，直接放 `Text`。Web 上这个状态回调还会带 `hovered`、`focused`，原生端只有 `pressed`。

## 触摸区域

默认可点范围就是布局宽高。24 的图标很难点中，用 `hitSlop` 向外扩，或者给 `Pressable` 设 `minWidth` / `minHeight` 约 44，再把图标居中。材料设计的最小热区大约是 48dp。`hitSlop` 不占布局，不会把旁边的元素挤开。热区重叠时，点到的是层级更高的那个，规则和视觉叠放一样，受 `zIndex` 和渲染顺序影响。

父节点的 `pointerEvents` 决定谁能接住触摸：

- `auto`：自己和子节点都能接。
- `none`：整棵子树都不接，事件落到下面一层。
- `box-none`：自己不接，子节点可以接。铺满的透明容器用这个。
- `box-only`：只自己接，子节点接不到。

## 嵌套和滚动

触摸组件套触摸组件时，最内层成为 responder，外层的 `onPress` 不会触发。一行里只有右侧能点时，把行和按钮分成两块，不要在一个 `Pressable` 里面再套一个。

放进 `ScrollView` 或列表后，手指移动超过滚动阈值，滚动容器会把这次手势抢走，`onPress` 不触发。滑动时经常误触，就加大 `delayPressIn`。外层如果是 `react-native-gesture-handler` 的手势，原生触摸组件可能收不到事件，换成手势库自己的 `Pressable`，点击和滚动在同一套手势里裁决。

## 点了没反应

- `disabled` 为 true，或没传 `onPress`。
- 组件量出来的宽高是 0。绝对定位却没有位置和尺寸时很常见。
- 上面盖着一层透明 `View`。开发菜单打开 Element Inspector，点一下看命中的是谁。
- 父节点 `pointerEvents="none"`，或外层绝对定位的遮罩把事件接走了。
- `TouchableHighlight` 的子节点不透明，看起来像没按下，回调其实已经走了。
- 这次手势已经触发 `onLongPress`，松手时不再调用 `onPress`。


