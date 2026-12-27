# Vue3

Vue 3 的运行时主路径是：用 `Proxy` 把状态变成响应式；把模板编成带补丁标记的 `render`；`render` 读数据、产出虚拟 DOM，再 patch 到真实 DOM。数据一改，依赖这份数据的渲染 effect 会再跑一遍。组件逻辑用 Composition API 按功能收在一起。下面按这个顺序写。入口是 `createApp`：

```js
import { createApp } from "vue";
import App from "./App.vue";

createApp(App).mount("#app");
```

## Vue三要素

三要素仍是：**响应式**、**模板编译**、**虚拟 DOM**。Composition API、Pinia、`<script setup>` 都建立在这三层之上。

| 要素 | 做什么 | 核心对象 |
| --- | --- | --- |
| 响应式 | 读数据时收集依赖，改数据时通知更新 | `Proxy`、`effect`、`track`、`trigger` |
| 模板编译 | 把模板编成带补丁标记的 `render` | `baseCompile`、`patchFlag`、静态提升、Block |
| 虚拟 DOM | 用 JS 对象描述节点，按标记缩小比对范围 | `VNode`、`patch`、`dynamicChildren` |

一次 `createApp(App).mount("#app")` 的主路径：

```mermaid
flowchart TD
  init["createApp(App).mount"] --> setup["setup / data<br/>得到 reactive / ref"]
  setup --> effect["渲染 effect<br/>执行 render()"]
  effect --> render["render 读 state.xxx<br/>Proxy get → track 记下 effect"]
  render --> patch["patch 出真实 DOM"]
  set["state.xxx = 新值"] --> trigger["Proxy set → trigger"]
  trigger --> queue["把渲染 effect 推进队列"]
  queue --> tick["微任务 flush，再跑 render / patch"]
  tick --> effect
```

和 Vue 2 对照时，可以先记住这几处：

| | Vue 2 | Vue 3 |
| --- | --- | --- |
| 劫持方式 | `Object.defineProperty` | `Proxy` |
| 依赖收集 | 每个属性一个 `Dep`，订阅者是 `Watcher` | `WeakMap` 按对象、再按 key 存 effect 集合 |
| 新增 / 删除属性、数组下标 | 需要 `$set`，下标写入检测不到 | 直接改就能触发 |
| 编译产物 | 普通 `render`，静态节点只打 `static` 标记 | `patchFlag`、静态提升、Block 树 |
| 子节点 diff | 双端比较 | 头尾同步后，剩余节点用最长递增子序列 |

### 响应式原理

Vue 3 把对象交给 `Proxy`。读任意 key 走 `get`，写、删、改数组 `length` 走 `set` / `deleteProperty`。嵌套对象在**第一次被读到**时再包一层 Proxy，根对象在 `reactive()` 时立刻代理。

- **读**：渲染 effect、computed、watch 读到这个属性，`track(target, key)` 把当前 `activeEffect` 收进这个 key 的依赖集合。
- **写**：`trigger(target, key)` 通知这些 effect。组件渲染会进调度队列，同一轮里多次修改只 flush 一次。

```js
import { reactive, ref } from "vue";

const state = reactive({
  msg: "hi",
  user: { name: "Ada" },
  list: [1, 2],
});

state.msg = "hello"; // 视图更新
state.user.age = 18; // 新属性，视图更新
delete state.user.name; // 删除属性，视图更新
state.list[0] = 9; // 按下标改数组，视图更新
state.list.length = 0; // 改 length，视图更新
```

`ref` 用带 `value` 的对象包一层。模板里会自动解包，脚本里要写 `.value`。对象类型的 `ref` 内部会再走 `reactive`。

```js
const count = ref(0);
count.value++; // 脚本里改 .value

const user = ref({ name: "Ada" });
user.value.name = "Bob"; // 内部已是 reactive，改嵌套字段也能触发
```

`reactive` 只接受对象。解构走的是当时 `get` 到的值，基本类型字段会变成普通变量：

```js
const state = reactive({ count: 0 });
  let { count } = state; // count 已是数字 0，之后改 state.count，这个变量保持 0
  const { count: countRef } = toRefs(state); // countRef 是 ref，仍指向原字段
```

#### 依赖关系

