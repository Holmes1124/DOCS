# Vue2

Vue 2 的运行时可以收成三步：把 `data` 变成能被拦截的响应式对象；把模板编成 `render` 函数；`render` 读数据、产出虚拟 DOM，再和旧树比对后打到真实 DOM。数据一改，依赖这份数据的渲染 Watcher 会再跑一遍。下面按这个顺序写。

## Vue三要素

三要素指：**响应式**、**模板编译**、**虚拟 DOM**。组件化、指令、生命周期都建立在这三层之上。

| 要素 | 做什么 | 核心对象 |
| --- | --- | --- |
| 响应式 | 读数据时收集依赖，改数据时通知更新 | `Observer`、`Dep`、`Watcher` |
| 模板编译 | 把 `<div>{{ msg }}</div>` 编成 `render` 函数 | `parse`、`optimize`、`generate` |
| 虚拟 DOM | 用 JS 对象描述节点，最小化改真实 DOM | `VNode`、`patch` |

一次 `new Vue({ el, data, template })` 的主路径：

```mermaid
flowchart TD
  init["new Vue(options)"] --> observe["observe(data)<br/>每个属性挂一个 Dep"]
  observe --> compile["compile 模板<br/>得到 render()"]
  compile --> watcher["new Watcher<br/>getter 执行 render()"]
  watcher --> render["render 读 this.xxx<br/>触发 getter，Dep 记下 Watcher"]
  render --> patch["patch 出真实 DOM"]
  set["this.xxx = 新值"] --> notify["setter 调 dep.notify()"]
  notify --> watcher
```

### 响应式原理

Vue 2 用 `Object.defineProperty` 给 `data` 上已有的属性装上 getter / setter。

- **读**：渲染函数、computed、watch 读到这个属性，当前正在跑的 `Watcher` 被收进这个属性的 `Dep`。
- **写**：setter 换掉值，`dep.notify()` 让这些 Watcher 重新执行，组件重新 `render`。

对象上每个属性一份 `Dep`。嵌套对象会递归 `observe`。数组的索引拦截不到，所以改写了 `push`、`pop`、`splice` 等七个会改原数组的方法。

`Object.defineProperty` 只能盯住**已经存在**的属性。初始化之后再写 `this.obj.newKey = 1`，或者 `this.arr[0] = x`、`this.arr.length = 0`，这次写入走不到 setter，视图保持原样。补上新属性用 `Vue.set` / `this.$set`，删属性用 `Vue.delete` / `this.$delete`。

```js
const vm = new Vue({
  data: {
    msg: "hi",
    user: { name: "Ada" },
    list: [1, 2],
  },
});

vm.msg = "hello"; // setter，视图更新
vm.user.age = 18; // 新属性，这次写入检测不到
vm.$set(vm.user, "age", 18); // 视图更新
vm.list[0] = 9; // 按下标改数组，这次写入检测不到
vm.list.splice(0, 1, 9); // 走被改写的 splice，视图更新
```

#### 依赖关系

```text
data.msg  ──► Dep(msg)
                ├── Watcher(渲染)
                ├── Watcher(computed)
                └── Watcher(watch)
```

一个属性可以有多个 Watcher；一个 Watcher 渲染时可能读到多个属性，于是会同时挂在多个 `Dep` 上。`Dep.target` 是当前正在收集依赖的那一个 Watcher，用栈保存，避免嵌套 `render`（子组件）把外层 Watcher 冲掉。

#### 简单伪代码实现

下面是一份能跑通的最小实现：劫持对象、依赖收集、Watcher 通知、数组方法拦截、`$set`。和源码比，省略了 `dep.id` 去重、异步更新队列、computed 的 `dirty` 缓存等细节。

