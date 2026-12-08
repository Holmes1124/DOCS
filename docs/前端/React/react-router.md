# React Router

# ｜Hash路由

- 优点：
  兼容性好；不需要服务器配置；刷新页面不会404
- 缺点
  URL不够美观，带有#号；SEO不友好；

- 原理：

1. hash 变化不请求服务器——http://a.com/#/x 变成 http://a.com/#/y，浏览器认为还是同一个资源，不发 HTTP 请求
2. 产生历史记录——hash 变化会新增一条 history 记录，前进/后退按钮可用

```ts
window.addEventListener("hashchange", render);
function render() {
  const path = location.hash.slice(1) || "/"; // 去掉 '#'
  switch (path) {
    case "/home":
      app.innerHTML = "<h1>首页</h1>";
      break;
    case "/about":
      app.innerHTML = "<h1>关于</h1>";
      break;
  }
}
// 导航（不刷新页面）
location.hash = "#/about"; // URL 变了，页面无刷新切换
```

# ｜History路由

- 优点：
  URL美观；SEO友好；可以使用HTML5的History API
- 缺点：
  需要服务器配置支持； 刷新页面可能出现404； 兼容性差

- 原理：

1. 核心api

```ts
history.pushState(state, title, url); //    state: 携带的数据（popstate 时能拿到）
history.replaceState(state, title, url); //    url:   新的地址（同源即可，可以是 /user/123）

history.forward();
history.back();

// ④ 监听用户点击前进/后退按钮， event.state 就是 pushState 时传的 state
window.addEventListener("popstate", (event) => {
  render(location.pathname);
});
```

2. 完整实现

```ts
// 导航函数：改 URL + 渲染（不触发 popstate，需手动调 render）
function navigate(path) {
  history.pushState({}, "", path);
  render(path);
}

// LinK组件，拦截 <a> 标签点击
document.addEventListener("click", (e) => {
  const link = e.target.closest("a");
  if (!link) return;
  e.preventDefault(); // 阻止浏览器默认跳转（会刷新！）
  navigate(link.getAttribute("href")); // 改走前端路由
});

// 处理前进/后退
window.addEventListener("popstate", () => {
  render(location.pathname);
});

// 渲染
function render(path) {
  app.innerHTML = path === "/" ? "<h1>首页</h1>" : "<h1>404</h1>";
}
```

3. nginx配置

```yaml
location / {
  try_files $uri $uri/ /index.html;   # 找不到文件就给 index.html
}
```

# ｜React Router的Router类型

1. BrowserRouter
2. HashRouter
3. MemoryRouter
   - 将历史记录保存在内存中，适用于测试和非浏览器环境，可以完全控制路由历史
   - 适用于React Native应用

```tsx
import { lazy, Suspense } from "react";
import { Routes, Route, BrowserRouter } from "react-router-dom";
const Home = lazy(() => import("./Home")); // 动态路由
const location = useLocation();

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Suspense clalback={"loading..."}>
          <Routes>
            <Route exact path="/" element={Home} />
            <Route path="/users/:id" element={Users} key={location?.pathname} />
            <Route path="*" element={NotFound} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

// 重定向 或者 useNavigate
import { Navigate } from "react-router-dom";

function LoginPage() {
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace={true} />;
  }
  return <LoginForm />;
}
```

# ｜获取url参数

```ts
import { useParams, useSearchParams, useLocation } from "react-router-dom";
// useParams 获取动态路由参数 /a/:id
// useSearchParams 获取url search query
// useLocation 获取URL完整信息
const { pathname, search, hash } = useLocation();
```

# ｜react路由切换时，统一路由组件无法重新渲染，怎么解决

```tsx
<Route path="/users/:id" element={Users} key={location?.pathname} />
//  1. 使用key
//  2. 组件内部监听路由变化
```
