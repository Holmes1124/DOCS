# 图片

本地图按屏幕倍率自动选文件：`icon.png`、`icon@2x.png`、`icon@3x.png` 放在一起，`require("./icon.png")` 即可。网络图、`file://`、`data:image/...;base64,...` 都写在 `uri` 里。

```tsx
<Image source={require("./avatar.png")} style={styles.avatar} />

<Image
  source={{ uri: "https://example.com/cover.jpg" }}
  style={{ width: "100%", aspectRatio: 16 / 9 }}
/>
```

网络图没有固有布局尺寸。样式里要有宽和高，或者一边有长度再加 `aspectRatio`。

本地 `require` 自带尺寸，可以不写死宽高，

按资源像素除以倍率显示比例要等图回来才知道时，用 `Image.getSize` 拿原始宽高，再设 `aspectRatio`。进页面之前想先下好，用 `Image.prefetch(uri)`。

## resizeMode

决定图怎么填进样式给出的框。写在 prop 上或写进 `style` 都可以。默认 `cover`。

| 值        | 效果                                       |
| --------- | ------------------------------------------ |
| `cover`   | 铺满框，多出来的裁掉，不变形               |
| `contain` | 整张放进框，可能留空                       |
| `stretch` | 拉满框，不保持比例                         |
| `center`  | 不缩放，居中。比框大就裁切                 |
| `repeat`  | 按原尺寸平铺。本地图可靠，网络图支持不完整 |
| `none`    | 不缩放，对齐左上角                         |

`tintColor` 给非透明像素整体着色，适合单色图标。`blurRadius` 是模糊半径。

### 网络图

`uri` 上可以带请求头。带 token 的图把鉴权放在 `headers` 里。

```tsx
<Image
  source={{
    uri,
    headers: { Authorization: `Bearer ${token}` },
    cache: "force-cache",
  }}
  style={styles.cover}
  defaultSource={require("./placeholder.png")}
  onLoadStart={onLoadStart}
  onLoad={onLoad}
  onError={onError}
  onLoadEnd={onLoadEnd}
/>
```

- `cache` 只在 iOS 生效：`default` 走系统策略，`reload` 跳过缓存，`force-cache` 尽量用缓存，`only-if-cached` 没有缓存就失败。Android 用 Fresco 自己的磁盘缓存，不看这个字段。要刷新同一张图，换 `uri`（加查询参数）。
- `defaultSource` 是加载完成前的本地占位图，只能 `require`。iOS 可用；Android 的 debug 包会忽略它。
- `onLoad` 的 `nativeEvent.source` 里有加载后的 `width`、`height` 和 `uri`。`onError` 看 `nativeEvent.error`。

同一张逻辑图有多档地址时，`source` 传数组，并写上每档的 `width` / `height`，运行时选最接近设备的那档。

动图：iOS 直接支持 GIF。裸 RN 的 Android 默认不带动图解码，要在 `android/app/build.gradle` 加上 Fresco 的 `animated-gif`。静态 WebP 两端都能显示，动画 WebP 在 Android 上同样要额外依赖。Expo 工程一般已经带上这些。

## ImageBackground

带孩子的图片容器：背后一张 `Image`，孩子排在上面。`style` 给外层 `View`，管尺寸、圆角和孩子怎么排。`imageStyle` 只给背后那张图。

容器自己要有尺寸。孩子撑不开、又没写宽高时，背景图的面积是 0。

```tsx
<ImageBackground
  source={{ uri }}
  style={styles.banner}
  imageStyle={styles.bannerImage}
>
  <Text style={styles.title}>标题</Text>
</ImageBackground>
```

```tsx
const styles = StyleSheet.create({
  banner: {
    width: "100%",
    height: 180,
    justifyContent: "flex-end",
    overflow: "hidden",
    borderRadius: 12,
  },
  bannerImage: {
    borderRadius: 12,
  },
});
```

圆角要在外层加 `overflow: "hidden"`。只写在 `style` 的 `borderRadius` 上时，背后的图是绝对定位铺满的，四个角会露在圆角外面。`resizeMode`、`onLoad`、`onError` 和 `Image` 一样，写在 `ImageBackground` 自己身上。

## 不显示和占内存

- 网络图没写宽高，也没有 `aspectRatio`。
- `uri` 是空字符串或相对路径。本地文件用 `file://` 开头的绝对路径。
- 父节点高度是 0，`height: "100%"` 跟着变成 0。
- 请求要鉴权但没带 `headers`，失败在 `onError`。
- Android 上 GIF 不动或空白：缺 `animated-gif` 依赖。
- 原图几千像素，格子只有几十：Android 加 `resizeMethod="resize"`，或者上传前就切好尺寸。
- 同一地址更新了内容仍看到旧图：iOS 用 `cache: "reload"`，两端都稳妥的做法是改 `uri`。

