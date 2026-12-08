# 知识体系

个人研发知识库。页面用 Markdown 写，VitePress 生成站点，GitHub Actions 发布到 GitHub Pages。

## 本地预览

```bash
npm install
npm run dev
```

构建产物：

```bash
npm run build
npm run preview
```

## 加一篇笔记

1. 在 `docs/` 下对应分类目录新建 `.md` 文件，第一行写 `# 标题`。
2. 新分类建文件夹，并放 `index.md` 写分组名（例如 `# 前言`）。
3. 本地 `npm run dev` 确认导航；新建文件后若侧边栏没更新，重启一次开发服务。目录可以用中文，路径和分组名就是目录名。

## 发布到 GitHub Pages

普通推 `main` 不会自动发布。确认改动已经 `git push` 之后：
页面链接： https://holmes1124.github.io/DOCS/

```bash
npm run release
```

脚本会更新 `.release` 并推到 `main`。GitHub Actions 只在这个文件变化时发布，权限和日常 `git push` 相同。

仓库 **Settings → Pages → Source** 选 **GitHub Actions**。站点地址一般是 `https://<user>.github.io/<repo>/`。

`docs/.vitepress/config.ts` 会在 GitHub Actions 里根据仓库名设置 `base`，项目页路径才能加载静态资源。如果以后改成用户主页仓库（`<user>.github.io`），把 `base` 改成 `/`。