```js
// 当前正在执行的 Watcher。读数据时 getter 把它收进 Dep
Dep.target = null;
const targetStack = [];

function pushTarget(watcher) {
  targetStack.push(watcher);
  Dep.target = watcher;
}

function popTarget() {
  targetStack.pop();
  Dep.target = targetStack[targetStack.length - 1] || null;
}

class Dep {
  constructor() {
    this.subs = []; // 依赖这个属性的 Watcher 列表
  }
  depend() {
    if (Dep.target && !this.subs.includes(Dep.target)) {
      this.subs.push(Dep.target);
    }
  }
  notify() {
    this.subs.slice().forEach((watcher) => watcher.update());
  }
}

class Observer {
  constructor(value) {
    this.value = value;
    this.dep = new Dep(); // 对象/数组自身一份，给 $set、数组方法 notify 用
    if (Array.isArray(value)) {
      protoAugment(value, arrayMethods);
      this.observeArray(value);
    } else {
      this.walk(value);
    }
  }
  walk(obj) {
    Object.keys(obj).forEach((key) => {
      defineReactive(obj, key, obj[key]);
    });
  }
  observeArray(arr) {
    arr.forEach((item) => observe(item));
  }
}

function observe(value) {
  if (!value || typeof value !== "object") return;
  if (value.__ob__) return value.__ob__;
  const ob = new Observer(value);
  Object.defineProperty(value, "__ob__", {
    value: ob,
    enumerable: false,
  });
  return ob;
}

function defineReactive(obj, key, val) {
  const dep = new Dep();
  let childOb = observe(val); // 嵌套对象继续劫持

  Object.defineProperty(obj, key, {
    enumerable: true,
    configurable: true,
    get() {
      if (Dep.target) {
        dep.depend();
        // 对象/数组本身被当作整体依赖时（例如 list.push），也要收集
        if (childOb) {
          childOb.dep.depend();
          if (Array.isArray(val)) dependArray(val);
        }
      }
      return val;
    },
    set(newVal) {
      if (newVal === val) return;
      val = newVal;
      childOb = observe(newVal); // 新值如果是对象，继续劫持
      dep.notify();
    },
  });
}

function dependArray(arr) {
  arr.forEach((item) => {
    if (item && item.__ob__) item.__ob__.dep.depend();
    if (Array.isArray(item)) dependArray(item);
  });
}

// 数组：拦截会改原数组的 7 个方法
const arrayProto = Array.prototype;
const arrayMethods = Object.create(arrayProto);
["push", "pop", "shift", "unshift", "splice", "sort", "reverse"].forEach(
  (method) => {
    arrayMethods[method] = function (...args) {
      const result = arrayProto[method].apply(this, args);
      const ob = this.__ob__;
      let inserted;
      if (method === "push" || method === "unshift") inserted = args;
      if (method === "splice") inserted = args.slice(2);
      if (inserted) ob.observeArray(inserted);
      ob.dep.notify();
      return result;
    };
  },
);

function protoAugment(target, src) {
  target.__proto__ = src;
}

// 初始化之后补响应式属性
function set(target, key, val) {
  if (Array.isArray(target) && typeof key === "number") {
    target.length = Math.max(target.length, key);
    target.splice(key, 1, val);
    return val;
  }
  if (key in target) {
    target[key] = val;
    return val;
  }
  const ob = target.__ob__;
  defineReactive(target, key, val);
  ob.dep.notify();
  return val;
}

class Watcher {
  constructor(getter, cb) {
    this.getter = getter; // 例如 () => vm.msg，或渲染函数
    this.cb = cb;
    this.value = this.get();
  }
  get() {
    pushTarget(this);
    const value = this.getter(); // 读数据，触发 getter，完成依赖收集
    popTarget();
    return value;
  }
  update() {
    const oldValue = this.value;
    this.value = this.get();
    if (this.cb) this.cb(this.value, oldValue);
  }
}

// 把 data 代理到 vm 上：vm.msg 实际读写 vm._data.msg
function proxy(vm, key) {
  Object.defineProperty(vm, key, {
    get() {
      return vm._data[key];
    },
    set(val) {
      vm._data[key] = val;
    },
  });
}

// 最小 Vue：observe → 首次渲染 Watcher
class Vue {
  constructor(options) {
    this.$options = options;
    this._data = options.data();
    observe(this._data);
    Object.keys(this._data).forEach((key) => proxy(this, key));
    this.$mount(options.el);
  }
  $mount(el) {
    this.$el = document.querySelector(el);
    // 渲染 Watcher：getter 里跑 render 并写 DOM；读到的每个响应式属性都会记住这个 Watcher
    new Watcher(() => this._update());
  }
  _render() {
    // 真实 Vue 会执行编译出来的 render，这里用手写函数示意
    return this.$options.render.call(this);
  }
  _update() {
    this.$el.textContent = this._render();
  }
}

// 使用
const vm = new Vue({
  el: "#app",
  data() {
    return { msg: "hello" };
  },
  render() {
    return this.msg; // 读 this.msg → getter 收集渲染 Watcher
  },
});

vm.msg = "world"; // setter → notify → Watcher 再跑 render，DOM 变成 world
```

