# E2E测试

## Playwright ｜ Puppeteer

| 维度           | Puppeteer                                      | Playwright                                     |
| :------------- | :--------------------------------------------- | :--------------------------------------------- |
| **浏览器支持** | Chromium，Firefox 实验性，**不支持 WebKit**    | Chromium + Firefox + WebKit                    |
| **语言支持**   | 仅 JavaScript / TypeScript                     | JS/TS、Python、Java、C#                        |
| **测试运行器** | 无内置，需配合 Jest/Mocha                      | 内置完整 Test Runner                           |
| **并行执行**   | 需自己编排                                     | 原生支持并行，零配置                           |
| **测试隔离**   | 单进程多 Tab，隔离弱                           | `BrowserContext` 原生隔离，Cookie/缓存完全独立 |
| **调试工具**   | 依赖 Chrome DevTools                           | 内置 Trace Viewer、截图、视频录制              |
| **CDP 深度**   | 直通 CDP，可访问底层能力（性能指标、覆盖率等） | 屏蔽了协议细节，统一抽象层                     |

## E2E工具

| 工具           | 核心优势                                                                                                                                                   | 适用场景                                           |
| :------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------- |
| **Playwright** | **2026年综合最优解**。微软出品，跨浏览器（Chromium/Firefox/WebKit）支持最好，内置自动等待机制，支持多语言（JS/Python/Java/C#），原生支持并行和移动端模拟。 | 新项目首选，复杂业务链路，跨浏览器兼容性测试。     |
| **Cypress**    | **开发者体验极佳**。前端团队最爱，实时重载，时间旅行调试（可回看每一步DOM状态），内置自动等待。                                                            | 纯前端团队，React/Vue/Angular 组件测试，快速上手。 |
| **Selenium**   | **老牌万能王者**。生态最庞大，兼容几乎所有浏览器（包括老旧IE），支持所有主流编程语言。                                                                     | 遗留系统维护，已有大量存量脚本，Java技术栈企业。   |

## Cypress使用

Cypress 的命令跑在浏览器里，断言不成立会自动重试，直到超时。本地用 `cypress open` 回看每一步 DOM；流水线用 `cypress run`。合入前打构建预览，部署到测试环境后再对已发布地址跑登录冒烟。

```text
PR
↓
npm run build → vite preview :4173 → cypress run（全量）
↓
合并 main → 部署测试环境
↓
cypress run（只跑登录，baseUrl = 测试环境）
↓
通过后才进生产
```

### 安装

```bash
npm i -D cypress
npx cypress open
```

第一次打开会生成配置和目录：

```text
cypress.config.ts
cypress/e2e/          # 用例，文件名 *.cy.ts
cypress/fixtures/     # 接口假数据
cypress/support/      # 全局钩子、自定义命令
cypress/screenshots/  # cypress run 失败时自动截图
```

`package.json`：

```json
{
  "scripts": {
    "cy:open": "cypress open",
    "cy:run": "cypress run --browser chrome",
    "preview": "vite preview --port 4173 --strictPort"
  }
}
```

本地开两个终端：一个 `npm run dev`，一个 `npm run cy:open`，在界面里选 Chrome。`baseUrl` 指向 dev 地址，用例里只写路径。

### 配置

```ts
import { defineConfig } from "cypress";

export default defineConfig({
  e2e: {
    baseUrl: "http://localhost:5173",
    specPattern: "cypress/e2e/**/*.cy.ts",
    supportFile: "cypress/support/e2e.ts",
    screenshotOnRunFailure: true,
    video: false,
    retries: { runMode: 2, openMode: 0 },
  },
});
```

`retries.runMode` 只在 `cypress run` 里生效，失败用例再跑 2 次。截图默认开着，视频默认关着，CI 上看失败截图就够定位。同一套用例打本地预览和测试环境时，只覆盖 `baseUrl`：

```bash
CYPRESS_BASE_URL=http://localhost:4173 npm run cy:run
```

### 一条登录用例

关键节点加 `data-cy`，选择器和样式 class 分开。

```tsx
<input data-cy="account" />
<input data-cy="password" type="password" />
<button data-cy="submit">登录</button>
```

```ts
// cypress/e2e/login.cy.ts
describe("登录", () => {
  it("账号密码正确时进入首页", () => {
    cy.visit("/login");
    cy.get("[data-cy=account]").type(Cypress.env("ACCOUNT"));
    cy.get("[data-cy=password]").type(Cypress.env("PASSWORD"), { log: false });
    cy.get("[data-cy=submit]").click();
    cy.url().should("include", "/home");
    cy.contains("欢迎").should("be.visible");
  });
});
```

账号放 `cypress.env.json`，并把这个文件写进 `.gitignore`：

```json
{
  "ACCOUNT": "demo",
  "PASSWORD": "secret"
}
```

命令自带重试。等接口时给请求起别名，再用别名等待返回：

```ts
cy.intercept("GET", "/api/user").as("user");
cy.visit("/home");
cy.wait("@user").its("response.statusCode").should("eq", 200);
```

每条 `it` 默认隔离，Cookie 和 Storage 会清空。多条用例共用登录时，用 `cy.session()` 把登录结果缓存下来，后面直接 `cy.visit`。

### 常用命令

| 命令                                  | 作用                                   |
| :------------------------------------ | :------------------------------------- |
| `cy.visit(path)`                      | 打开 `baseUrl` + path                  |
| `cy.get` / `cy.contains`              | 按选择器或可见文案找元素               |
| `.type()` `.click()` `.select()`      | 输入、点击、选择                       |
| `.should()`                           | 断言，失败会重试到超时                 |
| `cy.intercept()` + `cy.wait('@别名')` | 监听请求并等到它返回                   |
| `cy.request()`                        | 不打开页面直接打接口，用来造数据或探活 |
| `cy.screenshot()`                     | 当前这一步再截一张                     |

