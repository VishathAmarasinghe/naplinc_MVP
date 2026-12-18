import type {
  CanvasConfig,
  ContentBox,
  GridPlacement,
  LayoutDocument,
  LayoutNode,
} from "@/types/layoutDocument";
import type {
  RenderDocument,
  RenderFrameNode,
  RenderLeafNode,
  RenderTreeNode,
} from "@/types/renderDocument";
import { getContentBox } from "./contentBox";
import { insetContentBox } from "./insetContentBox";
import { resolveCardFrame } from "@/lib/cards/resolveCard";
import { isLayoutContainer, validateGridPlacement } from "./layoutNode";
import {
  resolveArrowRenderStyles,
  resolveLineRenderStyles,
} from "./resolveConnectorStyles";
import { resolveFrameRenderStyles } from "./resolveFrameStyles";
import { parseIconFromComponent } from "@/lib/icons/parseIconRef";
import { resolveIconRenderStyles } from "./resolveIconStyles";
import {
  resolveShapeRenderStyles,
  resolveShapeRenderStylesForFrameBackground,
} from "./resolveShapeStyles";
import {
  resolveTextRenderStyles,
  type DesignFontCompileContext,
} from "./resolveTextStyles";
import type { ContainerRenderStyles } from "@/types/renderDocument";
import type { DesignThemeTokens } from "@/lib/theme/designColors";
import { applyThemeToComponentShape } from "@/lib/theme/tintShapeForTheme";

type CellRect = { x: number; y: number; width: number; height: number };

export type CompileOptions = {
  /** When true, emit dashed boxes for layout sections (dev only) */
  debugSections?: boolean;
  designTheme?: DesignThemeTokens;
  designFonts?: DesignFontCompileContext;
};

type ZCounters = {
  shape: number;
  frame: number;
  icon: number;
  text: number;
  debug: number;
};

/** z-order inside a frame (local stacking context) */
type FrameZ = {
  background: number;
  icon: number;
  text: number;
  connector: number;
};

const FRAME_Z: FrameZ = {
  background: 1,
  connector: 2,
  icon: 3,
  text: 4,
};

function gridToRect(
  parent: ContentBox,
  grid: CanvasConfig["grid"],
  placement: GridPlacement
): CellRect {
  const totalGutter = (grid.columns - 1) * grid.gutter;
  const colWidth = (parent.width - totalGutter) / grid.columns;
  const rowHeight = parent.height / grid.rows;

  const x =
    parent.x + (placement.colStart - 1) * (colWidth + grid.gutter);
  const y = parent.y + (placement.rowStart - 1) * rowHeight;
  const width =
    placement.colSpan * colWidth + (placement.colSpan - 1) * grid.gutter;
  const height = placement.rowSpan * rowHeight;

  return { x, y, width, height };
}

function resolveNodeBox(
  node: LayoutNode,
  parentBox: ContentBox,
  parentGrid: { columns: number; rows: number },
  canvas: LayoutDocument["canvas"],
  warnings: string[]
): ContentBox {
  if (!node.grid) {
    if (node.id !== "root" && isLayoutContainer(node)) {
      warnings.push(`${node.id}: layout node missing grid placement`);
    }
    return parentBox;
  }

  validateGridPlacement(
    node.grid,
    parentGrid.columns,
    parentGrid.rows,
    node.id,
    warnings
  );

  return gridToRect(
    parentBox,
    { ...canvas.grid, columns: parentGrid.columns, rows: parentGrid.rows },
    node.grid
  );
}

