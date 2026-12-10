import { defineConfig } from "vitepress";
import { withMermaid } from "vitepress-plugin-mermaid";
import { nav, sidebar } from "./sidebar";

const base = process.env.DOCS_BASE ?? "/";

export default withMermaid(
  defineConfig({
    title: "知识体系",
    description: "个人研发知识库",
    lang: "zh-CN",
    base,
    lastUpdated: true,
    cleanUrls: true,
    themeConfig: {
      nav,
      sidebar,
      search: {
        provider: "local",
        options: {
          translations: {
            button: {
              buttonText: "搜索",
              buttonAriaLabel: "搜索",
            },
            modal: {
              noResultsText: "没有找到相关结果",
              resetButtonTitle: "清除查询",
              footer: {
                selectText: "选择",
                navigateText: "切换",
                closeText: "关闭",
              },
            },
          },
        },
      },
      outline: {
        label: "本页目录",
        level: [2, 3],
      },
      docFooter: {
        prev: "上一页",
        next: "下一页",
      },
      lastUpdated: {
        text: "最后更新",
      },
      sidebarMenuLabel: "菜单",
      returnToTopLabel: "回到顶部",
      darkModeSwitchLabel: "主题",
      lightModeSwitchTitle: "切换到浅色模式",
      darkModeSwitchTitle: "切换到深色模式",
    },
    mermaid: {
      fontFamily:
        '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    },
    vite: {
      optimizeDeps: {
        include: [
          "fastdom",
          "fastdom/extensions/fastdom-promised.js",
          "mermaid > fastdom",
          "mermaid > fastdom/extensions/fastdom-promised.js",
          "ts-dedent",
        ],
      },
    },
  }),
);
