# Monorepo 教程

> Monorepo（单一代码仓库）是一种把多个项目、包或服务集中存放在同一个 Git 仓库中的工程管理模式。本教程从概念、优缺点、适用场景，到工具选型、目录结构、实战配置与常见问题，带你系统掌握 Monorepo。


## 1. 什么是 Monorepo

**Monorepo（Monolithic Repository，单一代码仓库）** 指将多个应用、库、工具等代码统一存放在**同一个版本控制仓库**中，而不是为每个项目单独建仓库（后者称为 Polyrepo / Multirepo）。

一个典型的 Monorepo 可能同时包含：

- 前端应用（Web、移动端 H5）
- 后端服务（Node.js 微服务、BFF）
- 内部共享组件库、工具函数库
- 设计系统、类型定义、配置包
- 文档、脚本、基础设施即代码（IaC）

核心理念：**代码复用最大化、依赖关系透明化、跨项目改动原子化**。

---

## 2. Monorepo vs Polyrepo

| 维度       | Monorepo                       | Polyrepo               |
| ---------- | ------------------------------ | ---------------------- |
| 仓库数量   | 单一仓库                       | 每个项目一个仓库       |
| 代码复用   | 直接引用本地包，零发布成本     | 需发布版本、跨仓库安装 |
| 原子提交   | 一次提交可改多个项目           | 需多仓库协同、版本对齐 |
| 依赖一致性 | 统一锁定版本，易保持同步       | 各仓库版本易漂移       |
| 权限隔离   | 粒度较粗，需额外手段           | 天然按仓库隔离         |
| CI 复杂度  | 需精确判断"改了什么、构建什么" | 各仓库独立，简单直观   |
| 仓库体积   | 随项目增多而膨胀               | 单仓保持轻量           |
| 团队协作   | 统一规范、共享工具链           | 各团队自治度高         |

**一句话总结**：Monorepo 牺牲了仓库层面的隔离性，换取了跨项目协作和复用的便利。

---

## 3. 优缺点分析

### 优点

- **代码复用方便**：共享包在同仓库，直接相对引用或 workspace 链接，修改即时生效。
- **原子化变更**：一次 PR 可同时修改库与调用方，避免"先发库再升级依赖"的时序问题。
- **统一工具链与规范**：ESLint、Prettier、TypeScript、CI 配置集中管理，降低一致性成本。
- **依赖统一锁定**：通过 workspace + lockfile，统一三方库版本，减少冲突与安全漏洞。
- **重构友好**：跨包重命名、接口调整可在一次提交内完成并验证。
- **知识共享**：新人可在单仓库看到全貌，便于理解系统边界。

### 缺点

- **仓库膨胀**：提交历史、文件数量增长，clone / 索引变慢（可借助工具缓解）。
- **CI 变复杂**：必须做"变更检测 + 增量构建"，否则每次全量构建浪费资源。
- **权限与隔离弱**：所有代码同仓，敏感模块难以物理隔离。
- **工具学习成本**：workspace、任务编排、缓存等概念需要团队学习。
- **噪声**：CI 通知、Git 历史可能因他人改动而显得嘈杂。

---

## 4. 适用场景判断

**推荐使用 Monorepo：**

- 多个项目共享大量代码（组件库、类型、工具函数）。
- 团队规模中等及以上，需要统一工程规范。
- 全栈项目（前后端、BFF）频繁联动。
- 希望一次改动跨多包并能被同一套测试覆盖。

**谨慎使用 / 不推荐：**

- 项目之间几乎零共享、技术栈差异极大。
- 不同项目属于不同组织 / 客户，权限必须严格隔离。
- 开源单库，社区贡献者众多，单仓库会造成 PR 噪声。
- 强合规要求需要物理隔离代码的场景。

---

## 5. 核心工具生态

