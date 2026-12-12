# CICD

## Continuous Integration持续集成

把代码检查并构建好
代码合并到共享分支，系统自动检查这些代码是否能正常工作；检查、测试、构建 不负责发布

## Continuous Delivery 持续交付

把构建好的版本安全地发布出去

- 系统自动生成并准备好可发布版本，但部署生产环境之前通常需要人工确认
- 持续交付 准备版本、部署测试环境、等待审批 通常人工确认

## 流程

git push
↓
┌──────────── CI ────────────┐
│ npm ci │
│ npm run lint │
│ npm run typecheck │
│ npm test │
│ npm run build │
│ 保存 dist │
└────────────────────────────┘
↓
┌──────────── CD ────────────┐
│ 部署 dist 到测试环境 │
│ 执行登录流程自动化测试 │
│ 人工审批或自动继续 │
│ 部署 dist 到生产环境 │
│ 检查页面是否可以访问 │
│ 失败则恢复上一版本 │
└────────────────────────────┘

## CICD学习流程

1. Git 和代码协作流程
2. 一套 CI 平台：先学 GitHub Actions (GitLab CI、Jenkins)
3. 可复现的 Node.js 构建环境
4. 前端质量检查

- 必须掌握
  ESLint
  TypeScript 类型检查
  生产构建
- 单元测试
  Vitest
  Testing Library
  jest
  重点测试： 工具函数 | 数据转换 | 表单校验 | 组件交互 | 状态逻辑
- 端到端测试 E2E
  Playwright

5. 构建产物和缓存

- 缓存 Cache, 用于加速下一次工作流(npm 下载缓存 | Docker 构建缓存)
- 构建产物 Artifact, 是一次构建产生、准备交付的文件 (dist/测试报告/覆盖率报告/Playwright 截图/Docker 镜像)

6. 不同前端项目的部署方式

- spa hash
- spa history
- Next.js／React Router SSR 项目

7. 环境变量与密钥管理
8. 发布、验证和回滚

## github actions

- Workflow 一条完整自动化流程，对应一个 YAML 文件
- Event 什么时候触发，例如 push、PR、手动点击
- Job 一个独立任务，运行在独立 Runner 环境中
- Step Job 中按顺序执行的步骤
- Runner 真正执行命令的 GitHub 机器

```bash
mkdir -p .github/workflows
# 添加action文件 ci.yml

# 部署到github pages，仓库->设置->pages
# 添加action文件 cd.yml

```
