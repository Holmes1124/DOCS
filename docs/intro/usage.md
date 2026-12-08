# 使用说明

这是个人研发知识库。每篇笔记都是 Markdown。改完先把 `main` `git push` 上去，再执行 `npm run release`，才会发布到 GitHub Pages。

## 本地预览

```bash
npm install
npm run dev
```

浏览器打开终端里给出的地址（默认 `http://localhost:5173`）。

## 加一篇笔记

1. 在 `docs/` 下对应分类目录新建 `.md` 文件，第一行写 `# 标题`，侧边栏会用这个标题。
2. 新分类：在 `docs/` 下建文件夹（可以用中文，例如 `docs/前端/react/`），里面放一篇 `index.md`，第一行写分组名；没有 `index.md` 时分组名就是目录名。
3. 需要固定顺序时，文件名或目录名加数字前缀，例如 `01-usage.md`（显示时会去掉前缀）。
4. 本地 `npm run dev` 确认导航。新建文件后如果侧边栏没更新，重启一次开发服务。
5. 提交并推送到 `main`。

## 发布

仓库 Settings → Pages → Source 选 **GitHub Actions**。普通推 `main` 不会自动发布，需要：

```bash
npm run release
```
