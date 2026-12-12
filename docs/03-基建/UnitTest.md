# 单测

| 维度         | Jest                                  | Vitest                                              |
| :----------- | :------------------------------------ | :-------------------------------------------------- |
| **适用场景** | 传统 Webpack 项目、React 生态、老项目 | Vite 项目、Vue 3 项目、新项目                       |
| **速度**     | 较慢（基于 CommonJS，冷启动慢）       | **极快**（基于 Vite，HMR 热更新，启动快 10-100 倍） |
| **配置**     | 零配置，开箱即用，生态成熟            | 零配置，与 Vite 配置共享，原生支持 TS/ESM           |
| **API**      | `describe`, `it`, `expect`            | 兼容 Jest API，迁移成本低                           |
| **维护方**   | Meta (Facebook)                       | Vue/Vite 团队                                       |

## 一、Jest 是什么

- **测试框架**：提供 `describe`、`test`（或 `it`）、`expect` 等 API，用于组织测试用例和断言。
- **自带断言库**：无需额外安装 Chai 等断言库。
- **自带 Mock 能力**：内置 `jest.fn()`、`jest.spyOn()`、`jest.mock()`。
- **支持快照测试、覆盖率统计、并行执行、Watch 模式**等。
- **环境**：默认使用 jsdom 模拟浏览器环境，适合测试 DOM 相关逻辑。

## 二、安装与配置

### 1. 安装

```bash
npm install --save-dev jest
```

如果使用 Babel 转译 ES6+ 或 JSX，还需要：

```bash
npm install --save-dev babel-jest @babel/core @babel/preset-env
```

### 2. 配置 Babel（babel.config.js）

```js
module.exports = {
  presets: [["@babel/preset-env", { targets: { node: "current" } }]],
};
```

### 3. 添加 npm 脚本（package.json）

```json
{
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage"
  }
}
```

### 4. Jest 配置（可选，jest.config.js）

```js
module.exports = {
  testEnvironment: "jsdom", // 测试环境：jsdom 或 node
  collectCoverageFrom: ["src/**/*.{js,jsx}"], // 统计覆盖率的文件
  coverageThreshold: {
    global: { branches: 80, functions: 80, lines: 80, statements: 80 },
  },
};
```

> 提示：Create React App 项目已内置 Jest，无需手动配置，直接写测试即可。

## 三、编写第一个测试

### 1. 待测试代码（src/sum.js）

```js
function sum(a, b) {
  return a + b;
}

module.exports = sum;
```

### 2. 测试文件（src/**tests**/sum.test.js）

Jest 默认识别 `__tests__` 目录下的文件，以及 `.test.js` / `.spec.js` 后缀的文件。

```js
const sum = require("../sum");

describe("sum 函数", () => {
  test("1 + 2 应该等于 3", () => {
    expect(sum(1, 2)).toBe(3);
  });

  test("0.1 + 0.2 应该约等于 0.3", () => {
    expect(sum(0.1, 0.2)).toBeCloseTo(0.3);
  });

  test("传入字符串应该抛出异常", () => {
    expect(() => sum("a", "b")).toThrow();
  });
});
```

### 3. 运行测试

```bash
npm test          # 运行全部测试
npm run test:watch  # 监听模式，改代码自动重跑
```

输出示例：

```
PASS  src/__tests__/sum.test.js
  sum 函数
    √ 1 + 2 应该等于 3 (2 ms)
    √ 0.1 + 0.2 应该约等于 0.3 (1 ms)
    √ 传入字符串应该抛出异常 (1 ms)

Tests:       3 passed, 3 total
Time:        0.5 s
```

## 四、常用断言（Matchers）

| 断言                         | 说明                          | 示例                                      |
| :--------------------------- | :---------------------------- | :---------------------------------------- |
| `toBe`                       | 严格相等（===）               | `expect(1).toBe(1)`                       |
| `toEqual`                    | 深度相等（递归比较对象/数组） | `expect({ a: 1 }).toEqual({ a: 1 })`      |
| `toBeCloseTo`                | 浮点数近似相等                | `expect(0.3).toBeCloseTo(0.1 + 0.2)`      |
| `toBeTruthy` / `toBeFalsy`   | truthy / falsy 判断           | `expect(1).toBeTruthy()`                  |
| `toBeNull` / `toBeUndefined` | 空值判断                      | `expect(null).toBeNull()`                 |
| `toContain`                  | 包含元素（数组/字符串）       | `expect([1, 2]).toContain(2)`             |
| `toThrow`                    | 抛出异常                      | `expect(fn).toThrow('boom')`              |
| `toHaveBeenCalled`           | Mock 函数被调用过             | `expect(mockFn).toHaveBeenCalled()`       |
| `toHaveBeenCalledTimes`      | 被调用次数                    | `expect(mockFn).toHaveBeenCalledTimes(2)` |

