# 国际化

国际化让同一套页面按用户语言展示文案、数字、日期和布局方向。语言包负责“显示什么”，布局方向负责“从哪一边开始排”。阿拉伯语、希伯来语这类语言从右往左书写，适配重点在布局镜像、文字方向和夹在句子里的数字。

## 阿拉伯语适配

阿拉伯语界面是从右到左（RTL）。阅读从右侧开始，列表的第一项在右边，返回箭头指向右边。金额、卡号、手机号、邮箱仍然按从左到右显示，夹在阿拉伯语句子里时要单独约束方向。

### 布局何时进入 RTL

React Native 用 `I18nManager` 决定当前是否按 RTL 排版。`I18nManager.isRTL` 为真时，根节点的布局方向是 RTL。

判断顺序如下：

1. `forceRTL(true)` 生效时，`isRTL` 为真。
2. `allowRTL(false)` 时，`isRTL` 为假。
3. 其余情况看设备和原生配置。

- iOS：设备首选语言是 RTL 语言，并且该语言出现在应用声明的本地化里（Xcode 的 `knownRegions`，或 Info.plist 的 `CFBundleLocalizations`）。
- Android：设备首选语言是 RTL 语言，并且 `AndroidManifest.xml` 的 `application` 上设置了 `android:supportsRtl="true"`。

应用内切换语言时，界面语言以业务选择为准。设备是英文、用户把 App 切到阿拉伯语时，系统语言不会自动把布局改成 RTL，需要按当前语言设置方向。

```tsx
import { I18nManager } from "react-native";

const RTL_LANGS = new Set(["ar", "he", "fa", "ur"]);

export function isRtlLanguage(language: string) {
  const code = language.split("-")[0].toLowerCase();
  return RTL_LANGS.has(code);
}

export function applyLayoutDirection(language: string) {
  const rtl = isRtlLanguage(language);
  I18nManager.allowRTL(rtl);
  if (I18nManager.isRTL !== rtl) {
    I18nManager.forceRTL(rtl);
    return true; // 方向变了，需要重新加载后布局才生效
  }
  return false;
}
```

`allowRTL`、`forceRTL` 会持久化，并且在下一次启动后才完整生效。方向变化后要重载 JS，例如调用原生提供的 reload，或 `RNRestart`。切换完成前继续用旧方向渲染，会出现文案已是阿拉伯语、布局仍从左到右的中间态。

`forceRTL` 适合应用自己决定语言的场景。只跟随系统语言时，保持 `allowRTL(true)`，由设备和原生配置决定方向。

### 用逻辑方向写样式

和方向有关的间距、定位、边框使用逻辑属性。`start` 是阅读起点，`end` 是阅读终点。LTR 下 `start` 等于左边，RTL 下 `start` 等于右边。

| 物理属性 | 逻辑属性 |
| --- | --- |
| `marginLeft` / `marginRight` | `marginStart` / `marginEnd` |
| `paddingLeft` / `paddingRight` | `paddingStart` / `paddingEnd` |
| `left` / `right` | `start` / `end` |
| `borderLeftWidth` / `borderRightWidth` | `borderStartWidth` / `borderEndWidth` |
| `borderTopLeftRadius` | `borderTopStartRadius` |
| `borderTopRightRadius` | `borderTopEndRadius` |

`start`、`end` 的优先级高于同一侧的 `left`、`right`。一个元素上同时写物理属性和逻辑属性时，RTL 下的结果会和预期错开，同一处只保留逻辑属性。

```tsx
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingStart: 16,
    paddingEnd: 12,
  },
  badge: {
    position: "absolute",
    top: 0,
    end: 0,
  },
  title: {
    marginStart: 8,
    textAlign: "left",
  },
});
```

`flexDirection: "row"` 会跟随布局方向。LTR 下第一个子节点在左边，RTL 下第一个子节点在右边。需要固定物理顺序的内容，例如数字键盘、播放进度、品牌标志，给容器设置 `direction: "ltr"`，子节点继续按从左到右排列。

```tsx
<View style={{ flexDirection: "row", direction: "ltr" }}>
  <Key label="1" />
  <Key label="2" />
  <Key label="3" />
</View>
```

`direction` 可取 `inherit`、`ltr`、`rtl`。根节点默认跟随当前语言方向，子节点默认继承。

当前版本里，`swapLeftAndRightInRTL` 默认开启，RTL 下 `marginLeft` 会落到阅读起点一侧。这个开关是全局的，业务或调试菜单改掉之后，所有物理左右都会换边。逻辑属性不依赖这个开关，样式按逻辑属性来写。

`transform` 里的 `translateX` 始终按物理坐标移动，正值向右。抽屉、滑动删除、指示条这类动画要用 `I18nManager.isRTL` 把位移取反，或者改用 `start` 定位。

```tsx
const offset = I18nManager.isRTL ? -distance : distance;
```

### 文字对齐和混排

文字对齐到阅读起点时使用 `textAlign: "left"` 或 `textAlign: "start"`。在 RTL 布局里，`left` 表示起点，渲染结果在右侧。`textAlign: "right"` 或 `"end"` 对齐到阅读终点。

`textAlign` 的默认值是 `auto`，方向跟随这段文字里第一个强方向字符。阿拉伯语句子会靠右，以英文或数字开头的句子会靠左。同一行里有的文案以阿拉伯语开头、有的以拉丁字母开头时，对齐会不一致。正文统一显式设置对齐，由自定义 `Text` 带上默认样式。

