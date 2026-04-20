export type TextPostGenerationPayload = {
  topic: string;
  tone: string;
  contentStyle: string;
  audience?: string;
  goal?: string;
  length: string;
  locale: string;
  mustInclude?: string[];
  mustAvoid?: string[];
  cta?: string;
  emojiPolicy: string;
  hashtagPolicy: string;
};

export type PostGenerationCreateResponse = {
  runId: string;
  status: string;
  normalized: unknown;
  brief: unknown;
  draft: unknown;
  final: {
    postText: string;
    hookLine: string;
    ctaLine: string;
    variants?: string[];
  };
  validation: { ok: boolean; issues: string[] };
};
