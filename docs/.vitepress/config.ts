import { defineConfig } from "vitepress";
import { withMermaid } from "vitepress-plugin-mermaid";
import {
  flattenMermaidDiamondEsbuildPlugin,
  flattenMermaidDiamondPlugin,
} from "./flatten-mermaid-diamond";
import { nav, rewriteDocPath, sidebar } from "./sidebar";

const base = process.env.DOCS_BASE ?? "/";

export default withMermaid(
  defineConfig({
    head: [
      [
        "link",
        {
          rel: "icon",
          href: `${base.replace(/\/?$/, "/")}favicon.ico`,
        },
      ],
    ],
    title: "知识体系",
    description: "个人研发知识库",
    lang: "zh-CN",
    base,
    lastUpdated: true,
    cleanUrls: true,
    rewrites: (id) => rewriteDocPath(id),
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
      theme: "base",
      themeVariables: {
        primaryColor: "#f2f2f2",
        primaryTextColor: "#333333",
        primaryBorderColor: "#5a6ba6",
        lineColor: "#8a8a8a",
        secondaryColor: "#ffffff",
        tertiaryColor: "#ffffff",
        background: "#ffffff",
        mainBkg: "#f2f2f2",
        secondBkg: "#ffffff",
        nodeBorder: "#5a6ba6",
        clusterBkg: "#f7f7f7",
        clusterBorder: "#5a6ba6",
        titleColor: "#333333",
        edgeLabelBackground: "#ffffff",
        textColor: "#333333",
        fontSize: "13px",
      },
      // 记下原始宽度，页面里先缩进正文栏，点「放大」再用这个宽度。
      flowchart: { useMaxWidth: false },
      sequence: { useMaxWidth: false },
    },
    vite: {
      // Mermaid 的判断框默认是正方形，这里改成更扁的菱形。
      plugins: [flattenMermaidDiamondPlugin()],
      optimizeDeps: {
        esbuildOptions: {
          plugins: [flattenMermaidDiamondEsbuildPlugin()],
        },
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
