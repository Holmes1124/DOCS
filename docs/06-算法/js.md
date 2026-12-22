# js常见算法题

前端面试里常手写的题：先想清楚要解决什么，再写一份能跑的最小实现。

## LRU

缓存容量有限。每次访问都把这条变成「最近用过」；满了就丢掉「最久没用」的那条。`get`、`put` 都要尽量快，所以用 `Map`：它按插入顺序记键，删了再插入，就等于挪到最新。

```js
class LRUCache {
  constructor(capacity) {
    this.capacity = capacity;
    this.map = new Map();
  }

  get(key) {
    if (!this.map.has(key)) return -1;
    const value = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, value); // 挪到最新
    return value;
  }

  put(key, value) {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.capacity) {
      const oldest = this.map.keys().next().value; // 最旧的键
      this.map.delete(oldest);
    }
  }
}

const cache = new LRUCache(2);
cache.put(1, 1);
cache.put(2, 2);
cache.get(1); // 1，此时 1 比 2 新
cache.put(3, 3); // 容量满，丢掉 2
cache.get(2); // -1
```

## 树形结构转换

扁平列表里每条有 `id` 和 `parentId`。转成树：先按 id 建索引，再把每个节点挂到父节点的 `children` 上。

```js
const list = [
  { id: 1, parentId: null, name: "根" },
  { id: 2, parentId: 1, name: "子" },
  { id: 3, parentId: 1, name: "子2" },
  { id: 4, parentId: 2, name: "孙" },
];

function listToTree(list) {
  const map = new Map();
  const tree = [];

  list.forEach((item) => {
    map.set(item.id, { ...item, children: [] });
  });

  list.forEach((item) => {
    const node = map.get(item.id);
    if (item.parentId == null) {
      tree.push(node); // 没有父节点，就是根
    } else {
      map.get(item.parentId).children.push(node);
    }
  });

  return tree;
}

// 树再拍平：深度优先，把 children 拆掉
function treeToList(tree) {
  const result = [];

  function walk(nodes) {
    nodes.forEach((node) => {
      const { children, ...rest } = node;
      result.push(rest);
      if (children.length) walk(children);
    });
  }

  walk(tree);
  return result;
}
```

两次遍历，时间 `O(n)`。

## 实现Event Bus

发布订阅：一方 `emit` 事件，所有 `on` 过的回调都会执行。模块之间不用互相引用。

```js
class EventBus {
  constructor() {
    this.events = {};
  }

  on(name, handler) {
    if (!this.events[name]) this.events[name] = [];
    this.events[name].push(handler);
  }

  off(name, handler) {
    if (!this.events[name]) return;
    this.events[name] = this.events[name].filter((fn) => fn !== handler);
  }

  emit(name, ...args) {
    (this.events[name] || []).forEach((fn) => fn(...args));
  }

  once(name, handler) {
    const wrap = (...args) => {
      handler(...args);
      this.off(name, wrap); // 只执行一次
    };
    this.on(name, wrap);
  }
}

const bus = new EventBus();
const onLogin = (user) => console.log(user);
bus.on("login", onLogin);
bus.emit("login", { id: 1 });
bus.off("login", onLogin);
```

## 防抖节流

都是限制函数触发频率。

- **防抖**：停下来才执行。连续触发会重新计时。搜索框输入、窗口 resize 结束时再请求。
- **节流**：固定间隔最多执行一次。滚动、拖拽过程中持续上报。

```js
// 防抖：delay 毫秒内再次调用，就重新计时
function debounce(fn, delay) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      fn.apply(this, args);
    }, delay);
  };
}

// 节流：时间戳版。第一次立刻执行，之后每隔 delay 才执行
function throttle(fn, delay = 500) {
  let last = 0;
  return function (...args) {
    const now = Date.now();
    if (now - last >= delay) {
      last = now;
      fn.apply(this, args);
    }
  };
}

// 节流：定时器版。间隔内的调用丢掉，每隔 delay 执行一次
function throttleTimer(fn, delay = 500) {
  let timer = null;
  return function (...args) {
    if (timer) return;
    timer = setTimeout(() => {
      fn.apply(this, args);
      timer = null;
    }, delay);
  };
}
```

