# 浏览器相关

## 浏览器的主要组成部分是什么？

7大核心模块：

| 组件名称            | 核心职责                                                   | 典型代表 / 包含内容                                                              |
| :------------------ | :--------------------------------------------------------- | :------------------------------------------------------------------------------- |
| **用户界面**        | 提供用户交互的可视化区域，除网页内容外的所有界面元素       | 地址栏、前进/后退按钮、书签栏、标签页、刷新按钮                                  |
| **浏览器引擎**      | 用户界面与渲染引擎之间的“桥梁”，负责协调各模块工作         | 接收 UI 输入、调度渲染引擎、管理页面生命周期                                     |
| **渲染引擎**        | 解析 HTML/CSS，构建 DOM 树和 CSSOM 树，计算布局并绘制像素  | **Blink**（Chrome/Edge）、**WebKit**（Safari）、**Gecko**（Firefox）             |
| **网络模块**        | 处理所有网络通信，包括 DNS 解析、HTTP/HTTPS 请求、缓存管理 | HTTP/2 连接复用、TLS 握手、资源优先级调度                                        |
| **JavaScript 引擎** | 解析、编译和执行网页中的 JavaScript 代码，实现页面交互     | **V8**（Chrome/Edge）、**SpiderMonkey**（Firefox）、**JavaScriptCore**（Safari） |
| **UI 后端**         | 调用操作系统接口，绘制浏览器自身的原生控件                 | 输入框、下拉菜单、复选框等基础组件                                               |
| **数据存储**        | 负责客户端数据的持久化存储与读取                           | Cookie、LocalStorage、SessionStorage、IndexedDB、Cache                           |

## 浏览器重绘与重排

| 特性         | 重排 (Reflow / Layout)                             | 重绘 (Repaint)                                   |
| :----------- | :------------------------------------------------- | :----------------------------------------------- |
| **定义**     | 重新计算元素的**几何属性**（位置、大小）           | 重新绘制元素的**外观属性**（颜色、背景）         |
| **触发原因** | 尺寸、位置、结构变化（如 `width`, `top`, DOM增删） | 外观变化但不影响布局（如 `color`, `background`） |
| **性能代价** | **极高**（可能引发整个渲染树的连锁计算）           | **较低**（仅影响当前元素的像素填充）             |
| **相互关系** | **重排一定会触发重绘**                             | **重绘不一定触发重排**                           |

## 如何避免重绘或者重排？

1. 属性选择——优先使用“合成器属性”

- 合成（Composite）阶段由 GPU 处理，速度最快，且不占用 CPU 主线程；
- 修改 transform 和 opacity 会跳过重排和重绘，直接进入合成阶段
- 对于需要频繁变化的复杂元素，可以添加 will-change: transform; 或 transform: translateZ(0);，强制浏览器提前将其提升为独立的合成层，进一步利用 GPU 加速

2. 操作合并——批量处理 DOM 与样式

- 批量修改样式（Class 切换）
- 离线 DOM 操作（DocumentFragment）

3. 避免“强制同步布局”（读写分离）

- 当你在 JS 中修改了样式，紧接着又去读取布局属性（如 offsetTop、clientWidth）时，浏览器为了保证数值的准确性，会被迫立即执行重排

```js
// ❌ 错误：读写交替，触发 10 次重排（布局抖动）
for (let i = 0; i < 10; i++) {
  el.style.height = el.offsetHeight + 10 + "px";
}

// ✅ 正确：先批量读取，缓存结果，再批量写入
let h = el.offsetHeight; // 1. 读取（触发 1 次重排）
for (let i = 0; i < 10; i++) {
  h += 10;
}
el.style.height = h + "px"; // 2. 写入（触发 1 次重排）
```

4. 隔离影响——缩小重排范围

- 脱离文档流：对频繁变化的元素使用 position: absolute 或 position: fixed。这样它们的重排只会影响自身，而不会波及其他兄弟节点
- 隐藏后操作：如果对某个复杂元素进行大量 DOM 操作，可以先将其 display: none（隐藏），操作完再显示。因为隐藏元素不参与渲染树计算，操作期间不会触发重排

## 前端如何实现即时通讯？

1. 短轮询
   setInterval 定时调用 API。简单但低效
