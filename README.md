# 知识体系

个人研发知识库。页面用 Markdown 写，VitePress 生成站点。`npm run release` 会同时发到腾讯云 COS 和 GitHub Pages。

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

## 发布

普通推 `main` 不会自动发布。先 `git push`，再：

```bash
npm run release
```

- 腾讯云 COS：`https://docs-1301437096.cos-website.ap-guangzhou.myqcloud.com`（新桶默认域名可能无法网页预览）
- GitHub Pages：https://holmes1124.github.io/DOCS/