```text
targetMap: WeakMap
  state ──► Map
              "msg"  ──► Set { 渲染 effect, watch effect }
              "list" ──► Set { 渲染 effect }
              ITERATE_KEY ──► Set { 用 Object.keys / v-for 读过整个对象的 effect }
```

一个 key 可以对应多个 effect；一个 effect 渲染时可能读到多个 key，于是会同时挂在多个 Set 上。`activeEffect` 表示当前正在收集依赖的那一个 effect，用栈保存，避免嵌套渲染把外层 effect 冲掉。

effect 每次重新执行前，先把自己从旧的依赖集合里摘掉，再按这一次实际读到的 key 重新收集。`v-if` 切走之后，这一次没读到的字段会退出依赖集合，后续只有仍被读取的字段变化才会再次触发。

#### 简单伪代码实现

下面是一份能跑通的最小实现：`reactive`、`ref`、`effect`、`track` / `trigger`、依赖清理。和源码比，省略了 `readonly`、`shallowReactive`、数组 `includes` 这类会读 `length` 和索引的特殊处理、调度器 `queueJob` 等细节。

```js
// target → key → 依赖这个 key 的 effect 集合
const targetMap = new WeakMap();

let activeEffect = null;
const effectStack = [];

function cleanup(effectFn) {
  // 执行前先从旧依赖里摘掉自己，这一次读到的 key 会重新 collect
  for (const dep of effectFn.deps) {
    dep.delete(effectFn);
  }
  effectFn.deps.length = 0;
}

function effect(fn, options = {}) {
  const effectFn = () => {
    cleanup(effectFn);
    try {
      activeEffect = effectFn;
      effectStack.push(effectFn);
      return fn();
    } finally {
      effectStack.pop();
      activeEffect = effectStack[effectStack.length - 1] || null;
    }
  };
  effectFn.deps = [];
  effectFn.options = options;
  if (!options.lazy) effectFn(); // computed 先不跑，等读 .value 再算
  return effectFn;
}

function track(target, key) {
  if (!activeEffect) return;
  let depsMap = targetMap.get(target);
  if (!depsMap) {
    depsMap = new Map();
    targetMap.set(target, depsMap);
  }
  let dep = depsMap.get(key);
  if (!dep) {
    dep = new Set();
    depsMap.set(key, dep);
  }
  if (!dep.has(activeEffect)) {
    dep.add(activeEffect);
    activeEffect.deps.push(dep); // 留给 cleanup 用
  }
}

function trigger(target, key) {
  const depsMap = targetMap.get(target);
  if (!depsMap) return;
  const effects = new Set();
  const add = (dep) => dep && dep.forEach((effectFn) => effects.add(effectFn));
  add(depsMap.get(key));
  // 改数组下标或 length 时，依赖 length / 遍历的 effect 也要跑
  if (Array.isArray(target) && key === "length") {
    depsMap.forEach((dep, k) => {
      if (k !== "length" && Number(k) >= target.length) add(dep);
    });
  }
  if (Array.isArray(target) && key !== "length") {
    add(depsMap.get("length"));
  }
  effects.forEach((effectFn) => {
    if (effectFn.options.scheduler) effectFn.options.scheduler(effectFn);
    else effectFn();
  });
}

const reactiveMap = new WeakMap();

function reactive(target) {
  if (!target || typeof target !== "object") return target;
  if (reactiveMap.has(target)) return reactiveMap.get(target);

  const proxy = new Proxy(target, {
    get(target, key, receiver) {
      if (key === "__v_raw") return target;
      const res = Reflect.get(target, key, receiver);
      track(target, key);
      // 嵌套对象懒代理：读到时再包一层
      if (res && typeof res === "object") return reactive(res);
      return res;
    },
    set(target, key, value, receiver) {
      const oldValue = target[key];
      const hadKey = Array.isArray(target)
        ? Number(key) < target.length
        : Object.prototype.hasOwnProperty.call(target, key);
      const result = Reflect.set(target, key, value, receiver);
      // 只有「当前这个 proxy 对应的那份原对象」被改到时才 trigger，避免原型链上重复通知
      if (target === receiver.__v_raw || target === receiver) {
        if (!hadKey) {
          trigger(target, Array.isArray(target) ? "length" : key);
          if (!Array.isArray(target)) trigger(target, "ITERATE_KEY");
        } else if (oldValue !== value) trigger(target, key);
      }
      return result;
    },
    deleteProperty(target, key) {
      const hadKey = Object.prototype.hasOwnProperty.call(target, key);
      const result = Reflect.deleteProperty(target, key);
      if (hadKey && result) {
        trigger(target, key);
        trigger(target, Array.isArray(target) ? "length" : "ITERATE_KEY");
      }
      return result;
    },
    has(target, key) {
      track(target, key);
      return Reflect.has(target, key);
    },
    ownKeys(target) {
      // for...in、Object.keys、v-for 遍历对象时收集
      track(target, Array.isArray(target) ? "length" : "ITERATE_KEY");
      return Reflect.ownKeys(target);
    },
  });

  reactiveMap.set(target, proxy);
  return proxy;
}

function ref(raw) {
  const wrapper = {
    __v_isRef: true,
    get value() {
      track(wrapper, "value");
      return raw;
    },
    set value(newVal) {
      if (newVal === raw) return;
      raw =
        newVal !== null && typeof newVal === "object" ? reactive(newVal) : newVal;
      trigger(wrapper, "value");
    },
  };
  if (raw && typeof raw === "object") raw = reactive(raw);
  return wrapper;
}

function computed(getter) {
  let value;
  let dirty = true;
  const runner = effect(getter, {
    lazy: true,
    scheduler() {
      if (!dirty) {
        dirty = true;
        trigger(computedRef, "value"); // 依赖变了，通知读过这个 computed 的渲染 effect
      }
    },
  });
  const computedRef = {
    __v_isRef: true,
    get value() {
      if (dirty) {
        value = runner();
        dirty = false;
      }
      track(computedRef, "value");
      return value;
    },
  };
  return computedRef;
}

// 最小组件：setup 返回的状态交给渲染 effect
function mount(component, el) {
  const state = component.setup();
  const root = document.querySelector(el);
  effect(() => {
    root.textContent = component.render(state);
  });
  return state;
}

const state = mount(
  {
    setup() {
      return reactive({ msg: "hello" });
    },
    render(state) {
      return state.msg; // 读 state.msg → track
    },
  },
  "#app",
);

state.msg = "world"; // trigger → 渲染 effect 再跑，DOM 变成 world
```

