# HTML基础

## DOCTYPE的作用是什么？

DOCTYPE 是 HTML5 中一种标准通用标记语言的文档类型声明，它的目的是告诉浏览器（解析器）应该以什么样（html 或 xhtml）的文档类型定义来解析文档。

<!DOCTYPE> 不是一个 HTML 标签，它是一个指令，负责告诉浏览器页面使用哪个 HTML 版本进行编写。

文档解析类型有：

- BackCompat：怪异模式，浏览器使用自己的怪异模式解析渲染页面。（如果没有声明DOCTYPE，默认就是这个模式）
- CSS1Compat：标准模式，浏览器使用W3C的标准解析渲染页面

## HTML5与HTML4的不同之处?

- 文件类型声明（<!DOCTYPE>）仅有一型：<!DOCTYPE HTML>。
- 新的解析顺序：不再基于SGML。
- 新的元素：section, video, progress, nav, meter, time, aside, canvas, footer, header。
- input元素的新类型：date, email, url等等。
- 新的属性：ping（用于a与area）, charset（用于meta）, async（用于script）。
- 全域属性：id, tabindex, repeat。
- 新的全域属性：contenteditable, contextmenu, draggable, dropzone, hidden, spellcheck。
- 移除元素：acronym, applet, basefont, big, center, dir, font, frame, frameset

## 你对HTML语义化的理解？

语义化是指使用恰当语义的html标签，让页面具有良好的结构与含义（header | nav | section | main | article | aside | p）

语义化的好处主要有两点：

1）对机器友好：

- SEO 友好：语义化的标签让搜索引擎更容易理解网页内容，有利于搜索引擎优化。
- 提高可访问性：例如屏幕阅读器，可以通过语义化标签更好地理解和朗读网页内容，帮助视障用户浏览网页。
- 内容组织：语义化标签有助于搜索引擎爬虫和其他自动化工具更好地抓取和索引网页内容，甚至自动生成目录。
  2）对开发者友好：
- 代码可读性：语义化标签增强了代码的可读性，开发者可以更清晰地理解网页结构和内容。
- 维护和协作：清晰的结构有助于团队协作和项目维护，使得开发者能够快速定位和修改代码

## 什么是data-属性？

HTML的数据属性，用于将数据储存于标准的HTML元素中作为额外信息,我们可以通过js访问并操作它，来达到操作数据的目的

## 有哪些常用的meta标签？

```html
<!-- 声明文档字符编码 -->
<meta charset="UTF-8" />
<!-- 声明视口，响应式设计设计 -->
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<!-- 描述网页，seo友好 -->
<meta name="description" content="这是一个页面描述。" />
<meta name="keywords" content="关键词1, 关键词2" />
<meta name="author" content="作者名" />
<!-- 高数搜索引擎蜘蛛蜘蛛不要索引这个页面 -->
<meta name="robots" content="noindex, nofollow" />
<!-- 刷新 -->
<meta http-equiv="refresh" content="30" />
<!-- Open Gragh定以网页用于社媒分享的一些设置 -->
<meta property="og:title" content="标题" />
<meta property="og:description" content="描述" />
<meta property="og:image" content="图片URL" />
<meta property="og:url" content="网页URL" />
<!-- Twitter分享设置 -->
<meta name="twitter:card" content="summary" />
<meta name="twitter:site" content="@用户名" />
<meta name="twitter:title" content="页面标题" />
<meta name="twitter:description" content="页面描述" />
<meta name="twitter:image" content="图片URL" />
<!-- 定义文档内容和字符集 -->
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
```

## src和href的区别？

- src是指定要加载资源的路径，指向的内容会嵌入到文档中当前标签所在的位置，在请求src资源时会将其指向的资源下载并应用到文档内，如js脚本，img图片和frame等元素。

- href是指向网络资源所在位置（的超链接），用来建立和当前元素或文档之间的连接，当浏览器识别到它他指向的文件时，就会并行下载资源，不会停止对当前文档的处理（非阻塞加载）; 如a, link

## script标签中defer和async的区别？

| 特性                    | `defer` (延迟执行)                       | `async` (异步执行)                           |
| :---------------------- | :--------------------------------------- | :------------------------------------------- |
| **下载方式**            | 异步下载，不阻塞 HTML 解析               | 异步下载，不阻塞 HTML 解析                   |
| **执行时机**            | HTML 文档**完全解析后**执行              | 脚本**下载完成后立即执行**（可能中断解析）   |
| **执行顺序**            | **严格按顺序**执行                       | **不保证顺序**，谁先下载完谁先执行           |
| **与 DOMContentLoaded** | 在 `DOMContentLoaded` 事件触发**前**执行 | 可能在 `DOMContentLoaded` 触发**前或后**执行 |
| **适用场景**            | 有依赖关系的脚本、需要操作 DOM 的脚本    | 完全独立的脚本（如统计代码、广告）           |

## 知道img的srcset的作用是什么？

<img> 标签中的 srcset 属性主要用于实现响应式图像，它的核心作用是允许开发者提供多个不同分辨率或尺寸的图片资源，让浏览器根据用户的设备情况（如屏幕像素密度、视口宽度等）自动选择最合适的一张来加载

```html
<img
  src="clock-demo-thumb-200.png"
  alt="Clock"
  srcset="clock-demo-thumb-200.png 200w, clock-demo-thumb-400.png 400w"
  sizes="(min-width: 600px) 200px, 50vw"
/>
```

## 还有哪一个标签能起到跟srcset相似作用？

```html
<picture>
  <source
    srcset="/media/examples/surfer-240-200.jpg"
    media="(min-width: 800px)"
  />
  <img src="/media/examples/painted-hand-298-332.jpg" />
</picture>
```

## 有几种前端储存的方式？

| 存储方式           | 存储大小             | 生命周期                         | 是否随请求发送                | 作用域                          |
| :----------------- | :------------------- | :------------------------------- | :---------------------------- | :------------------------------ |
| **Cookie**         | 约 4KB               | 可设置过期时间，也可设为会话级别 | ✅ 是，自动携带在 HTTP 请求中 | 同源窗口共享，可指定路径和域名  |
| **sessionStorage** | 约 5MB               | 当前标签页/窗口关闭即清除        | ❌ 否，仅本地保存             | 仅当前标签页，不跨标签页共享    |
| **localStorage**   | 约 5MB               | 永久存储，除非手动清除           | ❌ 否，仅本地保存             | 同源所有窗口共享                |
| **IndexedDB**      | 非常大（可达数百MB） | 永久存储，除非手动清除           | ❌ 否，仅本地保存             | 同源共享                        |
| **Cache API**      | 较大                 | 永久存储，除非手动清除           | ❌ 否                         | 同源共享，常用于 Service Worker |
