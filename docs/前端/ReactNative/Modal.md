# Modal

盖住整个应用的原生浮层。挂在哪一层不影响它盖住谁，显不显示只看 `visible`。

```tsx
<Modal
  visible={open}
  transparent
  animationType="fade"
  presentationStyle="overFullScreen"
  onRequestClose={() => setOpen(false)}
>
  <Pressable style={styles.mask} onPress={() => setOpen(false)}>
    <Pressable style={styles.sheet} onPress={() => {}}>
      {children}
    </Pressable>
  </Pressable>
</Modal>
```

- `animationType`：`none`、`slide`（从底部滑入）、`fade`。
- `transparent`：背后的页面留着。iOS 上要同时设 `presentationStyle="overFullScreen"`，否则底是不透明的。遮罩颜色自己画一层。
- `onRequestClose`：Android 返回键。不处理的话，返回会关掉后面的页面。
- `presentationStyle`（iOS）：`fullScreen`、`pageSheet`、`formSheet`、`overFullScreen`。`pageSheet` 是系统卡片，`transparent` 不生效。
- `statusBarTranslucent`（Android）：伸到状态栏下面。遮罩要铺满屏幕时打开。
- `onShow` 是出现动画结束。`onDismiss` 只在 iOS 上有，是消失动画结束。

内层空的 `onPress` 用来把点击接住，避免点到内容也触发外层遮罩。内容里的按钮仍然写自己的 `onPress`。同时只留一个 `visible` 的 `Modal`，叠两层时返回键和动画容易缠在一起。
