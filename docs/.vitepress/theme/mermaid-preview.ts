declare global {
  interface Window {
    __kbMermaidViewer?: boolean;
  }
}

const EXPAND_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
  <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>
</svg>`;

const FIT_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
  <circle cx="11" cy="11" r="6"/><path d="M20 20l-3.5-3.5"/>
</svg>`;

const ZOOM_IN_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
  <path d="M12 6v12M6 12h12"/>
</svg>`;

const ZOOM_OUT_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
  <path d="M6 12h12"/>
</svg>`;

const CLOSE_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
  <path d="M6 6l12 12M18 6L6 18"/>
</svg>`;

const ZOOM_FACTOR = 1.25;
const ZOOM_MIN = 0.2;
const ZOOM_MAX = 4;

export function setupMermaidViewer() {
  if (window.__kbMermaidViewer) return;
  window.__kbMermaidViewer = true;

  const scan = () => {
    document.querySelectorAll<HTMLElement>(".vp-doc .mermaid").forEach(prepare);
  };

  new MutationObserver(scan).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  scan();
}

function diagramSize(svg: SVGSVGElement) {
  const box = svg.viewBox.baseVal;
  if (box.width > 0 && box.height > 0) {
    return { width: box.width, height: box.height };
  }
  const rect = svg.getBoundingClientRect();
  return { width: rect.width, height: rect.height };
}

const NODE_RADIUS = 6;

function roundNodes(svg: SVGSVGElement) {
  svg.querySelectorAll("rect").forEach((rect) => {
    if (rect.closest(".edgeLabel, .labelBkg")) return;
    const width = Number(rect.getAttribute("width"));
    const height = Number(rect.getAttribute("height"));
    if (!width || !height || width < 8 || height < 8) return;
    const radius = Math.min(NODE_RADIUS, width / 2, height / 2);
    rect.setAttribute("rx", String(radius));
    rect.setAttribute("ry", String(radius));
  });

  svg.querySelectorAll(".node polygon").forEach((polygon) => {
    const points = parsePoints(polygon.getAttribute("points") ?? "");
    if (points.length < 3) return;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    for (const attr of polygon.attributes) {
      if (attr.name !== "points") path.setAttribute(attr.name, attr.value);
    }
    path.setAttribute("d", roundedPolygonPath(points, NODE_RADIUS));
    polygon.replaceWith(path);
  });
}

function parsePoints(raw: string) {
  const nums = raw
    .trim()
    .split(/[\s,]+/)
    .map(Number)
    .filter((value) => !Number.isNaN(value));
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    points.push({ x: nums[i], y: nums[i + 1] });
  }
  if (points.length > 1) {
    const first = points[0];
    const last = points[points.length - 1];
    if (first.x === last.x && first.y === last.y) points.pop();
  }
  return points;
}

function roundedPolygonPath(points: { x: number; y: number }[], radius: number) {
  const count = points.length;
  let path = "";
  for (let i = 0; i < count; i += 1) {
    const prev = points[(i - 1 + count) % count];
    const current = points[i];
    const next = points[(i + 1) % count];
    const toPrev = { x: current.x - prev.x, y: current.y - prev.y };
    const toNext = { x: next.x - current.x, y: next.y - current.y };
    const prevLen = Math.hypot(toPrev.x, toPrev.y) || 1;
    const nextLen = Math.hypot(toNext.x, toNext.y) || 1;
    const used = Math.min(radius, prevLen / 2, nextLen / 2);
    const start = {
      x: current.x - (toPrev.x / prevLen) * used,
      y: current.y - (toPrev.y / prevLen) * used,
    };
    const end = {
      x: current.x + (toNext.x / nextLen) * used,
      y: current.y + (toNext.y / nextLen) * used,
    };
    path += i === 0 ? `M ${start.x} ${start.y}` : ` L ${start.x} ${start.y}`;
    path += ` Q ${current.x} ${current.y} ${end.x} ${end.y}`;
  }
  return `${path} Z`;
}

function prepare(host: HTMLElement) {
  const svg = host.querySelector(":scope > svg");
  if (!(svg instanceof SVGSVGElement)) return;
  const size = diagramSize(svg);
  host.style.setProperty("--diagram-width", `${Math.round(size.width)}px`);
  host.style.setProperty("--diagram-height", `${Math.round(size.height)}px`);
  roundNodes(svg);
  if (host.querySelector(":scope > .mermaid-zoom")) return;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "mermaid-zoom";
  button.setAttribute("aria-label", "放大");
  button.innerHTML = EXPAND_ICON;
  button.addEventListener("click", () => openLightbox(svg, button));
  host.appendChild(button);
}

function cloneDiagram(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const suffix = `-zoom-${Math.random().toString(36).slice(2, 7)}`;
  clone.querySelectorAll<Element>("[id]").forEach((el) => {
    el.id = `${el.id}${suffix}`;
  });
  clone.innerHTML = clone.innerHTML
    .replace(/url\(#([^)]+)\)/g, (_, id: string) => `url(#${id}${suffix})`)
    .replace(/href="#([^"]+)"/g, (_, id: string) => `href="#${id}${suffix}"`);
  clone.removeAttribute("width");
  clone.removeAttribute("height");
  return clone;
}