```tsx
import { Text as RNText, type TextProps } from "react-native";

export function Text({ style, ...props }: TextProps) {
  return <RNText style={[{ textAlign: "left" }, style]} {...props} />;
}
```

调用方传入的 `style` 放在后面，可以覆盖默认对齐。居中标题继续传 `textAlign: "center"`。

阿拉伯语句子里的卡号、金额、手机号、邮箱、URL、英文姓名保持从左到右。双向文本算法会按字符方向重排，数字和后面的符号容易跑到错误的一侧。把这类片段包进隔离符，内部方向固定，外部句子的方向不受影响。

```ts
const LRI = "\u2066"; // Left-to-Right Isolate
const PDI = "\u2069"; // Pop Directional Isolate

export function ltrIsolate(value: string) {
  return `${LRI}${value}${PDI}`;
}

// 余额 1,280.50 SAR
const text = `الرصيد ${ltrIsolate("1,280.50 SAR")}`;
```

`writingDirection` 用来指定一段文字的书写方向，取值为 `auto`、`ltr`、`rtl`。这个样式在 iOS 上生效，Android 会忽略。跨端需要固定方向时，隔离符在两端都有效。整段都是卡号或金额的 `Text`，可以在外层加 `direction: "ltr"`，并让这段文字左对齐。

```tsx
<Text style={{ direction: "ltr", textAlign: "left" }}>{cardNumber}</Text>
```

输入框同样处理。手机号、验证码、金额、邮箱输入使用从左到右的内容方向，占位文字仍可按界面语言显示。

```tsx
<TextInput
  style={{ writingDirection: "ltr", textAlign: "left", direction: "ltr" }}
  keyboardType="phone-pad"
  value={phone}
/>
```

### 数字、日期和复数

阿拉伯语地区同时存在西阿拉伯数字 `0123456789` 和东阿拉伯数字 `٠١٢٣٤٥٦٧٨٩`。金额、卡号、验证码、订单号通常固定使用西阿拉伯数字，避免和对账、复制、客服核对不一致。格式化时显式指定 `numberingSystem: "latn"`。

```ts
const amount = new Intl.NumberFormat("ar", {
  style: "currency",
  currency: "SAR",
  numberingSystem: "latn",
}).format(1280.5);

const date = new Intl.DateTimeFormat("ar", {
  numberingSystem: "latn",
  year: "numeric",
  month: "short",
  day: "numeric",
}).format(new Date());
```

部分地区使用伊斯兰历。需要按当地习惯展示日期时，在 locale 上指定历法，例如 `ar-SA-u-ca-islamic`。业务日期、账单日期继续用公历，界面文案再按产品约定选择历法。

阿拉伯语的复数有六类：`zero`、`one`、`two`、`few`、`many`、`other`。文案按数量分支，由 `Intl.PluralRules` 选出类别，语言包为每一类准备句子。数量放进句子时同样做方向隔离。

```ts
const rules = new Intl.PluralRules("ar");

const cardCountText: Record<Intl.LDMLPluralRule, string> = {
  zero: "لا توجد بطاقات",
  one: "بطاقة واحدة",
  two: "بطاقتان",
  few: `${ltrIsolate(String(count))} بطاقات`,
  many: `${ltrIsolate(String(count))} بطاقة`,
  other: `${ltrIsolate(String(count))} بطاقة`,
};

const label = cardCountText[rules.select(count)];
```

句子里的变量使用具名占位，翻译可以按阿拉伯语语序调整位置。把多段文案直接拼接，语序会固定成源语言的顺序。

### 图标、字体和原生方向

表示方向的图标在 RTL 下镜像：返回、前进、进入详情的箭头、步骤条的指向。品牌标志、时钟、播放控制、对勾、国旗保持原方向。镜像可以用样式完成，也可以按方向换资源。

```tsx
<Image
  source={backIcon}
  style={{ transform: [{ scaleX: I18nManager.isRTL ? -1 : 1 }] }}
/>
```

带文字的图片、运营位和空状态插画按语言准备资源。只做水平翻转会把图里的字也翻过去。

阿拉伯语字母会连写，`letterSpacing` 会拉开字母间距并破坏连写，阿语样式里保持默认字距。字体文件需要包含阿拉伯文字形，缺字形时系统回退到其他字体，行高和基线会变化。字号沿用设计稿时，检查带音标的文案是否被 `lineHeight` 裁切，必要时加大行高。

导航栏的返回按钮、侧滑返回方向跟随布局方向。React Navigation 在 RTL 下会镜像栈动画，前提是启动时 `I18nManager.isRTL` 已经是目标方向。语言切换后如果没有重载，导航方向会停在切换前的状态。

### 验收

阿拉伯语适配按下面几项核对：

- 设备语言为阿拉伯语时，冷启动后的布局从右到左。
- 应用内从中文或英文切到阿拉伯语后，重载完成，布局、导航返回方向和文字对齐一起变成 RTL。
- 再切回中文或英文后，布局恢复从左到右。
- 列表项、表单标签、开关和角标落在阅读起点或终点，绝对定位的角标使用 `end`。
- 金额、卡号、手机号、邮箱在阿拉伯语句子中保持从左到右，数字使用约定的数字体系。
- 返回箭头已镜像，品牌标志和播放按钮保持原方向。
- 阿语文案没有被固定宽度截断，连写字母没有被字距拆开。
- 数字键盘和进度条保持产品约定的物理顺序。
