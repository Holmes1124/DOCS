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