返回的函数用普通 `function`，这样作为方法调用时 `this` 还能传给原函数。

## 深拷贝

浅拷贝只复制第一层，里面的对象还是同一个引用。深拷贝要把每一层都新建出来。

`JSON.parse(JSON.stringify(obj))` 写法短，但会丢掉函数、`undefined`、`Symbol`，也不能处理循环引用。

```js
function deepClone(target, cache = new WeakMap()) {
  if (typeof target !== "object" || target === null) {
    return target;
  }

  if (cache.has(target)) return cache.get(target); // 循环引用：直接返回已经拷过的对象

  if (target instanceof Date) return new Date(target);
  if (target instanceof RegExp) return new RegExp(target);

  const result = Array.isArray(target) ? [] : {};
  cache.set(target, result);

  Reflect.ownKeys(target).forEach((key) => {
    result[key] = deepClone(target[key], cache);
  });

  return result;
}

const a = { n: 1 };
a.self = a;
const b = deepClone(a);
b.n = 2;
console.log(a.n); // 1
console.log(b.self === b); // true
```

`WeakMap` 记下「原对象 → 新对象」。遇到已经拷过的对象，直接复用，避免死循环。

## 判断数据类型

`typeof` 分不清数组、`null`、普通对象。用 `Object.prototype.toString` 能拿到内部类型标签。

```js
function typeOf(value) {
  return Object.prototype.toString.call(value).slice(8, -1).toLowerCase();
}

typeOf({}); // "object"
typeOf([]); // "array"
typeOf(null); // "null"
typeOf(undefined); // "undefined"
typeOf(() => {}); // "function"
typeOf(new Date()); // "date"
```

`slice(8, -1)` 是因为结果长这样：`[object Array]`。

## 图片懒加载

图片先放占位，进入视口再把真实地址赋给 `src`。优先用 `IntersectionObserver`，由浏览器判断是否可见。

```html
<img data-src="real.jpg" src="placeholder.jpg" />
```

```js
const lazyImages = document.querySelectorAll("img[data-src]");

const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const img = entry.target;
      img.src = img.dataset.src;
      img.removeAttribute("data-src");
      observer.unobserve(img); // 加载过就不再观察
    });
  },
  {
    root: null, // 相对浏览器视口
    rootMargin: "50px 0px", // 提前 50px 开始加载
    threshold: 0.1, // 露出 10% 就触发
  },
);

lazyImages.forEach((img) => observer.observe(img));
```

老环境没有 `IntersectionObserver` 时，可以听 `scroll`，用 `getBoundingClientRect` 判断：

```js
function lazyLoadOnScroll() {
  const imgs = document.querySelectorAll("img[data-src]");
  imgs.forEach((img) => {
    const rect = img.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      img.src = img.dataset.src;
      img.removeAttribute("data-src");
    }
  });
}

window.addEventListener("scroll", lazyLoadOnScroll);
lazyLoadOnScroll();
```

滚动事件很密，实际项目里给 `lazyLoadOnScroll` 包一层节流。

## 柯里化

把 `fn(a, b, c)` 变成可以分几次传参：`fn(a)(b)(c)`，参数攒够了再真正执行。

```js
function curry(fn) {
  return function judge(...args) {
    if (args.length >= fn.length) {
      return fn.apply(this, args);
    }
    return (...rest) => judge.apply(this, args.concat(rest));
  };
}

function add(a, b, c) {
  return a + b + c;
}

const curriedAdd = curry(add);
curriedAdd(1)(2)(3); // 6
curriedAdd(1, 2)(3); // 6
```

`fn.length` 是函数声明时的形参个数。已经传入的参数个数达到它，就调用原函数。

