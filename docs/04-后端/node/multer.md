# multer

> Express 处理 **`multipart/form-data`** 的中间件：浏览器把文件和普通字段一起 POST 上来时，用它解析出 `req.file` / `req.files` 和 `req.body`。普通 JSON 接口继续用 `express.json()`，上传接口交给 multer。

```bash
npm i multer
npm i -D @types/multer          # TypeScript 时
mkdir -p uploads
```

```ts
import multer from "multer";
```

---

## 1. 最小上传

前端用 `FormData`，**不要**手动设 `Content-Type`（浏览器会带上 boundary）：

```ts
const fd = new FormData();
fd.append("file", fileInput.files[0]);
fd.append("title", "封面");
await fetch("/upload", { method: "POST", body: fd });
```

服务端字段名必须和 `FormData` / `<input name="file">` 一致：

```ts
import express from "express";
import multer from "multer";

const app = express();
const upload = multer({ dest: "uploads/" });

app.post("/upload", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "file required" });
  res.json({
    savedAs: req.file.filename,
    original: req.file.originalname,
    title: req.body.title, // 同一请求里的普通字段
  });
});

app.listen(3000);
```

`dest: 'uploads/'` 会把文件存进该目录，文件名是一段随机串、**没有后缀**。要带后缀、自己起名，用下面的 `diskStorage`。

用 curl 试：

```bash
curl -F 'file=@./a.png' -F 'title=封面' localhost:3000/upload
```

---

## 2. 请求里能拿到什么

| 中间件                                                                               | 文件在哪                                 | 适合                    |
| ------------------------------------------------------------------------------------ | ---------------------------------------- | ----------------------- |
| `upload.single('file')`                                                              | `req.file`                               | 头像、封面，一张图      |
| `upload.array('photos', 8)`                                                          | `req.files`（数组）                      | 同一字段多张图          |
| `upload.fields([{ name: 'avatar', maxCount: 1 }, { name: 'gallery', maxCount: 8 }])` | `req.files.avatar` / `req.files.gallery` | 多种文件字段            |
| `upload.none()`                                                                      | 只有 `req.body`                          | 纯文本的 multipart 表单 |

磁盘上常见字段：

| 字段                | 含义                          |
| ------------------- | ----------------------------- |
| `originalname`      | 用户电脑上的原名，**不可信**  |
| `mimetype`          | 客户端声明的类型，**可伪造**  |
| `size`              | 字节数                        |
| `filename` / `path` | 落盘后的名字和完整路径        |
| `buffer`            | 仅内存存储时有，整文件 Buffer |

---

## 3. 自定义落盘：随机文件名

不要用 `originalname` 当磁盘文件名（可能带路径、重名、特殊字符）。

```ts
import multer from "multer";
import path from "node:path";
import { randomUUID } from "node:crypto";

const storage = multer.diskStorage({
  destination: "uploads/", // 写成字符串时，目录不存在会自动建
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${randomUUID()}${ext}`);
  },
});

export const uploadImage = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ok = ["image/jpeg", "image/png", "image/webp"].includes(
      file.mimetype,
    );
    if (!ok) {
      cb(new Error("only jpeg/png/webp"));
      return;
    }
    cb(null, true);
  },
}).single("file");
```

挂到需要登录的路由上：

```ts
app.use("/uploads", express.static("uploads"));

app.post("/posts/:id/cover", requireAuth, uploadImage, async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "file required" });
  // 再校验当前用户是不是作者
  const coverUrl = `/uploads/${req.file.filename}`;
  res.json({ coverUrl });
});
```

`fileFilter` 里 `cb(null, false)` 会**静默丢掉**这个文件，路由里 `req.file` 为空；要给前端明确错误，像上面那样 `cb(new Error(...))`。

`destination` 如果写成函数，目录要你自己先建好。

---

## 4. 内存存储

文件很小、马上要转给别的服务（压缩、识图、再传到 OSS）时，可以不落盘：

```ts
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
});

app.post("/upload", upload.single("file"), (req, res) => {
  const buf = req.file?.buffer;
  // buf 是整文件 Buffer，用完即可
  res.json({ size: req.file?.size });
});
```

大文件或并发一多会把进程内存打满，封面、附件默认用磁盘更稳。

---

## 5. 错误处理

超限、字段名不对时，multer 会把 `MulterError` 交给 Express 错误中间件。业务里用 `err.code` 判断：

```ts
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ error: "file too large" });
      }
      return res.status(400).json({ error: err.code });
    }
    if (err instanceof Error) {
      return res.status(400).json({ error: err.message });
    }
    next(err);
  },
);
```

常见 `code`：

| code                    | 原因                                  |
| ----------------------- | ------------------------------------- |
| `LIMIT_FILE_SIZE`       | 超过 `limits.fileSize`                |
| `LIMIT_FILE_COUNT`      | 超过 `array` / `fields` 的个数        |
| `LIMIT_UNEXPECTED_FILE` | 字段名对不上，或 `.none()` 却传了文件 |
| `LIMIT_FIELD_VALUE`     | 某个文本字段太大（默认 1MB）          |

错误中间件要挂在**所有路由后面**。

---

## 6. 和 `express.json()` 的关系

`express.json()`、`express.urlencoded()` **解析不了**带文件的 multipart。上传路由只挂 multer；JSON 接口继续全局 `app.use(express.json())` 即可，两者可以共存。

multer **不要** `app.use(upload.single('file'))` 挂到全局：任意路由都能被塞文件。只挂在真正处理上传的那条路由上。

---

## 7. 易踩坑

1. **字段名不一致**：前端 `file`，后端 `upload.single('avatar')`，结果 `req.file` 为空或 `LIMIT_UNEXPECTED_FILE`。
2. **手动写 `Content-Type: multipart/form-data`**：少了 boundary，解析失败。让浏览器 / curl `-F` 自己带。
3. **用原文件名落盘**：路径穿越、互相覆盖。用 UUID + 白名单后缀。
4. **只信 `mimetype`**：客户端可改。公开上传至少限制大小和类型；更严再查文件头（magic number）。
5. **没设 `limits`**：默认几乎不限大小，容易被大文件打满磁盘。至少设 `fileSize`、`files`。
6. **Docker 里文件丢了**：容器重建会清空 `uploads/`，要挂 volume；多实例机器磁盘也不共享。生产常见做法是上传后转到 OSS / S3，或让前端拿预签名 URL 直传。
7. **静态目录裸奔**：`express.static('uploads')` 能直接打开用户上传的 HTML/SVG。图片目录可加 `Content-Disposition`，或上传后改存对象存储并走独立域名。

细节以 [multer 文档](https://github.com/expressjs/multer) 为准。
