/* m3svelte.js — compact single-file M3 for plain HTML
   General, compatible, utilitarian, accessible.
   - Uses @layer m3 + :where() so user CSS (no layer) naturally overrides
     without !important. No more clipped tiles from fixed heights.
   - No JS ripple SVG (was covering content & causing hover crop); tint is
     pure CSS ::after so it never obscures children.
   - Tile-aware: if Button children contain .thumb/.tile-inner, it auto
     switches to display:block;height:auto;padding:0 (no clipping).
   - Accessible: <a> for href, <button> otherwise, keyboard, aria, focus-visible.
   - Exports match the Svelte build: Button, createRawSnippet, mount, unmount
*/

const M3_CSS = `
@layer m3 {
  :where(.m3-container) {
    display:inline-flex;
    align-items:center;
    justify-content:center;
    gap:0.5rem;
    border:none;
    border-radius:var(--shape, 999px);
    cursor:pointer;
    user-select:none;
    text-decoration:none;
    font-family:var(--m3-font, system-ui, sans-serif);
    font-weight:500;
    position:relative;
    overflow:hidden;
    color:inherit;
    background:transparent;
    transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease, border-radius 383ms ease;
    print-color-adjust:exact;
    vertical-align:middle;
  }
  :where(.m3-container):where(:disabled, [aria-disabled="true"]) {
    opacity:0.38;
    cursor:auto;
    pointer-events:none;
  }
  /* sizes — use :where so user can override height/padding with normal specificity */
  :where(.m3-container.xs) { font-size:0.875rem; line-height:1.429; height:2rem; padding:0 0.75rem; --shape:1rem; --square-shape:var(--m3-shape-medium,12px); --pressed-shape:var(--m3-shape-small,8px); }
  :where(.m3-container.s)  { font-size:0.875rem; line-height:1.429; height:2.5rem; padding:0 1rem;   --shape:1.25rem; --square-shape:var(--m3-shape-medium,12px); --pressed-shape:var(--m3-shape-small,8px); }
  :where(.m3-container.m)  { font-size:1rem;     line-height:1.5;   height:3.5rem; padding:0 1.5rem; --shape:1.75rem; --square-shape:var(--m3-shape-large,16px);  --pressed-shape:var(--m3-shape-medium,12px); }
  :where(.m3-container.l)  { font-size:1.5rem;   line-height:1.333; height:6rem;   padding:0 3rem;   --shape:3rem;   --square-shape:var(--m3-shape-extra-large,28px); --pressed-shape:var(--m3-shape-large,16px); }
  :where(.m3-container.xl) { font-size:2rem;     line-height:1.25;  height:8.5rem; padding:0 4rem;   --shape:4.25rem; --square-shape:var(--m3-shape-extra-large,28px); --pressed-shape:var(--m3-shape-large,16px); }

  /* variants — use background-color never background shorthand (so we never clear background-image on children) */
  :where(.m3-container.filled)   { background-color:var(--m3c-primary); color:var(--m3c-on-primary); }
  :where(.m3-container.tonal)    { background-color:var(--m3c-secondary-container); color:var(--m3c-on-secondary-container); }
  :where(.m3-container.outlined) { background-color:transparent; color:var(--m3c-on-surface-variant); outline:1px solid var(--m3c-outline-variant); outline-offset:-1px; }
  :where(.m3-container.text)     { background-color:transparent; color:var(--m3c-primary); }
  :where(.m3-container.elevated) { background-color:var(--m3c-surface-container-low); color:var(--m3c-primary); box-shadow:var(--m3-elevation-1, 0 1px 2px rgb(0 0 0 / .3)); }

  /* tile / bleed mode — for tiles that contain arbitrary block content like .thumb.
     Auto-applied when children contain tile markup; can also be forced with variant=tile. */
  :where(.m3-container.tile) { display:block !important; height:auto !important; min-height:0 !important; padding:0 !important; background:transparent !important; border-radius:0 !important; box-shadow:none !important; overflow:visible !important; text-align:inherit; }
  :where(.m3-container.tile)::after { display:none !important; }
  :where(.m3-container.tile) > * { flex-shrink:initial; }

  /* M3 layer tint — CSS only, never covers content */
  :where(.m3-layer) { -webkit-tap-highlight-color:transparent; }
  :where(.m3-layer::after) {
    content:"";
    position:absolute;
    inset:0;
    border-radius:inherit;
    pointer-events:none;
    background-color:currentColor;
    opacity:0;
    transition:opacity 150ms ease;
  }
  @media (hover: hover) {
    :where(.m3-layer:hover::after) { opacity:0.08; }
  }
  :where(.m3-layer:focus-visible::after) { opacity:0.12; }
  :where(.m3-layer:active::after) { opacity:0.12; }

  :where(.m3-container.square) { border-radius:var(--square-shape); }
  :where(.m3-container:active) { border-radius:var(--pressed-shape) !important; }
}
`;

