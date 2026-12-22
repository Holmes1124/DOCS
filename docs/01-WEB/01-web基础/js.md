# js笔记

## 生成器，迭代器，可迭代对象

三者关系：**可迭代对象** 暴露遍历入口 → 产出 **迭代器** → 迭代器按次吐出值。**生成器** 是用 `function*` 写的、自动实现迭代器协议的函数。

```
可迭代对象 (Iterable)
  └─ [Symbol.iterator]() → 迭代器 (Iterator)
                              └─ next() → { value, done }
生成器函数 (Generator Function)
  └─ 调用后得到生成器对象（既是迭代器，也是可迭代对象）
```

### 可迭代对象（Iterable）

实现了 `@@iterator` 方法，即拥有 `[Symbol.iterator]()`，调用后返回一个迭代器。

内置可迭代对象：`Array`、`String`、`Map`、`Set`、`TypedArray`、`arguments`、`NodeList` 等。

```js
const arr = [1, 2, 3];
typeof arr[Symbol.iterator]; // "function"

// for...of、展开、解构都会调用 [Symbol.iterator]
for (const n of arr) console.log(n);
console.log([...arr]);
const [a, b] = arr;
```

自定义可迭代对象：

```js
const range = {
  from: 1,
  to: 3,
  [Symbol.iterator]() {
    let cur = this.from;
    const last = this.to;
    return {
      next() {
        if (cur <= last) return { value: cur++, done: false };
        return { value: undefined, done: true };
      },
    };
  },
};

[...range]; // [1, 2, 3]
```

### 迭代器（Iterator）

- 带 next() 方法的对象
- 实现了迭代器协议：至少有 `next()`，每次返回 `{ value, done }`。

| 字段    | 含义                          |
| :------ | :---------------------------- |
| `value` | 当前这一步的值                |
| `done`  | `false` 未结束；`true` 已结束 |

可选方法：`return()`（提前结束时清理资源）、`throw()`（向迭代过程注入异常）。

```js
const it = [10, 20][Symbol.iterator]();
it.next(); // { value: 10, done: false }
it.next(); // { value: 20, done: false }
it.next(); // { value: undefined, done: true }
```

注意：多数内置迭代器本身也可迭代（`[Symbol.iterator]()` 返回自身），所以可以 `for...of` 一个迭代器；但**只能遍历一次**，跑完就耗尽。

### 异步迭代器

```js
const asyncRange = {
  from: 1,
  to: 3,
  [Symbol.asyncIterator]() {
    let cur = this.from;
    const last = this.to;
    return {
      async next() {
        if (cur > last) return { value: undefined, done: true };
        await new Promise((r) => setTimeout(r, 200)); // 模拟异步
        return { value: cur++, done: false };
      },
    };
  },
};

for await (const n of asyncRange) {
  console.log(n); // 每隔 200ms：1、2、3
}
```

### 生成器（Generator）

`function*` + `yield` 写出来的函数。调用不执行函数体，而是返回**生成器对象**（既是迭代器，也是可迭代对象）。

```js
function* gen() {
  yield 1;
  yield 2;
  return "done"; // return 的值会出现在最后一次 next 的 value 里，但 for...of 拿不到
}

const g = gen();
g.next(); // { value: 1, done: false }
g.next(); // { value: 2, done: false }
g.next(); // { value: 'done', done: true }
[...gen()]; // [1, 2]  —— 展开/for...of 忽略 return 值
```

#### `yield` 与双向通信

`yield` 既产出值，也能接收 `next(x)` 传进来的值（作为该 `yield` 表达式的结果）。

```js
function* talk() {
  const a = yield "先给你";
  console.log("收到:", a);
  const b = yield a + 1;
  console.log("又收到:", b);
}

const t = talk();
t.next(); // { value: '先给你', done: false }  —— 启动到第一个 yield
t.next(10); // 打印 收到: 10；{ value: 11, done: false }
t.next(100); // 打印 又收到: 100；{ value: undefined, done: true }
```

#### `yield*` 委托

把迭代交给另一个可迭代对象 / 生成器：

```js
function* inner() {
  yield "a";
  yield "b";
}
function* outer() {
  yield 1;
  yield* inner();
  yield 2;
}
[...outer()]; // [1, 'a', 'b', 2]
```

#### 提前结束与异常

```js
function* withCleanup() {
  try {
    yield 1;
    yield 2;
  } finally {
    console.log("清理");
  }
}

const c = withCleanup();
c.next(); // { value: 1, done: false }
c.return("bye"); // 打印 清理；{ value: 'bye', done: true }

const e = withCleanup();
e.next();
e.throw(new Error("boom")); // 异常打进生成器；若未捕获则向外抛
```