| 类别                | 工具                 | 说明                                                     |
| ------------------- | -------------------- | -------------------------------------------------------- |
| 包管理（workspace） | **pnpm**             | 基于硬链接 + 符号链接，磁盘占用小、安装快，Monorepo 首选 |
|                     | Yarn（Berry）        | 内置 workspaces + Plug'n'Play                            |
|                     | npm workspaces       | 官方支持，功能相对基础                                   |
| 任务编排与缓存      | **Turborepo**        | 零配置增量构建 + 本地/远程缓存，Vercel 出品              |
|                     | Nx                   | 功能强大，含依赖图、影响分析、插件生态                   |
|                     | Lerna                | 老牌，偏重版本管理与发布；现已整合进 Nx                  |
| 发布管理            | Changesets           | 基于"变更集"的语义化版本与 changelog 自动化              |
| 构建系统（超大仓）  | Bazel / Buck / Pants | 适合超大型、多语言 Monorepo                              |

> 主流轻量组合：**pnpm workspaces + Turborepo + Changesets**。

---

## 6. 典型目录结构

```text
my-monorepo/
├── apps/                      # 可部署的应用
│   ├── web/                   # 前端应用
│   │   ├── package.json
│   │   └── src/
│   └── api/                   # 后端服务
│       ├── package.json
│       └── src/
├── packages/                  # 可复用的内部包
│   ├── ui/                    # 共享组件库
│   ├── utils/                 # 工具函数
│   ├── config/                # 共享配置（eslint/tsconfig 等）
│   └── types/                 # 共享类型定义
├── tooling/                   # 构建、脚本、脚手架
│   └── build/
├── docs/                      # 文档
├── .github/workflows/         # CI 配置
├── package.json               # 根 package（private，仅放脚本与 devDeps）
├── pnpm-workspace.yaml        # workspace 声明
├── turbo.json                 # Turborepo 任务配置
├── tsconfig.base.json         # 共享 TS 配置
└── .gitignore
```

**约定要点：**

- `apps/` 放最终产物应用；`packages/` 放被复用的库；二者按职责分离。
- 根 `package.json` 通常 `"private": true`，仅承载根脚本与开发依赖。
- 共享配置（eslint、tsconfig、prettier）抽成独立包，各包 extends 之。

---

## 7. 实战：用 pnpm + Turborepo 搭建

### 7.1 初始化根仓库

```bash
mkdir my-monorepo && cd my-monorepo
git init
```

`package.json`（根）：

```json
{
  "name": "my-monorepo",
  "private": true,
  "packageManager": "pnpm@9.0.0",
  "scripts": {
    "build": "turbo run build",
    "dev": "turbo run dev",
    "lint": "turbo run lint",
    "test": "turbo run test"
  },
  "devDependencies": {
    "turbo": "^2.0.0"
  }
}
```

`pnpm-workspace.yaml`：

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

### 7.2 创建共享包

`packages/utils/package.json`：

```json
{
  "name": "@my-org/utils",
  "version": "0.0.0",
  "main": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": "./dist/index.js"
  },
  "scripts": {
    "build": "tsc"
  }
}
```

`packages/utils/src/index.ts`：

```ts
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^\w-]+/g, "");
}
```

### 7.3 应用引用共享包

`apps/web/package.json`：

```json
{
  "name": "@my-org/web",
  "version": "0.0.0",
  "private": true,
  "scripts": {
    "build": "echo \"build web\"",
    "dev": "echo \"dev web\""
  },
  "dependencies": {
    "@my-org/utils": "workspace:*"
  }
}
```

> `workspace:*` 是 pnpm 的 workspace 协议，表示"链接本地同仓库的包"，发布时会被替换为真实版本号。

### 7.4 安装与运行

```bash
pnpm install
pnpm build      # Turborepo 按依赖拓扑顺序构建
```

---

## 8. 缓存与增量构建

Monorepo 的性能核心是**只构建受影响的部分**。Turborepo 通过任务图 + 哈希缓存实现。

`turbo.json`：