读一次、写一次的调用链：

```text
首次渲染
  effect(render)
    activeEffect = 渲染 effect
    render() 读 state.msg
      Proxy get → track(state, "msg")
        targetMap.get(state).get("msg") = Set { 渲染 effect }
    把 render 结果写进 DOM

state.msg = "world"
  Proxy set → trigger(state, "msg")
    渲染 effect 再执行
      cleanup 后重新 track
      render()，DOM 更新
```

源码里组件的渲染 effect 带 `scheduler`：`trigger` 时只把 job 推进队列，当前栈清空后在微任务里 flush。上面伪代码为了看清主路径，写成了同步更新。

#### computed、watch、watchEffect

`computed` 是带缓存的 ref：依赖没变时直接返回上次的值。依赖变了只把 `dirty` 标上，等下次读取 `.value` 再重算。渲染读到 computed 时，会把渲染 effect 收进 computed 自己的依赖里。

`watchEffect` 立刻跑一遍传入的函数，函数里读到的响应式数据就是依赖；之后这些数据变了再跑。适合「依赖写在函数体里、副作用跟着跑」的场景。

`watch` 显式指定数据源，默认懒执行，回调能拿到新值和旧值。数据源可以是 ref、getter、reactive 对象（对 reactive 会深层遍历）。

```js
import { reactive, ref, computed, watch, watchEffect } from "vue";

const state = reactive({ count: 0, name: "Ada" });
const double = computed(() => state.count * 2);

watchEffect(() => {
  // 首次立刻执行；之后 state.count 变了再执行
  console.log(double.value);
});

watch(
  () => state.count,
  (next, prev) => {
    console.log(next, prev);
  },
);

const id = ref(1);
watch(id, (next) => fetchUser(next), { immediate: true });
```

`watch` 默认在组件更新前触发（`flush: "pre"`）。要在 DOM 更新后再读节点，用 `{ flush: "post" }`，或 `watch` 回调里配合 `nextTick`。

#### nextTick