读一次、写一次的调用链：

```text
首次渲染
  Watcher.get()
    pushTarget(渲染Watcher)
    _update() → render() 读 this.msg
      getter: dep.depend()  →  Dep(msg).subs = [渲染Watcher]
    把 render 结果写进 DOM
    popTarget()

vm.msg = "world"
  setter: dep.notify()
    渲染Watcher.update()
      再执行 _update()，DOM 更新
```

源码里同一轮事件循环内多次改数据，会把 Watcher 推进队列，用 `nextTick` 在微任务里 flush 一次，避免重复渲染。上面伪代码为了看清主路径，写成了同步更新。

#### computed 和 watch

`computed` 也是 Watcher，但带缓存：依赖没变时直接返回上次结果。渲染读到 computed 时，computed Watcher 再把自己的依赖转交给渲染 Watcher。

```js
function defineComputed(vm, key, getter) {
  const watcher = new Watcher(
    () => getter.call(vm),
    () => {},
  );
  Object.defineProperty(vm, key, {
    get() {
      // 计算属性被渲染读取时，把渲染 Watcher 也记到它依赖过的那些 Dep 上
      if (Dep.target) watcher.depend();
      return watcher.value;
    },
  });
}
```

更完整的缓存思路：依赖的 `Dep` notify 时只把 `dirty` 设为 `true`，下次 get 再重算。`watch` 则是用户自己的 Watcher：数据变了调用回调，默认拿到的是 flush 之后的新值。

#### nextTick

数据改完立刻读 DOM，这一拍还是更新前的节点。Vue 把本次的 Watcher 丢进队列，当前栈清空后（微任务）再统一 `flush`，flush 结束后 DOM 已是新的。`this.$nextTick(cb)` 就是等这次 flush 结束再执行 `cb`。

```js
this.msg = "new";
this.$nextTick(() => {
  // 这里读到的 DOM 已是 "new"
});
```

### 模板编译

模板编译发生在 `$mount` 阶段，只做一次（运行时 + 编译器构建）。产物是 `render` 函数，之后每次更新只跑 `render`。

三步：

1. **parse**：模板字符串扫成 AST。标签、属性、文本、`v-if` / `v-for` / 事件都挂在节点上。
2. **optimize**：标出纯静态节点。后续 patch 遇到静态节点直接跳过比对。
3. **generate**：把 AST 编成 `render` 源码，再 `new Function` 得到函数。

```js
// 模板
// <div id="app"><p>{{ msg }}</p></div>

// 编出来的 render，形态类似：
function render() {
  with (this) {
    return _c("div", { attrs: { id: "app" } }, [
      _c("p", [_v(_s(msg))]),
    ]);
  }
}

// _c = createElement，_v = 文本 VNode，_s = 转字符串
// render 执行时读 msg，于是走进响应式的 getter
```

带 `v-if`、`v-for` 时，AST 上会记下条件或循环，generate 阶段变成三元表达式或 `_l` 辅助函数。`key` 也会写进 VNode，留给后面的 diff 复用节点。

### 虚拟 DOM 与 diff

`render` 返回一棵 VNode 树。首次挂载：根据 VNode 建真实 DOM。更新：新旧 VNode 做 `patch`，只改差异部分。

VNode 只保留比对需要的信息：

```js
{
  tag: "div",
  data: { attrs: { id: "app" }, on: { click: handler } },
  children: [/* 子 VNode 或文本 */],
  text: undefined,
  elm: divDOM, // 对应的真实节点
  key: undefined,
}
```

`patch` 的判断顺序：

1. 旧节点不存在：创建。
2. 新节点不存在：删除旧节点。
3. `sameVnode`（`key` 和 `tag` 相同）：进入 `patchVnode`，复用 `elm`，再比属性和子节点。
4. 否则：新建节点插到旧节点旁边，再删掉旧节点。

子节点比对用**双端比较**：新旧列表各两个指针（头、尾），依次尝试：

```text
1. 旧头 vs 新头   sameVnode → 头指针都后移
2. 旧尾 vs 新尾   sameVnode → 尾指针都前移
3. 旧头 vs 新尾   把旧头节点移到旧尾后面
4. 旧尾 vs 新头   把旧尾节点移到旧头前面
5. 都对不上       用新头的 key 去旧列表里找
                  找到就移动，找不到就新建
最后旧列表还有剩余就删，新列表还有剩余就批量插入
```