取反用法：在任意断言前加 `.not`，如 `expect(1).not.toBe(2)`。

## 五、异步代码测试

### 1. async / await（推荐）

```js
// 待测试：src/fetchUser.js
async function fetchUser(id) {
  const res = await fetch(`https://api.example.com/users/${id}`);
  return res.json();
}

// 测试：src/__tests__/fetchUser.test.js
test("能正确获取用户信息", async () => {
  const user = await fetchUser(1);
  expect(user).toEqual({ id: 1, name: "Tom" });
});
```

### 2. 超时控制

```js
test("慢接口在 5 秒内返回", async () => {
  const data = await slowApi();
  expect(data).toBeTruthy();
}, 5000); // 第二个参数为超时毫秒数，默认 5000
```

### 3. 断言异常

```js
test("非法 id 会抛出错误", async () => {
  await expect(fetchUser(-1)).rejects.toThrow("Invalid id");
});
```

## 六、Mock 与 Spy

### 1. jest.fn()：创建 Mock 函数

```js
test("回调函数被正确调用", () => {
  const callback = jest.fn();
  [1, 2, 3].forEach(callback);

  expect(callback).toHaveBeenCalledTimes(3);
  expect(callback).toHaveBeenCalledWith(1, 0, [1, 2, 3]);
});
```

模拟返回值 / 实现：

```js
const mockApi = jest.fn().mockResolvedValue({ name: "Tom" });
// 或 .mockReturnValue(...) / .mockImplementation(fn)
```

### 2. jest.spyOn()：监视已有方法

```js
const obj = {
  greet() {
    return "hello";
  },
};

test("greet 被调用且返回正确", () => {
  const spy = jest.spyOn(obj, "greet");
  obj.greet();
  expect(spy).toHaveBeenCalled();
  expect(spy).toHaveReturnedWith("hello");
  spy.mockRestore(); // 恢复原方法
});
```

### 3. jest.mock()：模拟整个模块

```js
// 模拟 axios 模块，测试中所有 import axios 的地方都会被替换
jest.mock("axios");
const axios = require("axios");

test("请求成功时返回数据", async () => {
  axios.get.mockResolvedValue({ data: { ok: true } });
  const result = await fetchData();
  expect(result).toEqual({ ok: true });
});
```

## 七、快照测试（Snapshot）

快照测试将组件或数据的输出序列化为快照文件（`__snapshots__` 目录），后续运行自动比对，输出变化即报警。

```js
test("用户信息渲染快照", () => {
  const user = { name: "Tom", age: 18 };
  expect(renderUserCard(user)).toMatchSnapshot();
});
```

- 首次运行生成快照；UI 有意变更后运行 `jest -u` 更新快照。
- 适合组件 UI 回归测试，React 项目常配合 `react-test-renderer` 或 Testing Library 使用。

## 八、覆盖率与常用命令

```bash
jest                    # 运行全部测试
jest --watch            # 监听模式（只重跑受影响用例用 --watchAll=false）
jest --coverage         # 生成覆盖率报告（默认输出到 coverage/）
jest --coverage --coverageReporters=text-summary   # 终端输出覆盖率摘要
jest -u                 # 更新快照
jest --testPathPattern="sum"   # 只跑匹配路径的测试
jest --verbose          # 显示每个用例的详细结果
```

覆盖率指标说明：

- **Statements（语句）**：代码语句被执行的比例。
- **Branches（分支）**：if/else 等分支被执行的比例。
- **Functions（函数）**：函数被调用的比例。
- **Lines（行）**：代码行被执行的比例。

一般团队会要求核心逻辑覆盖率不低于 80%，但不应盲目追求数字，重点是覆盖关键分支与边界情况。

## 九、常见坑与最佳实践

1. **测试文件命名**：放在 `__tests__/` 目录或使用 `.test.js` / `.spec.js` 后缀，否则 Jest 找不到用例。
2. **浮点数比较**：用 `toBeCloseTo` 而不是 `toBe`，避免 `0.1 + 0.2 !== 0.3` 的精度问题。
3. **异步测试别忘了 async**：漏写 `async` 会导致 Promise 断言"假通过"。
4. **每个用例保持独立**：不要在用例之间共享可变状态；`beforeEach` / `afterEach` 用于准备和清理环境。
5. **Mock 粒度要小**：只 Mock 外部依赖（网络、时间、随机数），不要 Mock 被测逻辑本身，否则测试就失去了意义。
6. **一个用例只测一个行为**：`describe` 按模块/函数分组，`test` 描述具体场景，失败信息要能直接定位问题。
7. **测试命名说人话**：如"密码少于 8 位时应该报错"，而不是"test case 1"。