2. 长轮询
   客户端发请求，服务端如果没有新消息就挂起连接，直到有新消息或超时才返回

```js
// --- 客户端逻辑 ---
async function longPolling() {
  try {
    // 1. 发起请求（这个请求可能会被服务端挂起 30 秒）
    const response = await fetch('/api/long-polling');
    const data = await response.json();
    // 2. 处理数据
  } catch (error) {
    // 3. 出错时延迟重试，防止死循环疯狂请求
    await new Promise(resolve => setTimeout(resolve, 5000));
  } finally {
    // 4. 【关键】无论成功还是失败，都要立即发起下一次请求
    longPolling();
  }
}

// 启动长轮询
longPolling();

// --- 服务端逻辑 ---
function 处理请求("/api/poll") {
    if (有新数据) {
        返回数据();
        关闭连接();
    } else {
        挂起连接(); // 【核心】没数据就不返回，让请求一直挂着
        等待(30秒);  // 设置超时时间，防止连接永久挂起
        if (依然没数据) {
            返回空响应();
        }
    }
}
```

3. SSE (Server-Sent Events)
   - 服务端单向推送
   - fetch
   - EventSource仅支持get

```ts
async function simpleSSE() {
  const response = await fetch("/api/stream", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream", // 【关键】明确告诉服务端：我要 SSE 流
    },
    body: JSON.stringify({ msg: "你好" }),
  });
  // 获取可读流读取器
  const reader = response.body.getReader();
  //  循环读取
  while (true) {
    const { done, value } = await reader.read();
    if (done) break; // 结束
    const chunk = decoder.decode(value);
    // 如果你需要解析 JSON，可以在这里加 JSON.parse(chunk)
  }
}
```

```ts
// 建立 SSE 连接
const evtSource = new EventSource("/api/notifications");

// 监听消息
evtSource.onmessage = (event) => {
  console.log("收到推送:", event.data);
};

// 错误处理（浏览器会自动尝试重连）
evtSource.onerror = (err) => {
  console.error("连接错误", err);
};
```

4. WebSocket（首选方案）
   - 全双工（双向）
   - Socket.io 是一个流行库，它封装了 WebSocket，并提供了自动降级（不支持 WS 时自动转为长轮询）、自动重连、房间管理等高级功能

```ts
// 1. 建立连接（生产环境建议使用 wss:// 加密协议）
const socket = new WebSocket("wss://example.com/chat");

// 2. 连接建立成功
socket.onopen = () => {
  console.log("连接已建立");
  // 发送消息
  socket.send(JSON.stringify({ to: "userB", msg: "Hello" }));
};

// 3. 接收消息
socket.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log("收到新消息:", data);
};

// 4. 连接关闭
socket.onclose = () => {
  console.log("连接断开，准备重连...");
};
```

## 什么是浏览器同源策略？

同源策略限制了从同一个源加载的文档或脚本如何与来自另一个源的资源进行交互。这是一个用于隔离潜在恶意文件的重要安全机制。

同源是指"协议+域名+端口"三者相同，即便两个不同的域名指向同一个ip地址，也非同源

## 如何实现跨域？

- 开发环境：Vite / Webpack 代理
- 生产环境：Nginx 反向代理
- JSONP 古老的兼容方案
  - JSONP 只支持 GET 请求，且存在 XSS 安全风险
  - 利用 script 标签加载外部资源不受同源策略限制的特性, script加载完后会立即用js执行加载的内容

```js
// 1. 定义回调函数
function handleResponse(data) {
  console.log("收到数据:", data);
}

// 2. 动态创建 script 标签
const script = document.createElement("script");
script.src = "http://api.example.com/data?callback=handleResponse";
document.body.appendChild(script);

// 服务端
response.send(`${query.callback}(${data})`);
```

- 其他特殊场景方案
  | 方案 | 适用场景 | 核心特点 |
  | :--- | :--- | :--- |
  | **postMessage** | `iframe` 嵌套、跨窗口通信 | HTML5 标准，安全性高，需手动验证 `origin`。 |
  | **WebSocket** | 实时通讯、长连接 | `ws://` 协议本身不受同源策略限制。 |
  | **document.domain** | 主域相同的子域跨域 | 如 `a.example.com` 和 `b.example.com`，需双方都设置 `document.domain = 'example.com'`。 |