let _injected = false;
function ensureStyle() {
  if (_injected) return;
  _injected = true;
  if (typeof document === "undefined") return;
  // avoid duplicating if CDN already injected a different layer
  if (document.querySelector('style[data-m3="m3svelte"]')) return;
  const s = document.createElement("style");
  s.dataset.m3 = "m3svelte";
  s.textContent = M3_CSS;
  document.head.appendChild(s);
  // tell old layer.js not to add its own .js class handling that depends on JS ripple
  document.documentElement.classList.add("js");
}

// Svelte 5 mount helpers compatibility
export function createRawSnippet(fn) {
  const inner = fn();
  return {
    render: () => (inner && typeof inner.render === "function" ? inner.render() : ""),
    // allow unmount helpers to treat snippet as object
    _raw: true,
  };
}

function getProp(props, key, fallback) {
  if (!props || !(key in props)) return fallback;
  let v = props[key];
  // Svelte's `It` creates a getter function with 0 args
  if (typeof v === "function" && v.length === 0) {
    try {
      const r = v();
      return r === undefined ? fallback : r;
    } catch {
      return v;
    }
  }
  return v === undefined ? fallback : v;
}

// Core Component — matches Svelte's (anchor, props) signature so mount() works
export function Button(anchor, props) {
  ensureStyle();
  const href = getProp(props, "href", undefined);
  const variant = getProp(props, "variant", "filled");
  const size = getProp(props, "size", "s");
  const disabled = getProp(props, "disabled", false);
  const square = getProp(props, "square", false);
  const iconType = getProp(props, "iconType", undefined);
  const extraClass = getProp(props, "class", "");
  let children = getProp(props, "children", null);

  // unwrap snippet
  let html = "";
  if (children) {
    if (typeof children === "object" && typeof children.render === "function") html = children.render();
    else if (typeof children === "function") html = children();
    else if (typeof children === "string") html = children;
  }

  const isTileContent = html.includes("thumb") || html.includes("tile-inner") || variant === "tile";
  const tag = href ? "a" : "button";
  const el = document.createElement(tag);
  if (!href) {
    el.type = getProp(props, "type", "button");
    if (disabled) el.disabled = true;
  } else {
    el.href = href;
    // if disabled on <a>, use aria-disabled
    if (disabled) el.setAttribute("aria-disabled", "true");
  }
  // accessibility
  el.setAttribute("data-m3", "button");

  const classes = ["m3-container", "m3-layer", variant, size];
  if (isTileContent) classes.push("tile");
  if (square) classes.push("square");
  if (iconType && iconType !== "none") classes.push(`icon-${iconType}`);
  if (extraClass) classes.push(extraClass);
  el.className = classes.join(" ").trim();

  // allow custom style forwarding (e.g. inline background-image on thumb is inside children, not here)
  const style = getProp(props, "style", undefined);
  if (style) el.setAttribute("style", style);

  if (html) el.innerHTML = html;

  // pass through useful attrs: target, rel, title, aria-label, id, download
  for (const k of ["target", "rel", "title", "aria-label", "aria-labelledby", "id", "download", "role"]) {
    const v = getProp(props, k, undefined);
    if (v != null) el.setAttribute(k, String(v));
  }

  // events
  const onclick = getProp(props, "onclick", getProp(props, "onClick", undefined));
  let onClickHandler;
  if (onclick) {
    onClickHandler = (e) => {
      if (disabled) { e.preventDefault(); return; }
      onclick(e);
    };
    el.addEventListener("click", onClickHandler);
  }
  // keyboard: Space on <a href> should follow link (native), no extra

  // insert after anchor (Svelte anchor pattern)
  const parent = anchor.parentNode;
  if (parent) parent.insertBefore(el, anchor.nextSibling);
  else if (typeof document !== "undefined") document.body.appendChild(el);

  return {
    destroy() {
      if (onClickHandler) el.removeEventListener("click", onClickHandler);
      el.remove();
    },
    el,
  };
}

export function mount(Component, { target, props = {}, anchor } = {}) {
  ensureStyle();
  if (!target) throw new Error("mount: target required");
  const a = anchor || document.createComment("m3");
  target.appendChild(a);
  const inst = Component(a, props);
  // normalize to {destroy}
  return inst && typeof inst.destroy === "function" ? inst : { destroy() { if (inst && inst.el) inst.el.remove(); a.remove(); } };
}

export function unmount(inst) {
  if (inst && typeof inst.destroy === "function") inst.destroy();
}

// Optional re-exports for compat
export const IconButton = Button;