function toolbarButton(label: string, icon: string) {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.innerHTML = icon;
  return button;
}

function openLightbox(svg: SVGSVGElement, trigger: HTMLButtonElement) {
  const natural = diagramSize(svg);
  const overlay = document.createElement("div");
  overlay.className = "mermaid-lightbox";

  const panel = document.createElement("div");
  panel.className = "mermaid-lightbox-panel";
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-label", "放大图表");

  const toolbar = document.createElement("div");
  toolbar.className = "mermaid-lightbox-toolbar";
  const fit = toolbarButton("适应窗口", FIT_ICON);
  const zoomIn = toolbarButton("放大", ZOOM_IN_ICON);
  const zoomOut = toolbarButton("缩小", ZOOM_OUT_ICON);
  const close = toolbarButton("关闭", CLOSE_ICON);
  toolbar.append(fit, zoomIn, zoomOut, close);

  const stage = document.createElement("div");
  stage.className = "mermaid-lightbox-stage";
  const canvas = document.createElement("div");
  canvas.className = "mermaid-lightbox-canvas";
  const diagram = cloneDiagram(svg);
  canvas.appendChild(diagram);
  stage.appendChild(canvas);

  panel.append(toolbar, stage);
  overlay.appendChild(panel);

  let fitScale = 1;
  let scale = 1;

  const fitToStage = () => {
    const availW = Math.max(stage.clientWidth - 64, 1);
    const availH = Math.max(stage.clientHeight - 32, 1);
    fitScale = Math.min(availW / natural.width, availH / natural.height);
    if (!Number.isFinite(fitScale) || fitScale <= 0) fitScale = 1;
  };

  const applyScale = () => {
    const width = Math.round(natural.width * scale);
    const height = Math.round(natural.height * scale);
    diagram.setAttribute("width", String(width));
    diagram.setAttribute("height", String(height));
    diagram.style.width = `${width}px`;
    diagram.style.height = `${height}px`;
    const overflow = width > stage.clientWidth || height > stage.clientHeight;
    stage.classList.toggle("is-overflow", overflow);
    zoomOut.disabled = scale <= ZOOM_MIN + 0.001;
    zoomIn.disabled = scale >= ZOOM_MAX - 0.001;
  };

  const setScale = (next: number) => {
    scale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
    applyScale();
  };

  const previousOverflow = document.body.style.overflow;
  const closeLightbox = () => {
    document.removeEventListener("keydown", onKey);
    document.body.style.overflow = previousOverflow;
    overlay.remove();
    trigger.focus();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") closeLightbox();
    if (event.key === "+" || event.key === "=") setScale(scale * ZOOM_FACTOR);
    if (event.key === "-" || event.key === "_") setScale(scale / ZOOM_FACTOR);
    if (event.key === "0") setScale(fitScale);
  };

  fit.addEventListener("click", () => setScale(fitScale));
  zoomIn.addEventListener("click", () => setScale(scale * ZOOM_FACTOR));
  zoomOut.addEventListener("click", () => setScale(scale / ZOOM_FACTOR));
  close.addEventListener("click", closeLightbox);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) closeLightbox();
  });
  stage.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      setScale(scale * (event.deltaY < 0 ? ZOOM_FACTOR : 1 / ZOOM_FACTOR));
    },
    { passive: false },
  );

  document.addEventListener("keydown", onKey);
  document.body.style.overflow = "hidden";
  document.body.appendChild(overlay);
  fitToStage();
  setScale(1);
  close.focus();
}
