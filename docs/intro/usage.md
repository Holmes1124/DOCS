# 使用说明

这是个人研发知识库。每篇笔记都是 Markdown，改完推到 `main`，GitHub Actions 会发布到 GitHub Pages。

## 本地预览

```bash
npm install
npm run docs:dev
```

浏览器打开终端里给出的地址（默认 `http://localhost:5173`）。

## 加一篇笔记

1. 在 `docs/` 下对应分类目录新建 `.md` 文件。
2. 在 `docs/.vitepress/config.ts` 的 `sidebar`（需要的话也包括 `nav`）里加一条链接。
3. 本地 `npm run docs:dev` 确认侧边栏和正文正常。
4. 提交并推送到 `main`。

笔记结构可以照 [一篇笔记怎么写](/templates/note) 来填。

## 发布

仓库 Settings → Pages → Source 选 **GitHub Actions**。之后每次推送 `main` 都会重新构建并发布。
