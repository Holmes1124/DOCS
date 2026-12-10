import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { DefaultTheme } from "vitepress";

/** docs/ 根目录，扫描侧边栏时从这里开始。 */
const docsRoot = fileURLToPath(new URL("..", import.meta.url));
const skipDirs = new Set([".vitepress", "public", "node_modules"]);
const orderPrefix = /^(\d+)[-_]/;

/** 去掉排序用的数字前缀，如 `01-usage` → `usage`。 */
function stripOrderPrefix(name: string) {
  return name.replace(orderPrefix, "");
}

/**
 * 去掉路径每一段的排序前缀。
 * `01-前端/01-web基础/HTML.md` → `前端/web基础/HTML.md`
 */
export function rewriteDocPath(rel: string) {
  return rel.split("/").map(stripOrderPrefix).join("/");
}

/** 带 `01-` 前缀的排在前面；没有序号的排到后面。 */
function compareByOrderPrefix(a: string, b: string) {
  const an = a.normalize("NFC");
  const bn = b.normalize("NFC");
  const ao = an.match(orderPrefix);
  const bo = bn.match(orderPrefix);
  if (ao && !bo) {
    return -1;
  }
  if (!ao && bo) {
    return 1;
  }
  if (ao && bo) {
    const diff = Number(ao[1]) - Number(bo[1]);
    if (diff !== 0) {
      return diff;
    }
  }
  return stripOrderPrefix(an).localeCompare(stripOrderPrefix(bn), "zh-CN", {
    numeric: true,
  });
}

/**
 * 读取 Markdown 第一个一级标题作为导航文案。
 * @param filePath Markdown 绝对路径
 * @param fallback 没有 `# 标题` 时使用的兜底文案
 */
function readTitle(filePath: string, fallback: string) {
  const heading = readFileSync(filePath, "utf8").match(/^#\s+(.+)$/m);
  return heading?.[1].trim() || fallback;
}

/**
 * 把 docs 下的 Markdown 路径转成站点链接，并去掉排序前缀。
 * `01-前端/打包/webpack.md` → `/前端/打包/webpack`。
 * 中文会做 NFC 归一化并 encodeURI，避免 macOS 与浏览器编码不一致导致 404。
 */
function toLink(filePath: string) {
  let rel = rewriteDocPath(
    relative(docsRoot, filePath).replaceAll("\\", "/").normalize("NFC"),
  );
  rel = rel.replace(/\.md$/, "");
  if (rel === "index") {
    return "/";
  }
  if (rel.endsWith("/index")) {
    rel = rel.slice(0, -"/index".length);
  }
  return encodeURI(`/${rel}`);
}

/** 取侧边栏项自身或其子孙里的第一条链接，供顶栏 nav 使用。 */
function firstLink(item: DefaultTheme.SidebarItem): string | undefined {
  if (item.link) {
    return item.link;
  }
  for (const child of item.items ?? []) {
    const link = firstLink(child);
    if (link) {
      return link;
    }
  }
}

/**
 * 递归扫描目录：文件夹变成分组，`.md` 变成导航项。
 * 分组名来自该目录 `index.md` 的一级标题；`index.md` 本身不作为子项列出。
 */
function scan(dir: string): DefaultTheme.SidebarItem[] {
  const entries = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith("."))
    .sort((a, b) => compareByOrderPrefix(a.name, b.name));

  const items: DefaultTheme.SidebarItem[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);

    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) {
        continue;
      }

      const indexPath = join(fullPath, "index.md");
      const hasIndex = existsSync(indexPath);
      const children = scan(fullPath);
      if (!hasIndex && children.length === 0) {
        continue;
      }

      const folderName = stripOrderPrefix(entry.name.normalize("NFC"));
      const text = hasIndex ? readTitle(indexPath, folderName) : folderName;
      // 文件夹里只有 index.md 时，当成普通菜单项，不再套一层空分组。
      if (hasIndex && children.length === 0) {
        items.push({
          text,
          link: toLink(indexPath),
        });
        continue;
      }
      // 有子项的分组默认收起；当前页所在分组由主题自动展开。
      const group: DefaultTheme.SidebarItem = {
        text,
        items: children,
        // collapsed: children.length > 0,
      };
      if (hasIndex) {
        group.link = toLink(indexPath);
      }
      items.push(group);
      continue;
    }

    if (
      !entry.isFile() ||
      !entry.name.endsWith(".md") ||
      entry.name === "index.md"
    ) {
      continue;
    }

    items.push({
      text: readTitle(
        fullPath,
        stripOrderPrefix(basename(entry.name, ".md").normalize("NFC")),
      ),
      link: toLink(fullPath),
    });
  }

  return items;
}

/** 按 docs/ 目录生成的侧边栏。 */
export const sidebar: DefaultTheme.Sidebar = scan(docsRoot);

/** 按一级分组生成的顶栏，链到该组第一篇。 */
export const nav: DefaultTheme.NavItem[] = (
  Array.isArray(sidebar) ? sidebar : []
).flatMap((item) => {
  const link = firstLink(item);
  return item.text && link ? [{ text: item.text, link }] : [];
});