## jsonp

浏览器以前用 `<script>` 不受同源限制来跨域取数。页面定义一个全局回调，把回调名拼到 URL 上，服务端返回 `callbackName(data)`。

```js
function jsonp({ url, params = {}, callbackName = "jsonpCallback" }) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const query = new URLSearchParams({ ...params, callback: callbackName });

    window[callbackName] = (data) => {
      resolve(data);
      cleanup();
    };

    script.onerror = () => {
      reject(new Error("jsonp failed"));
      cleanup();
    };

    function cleanup() {
      delete window[callbackName];
      script.remove();
    }

    script.src = `${url}?${query.toString()}`;
    document.body.appendChild(script);
  });
}

jsonp({
  url: "https://example.com/api",
  params: { id: 1 },
  callbackName: "onUser",
}).then((data) => console.log(data));
```

JSONP 只能发 GET，也依赖服务端配合。现在跨域一般用 CORS。

## 实现instanceOf

`a instanceof B` 看的是：`B.prototype` 是否出现在 `a` 的原型链上。沿着 `__proto__` 往上找，找到就 `true`，找到 `null` 还没有就是 `false`。

```js
function instanceOf(left, right) {
  if (left == null || (typeof left !== "object" && typeof left !== "function")) {
    return false; // 原始类型没有原型链
  }

  const proto = right.prototype;
  let current = Object.getPrototypeOf(left);

  while (current) {
    if (current === proto) return true;
    current = Object.getPrototypeOf(current);
  }

  return false;
}

instanceOf([], Array); // true
instanceOf([], Object); // true
instanceOf(1, Number); // false
```

`Object.getPrototypeOf` 比 `__proto__` 更稳妥。

## 模拟new

`new Fn(args)` 做了四件事：

1. 新建一个空对象
2. 把空对象的原型指到 `Fn.prototype`
3. 用这个对象当 `this` 执行 `Fn`
4. 如果 `Fn` 返回了对象，就用那个对象；否则返回新建的对象

```js
function myNew(Constructor, ...args) {
  const obj = Object.create(Constructor.prototype);
  const result = Constructor.apply(obj, args);

  if (result !== null && (typeof result === "object" || typeof result === "function")) {
    return result;
  }
  return obj;
}

function Person(name) {
  this.name = name;
}
Person.prototype.say = function () {
  return this.name;
};

const p = myNew(Person, "Tom");
p.say(); // "Tom"
p instanceof Person; // true
```

## 实现call

`fn.call(obj, a, b)`：让函数执行时的 `this` 指向 `obj`，参数逐个传入。思路是把函数临时挂到对象上再调用。

```js
Function.prototype.myCall = function (context, ...args) {
  context = context == null ? globalThis : Object(context);
  const key = Symbol("fn"); // 避免覆盖对象原有属性
  context[key] = this;
  const result = context[key](...args);
  delete context[key];
  return result;
};

function greet(greeting) {
  return `${greeting}, ${this.name}`;
}

greet.myCall({ name: "Tom" }, "Hi"); // "Hi, Tom"
```

## 实现 apply方法

和 `call` 一样改 `this`，参数改成数组传入。

```js
Function.prototype.myApply = function (context, args = []) {
  return this.myCall(context, ...args);
};

Math.max.myApply(null, [1, 5, 3]); // 5
```

## 实现bind

`bind` 返回一个新函数，`this` 和前面的参数先固定住，稍后再调用。新函数如果被 `new`，`this` 要指向新实例。

```js
Function.prototype.myBind = function (context, ...preset) {
  const fn = this;

  function bound(...args) {
    // new bound() 时，this 是实例；普通调用时用绑定的 context
    const ctx = this instanceof bound ? this : context;
    return fn.apply(ctx, preset.concat(args));
  }

  if (fn.prototype) {
    bound.prototype = Object.create(fn.prototype);
  }

  return bound;
};

function Person(name, age) {
  this.name = name;
  this.age = age;
}

const BindPerson = Person.myBind(null, "Tom");
const p = new BindPerson(18);
p.name; // "Tom"
p.age; // 18
```

