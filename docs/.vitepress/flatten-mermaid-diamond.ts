import fs from "node:fs";
import type { Plugin } from "vite";

/**
 * Mermaid 11 draws `{判断}` as a square whose side is label width + height.
 * A one-line label then sits in a tall diamond. Markdown preview uses a wider,
 * flatter diamond (about 1.65:1). This rewrite keeps the label inside and
 * makes edge intersection use the new width and height, so layout follows.
 */
const REPLACEMENTS: Array<[string, string]> = [
  [
    `  const s = w + h;
  const adjustment = 0.5;
  const points = [
    { x: s / 2, y: 0 },
    { x: s, y: -s / 2 },
    { x: s / 2, y: -s },
    { x: 0, y: -s / 2 }
  ];`,
    `  const s = w + h;
  const aspect = 1.65;
  const dw = (w + aspect * h) / 1.05;
  const dh = dw / aspect;
  const adjustment = 0.5;
  const points = [
    { x: dw / 2, y: 0 },
    { x: dw, y: -dh / 2 },
    { x: dw / 2, y: -dh },
    { x: 0, y: -dh / 2 }
  ];`,
  ],
  [
    "    polygon = insertPolygonShape(shapeSvg, s, s, points);\n    polygon.attr(\"transform\", `translate(${-s / 2 + adjustment}, ${s / 2})`);",
    "    polygon = insertPolygonShape(shapeSvg, dw, dh, points);\n    polygon.attr(\"transform\", `translate(${-dw / 2 + adjustment}, ${dh / 2})`);",
  ],
  [
    `    const s2 = bounds.width;
    const points2 = [
      { x: s2 / 2, y: 0 },
      { x: s2, y: -s2 / 2 },
      { x: s2 / 2, y: -s2 },
      { x: 0, y: -s2 / 2 }
    ];`,
    `    const dw2 = bounds.width;
    const dh2 = bounds.height;
    const points2 = [
      { x: dw2 / 2, y: 0 },
      { x: dw2, y: -dh2 / 2 },
      { x: dw2 / 2, y: -dh2 },
      { x: 0, y: -dh2 / 2 }
    ];`,
  ],
];

export function flattenMermaidDiamondSource(code: string) {
  if (!code.includes("async function question")) return null;
  let next = code;
  for (const [from, to] of REPLACEMENTS) {
    if (!next.includes(from)) return null;
    next = next.replace(from, to);
  }
  return next;
}

export function flattenMermaidDiamondPlugin(): Plugin {
  return {
    name: "flatten-mermaid-diamond",
    transform(code, id) {
      if (!id.includes("mermaid")) return null;
      if (!code.includes("async function question")) return null;
      const next = flattenMermaidDiamondSource(code);
      if (!next) {
        this.warn("mermaid diamond shape did not match; left it unchanged");
        return null;
      }
      return { code: next, map: null };
    },
  };
}

export function flattenMermaidDiamondEsbuildPlugin() {
  return {
    name: "flatten-mermaid-diamond",
    setup(build: {
      onLoad: (
        options: { filter: RegExp },
        callback: (args: { path: string }) => Promise<{ contents: string; loader: string } | null>,
      ) => void;
    }) {
      build.onLoad({ filter: /mermaid[\\/].*chunk-.*\.mjs$/ }, async (args) => {
        const text = fs.readFileSync(args.path, "utf8");
        const next = flattenMermaidDiamondSource(text);
        if (!next) return null;
        return { contents: next, loader: "js" };
      });
    },
  };
}