数据改完立刻读 DOM，这一拍还是更新前的节点。Vue 把本次的渲染 job 丢进队列，当前栈清空后（微任务）再统一 flush，flush 结束后 DOM 已是新的。`nextTick(cb)` 就是等这次 flush 结束再执行 `cb`。

```js
import { nextTick } from "vue";

state.msg = "new";
await nextTick();
// 这里读到的 DOM 已是 "new"
```

### 模板编译

模板编译发生在构建阶段（Vite / `vue-loader` 处理 `.vue`），浏览器里跑的是编好的 `render`。运行时 + 编译器构建才会在页面里编译模板。

编译器仍走 parse → transform → generate，Vue 3 多做了几件优化：

1. **静态提升**：纯静态节点提到 `render` 外面，只创建一次，后续渲染直接复用。
2. **补丁标记 `patchFlag`**：动态节点标出「这次只会改文本 / class / style / props」，patch 时按标记走，少做全量比对。
3. **Block 树**：`openBlock` 收集模板里所有动态子节点，放进 `dynamicChildren`。更新时只 patch 这些动态节点，静态子树整段跳过。
4. **事件缓存**：内联函数默认缓存到 `_cache`，父组件重渲染时子组件收到的 props 引用保持稳定。

```js
// 模板
// <div>
//   <p>static</p>
//   <p>{{ msg }}</p>
// </div>

import {
  createElementVNode as _createElementVNode,
  toDisplayString as _toDisplayString,
  openBlock as _openBlock,
  createElementBlock as _createElementBlock,
} from "vue";

const _hoisted_1 = /*#__PURE__*/ _createElementVNode("p", null, "static", -1);

export function render(_ctx, _cache) {
  return (
    _openBlock(),
    _createElementBlock("div", null, [
      _hoisted_1,
      _createElementVNode("p", null, _toDisplayString(_ctx.msg), 1 /* TEXT */),
    ])
  );
}
```

常见 `patchFlag`：

| 值 | 含义 |
| --- | --- |
| `1` | 文本变了 |
| `2` | class 变了 |
| `4` | style 变了 |
| `8` | 除 class / style 外的 props 变了 |
| `16` | 需要完整 diff props（有动态 key） |
| `32` | 需要 hydration |
| `64` | 子节点顺序稳定的 Fragment |
| `128` | 带 key 的 Fragment |
| `256` | 不带 key 的 Fragment |
| `-1` | 静态节点，跳过 children |

`v-if`、`v-for` 会生成 Block（Fragment 或元素），保证动态节点能被收集进 `dynamicChildren`。

### 虚拟 DOM 与 diff

`render` 返回一棵 VNode 树。首次挂载：根据 VNode 建真实 DOM。更新：新旧 VNode 做 `patch`。有 `dynamicChildren` 时走靶向更新，只处理动态节点。

VNode 上和 Vue 3 优化相关的字段：

```js
{
  type: "div",
  props: { id: "app", onClick: handler },
  children: [/* 子 VNode 或文本 */],
  el: divDOM,
  key: undefined,
  patchFlag: 1,          // TEXT
  dynamicChildren: [],   // Block 收集到的动态子节点
  shapeFlag: 9,          // ELEMENT + TEXT_CHILDREN 这类形态标记
}
```

`patch` 的判断顺序和 Vue 2 同类：

1. 旧节点不存在：挂载。
2. 新节点不存在：卸载。
3. `type` 或 `key` 对不上：卸载旧的，挂载新的。
4. 对得上：复用 `el`，按 `patchFlag` 更新 props，再处理 children。

children 分三种：文本、单个 VNode、数组。数组且带 `key` 时，Vue 3 的步骤是：

```text
1. 从头同步：新旧头相同就 patch，指针后移
2. 从尾同步：新旧尾相同就 patch，指针前移
3. 旧的走完、新的还有剩：挂载剩余新节点
4. 新的走完、旧的还有剩：卸载剩余旧节点
5. 两边都还有剩：
     用新列表剩余段建 key → index
     扫旧列表剩余段：key 还在就 patch，记下新位置；key 没了就卸载
     新列表里没对上的位置挂载新节点
     对「还在、但相对顺序变了」的节点，求最长递增子序列
     子序列里的节点保持不动，其余节点移动
```