function compileComponent(
  node: LayoutNode,
  parentBox: ContentBox,
  parentGrid: { columns: number; rows: number },
  canvas: LayoutDocument["canvas"],
  out: RenderLeafNode[],
  warnings: string[],
  z: ZCounters,
  useFrameZ: boolean,
  options: CompileOptions
): void {
  if (!node.component) {
    warnings.push(`Component ${node.id} missing component payload`);
    return;
  }
  if (!node.grid) {
    warnings.push(`Component ${node.id} missing grid placement`);
    return;
  }

  validateGridPlacement(
    node.grid,
    parentGrid.columns,
    parentGrid.rows,
    node.id,
    warnings
  );

  const rect = gridToRect(
    parentBox,
    { ...canvas.grid, columns: parentGrid.columns, rows: parentGrid.rows },
    node.grid
  );
  const { kind, content, shape, line, arrow } = node.component;

  if (kind === "shape" && shape) {
    const themedShape = options.designTheme
      ? applyThemeToComponentShape(shape, options.designTheme)
      : shape;
    out.push({
      id: node.id,
      kind: "shape",
      bbox: rect,
      zIndex: useFrameZ ? FRAME_Z.background : z.shape++,
      styles: resolveShapeRenderStyles(themedShape, rect, options.designTheme),
      payload: {},
    });
    return;
  }

  if (kind === "line" && line) {
    out.push({
      id: node.id,
      kind: "line",
      bbox: rect,
      zIndex: useFrameZ ? FRAME_Z.connector : z.shape++,
      styles: resolveLineRenderStyles(line, rect, node.id, warnings),
      payload: {},
    });
    return;
  }

  if (kind === "arrow" && arrow) {
    out.push({
      id: node.id,
      kind: "arrow",
      bbox: rect,
      zIndex: useFrameZ ? FRAME_Z.connector : z.shape++,
      styles: resolveArrowRenderStyles(arrow, rect, node.id, warnings),
      payload: {},
    });
    return;
  }

  if (kind === "text" && content) {
    out.push({
      id: node.id,
      kind: "text",
      bbox: rect,
      zIndex: useFrameZ ? FRAME_Z.text : z.text++,
      styles: resolveTextRenderStyles(
        node.component,
        rect,
        content,
        options.designTheme,
        options.designFonts
      ),
      payload: { text: content },
    });
    return;
  }

  if (kind === "icon") {
    const iconRef = parseIconFromComponent(node.component);
    if (!iconRef) {
      warnings.push(
        `Icon component ${node.id} missing icon.prefix/name or valid iconId`
      );
      return;
    }
    out.push({
      id: node.id,
      kind: "icon",
      bbox: rect,
      zIndex: useFrameZ ? FRAME_Z.icon : z.icon++,
      styles: resolveIconRenderStyles(iconRef, options.designTheme?.primary),
      payload: {
        iconPrefix: iconRef.prefix,
        iconName: iconRef.name,
        iconId: `${iconRef.prefix}:${iconRef.name}`,
      },
    });
    return;
  }

  if (kind === "shape" && !shape) {
    warnings.push(`Shape component ${node.id} missing shape definition`);
  }
  if (kind === "line" && !line) {
    warnings.push(`Line component ${node.id} missing line definition`);
  }
  if (kind === "arrow" && !arrow) {
    warnings.push(`Arrow component ${node.id} missing arrow definition`);
  }
}

function compileFrameNode(
  node: LayoutNode,
  parentBox: ContentBox,
  parentGrid: { columns: number; rows: number },
  canvas: LayoutDocument["canvas"],
  tree: RenderTreeNode[],
  warnings: string[],
  z: ZCounters,
  options: CompileOptions
): void {
  const resolved = resolveCardFrame(node, options.designTheme);

  if (!resolved) {
    warnings.push(`Card ${node.id} could not be resolved`);
    return;
  }

  if (!node.grid) {
    warnings.push(`Card ${node.id} missing grid placement on parent section`);
    return;
  }

  const frameBox = resolveNodeBox(node, parentBox, parentGrid, canvas, warnings);
  const frameStyles = {
    ...resolveFrameRenderStyles(resolved.background, resolved.padding),
    cardVariant: resolved.variant,
    cardSemantic: resolved.semantic,
    cardLayout: resolved.layout,
  };
  const contentBox = insetContentBox(frameBox, frameStyles.paddingPx);

  const children: RenderLeafNode[] = [];

  children.push({
    id: `${node.id}-bg`,
    kind: "shape",
    bbox: frameBox,
    zIndex: FRAME_Z.background,
    styles: resolveShapeRenderStylesForFrameBackground(
      resolved.background,
      frameBox
    ),
    payload: { frameBackground: true },
  });

  const subCols = resolved.subgrid.columns;
  const subRows = resolved.subgrid.rows;

  if (node.grid) {
    const maxCol = node.grid.colSpan;
    const maxRow = node.grid.rowSpan;
    if (subCols > maxCol || subRows > maxRow) {
      warnings.push(
        `${node.id}: subgrid (${subCols}×${subRows}) larger than allocated grid (${maxCol}×${maxRow})`
      );
    }
  }

  for (const child of resolved.children) {
    if (child.type === "component") {
      compileComponent(
        child,
        contentBox,
        { columns: subCols, rows: subRows },
        canvas,
        children,
        warnings,
        z,
        true,
        options
      );
    } else {
      warnings.push(
        `Card ${node.id}: only component children are allowed (found ${child.type})`
      );
    }
  }

  const frameNode: RenderFrameNode = {
    id: node.id,
    kind: "frame",
    bbox: frameBox,
    zIndex: z.frame++,
    styles: frameStyles,
    children,
    payload: {
      cardVariant: resolved.variant,
      cardSemantic: resolved.semantic,
      cardLayout: resolved.layout,
    },
  };

  tree.push(frameNode);
}

