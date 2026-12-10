import type { Theme } from "vitepress";
import DefaultTheme from "vitepress/theme";
import { inBrowser } from "vitepress";
import "./custom.css";
import { setupMermaidViewer } from "./mermaid-preview";

export default {
  extends: DefaultTheme,
  enhanceApp() {
    if (!inBrowser) return;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", setupMermaidViewer, {
        once: true,
      });
      return;
    }
    setupMermaidViewer();
  },
} satisfies Theme;
