# 手势库

## PanResponder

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
