import fs from "fs";
import { resolveTemplateCatalogPath } from "../lib/paths";
import type {
  CardCatalogFile,
  FooterCatalogFile,
  HeaderCatalogFile,
  HtmlDiagramCatalogFile,
  SvgDiagramCatalogFile,
  SvgDiagramFilterResult,
  TemplateListResult,
  TemplateListSummary,
} from "../types/templateCatalog.types";

function readJsonFile<T>(filePath: string): T {
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw) as T;
}

function toSummary(
  entry: {
    id: string;
    name: string;
    description: string;
    group: string;
    tags: string[];
    requiredSlots: string[];
    optionalSlots: string[];
    status: string;
    iconPosition?: string;
    closureIntent?: string;
    infoFormat?: string;
    selectionHints?: { visualWeight?: string };
  }
): TemplateListSummary {
  return {
    id: entry.id,
    name: entry.name,
    description: entry.description,
    group: entry.group,
    tags: entry.tags,
    requiredSlots: entry.requiredSlots,
    optionalSlots: entry.optionalSlots,
    status: entry.status,
    iconPosition: entry.iconPosition,
    closureIntent: entry.closureIntent,
    infoFormat: entry.infoFormat,
    visualWeight: entry.selectionHints?.visualWeight,
  };
}

function applyLimit<T>(items: T[], limit?: number): T[] {
  const cap = limit ?? 25;
  return items.slice(0, Math.max(1, Math.min(cap, 100)));
}

export function loadHeaderCatalog(): HeaderCatalogFile {
  return readJsonFile<HeaderCatalogFile>(resolveTemplateCatalogPath("headers"));
}

export function loadFooterCatalog(): FooterCatalogFile {
  return readJsonFile<FooterCatalogFile>(resolveTemplateCatalogPath("footers"));
}

export function loadCardCatalog(): CardCatalogFile {
  return readJsonFile<CardCatalogFile>(resolveTemplateCatalogPath("cards"));
}

export function loadHtmlDiagramCatalog(): HtmlDiagramCatalogFile {
  return readJsonFile<HtmlDiagramCatalogFile>(
    resolveTemplateCatalogPath("diagrams")
  );
}

export function loadSvgDiagramCatalog(): SvgDiagramCatalogFile {
  return readJsonFile<SvgDiagramCatalogFile>(
    resolveTemplateCatalogPath("svg-diagrams")
  );
}

export type ListHeaderTemplatesInput = {
  group?: string;
  tags?: string[];
  iconPosition?: string;
  limit?: number;
};

export function listHeaderTemplates(
  input: ListHeaderTemplatesInput = {}
): TemplateListResult {
  const catalog = loadHeaderCatalog();
  const parts: string[] = [];
  let filtered = catalog.templates.filter((t) => t.status === "active");

  if (input.group?.trim()) {
    const group = input.group.trim().toUpperCase();
    filtered = filtered.filter((t) => t.group.toUpperCase() === group);
    parts.push(`group=${group}`);
  }

  if (input.iconPosition?.trim()) {
    const pos = input.iconPosition.trim().toLowerCase();
    filtered = filtered.filter(
      (t) => (t.iconPosition ?? "none").toLowerCase() === pos
    );
    parts.push(`iconPosition=${pos}`);
  }

  if (input.tags?.length) {
    filtered = filtered.filter((t) =>
      input.tags!.some((tag) => t.tags.includes(tag))
    );
    parts.push(`tags=${input.tags.join(",")}`);
  }

  const templates = applyLimit(
    filtered.map(toSummary),
    input.limit
  );

  return {
    section: "header",
    count: templates.length,
    totalInCatalog: catalog.templates.length,
    filterReason: parts.length ? parts.join("; ") : "active headers",
    templates,
  };
}

export type ListFooterTemplatesInput = {
  group?: string;
  tags?: string[];
  closureIntent?: string;
  visualWeight?: string;
  limit?: number;
};