## 实现Object.create

`Object.create(proto)` 新建一个对象，并把它的原型设为 `proto`。

```js
function myCreate(proto) {
  if (proto !== null && typeof proto !== "object" && typeof proto !== "function") {
    throw new TypeError("Object prototype may only be an Object or null");
  }

  function F() {}
  F.prototype = proto;
  return new F();
}

const parent = { x: 1 };
const child = myCreate(parent);
child.x; // 1
Object.getPrototypeOf(child) === parent; // true

const empty = myCreate(null); // 没有原型的纯净对象
```

## 实现类的继承

子类要同时拿到父类的实例属性和原型方法。ES5 常用寄生组合继承：

1. `Parent.call(this, ...)` 把实例属性拷到子类实例上
2. `Child.prototype = Object.create(Parent.prototype)` 让子类原型接到父类原型上
3. 把 `constructor` 改回 `Child`

```js
function Parent(name) {
  this.name = name;
}
Parent.prototype.say = function () {
  return this.name;
};

function Child(name, age) {
  Parent.call(this, name); // 继承实例属性
  this.age = age;
}

Child.prototype = Object.create(Parent.prototype);
Child.prototype.constructor = Child;
Child.prototype.getAge = function () {
  return this.age;
};

const c = new Child("Tom", 18);
c.say(); // "Tom"
c.getAge(); // 18
c instanceof Child; // true
c instanceof Parent; // true
```

ES6 写法对应同一套关系：

```js
class Parent {
  constructor(name) {
    this.name = name;
  }
  say() {
    return this.name;
  }
}

class Child extends Parent {
  constructor(name, age) {
    super(name); // 相当于 Parent.call(this, name)
    this.age = age;
  }
  getAge() {
    return this.age;
  }
}
```

## 实现JSON.parse

`JSON.parse` 把 JSON 字符串变成 JS 值。可以按字符往下读：对象、数组、字符串、数字、`true` / `false` / `null`。

面试里也常见一行写法，但 `new Function` 会执行任意代码，只能用于自己信任的字符串：

```js
function jsonParseByFn(text) {
  return new Function(`return (${text})`)();
}
```

手写一个只处理标准 JSON 的版本：

```js
function jsonParse(text) {
  let i = 0;

  const peek = () => text[i];
  const consume = () => text[i++];
  const skipSpace = () => {
    while (i < text.length && /\s/.test(text[i])) i++;
  };

  function parseValue() {
    skipSpace();
    const ch = peek();
    if (ch === "{") return parseObject();
    if (ch === "[") return parseArray();
    if (ch === '"') return parseString();
    if (ch === "t") return parseLiteral("true", true);
    if (ch === "f") return parseLiteral("false", false);
    if (ch === "n") return parseLiteral("null", null);
    return parseNumber();
  }

  function parseObject() {
    consume(); // {
    const obj = {};
    skipSpace();
    if (peek() === "}") {
      consume();
      return obj;
    }
    while (true) {
      skipSpace();
      const key = parseString();
      skipSpace();
      consume(); // :
      obj[key] = parseValue();
      skipSpace();
      if (peek() === ",") {
        consume();
        continue;
      }
      consume(); // }
      break;
    }
    return obj;
  }

  function parseArray() {
    consume(); // [
    const arr = [];
    skipSpace();
    if (peek() === "]") {
      consume();
      return arr;
    }
    while (true) {
      arr.push(parseValue());
      skipSpace();
      if (peek() === ",") {
        consume();
        continue;
      }
      consume(); // ]
      break;
    }
    return arr;
  }

  function parseString() {
    consume(); // "
    let str = "";
    while (peek() !== '"') {
      if (peek() === "\\") {
        consume();
        const esc = consume();
        const map = { n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\" };
        str += map[esc] ?? esc;
      } else {
        str += consume();
      }
    }
    consume(); // 结束的 "
    return str;
  }

  function parseNumber() {
    const start = i;
    if (peek() === "-") consume();
    while (/\d/.test(peek())) consume();
    if (peek() === ".") {
      consume();
      while (/\d/.test(peek())) consume();
    }
    return Number(text.slice(start, i));
  }

  function parseLiteral(word, value) {
    if (text.slice(i, i + word.length) !== word) {
      throw new SyntaxError("Unexpected token");
    }
    i += word.length;
    return value;
  }

  const result = parseValue();
  skipSpace();
  if (i !== text.length) throw new SyntaxError("Unexpected token");
  return result;
}

jsonParse('{"a":[1,true,null],"b":"hi"}');
// { a: [1, true, null], b: "hi" }
```

