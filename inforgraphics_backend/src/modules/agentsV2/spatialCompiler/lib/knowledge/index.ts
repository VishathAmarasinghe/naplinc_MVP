export const GRID_RULES_ROOT = {
  columns: 12,
  rows: 24,
  indexing: "1-based",
  overlapAllowed: false,
};

export const GRID_RULES_SUBGRID = {
  indexing: "1-based",
  overlapAllowed: false,
  note: "Coordinates are relative to parent section subgrid.",
};

export const COMPONENT_SPECS: Record<string, Record<string, unknown>> = {
  card: {
    allowedChildren: ["icon", "text"],
    requiredLayout: "vertical",
    statCardRows: { icon: "1-2", value: "3", label: "4" },
  },
  text: { allowedRoles: ["title", "subtitle", "body", "stat", "label", "caption"] },
  icon: { prefixLock: true },
};

export const TEXT_ROLE_SPECS: Record<string, Record<string, unknown>> = {
  title: { typography: ["title", "hero"], alignment: ["center", "left"] },
  subtitle: { typography: ["subtitle"], alignment: ["center", "left"] },
  body: { typography: ["body"], alignment: ["center", "left"] },
  stat: { typography: ["stat"], alignment: ["center"] },
  label: { typography: ["label"], alignment: ["center"] },
};