```js
function sameVnode(a, b) {
  return a.key === b.key && a.tag === b.tag;
}

function patch(oldVnode, vnode) {
  if (!oldVnode) {
    createElm(vnode);
    return vnode.elm;
  }
  if (!vnode) {
    removeNode(oldVnode.elm);
    return;
  }
  if (sameVnode(oldVnode, vnode)) {
    patchVnode(oldVnode, vnode);
  } else {
    const elm = createElm(vnode);
    insertBefore(oldVnode.elm.parentNode, elm, oldVnode.elm);
    removeNode(oldVnode.elm);
  }
  return vnode.elm;
}

function patchVnode(oldVnode, vnode) {
  vnode.elm = oldVnode.elm;
  const ch = vnode.children;
  const oldCh = oldVnode.children;
  if (vnode.text) {
    if (vnode.text !== oldVnode.text) setText(vnode.elm, vnode.text);
    return;
  }
  if (oldCh && ch) updateChildren(vnode.elm, oldCh, ch);
  else if (ch) addVnodes(vnode.elm, ch);
  else if (oldCh) removeVnodes(oldCh);
  // 再把 data（class、style、事件）从旧的更新到新的
}

function updateChildren(parent, oldCh, newCh) {
  let oldStart = 0;
  let oldEnd = oldCh.length - 1;
  let newStart = 0;
  let newEnd = newCh.length - 1;

  while (oldStart <= oldEnd && newStart <= newEnd) {
    if (sameVnode(oldCh[oldStart], newCh[newStart])) {
      patchVnode(oldCh[oldStart++], newCh[newStart++]);
    } else if (sameVnode(oldCh[oldEnd], newCh[newEnd])) {
      patchVnode(oldCh[oldEnd--], newCh[newEnd--]);
    } else if (sameVnode(oldCh[oldStart], newCh[newEnd])) {
      patchVnode(oldCh[oldStart], newCh[newEnd]);
      insertBefore(parent, oldCh[oldStart++].elm, oldCh[oldEnd].elm.nextSibling);
      newEnd--;
    } else if (sameVnode(oldCh[oldEnd], newCh[newStart])) {
      patchVnode(oldCh[oldEnd], newCh[newStart]);
      insertBefore(parent, oldCh[oldEnd--].elm, oldCh[oldStart].elm);
      newStart++;
    } else {
      // 用 newStart 的 key 在 oldStart..oldEnd 里找
      const idx = findIdxByKey(oldCh, newCh[newStart], oldStart, oldEnd);
      if (idx === undefined) {
        insertBefore(parent, createElm(newCh[newStart]), oldCh[oldStart].elm);
      } else {
        const elmToMove = oldCh[idx];
        patchVnode(elmToMove, newCh[newStart]);
        oldCh[idx] = undefined; // 占位，后面跳过
        insertBefore(parent, elmToMove.elm, oldCh[oldStart].elm);
      }
      newStart++;
    }
  }

  if (oldStart > oldEnd) addVnodes(parent, newCh, newStart, newEnd);
  else if (newStart > newEnd) removeVnodes(oldCh, oldStart, oldEnd);
}
```

列表渲染给每个项稳定的 `key`，双端比较才能按身份复用节点。只用下标当 `key`，插入到头部时后面每一项的身份都变了，会整列重建。

### 生命周期

初始化时按顺序挂钩子，父子组件穿插执行：

```text
父 beforeCreate → 父 created → 父 beforeMount
  子 beforeCreate → 子 created → 子 beforeMount → 子 mounted
父 mounted
```

更新：`beforeUpdate` → 重新 render / patch → `updated`。销毁：`beforeDestroy` → 拆 Watcher、事件、子组件 → `destroyed`。

`created` 时数据已响应式，适合拉接口。`mounted` 时有真实 DOM，适合操作节点、初始化图表。`beforeDestroy` 里清定时器、解绑自己加的全局监听。

### 组件通信

| 方式 | 适用 |
| --- | --- |
| `props` / `$emit` | 父子 |
| `v-model` | 语法糖：`:value` + `@input`（Vue 2.2 起也可用 `.sync`） |
| `$parent` / `$children` / `$refs` | 直接拿实例，耦合高 |
| `provide` / `inject` | 跨多层，Vue 2 里默认非响应式 |
| EventBus：`new Vue()` 当事件中心 | 任意组件，用完要 `$off` |
| Vuex | 多组件共享状态 |

