import { CONTAINER_PROPERTY_CATALOG, TEXT_PROPERTY_CATALOG } from "./propertyCatalog";

function catalogToJson(catalog: typeof TEXT_PROPERTY_CATALOG) {
  return JSON.stringify(
    catalog.map((p) => ({
      key: p.key,
      css: p.css,
      inherited: p.inherited,
    }))
  );
}

/**
 * Injected iframe script: selection, snapshot, postMessage bridge, inline apply.
 * Class-agnostic — no dependency on author class names or data-id.
 */
export function buildIframeEditScript(canvasRootId: string): string {
  const textCatalogJson = catalogToJson(TEXT_PROPERTY_CATALOG);
  const containerCatalogJson = catalogToJson(CONTAINER_PROPERTY_CATALOG);

  return `(function () {
  var ROOT_ID = ${JSON.stringify(canvasRootId)};
  var SOURCE = "rnd-html-canvas";
  var TEXT_CATALOG = ${textCatalogJson};
  var CONTAINER_CATALOG = ${containerCatalogJson};

  var root = document.getElementById(ROOT_ID);
  if (!root) return;

  var selectedEl = null;
  var editingEl = null;
  var hoverEl = null;
  var selectionTimer = null;
  var LABEL_MAX = 15;
  var savedRange = null;

  var deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "rnd-delete-btn";
  deleteBtn.setAttribute("aria-label", "Delete element");
  deleteBtn.textContent = "\\u00d7";
  root.appendChild(deleteBtn);

  function post(type, payload) {
    try {
      window.parent.postMessage(Object.assign({ source: SOURCE, type: type }, payload || {}), "*");
    } catch (e) {}
  }

  function ensureUid(el) {
    if (!el.getAttribute("data-rnd-uid")) {
      el.setAttribute("data-rnd-uid", "rnd-" + Math.random().toString(36).slice(2, 11));
    }
    return el.getAttribute("data-rnd-uid");
  }

  function isUiControl(el) {
    return el === deleteBtn;
  }

  var TEXT_TAGS = { P: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, SPAN: 1, A: 1, LABEL: 1, STRONG: 1, EM: 1, B: 1, I: 1 };
  var CONTAINER_TAGS = { DIV: 1, SECTION: 1, ARTICLE: 1, HEADER: 1, FOOTER: 1, ASIDE: 1, MAIN: 1, NAV: 1, UL: 1, OL: 1, LI: 1 };

  function hasElementChildren(el) {
    for (var i = 0; i < el.childNodes.length; i++) {
      if (el.childNodes[i].nodeType === 1) return true;
    }
    return false;
  }

  function classifyElementKind(el) {
    if (!el || el.nodeType !== 1) return "container";
    var tag = el.tagName;
    if (TEXT_TAGS[tag]) return "text";
    if (!hasElementChildren(el) && (el.textContent || "").trim()) return "text";
    if (CONTAINER_TAGS[tag] || hasElementChildren(el)) return "container";
    if ((el.textContent || "").trim()) return "text";
    return "container";
  }

  function hasValidBounds(el) {
    if (!el || el.nodeType !== 1 || el === root || isUiControl(el)) return false;
    var r = el.getBoundingClientRect();
    return r.width >= 2 && r.height >= 2;
  }

  function isInspectableText(el) {
    if (!hasValidBounds(el)) return false;
    if (classifyElementKind(el) !== "text") return false;
    return Boolean((el.textContent || "").trim());
  }

  function isInspectableContainer(el) {
    if (!hasValidBounds(el)) return false;
    return classifyElementKind(el) === "container";
  }

  function pickInspectableContainer(start) {
    var el = start;
    while (el && el !== root) {
      if (isInspectableContainer(el)) return el;
      el = el.parentElement;
    }
    return null;
  }

  function pickInspectableText(start) {
    var el = start;
    while (el && el !== root) {
      if (isInspectableText(el)) return el;
      el = el.parentElement;
    }
    return null;
  }

  function pickInspectableHoverTarget(start) {
    var el = start;
    while (el && el !== root) {
      if (isInspectableText(el) || isInspectableContainer(el)) return el;
      el = el.parentElement;
    }
    return null;
  }

  function findFirstTextDescendant(container) {
    if (!container) return null;
    var walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT);
    var node = walker.nextNode();
    while (node) {
      if (isInspectableText(node)) return node;
      node = walker.nextNode();
    }
    return null;
  }

  function drillToText(container) {
    if (!container) return;
    var textEl = findFirstTextDescendant(container);
    if (!textEl && isInspectableText(container)) textEl = container;
    if (textEl) startEdit(textEl);
  }

  function parseAlpha(colorStr) {
    if (!colorStr) return 0;
    if (colorStr.indexOf("rgba") === -1) return 1;
    var m = colorStr.match(/rgba\\(\\s*[\\d.]+\\s*,\\s*[\\d.]+\\s*,\\s*[\\d.]+\\s*,\\s*([\\d.]+)\\s*\\)/i);
    return m ? parseFloat(m[1]) : 1;
  }

  function detectOrigin(el, css, computed, inherited) {
    var inline = el.style.getPropertyValue(css);
    if (inline && inline.trim()) return "inline";
    if (inherited && el.parentElement && el.parentElement !== root) {
      var pVal = window.getComputedStyle(el.parentElement).getPropertyValue(css);
      if (pVal === computed) return "inherited";
    }
    return "design";
  }

  function buildProperties(el, catalog) {
    var cs = window.getComputedStyle(el);
    var properties = {};
    for (var i = 0; i < catalog.length; i++) {
      var def = catalog[i];
      var computed = cs.getPropertyValue(def.css) || "";
      properties[def.key] = {
        key: def.key,
        css: def.css,
        computed: computed,
        display: computed,
        origin: detectOrigin(el, def.css, computed, def.inherited),
      };
    }
    return properties;
  }

  function clearSavedRange() {
    savedRange = null;
  }

  function readElementHighlightColor(el) {
    var mark = el.querySelector("[data-rnd-highlight]");
    if (mark) {
      return window.getComputedStyle(mark).getPropertyValue("background-color");
    }
    return "rgba(0, 0, 0, 0)";
  }

  function rgbaToHex(colorStr) {
    if (!colorStr) return "#FFEB3B";
    if (colorStr.indexOf("#") === 0) return colorStr.slice(0, 7);
    var m = colorStr.match(/rgba?\\(\\s*([\\d.]+)\\s*,\\s*([\\d.]+)\\s*,\\s*([\\d.]+)/i);
    if (!m) return "#FFEB3B";
    var r = Math.round(Number(m[1]));
    var g = Math.round(Number(m[2]));
    var b = Math.round(Number(m[3]));
    return (
      "#" +
      [r, g, b]
        .map(function (n) {
          return n.toString(16).padStart(2, "0");
        })
        .join("")
    );
  }

  function findHighlightSpan(node) {
    var current = node;
    if (current && current.nodeType === 3) current = current.parentElement;
    while (current && current !== root) {
      if (current.nodeType === 1 && current.getAttribute("data-rnd-highlight")) {
        return current;
      }
      if (current === editingEl) break;
      current = current.parentElement;
    }
    return null;
  }

  function readNodeHighlightColor(node) {
    var mark = findHighlightSpan(node);
    if (mark) {
      return window.getComputedStyle(mark).getPropertyValue("background-color");
    }
    return "rgba(0, 0, 0, 0)";
  }

  function attachHighlightProperty(properties, el, styleNode) {
    var highlight = styleNode
      ? readNodeHighlightColor(styleNode)
      : readElementHighlightColor(el);
    properties.highlightColor = {
      key: "highlightColor",
      css: "highlight-color",
      computed: highlight,
      display: highlight,
      origin: "inline",
    };
  }

  function captureRangeFromSelection(sel) {
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    var range = sel.getRangeAt(0);
    var node = range.commonAncestorContainer;
    if (node.nodeType === 3) node = node.parentNode;
    if (editingEl && node && editingEl.contains(node)) {
      savedRange = range.cloneRange();
    }
  }

  function getRangeForApply() {
    var sel = getActiveSelection();
    if (sel) {
      captureRangeFromSelection(sel);
      return sel.getRangeAt(0).cloneRange();
    }
    if (savedRange && editingEl) {
      try {
        var node = savedRange.commonAncestorContainer;
        if (node.nodeType === 3) node = node.parentNode;
        if (node && editingEl.contains(node)) {
          return savedRange.cloneRange();
        }
      } catch (e) {}
    }
    return null;
  }

  function restoreSelectionToRange(range) {
    var sel = window.getSelection();
    if (!sel || !range) return sel;
    sel.removeAllRanges();
    sel.addRange(range);
    return sel;
  }

  function styleNodeFromRange(range) {
    var node = range.startContainer;
    if (node.nodeType === 3) return node.parentElement;
    if (node.nodeType === 1) {
      var child = node.childNodes[range.startOffset];
      if (child && child.nodeType === 3) return child.parentElement;
      return node;
    }
    return editingEl;
  }

  function savedRangeSnapshot() {
    if (!savedRange || !editingEl) return null;
    try {
      var text = savedRange.toString();
      if (!text.trim()) return null;
      var styleEl = styleNodeFromRange(savedRange);
      var properties = buildProperties(styleEl, TEXT_CATALOG);
      attachHighlightProperty(properties, editingEl, styleEl);
      return {
        active: true,
        preview: truncateText(text.trim(), LABEL_MAX),
        properties: properties,
      };
    } catch (e) {
      return null;
    }
  }

  function getActiveSelection() {
    if (!editingEl) return null;
    var sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    var range = sel.getRangeAt(0);
    var node = range.commonAncestorContainer;
    if (node.nodeType === 3) node = node.parentNode;
    if (!node || !editingEl.contains(node)) return null;
    return sel;
  }

  function styleNodeForSelection(sel) {
    var range = sel.getRangeAt(0);
    var node = range.startContainer;
    if (node.nodeType === 3) return node.parentElement;
    if (node.nodeType === 1) return node;
    return editingEl;
  }

  function truncateText(text, max) {
    if (!text) return "";
    if (text.length <= max) return text;
    return text.slice(0, max) + "\\u2026";
  }

  function snapshotTextRange(sel) {
    var styleEl = styleNodeForSelection(sel);
    if (!styleEl) return null;
    var text = sel.toString();
    var properties = buildProperties(styleEl, TEXT_CATALOG);
    attachHighlightProperty(properties, editingEl, styleEl);
    return {
      active: true,
      preview: truncateText(text.trim(), LABEL_MAX),
      properties: properties,
    };
  }

  function buildSnapshot(el, textRange) {
    var kind = classifyElementKind(el);
    var catalog = kind === "text" ? TEXT_CATALOG : CONTAINER_CATALOG;
    var cs = window.getComputedStyle(el);
    var rootRect = root.getBoundingClientRect();
    var rect = el.getBoundingClientRect();
    var bg = cs.getPropertyValue("background-color");
    var bgAlpha = parseAlpha(bg);
    var borderW = parseFloat(cs.getPropertyValue("border-top-width")) || 0;
    var strokeW = parseFloat(cs.getPropertyValue("-webkit-text-stroke-width")) || 0;
    var radius = parseFloat(cs.getPropertyValue("border-radius")) || 0;
    var shadow = cs.getPropertyValue("box-shadow") || "";
    var text = (el.textContent || "").trim();
    var w = Math.round(rect.width);
    var h = Math.round(rect.height);
    var label =
      kind === "container"
        ? el.tagName.toLowerCase() + " \\u00b7 " + w + "\\u00d7" + h
        : truncateText(text, LABEL_MAX) || el.tagName.toLowerCase();

    var snapshot = {
      uid: ensureUid(el),
      kind: kind,
      tagName: el.tagName.toLowerCase(),
      label: label,
      rect: {
        x: Math.round(rect.left - rootRect.left),
        y: Math.round(rect.top - rootRect.top),
        width: w,
        height: h,
      },
      properties: buildProperties(el, catalog),
      flags: {
        hasBackground: bgAlpha > 0.01 && bg !== "rgba(0, 0, 0, 0)",
        hasBorder: borderW > 0,
        hasTextStroke: kind === "text" && strokeW > 0,
        hasRadius: radius > 0,
        hasShadow: Boolean(shadow && shadow !== "none"),
      },
      textRange: kind === "text" ? textRange || null : null,
    };
    if (kind === "text") attachHighlightProperty(snapshot.properties, el, null);
    return snapshot;
  }

  function snapshotElement(el) {
    return buildSnapshot(el, null);
  }

  function postCurrentSnapshot() {
    if (!selectedEl) return;
    var kind = classifyElementKind(selectedEl);
    var textRange = null;
    if (kind === "text") {
      var sel = getActiveSelection();
      if (sel) captureRangeFromSelection(sel);
      textRange = sel ? snapshotTextRange(sel) : savedRangeSnapshot();
    }
    post("rnd:snapshot", { snapshot: buildSnapshot(selectedEl, textRange) });
  }

  function ensureTextBackground(el) {
    var cs = window.getComputedStyle(el);
    var padTop = parseFloat(cs.getPropertyValue("padding-top")) || 0;
    var padLeft = parseFloat(cs.getPropertyValue("padding-left")) || 0;
    if (padTop === 0 && padLeft === 0) {
      el.style.setProperty("padding", "4px 8px");
    }
    var radius = parseFloat(cs.getPropertyValue("border-radius")) || 0;
    if (radius === 0) {
      el.style.setProperty("border-radius", "4px");
    }
  }

  function ensureEditMode(el) {
    if (!el || classifyElementKind(el) !== "text") return;
    if (selectedEl !== el) {
      if (selectedEl) selectedEl.removeAttribute("data-rnd-selected");
      selectedEl = el;
      el.setAttribute("data-rnd-selected", "true");
      ensureUid(el);
    }
    if (editingEl !== el) {
      if (editingEl) clearEditState(editingEl);
      editingEl = el;
      el.setAttribute("data-rnd-editing", "true");
      el.setAttribute("contenteditable", "true");
      el.setAttribute("spellcheck", "false");
    }
  }

  function selectElement(el) {
    if (!el) {
      deselectAll();
      return;
    }
    var switching = selectedEl && selectedEl !== el;
    stopEdit();
    if (switching) clearSavedRange();
    if (selectedEl && selectedEl !== el) {
      selectedEl.removeAttribute("data-rnd-selected");
    }
    clearHover();
    selectedEl = el;
    el.setAttribute("data-rnd-selected", "true");
    ensureUid(el);
    post("rnd:select", { snapshot: snapshotElement(el) });
  }

  function deselectAll() {
    stopEdit();
    clearSavedRange();
    if (selectedEl) {
      selectedEl.removeAttribute("data-rnd-selected");
      selectedEl = null;
    }
    clearHover();
    post("rnd:deselect", {});
  }

  function refreshSnapshot() {
    postCurrentSnapshot();
  }

  function scheduleSelectionSnapshot() {
    if (selectionTimer) clearTimeout(selectionTimer);
    selectionTimer = setTimeout(function () {
      selectionTimer = null;
      postCurrentSnapshot();
    }, 60);
  }

  function clearEditState(el) {
    if (!el) return;
    el.removeAttribute("data-rnd-editing");
    el.removeAttribute("contenteditable");
  }

  function stopEdit() {
    if (!editingEl) return;
    clearEditState(editingEl);
    editingEl = null;
    refreshSnapshot();
  }

  function startEdit(el) {
    if (!el || classifyElementKind(el) !== "text") return;
    selectElement(el);
    editingEl = el;
    el.setAttribute("data-rnd-editing", "true");
    el.setAttribute("contenteditable", "true");
    el.setAttribute("spellcheck", "false");
    el.focus();
  }

  function clearHover() {
    if (hoverEl) hoverEl.removeAttribute("data-rnd-hover");
    hoverEl = null;
    deleteBtn.style.display = "none";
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
    if (!el || el === selectedEl || el === editingEl) {
      deleteBtn.style.display = "none";
      return;
    }
    hoverEl = el;
    el.setAttribute("data-rnd-hover", "true");
    positionDeleteBtn(el);
  }

  function deleteEl(el) {
    if (!el || el === root || !el.parentElement) return;
    if (selectedEl === el) selectedEl = null;
    if (editingEl === el) editingEl = null;
    if (hoverEl === el) hoverEl = null;
    el.remove();
    clearHover();
    post("rnd:deselect", {});
  }

  function findByUid(uid) {
    return root.querySelector('[data-rnd-uid="' + uid + '"]');
  }

  function applyProperty(uid, css, value) {
    var el = findByUid(uid);
    if (!el) return;
    var kind = classifyElementKind(el);
    if (value === null || value === undefined || value === "") {
      el.style.removeProperty(css);
    } else {
      el.style.setProperty(css, value);
      if (css === "background-color" && parseAlpha(value) > 0.01 && kind === "text") {
        ensureTextBackground(el);
      }
      if (
        (css === "border-width" || css === "border-top-width") &&
        parseFloat(value) > 0
      ) {
        var bStyle = el.style.getPropertyValue("border-style");
        if (!bStyle || bStyle === "none") {
          el.style.setProperty("border-style", "solid");
        }
      }
    }
    if (selectedEl === el) {
      postCurrentSnapshot();
    }
  }

  function updateSavedRangeAfterWrap(span) {
    try {
      var newRange = document.createRange();
      newRange.selectNodeContents(span);
      savedRange = newRange.cloneRange();
    } catch (e) {}
  }

  function wrapRangeWithStyle(css, value, isHighlight) {
    var range = getRangeForApply();
    if (!range) return false;

    if (css === "color") {
      var colorSpan = document.createElement("span");
      colorSpan.style.setProperty("color", value);
      try {
        range.surroundContents(colorSpan);
      } catch (colorErr) {
        var colorFrag = range.extractContents();
        colorSpan.appendChild(colorFrag);
        range.insertNode(colorSpan);
      }
      updateSavedRangeAfterWrap(colorSpan);
      postCurrentSnapshot();
      return true;
    }

    restoreSelectionToRange(range);

    if (css === "font-weight" && (value === "700" || value === "bold")) {
      document.execCommand("bold", false, null);
      postCurrentSnapshot();
      return true;
    }
    if (css === "font-weight" && (value === "400" || value === "normal")) {
      document.execCommand("bold", false, null);
      postCurrentSnapshot();
      return true;
    }
    if (css === "font-style" && value === "italic") {
      document.execCommand("italic", false, null);
      postCurrentSnapshot();
      return true;
    }
    if (css === "font-style" && value === "normal") {
      document.execCommand("italic", false, null);
      postCurrentSnapshot();
      return true;
    }
    if (css === "text-decoration-line") {
      if (!value || value === "none") {
        var plain = document.createElement("span");
        plain.style.setProperty("text-decoration-line", "none");
        try {
          range.surroundContents(plain);
        } catch (noneErr) {
          var noneFrag = range.extractContents();
          plain.appendChild(noneFrag);
          range.insertNode(plain);
        }
        updateSavedRangeAfterWrap(plain);
        postCurrentSnapshot();
        return true;
      }
      if (value === "underline") document.execCommand("underline", false, null);
      else if (value === "line-through") document.execCommand("strikeThrough", false, null);
      else if (value.indexOf("underline") !== -1 && value.indexOf("line-through") !== -1) {
        document.execCommand("underline", false, null);
        document.execCommand("strikeThrough", false, null);
      }
      postCurrentSnapshot();
      return true;
    }

    var span = document.createElement("span");
    if (isHighlight) {
      span.setAttribute("data-rnd-highlight", "true");
      span.style.setProperty("background-color", value, "important");
      span.style.setProperty("padding", "2px 4px", "important");
      span.style.setProperty("border-radius", "2px", "important");
      span.style.setProperty("box-decoration-break", "clone", "important");
      span.style.setProperty("-webkit-box-decoration-break", "clone", "important");
    } else {
      span.style.setProperty(css, value);
      if (css === "background-color") {
        span.style.setProperty("padding", "2px 6px");
        span.style.setProperty("border-radius", "4px");
      }
    }

    try {
      range.surroundContents(span);
    } catch (err) {
      var fragment = range.extractContents();
      span.appendChild(fragment);
      range.insertNode(span);
    }

    updateSavedRangeAfterWrap(span);
    postCurrentSnapshot();
    return true;
  }

  function unwrapHighlightEl(el) {
    if (!el || !el.parentNode) return;
    var parent = el.parentNode;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    parent.removeChild(el);
  }

  function createHighlightSpan(colorValue) {
    var span = document.createElement("span");
    span.setAttribute("data-rnd-highlight", "true");
    span.style.setProperty("background-color", colorValue, "important");
    span.style.setProperty("color", "inherit", "important");
    span.style.setProperty("padding", "2px 4px", "important");
    span.style.setProperty("border-radius", "2px", "important");
    span.style.setProperty("box-decoration-break", "clone", "important");
    span.style.setProperty("-webkit-box-decoration-break", "clone", "important");
    span.style.display = "inline";
    return span;
  }

  function applyHighlightToRange(range, colorValue) {
    if (!range || range.collapsed) return false;
    if (!colorValue || parseAlpha(colorValue) < 0.01) return false;

    var existing = findHighlightSpan(range.startContainer);
    if (existing && range.toString() === existing.textContent) {
      existing.style.setProperty("background-color", colorValue, "important");
      updateSavedRangeAfterWrap(existing);
      postCurrentSnapshot();
      return true;
    }

    if (
      range.startContainer === range.endContainer &&
      range.startContainer.nodeType === 3
    ) {
      var textNode = range.startContainer;
      var start = range.startOffset;
      var end = range.endOffset;
      if (start >= end) return false;
      var selectedNode =
        start === 0 ? textNode : textNode.splitText(start);
      if (end - start < selectedNode.length) {
        selectedNode.splitText(end - start);
      }
      var span = createHighlightSpan(colorValue);
      var parent = selectedNode.parentNode;
      parent.insertBefore(span, selectedNode);
      span.appendChild(selectedNode);
      updateSavedRangeAfterWrap(span);
      postCurrentSnapshot();
      return true;
    }

    restoreSelectionToRange(range);
    var hex = rgbaToHex(colorValue);
    var applied = false;
    try {
      document.execCommand("styleWithCSS", false, true);
    } catch (styleErr) {}
    try {
      applied = document.execCommand("hiliteColor", false, hex);
    } catch (hiliteErr) {}
    if (!applied) {
      try {
        applied = document.execCommand("backColor", false, hex);
      } catch (backErr) {}
    }
    if (applied) {
      var anchorNode = window.getSelection();
      if (anchorNode && anchorNode.anchorNode) {
        var styled = anchorNode.anchorNode.nodeType === 3
          ? anchorNode.anchorNode.parentElement
          : anchorNode.anchorNode;
        while (styled && styled !== editingEl) {
          var bg = window.getComputedStyle(styled).backgroundColor;
          if (bg && parseAlpha(bg) > 0.01) {
            styled.setAttribute("data-rnd-highlight", "true");
            styled.style.setProperty("background-color", colorValue, "important");
            styled.style.setProperty("padding", "2px 4px", "important");
            styled.style.setProperty("border-radius", "2px", "important");
            updateSavedRangeAfterWrap(styled);
            break;
          }
          styled = styled.parentElement;
        }
      }
      postCurrentSnapshot();
      return true;
    }

    var wrapSpan = createHighlightSpan(colorValue);
    try {
      range.surroundContents(wrapSpan);
    } catch (wrapErr) {
      var fragment = range.extractContents();
      if (!fragment || !fragment.textContent) return false;
      wrapSpan.appendChild(fragment);
      range.insertNode(wrapSpan);
    }
    updateSavedRangeAfterWrap(wrapSpan);
    postCurrentSnapshot();
    return true;
  }

  function applyHighlightToElement(el, value) {
    if (!el) return;

    if (savedRange && selectedEl === el) {
      ensureEditMode(el);
      var range = getRangeForApply();
      if (range && !range.collapsed) {
        if (!value || parseAlpha(value) < 0.01) {
          resetRangeHighlight(el.getAttribute("data-rnd-uid"));
          return;
        }
        applyHighlightToRange(range, value);
        return;
      }
    }

    var mark = el.querySelector("[data-rnd-highlight]");
    if (!value || parseAlpha(value) < 0.01) {
      if (mark) unwrapHighlightEl(mark);
      if (selectedEl === el) postCurrentSnapshot();
      return;
    }
    if (!mark) {
      mark = createHighlightSpan(value);
      while (el.firstChild) mark.appendChild(el.firstChild);
      el.appendChild(mark);
    } else {
      mark.style.setProperty("background-color", value, "important");
    }
    if (selectedEl === el) postCurrentSnapshot();
  }

  function applyRangeHighlight(uid, value) {
    var el = findByUid(uid);
    if (!el) return;
    ensureEditMode(el);
    if (!value || parseAlpha(value) < 0.01) {
      resetRangeHighlight(uid);
      return;
    }
    var range = getRangeForApply();
    if (!range || range.collapsed) return;
    applyHighlightToRange(range, value);
  }

  function resetRangeHighlight(uid) {
    var el = findByUid(uid);
    if (!el || !editingEl || el !== editingEl) return;
    var range = getRangeForApply();
    var node = null;
    if (range) {
      node = findHighlightSpan(range.startContainer);
      if (!node) node = styleNodeFromRange(range);
    } else {
      var sel = window.getSelection();
      if (sel && sel.anchorNode) {
        node = findHighlightSpan(sel.anchorNode);
      }
    }
    while (node && node !== editingEl) {
      if (node.getAttribute && node.getAttribute("data-rnd-highlight")) {
        unwrapHighlightEl(node);
        postCurrentSnapshot();
        return;
      }
      node = node.parentElement;
    }
  }

  function applyRangeProperty(uid, css, value) {
    var el = findByUid(uid);
    if (!el) return;
    if (!editingEl || el !== editingEl) {
      if (selectedEl === el && savedRange) ensureEditMode(el);
      else return;
    }
    if (value === null || value === undefined || value === "") return;
    wrapRangeWithStyle(css, value, false);
  }

  function resetRangeProperty(uid, css) {
    var el = findByUid(uid);
    if (!el || !editingEl || el !== editingEl) return;
    var range = getRangeForApply();
    var node = range ? styleNodeFromRange(range) : null;
    if (!node) {
      var sel = window.getSelection();
      if (sel && sel.anchorNode) {
        node = sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
      }
    }
    while (node && node !== editingEl) {
      if (node.style && node.style.getPropertyValue(css)) {
        node.style.removeProperty(css);
        if (css === "color" && !node.getAttribute("style")) {
          unwrapHighlightEl(node);
        }
        postCurrentSnapshot();
        return;
      }
      node = node.parentElement;
    }
  }

  root.addEventListener("mousemove", function (e) {
    if (isUiControl(e.target)) return;
    if (editingEl && editingEl.contains(e.target)) return;
    var target = pickInspectableHoverTarget(e.target);
    if (target === selectedEl) {
      clearHover();
      return;
    }
    setHover(target);
  });

  root.addEventListener("mouseleave", function (e) {
    if (e.relatedTarget && isUiControl(e.relatedTarget)) return;
    clearHover();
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
  });

  root.addEventListener("mousedown", function (e) {
    if (isUiControl(e.target)) return;
    if (editingEl && editingEl.contains(e.target)) return;

    var target = pickInspectableContainer(e.target);
    if (!target) {
      deselectAll();
      return;
    }

    if (e.detail >= 2) {
      var textTarget = pickInspectableText(e.target);
      if (textTarget) startEdit(textTarget);
      return;
    }

    selectElement(target);
  });

  root.addEventListener("input", function (e) {
    if (editingEl && (e.target === editingEl || editingEl.contains(e.target))) {
      refreshSnapshot();
    }
  });

  document.addEventListener("selectionchange", function () {
    if (!editingEl || !selectedEl) return;
    var sel = window.getSelection();
    if (sel && !sel.isCollapsed) captureRangeFromSelection(sel);
    scheduleSelectionSnapshot();
  });

  root.addEventListener("mouseup", function (e) {
    if (!editingEl || !editingEl.contains(e.target)) return;
    var sel = window.getSelection();
    if (sel && !sel.isCollapsed) captureRangeFromSelection(sel);
    scheduleSelectionSnapshot();
  });

  document.addEventListener("mousedown", function (e) {
    if (isUiControl(e.target)) return;
    if (!selectedEl && !editingEl) return;
    if (root.contains(e.target)) {
      if (editingEl && editingEl.contains(e.target)) return;
      if (selectedEl && (selectedEl === e.target || selectedEl.contains(e.target))) return;
    }
    if (selectedEl || editingEl) deselectAll();
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      if (editingEl || selectedEl) {
        e.preventDefault();
        deselectAll();
      }
      return;
    }
    if ((e.key === "Delete" || e.key === "Backspace") && selectedEl && !editingEl) {
      e.preventDefault();
      deleteEl(selectedEl);
    }
  });

  window.addEventListener("message", function (e) {
    var data = e.data;
    if (!data || data.source !== SOURCE) return;
    if (data.type === "rnd:apply" && data.uid && data.css) {
      applyProperty(data.uid, data.css, data.value);
    } else if (data.type === "rnd:reset" && data.uid && data.css) {
      applyProperty(data.uid, data.css, null);
    } else if (data.type === "rnd:applyRange" && data.uid && data.css) {
      applyRangeProperty(data.uid, data.css, data.value);
    } else if (data.type === "rnd:resetRange" && data.uid && data.css) {
      resetRangeProperty(data.uid, data.css);
    } else if (data.type === "rnd:applyHighlight" && data.uid) {
      applyHighlightToElement(findByUid(data.uid), data.value);
    } else if (data.type === "rnd:resetHighlight" && data.uid) {
      var resetEl = findByUid(data.uid);
      if (resetEl && savedRange && selectedEl === resetEl) {
        resetRangeHighlight(data.uid);
      } else {
        applyHighlightToElement(resetEl, null);
      }
    } else if (data.type === "rnd:applyRangeHighlight" && data.uid) {
      applyRangeHighlight(data.uid, data.value);
    } else if (data.type === "rnd:resetRangeHighlight" && data.uid) {
      resetRangeHighlight(data.uid);
    } else if (data.type === "rnd:drillText" && data.uid) {
      drillToText(findByUid(data.uid));
    } else if (data.type === "rnd:delete" && data.uid) {
      var el = findByUid(data.uid);
      if (el) deleteEl(el);
    } else if (data.type === "rnd:clearSelection") {
      deselectAll();
    }
  });
})();`;
}

export function buildIframeEditStyles(canvasRootId: string): string {
  return `
    #${canvasRootId} { user-select: none; -webkit-user-select: none; position: relative; }
    #${canvasRootId} [data-rnd-editing="true"],
    #${canvasRootId} [data-rnd-editing="true"] * {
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
    [data-rnd-highlight="true"] {
      box-decoration-break: clone;
      -webkit-box-decoration-break: clone;
      border-radius: 2px;
      padding: 2px 4px;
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
`;
}