最长递增子序列用来尽量少做 DOM 移动：顺序已经正确的那一批节点留在原地，只移动乱序的节点。

```js
function patchKeyedChildren(c1, c2, container) {
  let i = 0;
  let e1 = c1.length - 1;
  let e2 = c2.length - 1;

  // 1. 从头同步
  while (i <= e1 && i <= e2 && isSameVNodeType(c1[i], c2[i])) {
    patch(c1[i], c2[i], container);
    i++;
  }
  // 2. 从尾同步
  while (i <= e1 && i <= e2 && isSameVNodeType(c1[e1], c2[e2])) {
    patch(c1[e1], c2[e2], container);
    e1--;
    e2--;
  }
  // 3. 新的有剩余：挂载
  if (i > e1) {
    while (i <= e2) {
      patch(null, c2[i], container);
      i++;
    }
    return;
  }
  // 4. 旧的有剩余：卸载
  if (i > e2) {
    while (i <= e1) {
      unmount(c1[i]);
      i++;
    }
    return;
  }

  // 5. 乱序段
  const s1 = i;
  const s2 = i;
  const keyToNewIndexMap = new Map();
  for (i = s2; i <= e2; i++) {
    if (c2[i].key != null) keyToNewIndexMap.set(c2[i].key, i);
  }

  const toBePatched = e2 - s2 + 1;
  const newIndexToOldIndexMap = new Array(toBePatched).fill(0);
  let patched = 0;
  let moved = false;
  let maxNewIndexSoFar = 0;

  for (i = s1; i <= e1; i++) {
    const prevChild = c1[i];
    if (patched >= toBePatched) {
      unmount(prevChild);
      continue;
    }
    const newIndex = keyToNewIndexMap.get(prevChild.key);
    if (newIndex === undefined) {
      unmount(prevChild);
    } else {
      newIndexToOldIndexMap[newIndex - s2] = i + 1;
      if (newIndex >= maxNewIndexSoFar) maxNewIndexSoFar = newIndex;
      else moved = true;
      patch(prevChild, c2[newIndex], container);
      patched++;
    }
  }

  const increasingNewIndexSequence = moved
    ? getSequence(newIndexToOldIndexMap)
    : [];
  let j = increasingNewIndexSequence.length - 1;
  for (i = toBePatched - 1; i >= 0; i--) {
    const nextIndex = s2 + i;
    const nextChild = c2[nextIndex];
    if (newIndexToOldIndexMap[i] === 0) {
      patch(null, nextChild, container); // 新节点
    } else if (moved) {
      if (j < 0 || i !== increasingNewIndexSequence[j]) {
        move(nextChild, container); // 不在递增子序列里，需要移动
      } else {
        j--;
      }
    }
  }
}

function isSameVNodeType(n1, n2) {
  return n1.type === n2.type && n1.key === n2.key;
}

// 最长递增子序列，返回的是 newIndexToOldIndexMap 里的下标
function getSequence(arr) {
  const p = arr.slice();
  const result = [0];
  for (let i = 0; i < arr.length; i++) {
    const arrI = arr[i];
    if (arrI !== 0) {
      const j = result[result.length - 1];
      if (arr[j] < arrI) {
        p[i] = j;
        result.push(i);
        continue;
      }
      let u = 0;
      let v = result.length - 1;
      while (u < v) {
        const c = (u + v) >> 1;
        if (arr[result[c]] < arrI) u = c + 1;
        else v = c;
      }
      if (arrI < arr[result[u]]) {
        if (u > 0) p[i] = result[u - 1];
        result[u] = i;
      }
    }
  }
  let u = result.length;
  let v = result[u - 1];
  while (u-- > 0) {
    result[u] = v;
    v = p[v];
  }
  return result;
}
```

列表仍要给稳定的 `key`。用下标当 `key` 时，头部插入会让后面每一项的身份都变掉，节点会被整列重建。

靶向更新时，Block 的 `dynamicChildren` 里新旧按相同下标一一 `patch`。这要求动态节点的顺序稳定；`v-if` / `v-for` 导致结构变化时，编译器会把这段收成新的 Block，退回完整 children diff。

### 生命周期

选项 API 的钩子还在。Composition API 在 `setup` 里用 `onXxx` 注册，可以写多次，按注册顺序执行。