### 对照小结

| 概念       | 是什么                     | 核心协议 / 语法                  | 典型用途                   |
| :--------- | :------------------------- | :------------------------------- | :------------------------- |
| 可迭代对象 | 能被 `for...of` 遍历的对象 | `[Symbol.iterator]()` → 迭代器   | 数组、字符串、自定义集合   |
| 迭代器     | 按次产出值的游标           | `next()` → `{ value, done }`     | 惰性遍历、一次性消费流     |
| 生成器函数 | 声明式写出迭代逻辑的函数   | `function*` + `yield` / `yield*` | 简化迭代器实现、协程式异步 |
| 生成器对象 | 调用生成器函数得到的实例   | 同时满足迭代器 + 可迭代对象      | 状态机、分页拉取、暂停执行 |

### 常见场景

**1. 用生成器写无限 / 惰性序列**

```js
function* idMaker(start = 1) {
  let id = start;
  while (true) yield id++;
}

const ids = idMaker();
ids.next().value; // 1
ids.next().value; // 2
```

**2. 异步生成器（`for await...of`）**

```js
async function* fetchPages(url) {
  let next = url;
  while (next) {
    const res = await fetch(next);
    const data = await res.json();
    yield data.items;
    next = data.nextUrl;
  }
}

for await (const page of fetchPages("/api?page=1")) {
  console.log(page);
}
```

**3. 自己实现时别混协议**

- 可迭代：提供 `[Symbol.iterator]`
- 迭代器：提供 `next`
- 想让迭代器也能 `for...of`：再让 `[Symbol.iterator]() { return this }`

## 闭包

一个函数以及该函数被创建时所处的词法环境（作用域）的组合
通俗点理解，闭包让一个函数即使在它的外部作用域已经执行完毕后，依然能够“记住”并访问它被创建时所在作用域中的变量

## 作用域链

js 引擎在运行时查找变量的一种机制。当代码试图访问一个变量时，引擎会先在当前作用域中查找；如果找不到，就会沿着作用域链逐级向上查找，直到全局作用域为止

- 词法作用域（静态作用域）,作用域链的结构由函数定义时的位置决定，而非调用时的位置

## ES6模块与CommonJS模块有什么区别？

| 对比维度             | CommonJS 模块                                         | ES6 模块                                          |
| :------------------- | :---------------------------------------------------- | :------------------------------------------------ |
| **导入导出语法**     | 导出：`module.exports` / `exports`；导入：`require()` | 导出：`export` / `export default`；导入：`import` |
| **加载时机**         | **运行时**加载（动态）                                | **编译时**加载（静态）                            |
| **加载方式**         | 同步加载                                              | 异步加载（浏览器端）                              |
| **导出本质**         | 值的拷贝（浅拷贝）                                    | 值的引用（实时绑定）                              |
| **顶层 `this` 指向** | 指向当前模块的 `module.exports` 对象                  | 指向 `undefined`                                  |
| **Tree Shaking**     | 不支持                                                | 支持                                              |

## 类型转换的原理

在if语句、逻辑语句、数学运算逻辑、==等情况下都可能出现隐士类型转换
| 抽象操作 | 触发场景 | 核心规则 |
| :--- | :--- | :--- |
| **ToBoolean** | `!`、`if`、`while`、`&&`、`||` | 仅 8 个假值转 `false`，其余全为 `true` |
| **ToString** | 字符串拼接 `+`、模板字符串 | 对象优先调用 `toString()` |
| **ToNumber** | 算术运算 `- * / %`、`==` 比较 | 无法解析的字符串转 `NaN` |
| **ToPrimitive** | 对象参与运算或比较时 | 将对象转为原始值（核心机制） |

- ToPrimitive:
  - 是否存在 Symbol.toPrimitive？ → 有则优先调用
  - hint = "number"（算术运算、与数字比较）; 先 valueOf() → 返回原始值则用，否则 → toString()
  - hint = "string"（字符串转换、模板字符串）; 先 toString() → 返回原始值则用，否则 → valueOf()
  - hint = "default"（== 比较、+ 运算）;先 valueOf 后 toString

## 原型链

| 概念              | 说明                                                                                           |
| :---------------- | :--------------------------------------------------------------------------------------------- |
| **`prototype`**   | 只有**函数**才有的属性，指向一个对象，用于存放实例共享的属性和方法                             |
| **`__proto__`**   | 每个**实例对象**都有的内部属性，指向创建它的构造函数的 `prototype`（非标准，但浏览器广泛支持） |
| **`constructor`** | `prototype` 对象上的属性，指回构造函数本身                                                     |

