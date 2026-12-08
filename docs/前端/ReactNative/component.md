# 组件

# ｜View

最基础的容器，对应 iOS 的 `UIView`、Android 的 `ViewGroup`。不滚动，不显示文字，也没有 `onPress`。布局走 Flexbox，默认 `flexDirection: "column"`。

```tsx
<View style={styles.box} onLayout={onLayout} pointerEvents="box-none">
  {children}
</View>
```

- `onLayout`：本次布局结束后回调。`nativeEvent.layout` 是相对父节点的 `x`、`y`、`width`、`height`，尺寸或位置再变会再调一次。
- `pointerEvents`：谁能接住触摸，取值见「点击相关」。
- `collapsable`：Android 会拿掉「只参与布局、本身不绘制」的节点。子节点要靠它测量或做动画时设为 `false`。
- 子节点默认可以画到父边界外面。圆角、横滑裁切要加 `overflow: "hidden"`。

百分比高度和 `flex: 1` 都要父节点先有确定高度。父节点靠内容撑开时，这两个值算出来是 0。要点击就在外面套 `Pressable`。

# Text

唯一能画出文字的组件。字符串直接放进 `View` 会报错，必须包在 `Text` 里。

```tsx
<Text style={styles.body} numberOfLines={2}>
  正文
  <Text style={styles.link} onPress={open}>
    链接
  </Text>
</Text>
```

内层 `Text` 继承外层的文字样式，并跟外层排在同一行。`View` 不能放进 `Text`。

- `numberOfLines`：超出的行按 `ellipsizeMode` 截断，`tail`（默认）、`head`、`middle`、`clip`。不设行数时不会出现省略号。
- `selectable`：可以长按选择、复制。
- `onPress` / `onLongPress`：文字自己可点。iOS 按下有一块灰色高亮，不要就设 `suppressHighlighting`。
- `allowFontScaling`：是否跟随系统字号，默认 true。

iOS 可用 `adjustsFontSizeToFit` 在给定宽度里缩小字号，配合 `minimumFontScale`。Android 没有这个 prop。Android 上 `fontWeight: "600"` 经常不生效，除非字体文件里带这个字重。

# ScrollView

子节点一次性全部挂上，再在一个方向滚动。内容短、条数固定时用。会上百行的列表用 `FlatList`，否则首屏就要创建全部原生视图。

```tsx
<ScrollView
  style={styles.fill}
  contentContainerStyle={styles.content}
  keyboardShouldPersistTaps="handled"
>
  {children}
</ScrollView>
```

视口要有确定高度，常见写法是自身 `flex: 1`。高度如果由子节点撑开，内容多高它就多高，不会滚动。

`style` 是视口，`contentContainerStyle` 是里面那层内容。内容不足一屏也想撑满时，内容层用 `flexGrow: 1`，不要用 `flex: 1`：后者会把高度锁成一屏，内容再多也滚不动。只写在 `style` 上的 flex 只影响视口。

- `horizontal`：横向滚动。子节点要有确定宽度。
- `pagingEnabled`：按视口一页一页翻。
- `keyboardShouldPersistTaps`：`never`（默认）点一下先收键盘，子节点收不到这次点击；`handled` 子节点处理了点击就不再收。表单里常用 `handled`。
- `keyboardDismissMode`：`on-drag` 一拖就收键盘。iOS 还有 `interactive`。
- `stickyHeaderIndices`：这些下标的子节点滚到顶时吸住。
- `onScroll` 默认不每帧派发。要跟手就把 `scrollEventThrottle` 设为 `16`。

ref 上用 `scrollTo({ y, animated })` 和 `scrollToEnd()`。下拉刷新把 `RefreshControl` 传给 `refreshControl`。

关掉弹性：iOS 设 `bounces={false}`，Android 设 `overScrollMode="never"`。

外层竖滚、内层横滑一般没问题。同一方向套在一起时，里层加 `nestedScrollEnabled`（主要是 Android）。不要把纵向 `FlatList` 再包进纵向 `ScrollView`，既抢手势，也让列表失去按需渲染。头部放进 `ListHeaderComponent`。

# TextInput

受控输入：`value` 和 `onChangeText` 成对出现。只要初始值、之后不想管，用 `defaultValue`。

```tsx
<TextInput
  value={text}
  onChangeText={setText}
  placeholder="请输入"
  placeholderTextColor="#999"
  returnKeyType="done"
  onSubmitEditing={submit}
  style={styles.input}
/>
```

- `keyboardType`：`default`、`numeric`、`email-address`、`phone-pad`、`decimal-pad` 等。同名键盘两端长相不完全一样。
- `returnKeyType`：右下角按钮，`done`、`next`、`search`、`send`、`go`。
- `autoCapitalize`：`none`、`sentences`、`words`、`characters`。邮箱和密码用 `none`，并关掉 `autoCorrect`。
- `secureTextEntry`：密码。
- `multiline`：多行。此时回车优先换行，`onSubmitEditing` 不一定触发。
- `maxLength`：字数上限。`editable={false}` 只读。没有 `disabled`。
- `onSubmitEditing`：按下键盘提交键。单行默认会失焦，`blurOnSubmit={false}` 留住焦点，方便跳到下一格。
- 光标和选区颜色用 `selectionColor`。ref 上有 `focus()`、`blur()`、`clear()`。

Android 默认有一条底边，去掉用 `underlineColorAndroid="transparent"`。文字垂直不齐时设 `textAlignVertical: "top"`（多行贴顶）并把样式里的 `includeFontPadding` 设为 `false`。iOS 的清除按钮用 `clearButtonMode="while-editing"`。

