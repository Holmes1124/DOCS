# 虚拟列表

只挂窗口里的几屏，滚出窗口的行卸载或复用。数据会变长就用这一组。`VirtualizedList` 是底座，`FlatList` 和 `SectionList` 只是把数据源换成数组。

## FlatList

```tsx
getItemLayout={(_, index) => ({
  length: ITEM_HEIGHT,
  offset: ITEM_HEIGHT * index,
  index,
})}

<FlatList
  // 换成新数组才会刷新，原地 push 不会触发更新
  data={items}
  // 返回稳定 id。用下标当 key，重排或删除时行状态会串
  keyExtractor={(item) => item.id}
  // 行组件用 memo
  renderItem={({ item }) => <Row item={item} />}
  ItemSeparatorComponent={Separator}
  ListEmptyComponent={Empty}
  onEndReached={loadMore}
  onEndReachedThreshold={0.3}
  // 大于 1 时是多列,列数一变就要同时改 FlatList 的 key，强制重建
  numColumns={1}
  // 行高固定时给 `getItemLayout`，列表不用逐行测量
  getItemLayout={getItemLayout}
  // 初始渲染数量
  initialNumToRender={21}
  // 窗口大小（屏数），默认21，上下各10屏
  windowSize={21}
  // 默认 `10`，之后每一批最多补多少行
  maxToRenderPerBatch={5}
  // 两批之间隔多少毫秒。快滑白块多，就把每批加大、间隔减小
  updateCellsBatchingPeriod={50}
  // 把滚出窗口的原生子节点卸掉, Android 默认开，iOS 默认关
  removeClippedSubviews
/>
```

- `ListHeaderComponent`、`ListFooterComponent`、`ListEmptyComponent` 是头、尾和空态。空态只在 `data` 长度为 0 时出现。
- `ItemSeparatorComponent` 画在行与行之间，不画在头尾外侧。
- `onEndReached` 在距底部 `onEndReachedThreshold`（相对可视高度的比例）时调用。用加载标记挡住重复请求。
- `horizontal` 横向，`inverted` 翻转。聊天记录把最新一条放在数组末尾，再打开 `inverted`。

### FlatList性能优化

- 列表项用 React.memo 包裹
- 避免在 renderItem 中创建函数和对象
- 固定高度列表设置 getItemLayout
  这样做能获得三个好处：
  1. 跳转到任意位置时不需要计算
  2. 滚动性能更好
  3. 初始化速度更快
- 使用稳定的 ID 作为 key
  使用 index 作为 key 会带来三个问题：
  1. 列表项顺序改变时错误复用
  2. 删除或插入项时性能问题
  3. React 无法正确追踪组件状态

- 优化图片加载
  1. 使用react-native-fast-image
  2. 使用合适尺寸的图片，不要加载超大图
  3. 启用图片缓存
  4. 考虑使用 CDN 的缩略图服务
  5. 延迟加载屏幕外的图片
- 合理设置性能参数
- 减少组件层级
- 大数据使用分页加载
- 监控性能指标
  在模拟器或真机上打开 Performance Monitor（摇一摇设备，选择 "Show Perf Monitor"），重点观察三个指标：JS 帧率、UI 帧率、内存使用

```ts
// 性能监控工具YellowBox
import { YellowBox } from 'react-native';

// 开发时启用性能监控
if (__DEV__) {
  const {enableScreens} = require('react-native-screens');
  enableScreens();
}

// 使用 console.time 测量渲染时间
console.time('FlatList render');
<FlatList ... />
console.timeEnd('FlatList render');

```

- 在真机上测试

## SectionList

分组列表。`sections` 的每一项是 `{ data, ...你自己的字段 }`，这一组的行放在 `data` 里。

```tsx
<SectionList
  sections={sections}
  keyExtractor={(item) => item.id}
  renderItem={({ item }) => <Row item={item} />}
  renderSectionHeader={({ section }) => (
    <Text style={styles.header}>{section.title}</Text>
  )}
  stickySectionHeadersEnabled
/>
```

`renderSectionHeader` / `renderSectionFooter` 是组头组尾。粘性头由 `stickySectionHeadersEnabled` 控制，iOS 默认开，Android 默认关。组与组之间用 `SectionSeparatorComponent`，组内行之间仍用 `ItemSeparatorComponent`。

## VirtualizedList

数据不是一段连续数组时直接用它：自己告诉列表一共多少项、第 n 项是什么。`FlatList` 就是用数组下标实现了这两个函数。

```tsx
<VirtualizedList
  data={store}
  getItem={(data, index) => data.lookup(index)}
  getItemCount={(data) => data.size}
  keyExtractor={(item) => item.id}
  renderItem={({ item }) => <Row item={item} />}
/>
```

普通数组用 `FlatList` 即可。`getItemLayout`、`onEndReached`、窗口相关 prop 和 `FlatList` 相同。