`props` 是单向的。子组件改 prop 会被警告，应 `$emit` 让父组件改自己的 `data`。

## Vuex

Vuex 把共享状态放进一份 Store。组件只读 `state`，改状态走 `commit` / `dispatch`，方便追踪「谁在什么时候改了什么」。

```text
View  --dispatch-->  Action  --commit-->  Mutation  -->  State  -->  View
                      （异步）              （同步改 state）
```

```js
const store = new Vuex.Store({
  state: {
    count: 0,
  },
  getters: {
    double: (state) => state.count * 2,
  },
  mutations: {
    INCREMENT(state, payload) {
      state.count += payload; // 必须同步，DevTools 靠这次 mutation 记快照
    },
  },
  actions: {
    asyncIncrement({ commit }, payload) {
      setTimeout(() => commit("INCREMENT", payload), 300);
    },
  },
  modules: {
    user: {
      namespaced: true,
      state: () => ({ name: "" }),
      mutations: {
        SET_NAME(state, name) {
          state.name = name;
        },
      },
    },
  },
});

store.commit("INCREMENT", 1);
store.dispatch("asyncIncrement", 1);
store.getters.double;
store.state.user.name; // namespaced 模块的 state 按模块名挂上
```

组件里常用辅助函数：`mapState`、`mapGetters`、`mapMutations`、`mapActions`。它们只是把 `this.$store.state.xxx` 这类读写收成计算属性或方法。

### Store 最小实现

```js
class Store {
  constructor(options) {
    this._mutations = options.mutations || {};
    this._actions = options.actions || {};
    this._wrappedGetters = options.getters || {};
    // 这里用 Vue 2 真实实例：data 会被 observe，组件读 state 时会收集渲染 Watcher
    this._vm = new Vue({
      data: { $$state: options.state },
    });
    // getters 做成计算属性，缓存在 _vm 上
    this.getters = {};
    Object.keys(this._wrappedGetters).forEach((key) => {
      Object.defineProperty(this.getters, key, {
        get: () => this._wrappedGetters[key](this.state),
      });
    });
  }
  get state() {
    return this._vm._data.$$state;
  }
  commit(type, payload) {
    this._mutations[type](this.state, payload);
  }
  dispatch(type, payload) {
    return this._actions[type](
      { state: this.state, commit: this.commit.bind(this), dispatch: this.dispatch.bind(this) },
      payload,
    );
  }
}

// 插件：每个组件创建时把 store 挂到 this.$store
Store.install = function (Vue) {
  Vue.mixin({
    beforeCreate() {
      if (this.$options.store) this.$store = this.$options.store;
      else if (this.$parent) this.$store = this.$parent.$store;
    },
  });
};
```

`mutations` 必须同步：`commit` 之后立刻能在 `state` 里看到结果。异步放 `actions`，action 里再 `commit`。模块默认把 mutation / action 注册到全局命名空间；`namespaced: true` 后提交要写 `user/SET_NAME`。

## Vue Router

Vue Router 根据当前 URL 决定渲染哪个组件，切换路由时只替换 `<router-view>` 里的组件。Vue 2 对应 Vue Router 3。

两种模式：

| 模式 | URL | 原理 | 部署 |
| --- | --- | --- | --- |
| `hash`（默认） | `/#/home` | 监听 `hashchange` | 静态服务器直接部署即可 |
| `history` | `/home` | `history.pushState` + 监听 `popstate` | 服务端要把未知路径回退到 `index.html` |

```js
const router = new VueRouter({
  mode: "history",
  routes: [
    { path: "/", component: Home },
    { path: "/user/:id", component: User, props: true },
    {
      path: "/admin",
      component: Admin,
      beforeEnter(to, from, next) {
        next();
      },
    },
    { path: "*", component: NotFound },
  ],
});

new Vue({ router, render: (h) => h(App) }).$mount("#app");
```

模板里用 `<router-link to="/user/1">` 和 `<router-view>`。`<router-view>` 是一个函数式组件，从当前匹配记录里取出组件再渲染。嵌套路由在子路由配置里继续放 `<router-view>`。

动态段 `/user/:id` 对应 `this.$route.params.id`。查询串 `?tab=1` 对应 `this.$route.query.tab`。编程式导航：`this.$router.push("/user/1")`、`replace`、`go`。

### 导航守卫

