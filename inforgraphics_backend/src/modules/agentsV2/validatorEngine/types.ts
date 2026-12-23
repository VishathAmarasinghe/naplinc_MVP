export type ValidationSeverity = "critical" | "warning";

export type ValidationErrorCode =
  | "GRID_OVERFLOW"
  | "OVERLAP"
  | "INVALID_NODE_TREE"
  | "CARD_STRUCTURE_INVALID"
  | "INVALID_ICON"
  | "SCHEMA_INVALID"
  | "MISSING_FIELD"
  | "DESIGN_SYSTEM_MISSING"
  | "SECTION_ID_MISMATCH";

export type ValidationError = {
  code: ValidationErrorCode;
  path: string;
  message: string;
  severity: ValidationSeverity;
  details?: string;
};

export type ValidationFixType = "SHIFT_DOWN" | "CLAMP_SPAN" | "REMAP_ICON" | "SANITIZE";

export type ValidationFix = {
  type: ValidationFixType;
  path: string;
  reason: string;
  suggestedRowStart?: number;
  suggestedRowSpan?: number;
  suggestedIconName?: string;
};

export type ValidationResult = {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
  fixes: ValidationFix[];
};

export type ValidationContext = {
  sectionId?: string;
  subgrid?: { columns: number; rows: number };
  iconPrefix?: string;
  layoutPatternId?: string;
  checkIconRegistry?: boolean;
};

export type ValidateLayoutDocumentInput = {
  document: unknown;
  mode: "section" | "full";
  context?: ValidationContext;
};