从左到右读。看到 `{` 就解析对象，看到 `[` 就解析数组，对象的值再递归调用 `parseValue`。

## 实现Promise

Promise 有三种状态：`pending`、`fulfilled`、`rejected`。状态只能变一次。`then` 在状态敲定后执行回调，并且返回一个新的 Promise，所以能链式调用。

```js
class MyPromise {
  constructor(executor) {
    this.state = "pending";
    this.value = undefined;
    this.reason = undefined;
    this.onFulfilled = [];
    this.onRejected = [];

    const resolve = (value) => {
      if (this.state !== "pending") return;
      // 如果传入的还是 Promise，就等它敲定后再改状态
      if (value instanceof MyPromise) {
        value.then(resolve, reject);
        return;
      }
      this.state = "fulfilled";
      this.value = value;
      this.onFulfilled.forEach((fn) => fn());
    };

    const reject = (reason) => {
      if (this.state !== "pending") return;
      this.state = "rejected";
      this.reason = reason;
      this.onRejected.forEach((fn) => fn());
    };

    try {
      executor(resolve, reject);
    } catch (err) {
      reject(err);
    }
  }

  then(onFulfilled, onRejected) {
    onFulfilled = typeof onFulfilled === "function" ? onFulfilled : (v) => v;
    onRejected =
      typeof onRejected === "function"
        ? onRejected
        : (err) => {
            throw err;
          };

    return new MyPromise((resolve, reject) => {
      const run = (fn, data) => {
        queueMicrotask(() => {
          try {
            const result = fn(data);
            // then 里如果又返回 Promise，就等它敲定
            if (result instanceof MyPromise) {
              result.then(resolve, reject);
            } else {
              resolve(result);
            }
          } catch (err) {
            reject(err);
          }
        });
      };

      if (this.state === "fulfilled") run(onFulfilled, this.value);
      else if (this.state === "rejected") run(onRejected, this.reason);
      else {
        this.onFulfilled.push(() => run(onFulfilled, this.value));
        this.onRejected.push(() => run(onRejected, this.reason));
      }
    });
  }

  catch(onRejected) {
    return this.then(null, onRejected);
  }

  static resolve(value) {
    return new MyPromise((resolve) => resolve(value));
  }

  static reject(reason) {
    return new MyPromise((_, reject) => reject(reason));
  }

  static all(list) {
    return new MyPromise((resolve, reject) => {
      const result = [];
      let count = 0;
      if (list.length === 0) return resolve(result);

      list.forEach((item, index) => {
        MyPromise.resolve(item).then((value) => {
          result[index] = value; // 按原顺序放回
          count++;
          if (count === list.length) resolve(result);
        }, reject);
      });
    });
  }
}

MyPromise.resolve(1)
  .then((n) => n + 1)
  .then((n) => console.log(n)); // 2
```

要点：

- `resolve` / `reject` 只生效一次
- 回调放到微任务里执行，保证 `then` 一定是异步的
- `then` 返回新 Promise，成功值传给下一个 `then`
- `all` 全部成功才成功，有一个失败就失败