```text
导航触发
  → 失活组件 beforeRouteLeave
  → 全局 beforeEach
  → 路由配置 beforeEnter
  → 激活组件 beforeRouteEnter（组件实例尚未创建，用 next(vm => ...) 拿实例）
  → 全局 beforeResolve
  → 确认导航
  → 全局 afterEach
  → DOM 更新
```

登录校验通常写在 `router.beforeEach`：未登录就 `next("/login")`，否则 `next()`。`next` 必须调用一次，导航才会继续。

### 最小实现思路

```js
class VueRouter {
  constructor(options) {
    this.mode = options.mode || "hash";
    this.routes = options.routes;
    this.current = "/";
    Vue.util.defineReactive(this, "current", this.current);

    window.addEventListener(
      this.mode === "hash" ? "hashchange" : "popstate",
      () => {
        this.current = this.getPath();
      },
    );
  }
  getPath() {
    if (this.mode === "hash") return location.hash.slice(1) || "/";
    return location.pathname;
  }
  push(path) {
    if (this.mode === "hash") location.hash = path;
    else {
      history.pushState({}, "", path);
      this.current = path;
    }
  }
}

VueRouter.install = function (Vue) {
  Vue.mixin({
    beforeCreate() {
      if (this.$options.router) {
        Vue.prototype.$router = this.$options.router;
        // $route 随 current 变化，router-view 才能重新匹配
        Vue.util.defineReactive(Vue.prototype, "$route", {});
      }
    },
  });

  Vue.component("router-view", {
    functional: true,
    render(h, { parent }) {
      const router = parent.$router;
      const route = router.routes.find((r) => r.path === router.current);
      return route ? h(route.component) : h(null);
    },
  });
};
```

`$router.current` 做成响应式之后，`<router-view>` 的渲染 Watcher 会依赖它，路径一变视图就切换。完整实现还要做路由表匹配（动态参数、嵌套、命名视图）、懒加载 `component: () => import("./User.vue")`，以及上面那套守卫队列。

## Vue其他生态

### Vue CLI / 单文件组件

`.vue` 文件由 `vue-loader` 拆成 `<template>`、`<script>`、`<style>`。模板走上面的编译器，脚本是组件选项，样式可加 `scoped`（给选择器加 `data-v-xxxxx`）。Vue 2 项目常见搭配：Vue CLI 4/5 + Webpack，或 Vite + `vite-plugin-vue2`。

### 指令

内置：`v-if` / `v-show`、`v-for`、`v-bind`、`v-on`、`v-model`、`v-html`、`v-once`。`v-if` 按条件销毁或重建节点；`v-show` 只切 `display`。自定义指令钩子：`bind`、`inserted`、`update`、`componentUpdated`、`unbind`。

```js
Vue.directive("focus", {
  inserted(el) {
    el.focus();
  },
});
```

### 插槽

默认插槽、具名插槽、作用域插槽。Vue 2.6 起统一写成 `v-slot`：

```html
<!-- 子组件 -->
<slot name="header" :user="user"></slot>

<!-- 父组件 -->
<template v-slot:header="{ user }">{{ user.name }}</template>
```

### keep-alive

包住动态组件或 `<router-view>`，把切走的组件实例缓存起来，避免重复创建。可配 `include` / `exclude` / `max`。被缓存的组件多两个钩子：`activated`、`deactivated`。

### mixin 与插件

`mixin` 把选项合并进组件：生命周期钩子两边都执行（mixin 先），`data` 递归合并，同名方法以组件自己的为准。多个 mixin 容易来源不清，同一逻辑更适合抽成独立模块。

插件是带 `install(Vue, options)` 的对象或函数，`Vue.use(plugin)` 时调用。Vue Router、Vuex 都是插件，在 `install` 里挂原型、注册全局组件。

### 和 Vue 3 的差别（响应式）

| | Vue 2 | Vue 3 |
| --- | --- | --- |
| 劫持方式 | `Object.defineProperty` | `Proxy` |
| 新增 / 删除属性 | 需要 `$set` / `$delete` | 直接改就能触发 |
| 数组下标、`length` | 检测不到 | 能检测到 |
| 初始化 | 递归遍历已有属性 | 根对象立刻代理，嵌套对象在被访问时再代理 |
| 依赖收集 | 每个属性一个 `Dep` | `WeakMap` + 属性级 `Set` |

从 Vue 2 升 Vue 3，选项 API 大部分还能用；响应式限制少了，`$set` 这类 API 可以逐步拿掉。
