/** Schema v1 content plan — legacy grid compile path only. */
export type ContentBlock = {
  id: string;
  kind: string;
  text: string;
  meta?: Record<string, unknown>;
};

export type ContentSection = {
  id: string;
  type: string;
  blocks: ContentBlock[];
};

export type LegacyContentPlan = {
  schemaVersion: 1;
  title: string;
  sections: ContentSection[];
};