两端默认内边距不一样。想对齐时先把 `padding` 写成 0，再按设计补。被键盘挡住见 `KeyboardAvoidingView`。

# Button

系统按钮，只有 `title`、`onPress`、`color`、`disabled`。`color` 在 iOS 上是文字颜色，在 Android 上是背景色。没有 `style`，字号、圆角、内边距都改不了。`disabled` 时不可点，外观会变淡。

```tsx
<Button title="提交" color="#1677ff" disabled={!canSubmit} onPress={submit} />
```

正式界面用 `Pressable` 自己画。`Button` 适合临时入口和示例。

# StatusBar

当前页的状态栏样式。同时挂多个时，最后渲染的那个生效；它卸载后回到上一层的设置。

```tsx
<StatusBar barStyle="dark-content" backgroundColor="#fff" />
```

- `barStyle`：`dark-content` 深色图标，`light-content` 浅色图标。
- `backgroundColor`、`translucent` 只作用于 Android。`translucent` 打开后状态栏盖在内容上，不占高度，页面顶部要自己留空。
- `hidden` 隐藏。`animated` 让显隐和颜色变化带动画。

不在组件树里的时机用 `StatusBar.setBarStyle`、`setBackgroundColor`、`setHidden`。和组件混用时，以最后一次设置为准。

# ActivityIndicator

系统转圈。

```tsx
<ActivityIndicator animating={loading} size="small" color="#1677ff" />
```

`size` 是 `"small"` 或 `"large"`，Android 还可以传数字当直径。`animating={false}` 时停住。`hidesWhenStopped` 默认 true，停下后不占位；要留住空位就设为 false。

# Switch

开关，`value` 和 `onValueChange` 受控。

```tsx
<Switch
  value={on}
  onValueChange={setOn}
  trackColor={{ false: "#d9d9d9", true: "#1677ff" }}
  thumbColor="#fff"
/>
```

- `trackColor`：关、开两种轨道色。iOS 关态还要设 `ios_backgroundColor`，只写 `trackColor.false` 时关着仍可能是系统色。
- `thumbColor`：圆钮颜色。iOS 上设了以后会去掉系统那圈阴影。
- `disabled`：不能拨。两端变淡的程度不一样。

尺寸是系统的，`style` 改不了宽高。`transform: [{ scale }]` 能缩小，热区一起变小。

# KeyboardAvoidingView

键盘弹起时把子节点顶上去。包住会被挡住的那一块，自身要有确定高度，一般是 `flex: 1`。

```tsx
<KeyboardAvoidingView
  style={styles.fill}
  behavior={Platform.OS === "ios" ? "padding" : undefined}
  keyboardVerticalOffset={headerHeight}
>
  {children}
</KeyboardAvoidingView>
```

- `padding`：加底边距。`height`：改自身高度。`position`：整体上移。iOS 常用 `padding`。
- Android 在窗口已是 `adjustResize` 时，系统已经把布局顶上去了，`behavior` 留空，否则会顶两次。没生效再试 `height`。
- `keyboardVerticalOffset`：导航栏之类已经占掉的高度。顶多了或顶少了先改这个数。

整页是滚动内容时，优先用 `ScrollView` 的 `keyboardShouldPersistTaps`，iOS 再加 `automaticallyAdjustKeyboardInsets`。固定在屏幕底部的输入条才需要这个组件。

# RefreshControl

下拉刷新。传给 `ScrollView`、`FlatList`、`SectionList` 的 `refreshControl`，不要当普通子节点渲染。

```tsx
<FlatList
  data={items}
  renderItem={renderItem}
  refreshControl={
    <RefreshControl
      refreshing={refreshing}
      onRefresh={reload}
      tintColor="#1677ff"
      colors={["#1677ff"]}
    />
  }
/>
```

`refreshing` 必须受控：请求开始设为 true，结束设回 false。一直是 true，转圈就不会停。

`tintColor` 和 `title` 是 iOS 的转圈颜色和文字。`colors`、`progressBackgroundColor` 是 Android 的转圈颜色和底。顶部有东西挡住指示器时，Android 用 `progressViewOffset` 往下错开。

# IOS特有

## InputAccessoryView

贴在键盘顶上的一条视图，只在 iOS 显示。放「完成」、上一项 / 下一项。不占页面高度，键盘收起时一起消失。

```tsx
<TextInput inputAccessoryViewID="done-bar" style={styles.input} />

<InputAccessoryView nativeID="done-bar" backgroundColor="#f2f2f2">
  <Button title="完成" onPress={Keyboard.dismiss} />
</InputAccessoryView>
```

`nativeID` 和输入框的 `inputAccessoryViewID` 写成同一个，这条才挂到对应输入框上。多个输入框可以共用一个 id。Android 没有这个组件，底部工具条用普通 `View` 自己排。

## SafeAreaView

给刘海和底部横条留出 padding。核心库里的这个组件只在 iOS 上有缩进，Android 上就是普通 `View`。

```tsx
<SafeAreaView style={styles.fill}>
  <Screen />
</SafeAreaView>
```

它放在屏幕最外层，也不能指定只留哪几条边。旋转、从模态返回时，缩进有时不更新。正式项目用 `react-native-safe-area-context` 的 `SafeAreaView` 或 `useSafeAreaInsets`，可以用 `edges` 只留顶部或底部。

# Android特有

## TouchableNativeFeedback