| 选项 API | Composition API |
| --- | --- |
| `beforeCreate` / `created` | 逻辑直接写在 `setup` 里 |
| `beforeMount` | `onBeforeMount` |
| `mounted` | `onMounted` |
| `beforeUpdate` | `onBeforeUpdate` |
| `updated` | `onUpdated` |
| `beforeUnmount` | `onBeforeUnmount` |
| `unmounted` | `onUnmounted` |
| `activated` / `deactivated` | `onActivated` / `onDeactivated` |
| `errorCaptured` | `onErrorCaptured` |

父子顺序和 Vue 2 相同：父 `beforeMount` → 子整棵挂完 → 父 `mounted`。卸载时父 `beforeUnmount` → 子卸载完 → 父 `unmounted`。

`onMounted` 里有真实 DOM。`onUnmounted` 里清定时器、解绑自己加的全局监听。`setup` 执行时组件实例已创建，props 已就绪。

### Composition API

`setup`（或 `<script setup>`）是组件的入口。返回的对象会暴露给模板；`<script setup>` 里顶层绑定自动暴露。

```vue
<script setup>
import { ref, computed, onMounted } from "vue";

const props = defineProps({
  title: { type: String, required: true },
});
const emit = defineEmits(["save"]);

const count = ref(0);
const label = computed(() => `${props.title}: ${count.value}`);

function save() {
  emit("save", count.value);
}

onMounted(() => {
  console.log("mounted");
});
</script>

<template>
  <button @click="count++">{{ label }}</button>
  <button @click="save">保存</button>
</template>
```

按功能拆逻辑时，把一组 `ref` / 计算 / 副作用收进组合函数，命名以 `use` 开头：

```js
// composables/useMouse.js
import { ref, onMounted, onUnmounted } from "vue";

export function useMouse() {
  const x = ref(0);
  const y = ref(0);
  function onMove(e) {
    x.value = e.pageX;
    y.value = e.pageY;
  }
  onMounted(() => window.addEventListener("mousemove", onMove));
  onUnmounted(() => window.removeEventListener("mousemove", onMove));
  return { x, y };
}
```

组合函数里调用的 `onMounted` 会绑到**当前正在 setup 的组件**上，所以必须在 `setup` 或 `<script setup>` 的同步执行路径里调用。

`<script setup>` 编译期宏：`defineProps`、`defineEmits`、`defineExpose`、`defineModel`、`withDefaults`。这些宏不用 import，编译时会被拿掉。

### 组件通信

| 方式 | 适用 |
| --- | --- |
| `props` / `emit` | 父子 |
| `v-model` | 语法糖：`:modelValue` + `@update:modelValue`，可多个 `v-model:title` |
| `ref` / `defineExpose` | 父组件拿子组件实例上暴露的方法 |
| `provide` / `inject` | 跨多层；传入 `ref` / `reactive` 时保持响应式 |
| Pinia | 多组件共享状态 |

```js
// 祖先
provide("theme", themeRef);

// 后代
const theme = inject("theme");
```

`props` 保持单向。子组件要改，就 `emit` 让父组件改自己的状态。`v-model` 在组件上默认对应 `modelValue`。

## Pinia

Pinia 是 Vue 3 官方推荐的状态库。一份 store 就是一份响应式状态加上改它的方法，组件里直接调用。没有 mutation，异步也写在 action 里。

```js
// stores/counter.js
import { defineStore } from "pinia";
import { computed, ref } from "vue";

// setup 写法：和组件 setup 同一套 API
export const useCounterStore = defineStore("counter", () => {
  const count = ref(0);
  const double = computed(() => count.value * 2);
  function increment() {
    count.value++;
  }
  async function incrementAsync() {
    await new Promise((r) => setTimeout(r, 300));
    increment();
  }
  return { count, double, increment, incrementAsync };
});

// 选项写法
export const useUserStore = defineStore("user", {
  state: () => ({ name: "" }),
  getters: {
    upper: (state) => state.name.toUpperCase(),
  },
  actions: {
    setName(name) {
      this.name = name;
    },
  },
});
```

```vue
<script setup>
import { storeToRefs } from "pinia";
import { useCounterStore } from "./stores/counter";

const counter = useCounterStore();
const { count, double } = storeToRefs(counter); // 解构仍保持响应式
const { increment } = counter; // action 直接解构即可
</script>
```

