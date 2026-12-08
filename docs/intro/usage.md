# 使用说明

这是个人研发知识库。每篇笔记都是 Markdown。改完先把 `main` `git push` 上去，再执行 `npm run release`，才会发布到 GitHub Pages。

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

## 发布

仓库 Settings → Pages → Source 选 **GitHub Actions**。普通推 `main` 不会自动发布，需要：

```bash
npm run release
```