export function listFooterTemplates(
  input: ListFooterTemplatesInput = {}
): TemplateListResult {
  const catalog = loadFooterCatalog();
  const parts: string[] = [];
  let filtered = catalog.templates.filter((t) => t.status === "active");

  if (input.closureIntent?.trim()) {
    const intent = input.closureIntent.trim().toLowerCase();
    filtered = filtered.filter(
      (t) => (t.closureIntent ?? "").toLowerCase() === intent
    );
    parts.push(`closureIntent=${intent}`);
  }

  if (input.group?.trim()) {
    const group = input.group.trim().toUpperCase();
    filtered = filtered.filter((t) => t.group.toUpperCase() === group);
    parts.push(`group=${group}`);
  }

  if (input.visualWeight?.trim()) {
    const weight = input.visualWeight.trim().toLowerCase();
    filtered = filtered.filter(
      (t) =>
        (t.selectionHints?.visualWeight ?? "").toLowerCase() === weight
    );
    parts.push(`visualWeight=${weight}`);
  }

  if (input.tags?.length) {
    filtered = filtered.filter((t) =>
      input.tags!.some((tag) => t.tags.includes(tag))
    );
    parts.push(`tags=${input.tags.join(",")}`);
  }

  const templates = applyLimit(
    filtered.map(toSummary),
    input.limit
  );

  return {
    section: "footer",
    count: templates.length,
    totalInCatalog: catalog.templates.length,
    filterReason: parts.length ? parts.join("; ") : "active footers",
    templates,
  };
}

export type ListCardTemplatesInput = {
  group?: string;
  tags?: string[];
  infoFormat?: string;
  limit?: number;
};

export function listCardTemplates(
  input: ListCardTemplatesInput = {}
): TemplateListResult {
  const catalog = loadCardCatalog();
  const parts: string[] = [];
  let filtered = catalog.templates.filter((t) => t.status === "active");

  if (input.infoFormat?.trim()) {
    const format = input.infoFormat.trim().toLowerCase();
    filtered = filtered.filter(
      (t) => (t.infoFormat ?? "").toLowerCase() === format
    );
    parts.push(`infoFormat=${format}`);
  }

  if (input.group?.trim()) {
    const group = input.group.trim();
    filtered = filtered.filter((t) => t.group === group);
    parts.push(`group=${group}`);
  }

  if (input.tags?.length) {
    filtered = filtered.filter((t) =>
      input.tags!.some((tag) => t.tags.includes(tag))
    );
    parts.push(`tags=${input.tags.join(",")}`);
  }

  let templates = applyLimit(filtered.map(toSummary), input.limit);
  let filterReason = parts.length ? parts.join("; ") : "active cards";

  if (templates.length === 0 && parts.length > 0) {
    const active = catalog.templates.filter((t) => t.status === "active");
    templates = applyLimit(active.map(toSummary), input.limit ?? 25);
    filterReason = `${filterReason}; filter matched 0 — showing default catalog (use group "1"|"2" or infoFormat stat_list|rules_list, not "crd-")`;
  }

  return {
    section: "card",
    count: templates.length,
    totalInCatalog: catalog.templates.length,
    filterReason,
    templates,
  };
}

export type ListHtmlDiagramTemplatesInput = {
  group?: string;
  tags?: string[];
  diagramType?: string;
  diagramCategory?: string;
  limit?: number;
};