## cypress测试集成到发布

### 部署前后跑cypress测试用例

`.github/workflows/deploy.yml`

```yml
name: Deploy docs

on:
  push:
    branches: [main]
    paths:
      - ".release"

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  # ----部署前，先对preview跑一遍cypress测试用例----。
  e2e:
    runs-on: ubuntu-latest
    steps:
      # 取出当前提交的完整代码，供安装、构建和跑用例使用。
      - name: Checkout
        uses: actions/checkout@v4
        with:
          fetch-depth: 0
      # 安装 Node 22，并按 lockfile 缓存 npm 依赖。
      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      # 先恢复 Cypress 应用缓存。命中后，npm ci 不必再下载这份带 Chromium 内核的运行程序。
      - name: Cache Cypress binary
        uses: actions/cache@v4
        with:
          path: ~/.cache/Cypress
          key: cypress-${{ runner.os }}-${{ hashFiles('package-lock.json') }}
      # 按 package-lock.json 安装依赖，同时下载 Cypress 运行所需的浏览器驱动。
      - name: Install
        run: npm ci
      - name: Build
        run: npm run build
        env:
          DOCS_BASE: /
      # 依赖已由 npm ci 装好，这里不再重复安装。
      # 启动构建产物预览，等到 4173 可访问后，用 Chrome 跑全部 Cypress 用例。
      - name: Cypress on production preview
        uses: cypress-io/github-action@v7
        with:
          install: false
          browser: chrome
          start: npm run preview -- --port 4173 --strictPort --host 127.0.0.1
          wait-on: "http://127.0.0.1:4173"
          wait-on-timeout: 120
          config: baseUrl=http://127.0.0.1:4173
      # 用例失败时保存截图，方便在 Actions 产物里查看断在哪一步。
      - name: Upload screenshots
        uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: cypress-screenshots
          path: cypress/screenshots
          retention-days: 7

  # 测试通过后，把根路径构建发布到腾讯云 COS。
  deploy-cos:
    needs: e2e
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - name: Setup Node
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install
        run: npm ci
      - name: Build
        run: npm run build
        env:
          DOCS_BASE: /
      - name: Upload to COS
        env:
          TENCENT_SECRET_ID: ${{ secrets.TENCENT_SECRET_ID }}
          TENCENT_SECRET_KEY: ${{ secrets.TENCENT_SECRET_KEY }}
          COS_BUCKET: ${{ secrets.COS_BUCKET }}
          COS_REGION: ${{ secrets.COS_REGION }}
        run: |
          python3 -m pip install --user coscmd
          export PATH="$HOME/.local/bin:$PATH"
          coscmd config -a "$TENCENT_SECRET_ID" -s "$TENCENT_SECRET_KEY" -b "$COS_BUCKET" -r "$COS_REGION"
          coscmd upload -r -s -y --delete docs/.vitepress/dist/ /

  # ----部署后：对测试环境跑冒烟-----。
  smoke-prod:
    needs: deploy-cos
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      # 等到生产地址可访问后，只跑首页用例，baseUrl 指向线上站点。
      - name: Cypress smoke on production
        uses: cypress-io/github-action@v7
        with:
          browser: chrome
          wait-on: "https://holmes1124.top"
          wait-on-timeout: 120
          spec: cypress/e2e/home.cy.ts
          config: baseUrl=https://holmes1124.top
      # 线上冒烟失败时保存截图。此时站点已经发布，这一步只用于定位问题。
      - name: Upload smoke screenshots
        uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: cypress-prod-screenshots
          path: cypress/screenshots
          retention-days: 7
```

### 周期巡检线上，失败通知lark

`.github/workflows/smoke-schedule.yml`

```yml
# 每天早上 9 点跑一次冒烟测试，确认线上站点可以访问。
name: Smoke production

on:
  schedule:
    # GitHub 的 cron 使用 UTC。这里是每天北京时间 09:00。
    - cron: "0 1 * * *"
  # 支持在 Actions 页面手动跑一次，不必等到定时时间。
  workflow_dispatch:

permissions:
  contents: read

jobs:
  # 检查当前线上站点。和某一次发布是否刚完成无关。
  smoke-prod:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4
      # 等到生产地址可访问后，只跑首页用例。
      - name: Cypress smoke on production
        uses: cypress-io/github-action@v7
        with:
          browser: chrome
          wait-on: "https://holmes1124.top"
          wait-on-timeout: 120
          spec: cypress/e2e/home.cy.ts
          config: baseUrl=https://holmes1124.top
      # 失败时保存截图，方便在 Actions 产物里查看断在哪一步。
      - name: Upload smoke screenshots
        uses: actions/upload-artifact@v4
        if: failure()
        with:
          name: cypress-prod-screenshots
          path: cypress/screenshots
          retention-days: 7
      ## ----失败通知lark----
      - name: Notify Lark on failure
        if: failure()
        env:
          LARK_WEBHOOK: ${{ secrets.LARK_WEBHOOK }}
          RUN_URL: ${{ github.server_url }}/${{ github.repository }}/actions/runs/${{ github.run_id }}
          WORKFLOW: ${{ github.workflow }}
        run: |
          test -n "$LARK_WEBHOOK"
          jq -n \
            --arg text "线上 Cypress 冒烟失败
          站点: https://holmes1124.top
          工作流: ${WORKFLOW}
          详情: ${RUN_URL}" \
            '{msg_type:"text", content:{text:$text}}' |
          curl -sS --fail -X POST "$LARK_WEBHOOK" \
            -H "Content-Type: application/json" \
            --data-binary @-
```
