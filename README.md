# 知识体系

个人研发知识库。页面用 Markdown 写，VitePress 生成站点，GitHub Actions 发布到 GitHub Pages。

## 本地预览

```bash
npm install
npm run docs:dev
```

浏览器打开终端给出的地址（默认 `http://localhost:5173`）。

构建产物：

```bash
npm run docs:build
npm run docs:preview
```

## 加一篇笔记

1. 在 `docs/` 下对应分类目录新建 `.md` 文件。
2. 在 `docs/.vitepress/config.ts` 的 `sidebar` 里加链接；顶栏需要入口时同步改 `nav`。
3. 本地 `npm run docs:dev` 确认导航和正文正常，再提交。

## 发布到 GitHub Pages

推 `main` 不会自动发布。确认改动已经 `git push` 之后：

```bash
npm run release
```

脚本会在当前 `main` 上打一个 `release-*` 标签并推上去，GitHub Actions 只在这种标签推送时发布。权限和日常 `git push` 相同，不用装 GitHub CLI，也不用再登录。

仓库 **Settings → Pages → Source** 选 **GitHub Actions**。站点地址一般是 `https://<user>.github.io/<repo>/`。

`docs/.vitepress/config.ts` 会在 GitHub Actions 里根据仓库名设置 `base`，项目页路径才能加载静态资源。如果以后改成用户主页仓库（`<user>.github.io`），把 `base` 改成 `/`。