function compileNode(
  node: LayoutNode,
  parentBox: ContentBox,
  parentGrid: { columns: number; rows: number },
  canvas: LayoutDocument["canvas"],
  tree: RenderTreeNode[],
  warnings: string[],
  z: ZCounters,
  options: CompileOptions
): void {
  if (node.type === "frame" || node.type === "card") {
    compileFrameNode(node, parentBox, parentGrid, canvas, tree, warnings, z, options);
    return;
  }

  if (node.type === "component") {
    const leaves: RenderLeafNode[] = [];
    compileComponent(
      node,
      parentBox,
      parentGrid,
      canvas,
      leaves,
      warnings,
      z,
      false,
      options
    );
    for (const leaf of leaves) {
      tree.push(leaf);
    }
    return;
  }

  if (!isLayoutContainer(node)) {
    warnings.push(`Unknown node type: ${node.id}`);
    return;
  }

  const nodeBox = resolveNodeBox(node, parentBox, parentGrid, canvas, warnings);

  if (options.debugSections && node.grid && node.type === "section") {
    tree.push({
      id: `${node.id}-debug`,
      kind: "container",
      bbox: nodeBox,
      zIndex: z.debug++,
      styles: {
        variant: "section-debug",
        sectionKey: node.sectionKey ?? node.id,
      } satisfies ContainerRenderStyles,
      payload: {},
    });
  }

  const subCols = node.subgrid?.columns ?? parentGrid.columns;
  const subRows = node.subgrid?.rows ?? parentGrid.rows;

  if (node.subgrid && node.grid) {
    const maxCol = node.grid.colSpan;
    const maxRow = node.grid.rowSpan;
    if (subCols > maxCol || subRows > maxRow) {
      warnings.push(
        `${node.id}: subgrid (${subCols}×${subRows}) larger than allocated grid (${maxCol}×${maxRow})`
      );
    }
  }

  for (const child of node.children ?? []) {
    compileNode(
      child,
      nodeBox,
      { columns: subCols, rows: subRows },
      canvas,
      tree,
      warnings,
      z,
      options
    );
  }
}

export function compileLayoutDocument(
  doc: LayoutDocument,
  options: CompileOptions = {}
): RenderDocument {
  const warnings: string[] = [];
  const contentBox = getContentBox(doc.canvas);
  const tree: RenderTreeNode[] = [];
  const z: ZCounters = { shape: 5, frame: 15, icon: 40, text: 50, debug: 200 };

  const rootGrid = doc.root.subgrid ?? {
    columns: doc.canvas.grid.columns,
    rows: doc.canvas.grid.rows,
  };

  tree.push({
    id: "safe-area-guide",
    kind: "container",
    bbox: contentBox,
    zIndex: 0,
    styles: { variant: "safe-area" } satisfies ContainerRenderStyles,
    payload: {},
  });

  for (const child of doc.root.children ?? []) {
    compileNode(
      child,
      contentBox,
      { columns: rootGrid.columns, rows: rootGrid.rows },
      doc.canvas,
      tree,
      warnings,
      z,
      options
    );
  }

  return {
    schemaVersion: 1,
    canvas: {
      preset: doc.meta.canvasPreset,
      widthPx: doc.canvas.widthPx,
      heightPx: doc.canvas.heightPx,
      backgroundColor: options.designTheme?.background,
      safeArea: doc.canvas.safeArea,
      contentBox,
    },
    nodes: tree,
    warnings,
  };
}
