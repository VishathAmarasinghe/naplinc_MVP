import { getCanvasSize } from "@/lib/canvas/presets";
import type { CanvasPreset } from "@/lib/canvas/presets";
import { presetLayoutCss } from "./presetLayoutCss";

const CANVAS_ROOT_ID = "rnd-canvas";

/** Base stack so iframe layout matches scene-graph re-render (avoids Times fallback). */
const BASE_FONT_STACK =
  'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

export function getCanvasRootId(): string {
  return CANVAS_ROOT_ID;
}

/** Prevent user CSS from breaking out of the injected <style> block. */
function sanitizeCssForSrcdoc(css: string): string {
  return css.replace(/<\/style/gi, "<\\/style");
}

/**
 * Full iframe document with fixed artboard root matching design-space pixels.
 */
export function buildIframeSrcdoc(
  html: string,
  css: string,
  preset: CanvasPreset,
  options?: {
    editableText?: boolean;
  }
): string {
  const { widthPx, heightPx } = getCanvasSize(preset);
  const editableText = Boolean(options?.editableText);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=${widthPx}, height=${heightPx}, initial-scale=1" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: ${widthPx}px;
      height: ${heightPx}px;
      overflow: hidden;
      background: transparent;
      font-family: ${BASE_FONT_STACK};
    }
    #${CANVAS_ROOT_ID} {
      position: relative;
      width: ${widthPx}px;
      height: ${heightPx}px;
      overflow: hidden;
      margin: 0;
      padding: 0;
      font-family: inherit;
    }
  </style>
  ${
    editableText
      ? `<style>
    #${CANVAS_ROOT_ID} { user-select: none; -webkit-user-select: none; position: relative; }
    #${CANVAS_ROOT_ID} [data-rnd-editing="true"],
    #${CANVAS_ROOT_ID} [data-rnd-editing="true"] * {
      user-select: text;
      -webkit-user-select: text;
      cursor: text;
    }
    [data-rnd-hover="true"]:not([data-rnd-editing="true"]):not([data-rnd-selected="true"]) {
      outline: 1.5px dashed rgba(79, 70, 229, 0.55);
      outline-offset: 1px;
    }
    [data-rnd-selected="true"]:not([data-rnd-editing="true"]) {
      outline: 2px solid rgba(79, 70, 229, 0.75);
      outline-offset: 0px;
    }
    [data-rnd-editing="true"] {
      outline: 2px solid rgb(79, 70, 229);
      outline-offset: 0px;
    }
    .rnd-delete-btn {
      position: absolute;
      z-index: 100000;
      display: none;
      width: 28px;
      height: 28px;
      padding: 0;
      border: none;
      border-radius: 6px;
      background: #ef4444;
      color: #fff;
      font-size: 18px;
      font-weight: 700;
      line-height: 28px;
      text-align: center;
      cursor: pointer;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.22);
      pointer-events: auto;
    }
    .rnd-delete-btn:hover { background: #dc2626; }
    .rnd-color-bar {
      position: absolute;
      z-index: 100001;
      display: none;
      align-items: center;
      gap: 8px;
      padding: 6px 10px;
      border-radius: 8px;
      background: #fff;
      border: 1px solid rgba(15, 23, 42, 0.12);
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.14);
      pointer-events: auto;
      font-family: ${BASE_FONT_STACK};
    }
    .rnd-color-bar label {
      font-size: 11px;
      font-weight: 600;
      color: #475569;
      white-space: nowrap;
    }
    .rnd-color-bar input[type="color"] {
      width: 32px;
      height: 32px;
      padding: 2px;
      border: 1px solid rgba(15, 23, 42, 0.15);
      border-radius: 6px;
      cursor: pointer;
      background: #fff;
    }
  </style>`
      : ""
  }
  <style>${sanitizeCssForSrcdoc(css)}</style>
  <style>${presetLayoutCss(preset)}</style>