```json
{
  "$schema": "https://turbo.build/schema.json",
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**", ".next/**"]
    },
    "lint": {},
    "test": {
      "dependsOn": ["build"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    }
  }
}
```

**关键概念：**

- `dependsOn: ["^build"]`：构建本包前，先构建其**依赖包**（拓扑排序）。
- `outputs`：声明产物路径，用于生成缓存键与命中后还原产物。
- `cache: false`：dev 这类持续任务不缓存。
- `persistent: true`：标记常驻进程（dev server）。

**远程缓存（团队共享）**：接入 Vercel Remote Cache 或自建缓存服务后，CI 命中本地或远程缓存可跳过重复构建，大幅缩短流水线时间。

```bash
turbo login
turbo link
```

---

## 9. 版本管理与发布

使用 **Changesets** 实现语义化版本与 CHANGELOG 自动化。

```bash
pnpm add -Dw @changesets/cli
pnpm changeset init
```

**典型流程：**

1. 开发者完成改动后执行 `pnpm changeset`，选择受影响的包并描述变更、选择 patch/minor/major。
2. 提交生成的 `.changeset/*.md` 文件，随 PR 一起评审。
3. 发版时执行：

```bash
pnpm changeset version   # 汇总变更集，升版本号、写 CHANGELOG
pnpm changeset publish   # 按新版本号发布未发布的包
```

> 发布时 pnpm 会自动把 `workspace:*` 协议替换为实际版本，确保外部消费者安装正常。

---

## 10. CI/CD 集成

Monorepo 的 CI 必须做到：**只跑被改动影响的任务**。

GitHub Actions 示例（仅构建/测试受影响包）：

```yaml
name: CI
on:
  push:
    branches: [main]
  pull_request:

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0 # Turborepo 需要完整历史做变更检测
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          cache: "pnpm"
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint
      - run: pnpm build
        env:
          TURBO_TOKEN: ${{ secrets.TURBO_TOKEN }}
          TURBO_TEAM: ${{ secrets.TURBO_TEAM }}
```

**要点：**

- `fetch-depth: 0`：保证变更检测可用。
- 注入 `TURBO_TOKEN / TURBO_TEAM`：让 CI 复用远程缓存。
- Turborepo 自动判断哪些包被改动，只构建受影响的任务。
- 可用 `turbo run build --filter=...` 精细控制范围（如只构建某应用及其依赖）。

---

## 11. 常见问题与最佳实践

**Q1：仓库越来越大，clone 慢怎么办？**

- 使用浅克隆（CI 中按需控制深度）。
- 大文件用 Git LFS。
- 超大仓库考虑 Bazel 等按需构建系统。

**Q2：如何避免依赖版本冲突？**

- 统一在根或专门的配置包中声明 devDependencies。
- pnpm 的严格依赖树（非幽灵依赖）有助于暴露问题。
- 定期审计 lockfile。

**Q3：一个包改了，如何知道影响范围？**

- Turborepo / Nx 提供依赖图与影响分析（`turbo run test --filter=...`、`nx affected`）。
- 在 PR 中只跑受影响测试，提速且精准。

**最佳实践清单：**

- 用 workspace 协议（`workspace:*`）引用内部包，而非发布后再安装。
- 共享配置抽成独立包，全仓 extends，保证规范一致。
- 每个包职责单一，避免循环依赖。
- 引入缓存（本地 + 远程）让 CI 真正增量。
- 用 Changesets 管理版本，杜绝手动改 version 字段。
- 为 CI 配置 `fetch-depth: 0` 与远程缓存凭证。
- 用包命名空间（如 `@org/`）区分内部包，避免与公网包冲突。
- 文档化目录约定与新增包的流程，降低团队上手成本。

---

## 12. 参考资源

- pnpm Workspaces 文档：https://pnpm.io/workspaces
- Turborepo 文档：https://turbo.build/repo/docs
- Nx 文档：https://nx.dev
- Changesets 文档：https://changesets-docs.vercel.app
- Monorepo.tools（工具对比）：https://monorepo.tools