export function listHtmlDiagramTemplates(
  input: ListHtmlDiagramTemplatesInput = {}
): TemplateListResult {
  const catalog = loadHtmlDiagramCatalog();
  const parts: string[] = [];
  let filtered = catalog.templates.filter(
    (t) => (t.status ?? "active") === "active"
  );

  if (input.diagramType?.trim()) {
    const dt = input.diagramType.trim().toLowerCase();
    filtered = filtered.filter(
      (t) => (t.diagramType ?? "").toLowerCase() === dt
    );
    parts.push(`diagramType=${dt}`);
  }

  if (input.diagramCategory?.trim()) {
    const cat = input.diagramCategory.trim().toLowerCase();
    filtered = filtered.filter(
      (t) => (t.diagramCategory ?? "").toLowerCase() === cat
    );
    parts.push(`diagramCategory=${cat}`);
  }

  if (input.group?.trim()) {
    const group = input.group.trim();
    filtered = filtered.filter((t) => t.group === group);
    parts.push(`group=${group}`);
  }

  if (input.tags?.length) {
    filtered = filtered.filter((t) =>
      input.tags!.some((tag) => t.tags.includes(tag))
    );
    parts.push(`tags=${input.tags.join(",")}`);
  }

  const templates = applyLimit(
    filtered.map((t) =>
      toSummary({
        ...t,
        requiredSlots: t.requiredSlots ?? [],
        optionalSlots: t.optionalSlots ?? [],
        infoFormat: t.diagramType,
      })
    ),
    input.limit
  ).map((t) => ({
    ...t,
    diagramType: filtered.find((f) => f.id === t.id)?.diagramType,
    diagramCategory: filtered.find((f) => f.id === t.id)?.diagramCategory,
  }));

  return {
    section: "html-diagram",
    count: templates.length,
    totalInCatalog: catalog.templates.length,
    filterReason: parts.length ? parts.join("; ") : "active html diagrams",
    templates,
  };
}

export type FilterSvgDiagramsInput = {
  diagramType?: string;
  category?: string;
  orientation?: string;
  minItemCount?: number;
  maxItemCount?: number;
  hasIcons?: boolean;
  limit?: number;
};

export function filterSvgDiagrams(
  input: FilterSvgDiagramsInput = {}
): SvgDiagramFilterResult {
  const catalog = loadSvgDiagramCatalog();
  const parts: string[] = [];
  let filtered = catalog.templates;

  if (input.diagramType?.trim()) {
    const dt = input.diagramType.trim().toLowerCase();
    filtered = filtered.filter(
      (t) =>
        (t.diagramType ?? t.type ?? "").toLowerCase() === dt
    );
    parts.push(`diagramType=${dt}`);
  }

  if (input.category?.trim()) {
    const cat = input.category.trim().toLowerCase();
    filtered = filtered.filter(
      (t) => (t.category ?? "").toLowerCase() === cat
    );
    parts.push(`category=${cat}`);
  }

  if (input.orientation?.trim()) {
    const o = input.orientation.trim().toLowerCase();
    filtered = filtered.filter(
      (t) => (t.orientation ?? "").toLowerCase() === o
    );
    parts.push(`orientation=${o}`);
  }

  if (input.hasIcons === true) {
    filtered = filtered.filter((t) => t.hasIcons === true);
    parts.push("hasIcons=true");
  }

  if (typeof input.minItemCount === "number") {
    filtered = filtered.filter(
      (t) => (t.maxCount ?? t.count ?? 0) >= input.minItemCount!
    );
    parts.push(`minItemCount>=${input.minItemCount}`);
  }

  if (typeof input.maxItemCount === "number") {
    filtered = filtered.filter(
      (t) => (t.minCount ?? 1) <= input.maxItemCount!
    );
    parts.push(`maxItemCount<=${input.maxItemCount}`);
  }

  const cap = input.limit ?? 25;
  const sliced = filtered.slice(0, Math.max(1, Math.min(cap, 50)));
  const templates = sliced.map((t) => ({
    id: t.id,
    displayName: t.displayName,
    diagramType: t.diagramType ?? t.type,
    category: t.category,
    orientation: t.orientation,
    minCount: t.minCount,
    maxCount: t.maxCount ?? t.count,
    hasIcons: t.hasIcons,
  }));

  return {
    section: "svg-diagram",
    count: templates.length,
    totalMatched: filtered.length,
    filterReason: parts.length ? parts.join("; ") : "svg registry (ranked)",
    templates,
  };
}