应用入口 `app.use(createPinia())`。每个 `defineStore` 的第一个参数是 store id，DevTools 靠它区分。`storeToRefs` 只转换 state 和 getter，action 仍从 store 上取。

### Store 最小实现

```js
const piniaSymbol = Symbol("pinia");

function createPinia() {
  const pinia = {
    _s: new Map(), // id → store
    install(app) {
      app.provide(piniaSymbol, pinia);
      app.config.globalProperties.$pinia = pinia;
    },
  };
  return pinia;
}

function defineStore(id, setup) {
  return function useStore() {
    const pinia = inject(piniaSymbol);
    if (!pinia._s.has(id)) {
      // setup store：返回值里的 ref / computed 本身就是响应式
      const store =
        typeof setup === "function" ? setup() : createOptionsStore(setup);
      pinia._s.set(id, store);
    }
    return pinia._s.get(id);
  };
}

function createOptionsStore(options) {
  const state = reactive(options.state());
  const store = {};
  Object.keys(state).forEach((key) => {
    Object.defineProperty(store, key, {
      enumerable: true,
      get: () => state[key],
      set: (val) => {
        state[key] = val;
      },
    });
  });
  Object.keys(options.getters || {}).forEach((key) => {
    Object.defineProperty(store, key, {
      enumerable: true,
      get: () => options.getters[key](state),
    });
  });
  Object.keys(options.actions || {}).forEach((key) => {
    store[key] = options.actions[key].bind(store);
  });
  return store;
}
```

组件里多次 `useCounterStore()` 拿到的是同一份 store。真实 Pinia 还会把 setup store 返回的 `ref` 在 store 上自动解包，所以组件里写 `counter.count` 就是数字，`storeToRefs` 再拆回 `ref`。SSR 时每个请求要 `createPinia()` 一次，避免请求之间串状态。

## Vue Router

Vue 3 对应 Vue Router 4。创建方式改成工厂函数，历史模式显式传入：

```js
import { createRouter, createWebHistory, createWebHashHistory } from "vue-router";

const router = createRouter({
  history: createWebHistory(), // hash 用 createWebHashHistory()
  routes: [
    { path: "/", component: Home },
    { path: "/user/:id", component: User, props: true },
    {
      path: "/admin",
      component: () => import("./Admin.vue"), // 懒加载
      beforeEnter(to, from) {
        return true; // 返回 false 取消；返回路径则重定向
      },
    },
    { path: "/:pathMatch(.*)*", component: NotFound },
  ],
});

createApp(App).use(router).mount("#app");
```

| 模式 | 创建函数 | URL | 部署 |
| --- | --- | --- | --- |
| HTML5 history | `createWebHistory` | `/home` | 服务端要把未知路径回退到 `index.html` |
| hash | `createWebHashHistory` | `/#/home` | 静态服务器直接部署即可 |

模板仍用 `<router-link>` 和 `<router-view>`。组合式 API 里用 `useRouter()`、`useRoute()`：

```js
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();

route.params.id;
route.query.tab;
router.push("/user/1");
```

`useRoute()` 返回的是响应式对象，参数变化时依赖它的渲染会更新。组件复用时（`/user/1` → `/user/2`）实例会留下来，`setup` 只跑过一次，要在 `watch(() => route.params.id, ...)` 或 `onBeforeRouteUpdate` 里重新拉数据。

### 导航守卫

全局守卫、路由独享守卫和 Vue 2 同类。组件内守卫改成：

```js
import { onBeforeRouteLeave, onBeforeRouteUpdate } from "vue-router";

onBeforeRouteLeave((to, from) => {
  // 返回 false 留下
});
onBeforeRouteUpdate((to, from) => {
  // 同一组件、params 变了
});
```

Vue Router 4 的守卫可以返回 `false`、路径字符串、或 `undefined` / `true` 表示放行，`next()` 仍可用，新代码里用返回值更直接。全局：`router.beforeEach`、`beforeResolve`、`afterEach`。登录校验写在 `beforeEach`：未登录就 `return "/login"`。

### 最小实现思路