磁盘缓存、优先级、失败重试要自己控时，再用 `react-native-fast-image` 或 Expo 的 `expo-image`。核心 `Image` 不管请求队列，只负责把已经拿到的图画出来。

## 图片加载性能优化

1. 按格子尺寸要图，不要下原图。内存按解码像素算，一张 4000×3000 大约 48MB。`resizeMode` 只影响怎么画进框里，像素数不变。格子 120dp、3 倍屏，向 CDN 要大约 360 像素的那一档。换成 WebP 只省流量，像素还是原图那么多，内存不会降。
2. Android 在解码前缩小。样式里写上具体宽高，再设 `resizeMethod="resize"`。只写百分比时，开始解码往往还不知道目标尺寸，仍然按原图解。图本来就接近格子时用 `scale`，默认是 `auto`。iOS 没有这个 prop，要小的解码结果就换一张更小的图。
3. 列表里关掉淡入。`fadeDuration` 只在 Android，默认 `300`。设成 `0`，避免加载完闪一下，滑回去再淡入一次。
4. 打开缓存，同一张图不要反复请求。iOS 用 `cache: "force-cache"`。Android 走 Fresco 自己的磁盘缓存，不看这个字段。同一条 `uri` 反复写成新的 `{ uri }` 不会重新下载；地址变了，或者先设成空再设回来，才会重新请求。内容更新了就改 `uri`。
5. 屏幕外的图先不要挂上。列表交给虚拟列表，滑出窗口的行卸掉，图一起卸。`Image.prefetch` 只拉即将进屏幕的几张，整表预取会和当前这屏抢带宽。
6. 大图不要进包，也不要写成 base64。`require` 和 `data:image/...;base64` 都会把原图留在内存里，base64 还在 JS 里多留一份字符串。界面动效用动画，不用大 GIF，GIF 会把每一帧都解码进来。`blurRadius` 是实时模糊，列表里很贵，模糊放到服务端做好。
7. 要优先级、占位和回收解码结果时，换 `expo-image` 或 `react-native-fast-image`。核心 `Image` 不排队，也不按优先级取消正在下的图。

```tsx
<Image
  source={{ uri, cache: "force-cache" }}
  style={{ width: 120, height: 120 }}
  resizeMethod="resize"
  fadeDuration={0}
/>
```

## react-native-fast-image

核心 `Image` 的替换件。iOS 用 SDWebImage，Android 用 Glide。核心 `Image` 在 Android 上走 Fresco，两边缓存不互通，同一张图各下一遍。

它解决的是核心 `Image` 管不到的三件事：两端都能指定缓存策略、能给请求排优先级、能带鉴权头。视图有确定宽高时，按视图尺寸解码，原图不会整张进内存。GIF 两端都能播，不用再加 Fresco 的 `animated-gif`。

10.x 要新架构，React Native 0.83 及以上（Expo SDK 55 及以上），而且带原生代码，Expo Go 里跑不了。旧架构或更老的 RN 装 `react-native-fast-image@9`。9 里优先级和缓存写成 `FastImage.priority.high`、`FastImage.cacheControl.immutable`，10 里改成字符串。

```tsx
import FastImage from "react-native-fast-image";

<FastImage
  style={{ width: 120, height: 120 }}
  source={{
    uri,
    headers: { Authorization: `Bearer ${token}` },
    priority: "high",
    cache: "immutable",
  }}
  objectFit="cover"
  placeholder={require("./placeholder.png")}
/>;
```

- `cache` 默认 `immutable`：下一次，之后一直用这份，直到 `uri` 或 `cacheKey` 变了。带过期参数的签名地址用 `cacheKey` 指认同一张图，内容更新时把 key 一起改掉。`web` 按响应头决定要不要重新请求。`cacheOnly` 只读缓存，没有就失败。
- `priority` 是 `low`、`normal`、`high`。只是谁先开始下的提示，同时下好几张，不保证先下完。
- `placeholder` 是加载中和失败时的占位。`require` 的图在 Android debug 包里不显示，release 包可以。9 里这个 prop 叫 `defaultSource`。
- `objectFit` 对应核心 `Image` 的 `resizeMode`，默认 `cover`。取值是 `cover`、`contain`、`fill`、`none`、`scale-down`。9 里这个 prop 叫 `resizeMode`。

进页面之前先下好：

```tsx
await FastImage.preload([{ uri, memoryCache: false }]);
```

`memoryCache: false` 只落磁盘，不先解码。大图和下一页用这个，避免预取就把内存占满。

退出登录清掉缓存：`clearMemoryCache()` 只丢内存里的解码结果，下次从磁盘再解；`clearDiskCache()` 连磁盘一起清。没有删某一张的接口，要换图就改 `cacheKey`。

Android 工程里如果已经有自己的 Glide `AppGlideModule`，不处理的话 FastImage 会加载失败。10 的组件本身不接收 `children`，图上要叠字用 `FastImageBackground`。