</head>
<body>
  <div id="${CANVAS_ROOT_ID}" data-preset="${preset}">${html}</div>
  ${
    editableText
      ? `<script>
  (function () {
    var root = document.getElementById(${JSON.stringify(CANVAS_ROOT_ID)});
    if (!root) return;

    var editingEl = null;
    var selectedEl = null;
    var hoverEl = null;

    var TEXT_TAGS = {
      p: 1, span: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1,
      li: 1, label: 1, a: 1, button: 1, strong: 1, b: 1, em: 1, i: 1
    };

    var deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "rnd-delete-btn";
    deleteBtn.setAttribute("aria-label", "Delete element");
    deleteBtn.textContent = "\\u00d7";
    root.appendChild(deleteBtn);

    var colorBar = document.createElement("div");
    colorBar.className = "rnd-color-bar";
    var colorLabel = document.createElement("label");
    colorLabel.textContent = "Text color";
    var colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.setAttribute("aria-label", "Text color");
    colorBar.appendChild(colorLabel);
    colorBar.appendChild(colorInput);
    root.appendChild(colorBar);

    var savedRange = null;

    function isUiControl(el) {
      return el === deleteBtn || colorBar.contains(el);
    }

    function isTextType(el) {
      var dt = el.getAttribute("data-type");
      if (dt === "text") return true;
      if (dt === "container") return false;
      var tag = (el.tagName || "").toLowerCase();
      if (!TEXT_TAGS[tag]) return false;
      return Boolean((el.textContent || "").trim());
    }

    function isTargetEl(el) {
      if (!el || el === root || el.nodeType !== 1) return false;
      if (el === deleteBtn) return false;
      if (colorBar.contains(el)) return false;
      if (el.hasAttribute("data-id")) return true;
      if ((el.tagName || "").toLowerCase() === "div") {
        var r = el.getBoundingClientRect();
        return r.width > 4 && r.height > 4;
      }
      return isTextType(el);
    }

    function nearestTargetEl(start) {
      var el = start;
      while (el && el !== root) {
        if (el.hasAttribute("data-id")) return el;
        el = el.parentElement;
      }
      el = start;
      while (el && el !== root) {
        if (isTargetEl(el)) return el;
        el = el.parentElement;
      }
      return null;
    }

    function canDelete(el) {
      return el && el !== root && el.parentElement;
    }

    function clearEditState(el) {
      if (!el) return;
      el.removeAttribute("data-rnd-editing");
      el.removeAttribute("contenteditable");
    }

    function clearSelectState(el) {
      if (!el) return;
      el.removeAttribute("data-rnd-selected");
    }

    function clearHover() {
      if (hoverEl) hoverEl.removeAttribute("data-rnd-hover");
      hoverEl = null;
      deleteBtn.style.display = "none";
    }

    function hideColorBar() {
      colorBar.style.display = "none";
      savedRange = null;
    }

    function rgbToHex(rgb) {
      if (!rgb) return "#000000";
      if (rgb.charAt(0) === "#") return rgb.length === 7 ? rgb : "#000000";
      var m = rgb.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/i);
      if (!m) return "#000000";
      function hex(n) {
        var h = Number(n).toString(16);
        return h.length === 1 ? "0" + h : h;
      }
      return "#" + hex(m[1]) + hex(m[2]) + hex(m[3]);
    }

    function readElementColor(el) {
      var style = window.getComputedStyle(el);
      return rgbToHex(style.color || "#000000");
    }

    function saveTextSelection() {
      var sel = window.getSelection();
      if (!sel || !sel.rangeCount || !editingEl) {
        savedRange = null;
        return;
      }
      var range = sel.getRangeAt(0);
      if (!editingEl.contains(range.commonAncestorContainer)) {
        savedRange = null;
        return;
      }
      savedRange = range.cloneRange();
    }

    function restoreTextSelection() {
      if (!savedRange) return;
      var sel = window.getSelection();
      if (!sel) return;
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }

    function applyTextColor(color) {
      if (!editingEl) return;
      restoreTextSelection();
      var sel = window.getSelection();
      if (sel && sel.rangeCount && !sel.isCollapsed && editingEl.contains(sel.anchorNode)) {
        document.execCommand("styleWithCSS", false, "true");
        document.execCommand("foreColor", false, color);
        saveTextSelection();
      } else {
        editingEl.style.color = color;
      }
      colorInput.value = rgbToHex(color);
    }

    function syncColorInputFromSelection() {
      if (!editingEl) return;
      var sel = window.getSelection();
      if (sel && sel.rangeCount && !sel.isCollapsed && editingEl.contains(sel.anchorNode)) {
        var node = sel.anchorNode;
        if (node && node.nodeType === 3) node = node.parentElement;
        if (node && editingEl.contains(node)) {
          colorInput.value = readElementColor(node);
          return;
        }
      }
      colorInput.value = readElementColor(editingEl);
    }

    function positionColorBar(el) {
      var rect = el.getBoundingClientRect();
      var rootRect = root.getBoundingClientRect();
      var x = rect.left - rootRect.left;
      var y = rect.bottom - rootRect.top + 8;
      if (x < 4) x = 4;
      if (y + 44 > rootRect.height) {
        y = rect.top - rootRect.top - 44;
      }
      colorBar.style.left = x + "px";
      colorBar.style.top = y + "px";
      colorBar.style.display = "flex";
      syncColorInputFromSelection();
    }

    function showColorBarForText(el) {
      if (!el || !isTextType(el)) {
        hideColorBar();
        return;
      }
      positionColorBar(el);
    }

    function positionDeleteBtn(el) {
      var rect = el.getBoundingClientRect();
      var rootRect = root.getBoundingClientRect();
      var x = rect.right - rootRect.left - 30;
      var y = rect.top - rootRect.top - 6;
      if (x < 4) x = 4;
      if (y < 4) y = 4;
      deleteBtn.style.left = x + "px";
      deleteBtn.style.top = y + "px";
      deleteBtn.style.display = "block";
    }

    function setHover(el) {
      if (el === hoverEl) return;
      if (hoverEl) hoverEl.removeAttribute("data-rnd-hover");
      hoverEl = null;
      if (!el || el === editingEl || el === selectedEl) {
        deleteBtn.style.display = "none";
        return;
      }
      hoverEl = el;
      el.setAttribute("data-rnd-hover", "true");
      positionDeleteBtn(el);
    }

    function stopEdit() {
      if (!editingEl) return;
      clearEditState(editingEl);
      editingEl = null;
      hideColorBar();
    }

    function stopSelect() {
      if (!selectedEl) return;
      clearSelectState(selectedEl);
      selectedEl = null;
      hideColorBar();
    }

    function stopAll() {
      stopEdit();
      stopSelect();
      clearHover();
      hideColorBar();
    }

    function startEdit(el) {
      stopAll();
      editingEl = el;
      el.setAttribute("data-rnd-editing", "true");
      el.setAttribute("contenteditable", "true");
      el.setAttribute("spellcheck", "false");
      el.focus();
      showColorBarForText(el);
    }

    function startSelect(el) {
      stopEdit();
      if (selectedEl && selectedEl !== el) clearSelectState(selectedEl);
      clearHover();
      selectedEl = el;
      el.setAttribute("data-rnd-selected", "true");
    }

    function deleteEl(el) {
      if (!canDelete(el)) return;
      if (editingEl === el) editingEl = null;
      if (selectedEl === el) selectedEl = null;
      if (hoverEl === el) hoverEl = null;
      el.remove();
      clearHover();
    }

    function activeTarget() {
      return hoverEl || selectedEl || editingEl;
    }

    root.addEventListener("mousemove", function (e) {
      if (isUiControl(e.target)) return;
      var target = nearestTargetEl(e.target);
      if (target === editingEl) {
        clearHover();
        return;
      }
      setHover(target);
    });

    root.addEventListener("mouseleave", function (e) {
      if (e.relatedTarget && isUiControl(e.relatedTarget)) return;
      clearHover();
    });

    deleteBtn.addEventListener("mouseenter", function () {
      if (hoverEl) positionDeleteBtn(hoverEl);
    });

    deleteBtn.addEventListener("mousedown", function (e) {
      e.preventDefault();
      e.stopPropagation();
    });

    deleteBtn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      var el = hoverEl || selectedEl;
      if (!el) return;
      deleteEl(el);
      hideColorBar();
    });

    colorBar.addEventListener("mousedown", function (e) {
      e.stopPropagation();
      saveTextSelection();
    });

    colorInput.addEventListener("mousedown", function (e) {
      e.stopPropagation();
      saveTextSelection();
    });

    colorInput.addEventListener("input", function () {
      applyTextColor(colorInput.value);
    });

    colorInput.addEventListener("change", function () {
      applyTextColor(colorInput.value);
    });

    document.addEventListener("selectionchange", function () {
      if (!editingEl) return;
      syncColorInputFromSelection();
    });

    root.addEventListener("mousedown", function (e) {
      if (isUiControl(e.target)) return;
      if (editingEl && editingEl.contains(e.target)) return;

      var target = nearestTargetEl(e.target);
      if (!target) {
        stopAll();
        return;
      }

      if (isTextType(target)) {
        startEdit(target);
      } else {
        startSelect(target);
      }
    });

    document.addEventListener("mousedown", function (e) {
      if (isUiControl(e.target)) return;
      var t = activeTarget();
      if (!t) return;
      if (root.contains(e.target) && (t.contains(e.target) || e.target === t)) return;
      if (colorBar.contains(e.target)) return;
      stopAll();
    });

    document.addEventListener("keydown", function (e) {
      var t = activeTarget();
      if (!t) return;
      if (e.key === "Escape") {
        e.preventDefault();
        stopAll();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedEl && !editingEl) {
        e.preventDefault();
        deleteEl(selectedEl);
        stopSelect();
      }
    });
  })();
  </script>`
      : ""
  }
</body>
</html>`;
}