```js
function createRouter(options) {
  const current = reactive({ path: "/", params: {}, query: {} });
  const routes = options.routes;

  function match(path) {
    return routes.find((r) => r.path === path) || null;
  }

  function push(path) {
    history.pushState({}, "", path);
    current.path = path;
  }

  window.addEventListener("popstate", () => {
    current.path = location.pathname;
  });

  return {
    current,
    push,
    install(app) {
      app.config.globalProperties.$router = this;
      app.provide("router", this);
      app.component("RouterView", {
        setup() {
          return () => {
            const record = match(current.path);
            return record ? h(record.component) : null;
          };
        },
      });
    },
  };
}
```

`current` 是 reactive 的，`RouterView` 的渲染 effect 读到 `current.path`，路径一变就重新匹配组件。完整实现还要做动态参数匹配、嵌套路由、命名视图和守卫队列。

## Vue其他生态

### Vite / 单文件组件

Vue 3 项目默认用 Vite + `plugin-vue`。`.vue` 仍拆成 `<template>`、`<script>`、`<style>`。`<script setup>` 是推荐写法。样式 `scoped` 仍给选择器加 `data-v-xxxxx`；`:deep()` 穿透子组件，`:slotted()` 选插槽内容。

### 片段、Teleport、Suspense

组件可以有多个根节点（Fragment），不必再包一层无意义的 `div`。

`Teleport` 把子树渲染到别的 DOM 节点，适合弹窗、通知，避免被父级 `overflow` / `z-index` 裁切：

```html
<Teleport to="body">
  <div class="modal">...</div>
</Teleport>
```

`Suspense` 等异步依赖就绪再显示内容。异步依赖包括：`setup` 返回 Promise 的异步组件，以及带 `async setup()` 的组件。

```html
<Suspense>
  <template #default>
    <AsyncUser />
  </template>
  <template #fallback>
    <div>加载中...</div>
  </template>
</Suspense>
```

### 指令

内置指令和 Vue 2 同类：`v-if` / `v-show`、`v-for`、`v-bind`、`v-on`、`v-model`、`v-html`、`v-once`、`v-memo`。`v-memo` 在依赖数组没变时跳过这块子树的更新。

自定义指令钩子和组件生命周期对齐：`created`、`beforeMount`、`mounted`、`beforeUpdate`、`updated`、`beforeUnmount`、`unmounted`。

```js
const vFocus = {
  mounted(el) {
    el.focus();
  },
};
```

`<script setup>` 里，名字以 `v` 开头的驼峰变量会当作指令，例如 `vFocus` 对应 `v-focus`。

### 插槽

默认插槽、具名插槽、作用域插槽，写法仍是 `v-slot` 或 `#`：

```html
<!-- 子组件 -->
<slot name="header" :user="user"></slot>

<!-- 父组件 -->
<template #header="{ user }">{{ user.name }}</template>
```

### KeepAlive

包住动态组件或 `<router-view>`，把切走的组件实例缓存起来。可配 `include` / `exclude` / `max`。缓存组件用 `onActivated`、`onDeactivated`。Vue Router 4 里常见写法：

```html
<router-view v-slot="{ Component }">
  <KeepAlive>
    <component :is="Component" />
  </KeepAlive>
</router-view>
```

### 插件

插件仍是带 `install(app, options)` 的对象或函数，`app.use(plugin)` 时调用。`createApp` 返回的 `app` 上挂全局组件、指令、`provide`，每个应用实例互相隔离，页面上可以挂多个 Vue 3 应用。

### 应用实例与全局 API

Vue 2 的 `Vue.component`、`Vue.directive`、`Vue.mixin`、`Vue.prototype` 挂在构造函数上，会影响到所有实例。Vue 3 改到 `app` 上：

```js
const app = createApp(App);
app.component("MyButton", MyButton);
app.directive("focus", vFocus);
app.provide("http", http);
app.config.globalProperties.$http = http;
app.config.errorHandler = (err) => report(err);
app.use(router).use(createPinia()).mount("#app");
```

组合式代码里优先 `inject` 取全局能力，少用 `getCurrentInstance().proxy`。

### Tree-shaking

Vue 3 的 API 从 `vue` 按名导入：`ref`、`computed`、`watch`。打包工具能把没用到的功能去掉。运行时体积比完整引入 Vue 2 更可控。