```ts
class Person {}
const p = new Person();
Person.prototype.constructor = Person;
p.__proto__ === Person.prototype; // true
Person.prototype.__proto__ === Object.prototype; // true
Object.prototype.__proto__ === null; // true（链的终点）

Person.__proto__ === Function.prototype;
Function.prototype.__proto__ === Object.prototype;
```

| 方法                                | 作用                                                |
| :---------------------------------- | :-------------------------------------------------- |
| `Object.getPrototypeOf(obj)`        | 获取对象的原型（标准写法，替代 `__proto__`）        |
| `Object.setPrototypeOf(obj, proto)` | 设置对象的原型                                      |
| `Object.create(proto)`              | 创建一个新对象，其原型为指定对象                    |
| `obj.hasOwnProperty(key)`           | 判断属性是否为对象**自有**属性（非继承）            |
| `key in obj`                        | 判断属性是否存在于对象或其原型链上                  |
| `instanceof`                        | 判断构造函数的 `prototype` 是否出现在对象的原型链中 |

## 判断是否是数组

- Array.isArray
- Object.prototype.toString.call(arg)==='[object Array]'

## 谈一谈你对this的了解？

| 调用场景                   | `this` 指向               | 严格模式影响 |
| :------------------------- | :------------------------ | :----------- |
| 普通函数独立调用           | 全局对象（window/global） | `undefined`  |
| 对象方法调用（`obj.fn()`） | 调用对象（点号左侧）      | 无影响       |
| `new` 调用                 | 新创建的实例              | 无影响       |
| `call`/`apply`/`bind`      | 手动指定的对象            | 无影响       |
| 箭头函数                   | 外层词法作用域的 `this`   | 无影响       |

## async/await是什么？

async 函数，就是 Generator 函数的语法糖，它建立在Promises上，并且与所有现有的基于Promise的API兼容

## JavaScript的基本类型和复杂类型是储存在哪里的？

- 基本类型储存在栈中，但是一旦被闭包引用则成为常住内存，会储存在内存堆中。
- 复杂类型会储存在内存堆中

## 讲讲JavaScript垃圾回收是怎么做的？

JavaScript 的垃圾回收（GC）是一套自动内存管理机制，专门回收程序中不再使用的对象所占用的内存。
它的核心判断标准是可达性：如果一个对象能从"根"直接或间接访问到，它就是"活着的"；否则就是"垃圾"，可以被回收

- 核心判断标准：可达性
  常见的根（Root）包括:
  | 根类型 | 说明 |
  | :--- | :--- |
  | **全局对象** | 浏览器的 `window`、Node.js 的 `global` |
  | **调用栈** | 当前正在执行的函数中的局部变量和参数 |
  | **活跃闭包** | 闭包中引用的外部变量 |
  | **DOM 元素** | 浏览器中仍在文档树中的元素 |
- 核心算法：标记-清除（Mark-and-Sweep）
  - 标记阶段：从根出发，遍历整个对象图，所有可达对象标记为"存活"
  - 清除阶段：扫描堆内存，未被标记的对象视为垃圾，释放其内存

## Event Loop

| 组件                              | 作用                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------- |
| **调用栈（Call Stack）**          | 同步代码的执行场所，后进先出（LIFO），函数一层层压入、执行完弹出                |
| **Web APIs / 宿主环境**           | 浏览器或 Node.js 提供的能力，比如定时器、网络请求、DOM 事件等，负责处理耗时操作 |
| **宏任务队列（Macrotask Queue）** | 存放 `setTimeout`、`setInterval`、I/O、UI 事件等回调                            |
| **微任务队列（Microtask Queue）** | 存放 `Promise.then`、`MutationObserver`、`queueMicrotask` 等回调                |
| **Event Loop**                    | 调度员，不断协调调用栈和两个队列之间的关系                                      |

Event Loop 的一轮循环可以概括为以下四步：

- 执行同步代码：主线程从调用栈中逐条执行同步代码，直到调用栈清空。这段同步代码本身就是第一个宏任务。
- 清空微任务队列：调用栈空了之后，Event Loop 立刻检查微任务队列，依次取出所有微任务执行，直到队列彻底为空。注意：如果执- 行微任务的过程中又产生了新的微任务，也会被当场加入队列并在本轮一并执行。
- 浏览器渲染（仅浏览器环境）：微任务清空后，浏览器会尝试进行一次页面渲染，更新 UI。
- 取出一个宏任务执行：从宏任务队列中取出一个任务放入调用栈执行，执行完毕后回到第 2 步，无限循环
