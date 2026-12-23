export type TemplateCatalogSection =
  | "header"
  | "footer"
  | "card"
  | "html-diagram"
  | "svg-diagram";

export type TemplateListSummary = {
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
  visualWeight?: string;
  diagramType?: string;
  diagramCategory?: string;
  orientation?: string;
  minCount?: number;
  maxCount?: number;
  hasIcons?: boolean;
};

export type TemplateListResult = {
  section: TemplateCatalogSection;
  count: number;
  totalInCatalog: number;
  filterReason: string;
  templates: TemplateListSummary[];
};

export type HeaderCatalogFile = {
  schemaVersion: number;
  section: string;
  templates: Array<{
    id: string;
    group: string;
    name: string;
    description: string;
    tags: string[];
    requiredSlots: string[];
    optionalSlots: string[];
    iconPosition?: string;
    status: string;
  }>;
};

export type FooterCatalogFile = {
  schemaVersion: number;
  section: string;
  templates: Array<{
    id: string;
    group: string;
    name: string;
    description: string;
    tags: string[];
    requiredSlots: string[];
    optionalSlots: string[];
    closureIntent?: string;
    status: string;
    selectionHints?: {
      visualWeight?: string;
      bestFor?: string[];
    };
  }>;
};

export type CardCatalogFile = {
  schemaVersion: number;
  section: string;
  templates: Array<{
    id: string;
    group: string;
    name: string;
    description: string;
    tags: string[];
    requiredSlots: string[];
    optionalSlots: string[];
    infoFormat?: string;
    status: string;
  }>;
};

export type HtmlDiagramCatalogFile = {
  schemaVersion: number;
  section: string;
  templates: Array<{
    id: string;
    group: string;
    name: string;
    description: string;
    tags: string[];
    requiredSlots: string[];
    optionalSlots: string[];
    diagramType?: string;
    diagramCategory?: string;
    status: string;
  }>;
};

export type SvgDiagramCatalogFile = {
  schemaVersion: number;
  section: string;
  templates: Array<{
    id: string;
    displayName: string;
    type?: string;
    diagramType?: string;
    category?: string;
    orientation?: string;
    minCount?: number;
    maxCount?: number;
    count?: number;
    hasIcons?: boolean;
    hasText?: boolean;
    status?: string;
  }>;
};

export type SvgDiagramFilterResult = {
  section: "svg-diagram";
  count: number;
  totalMatched: number;
  filterReason: string;
  templates: Array<{
    id: string;
    displayName: string;
    diagramType?: string;
    category?: string;
    orientation?: string;
    minCount?: number;
    maxCount?: number;
    hasIcons?: boolean;
  }>;
};
