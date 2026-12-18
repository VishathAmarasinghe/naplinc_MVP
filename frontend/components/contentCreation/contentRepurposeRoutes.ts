export type ContentRepurposeSourceId =
  | 'documents'
  | 'web-content'
  | 'youtube'
  | 'notes'
  | 'multi-source';

export type ContentRepurposeSourceConfig = {
  id: ContentRepurposeSourceId;
  title: string;
  description: string;
  path: string;
  tags: string[];
  premium?: boolean;
};

export const CONTENT_REPURPOSE_HUB_PATH = '/content-creation/content-repurpose' as const;

export const CONTENT_REPURPOSE_SOURCES: Record<
  ContentRepurposeSourceId,
  ContentRepurposeSourceConfig
> = {
  documents: {
    id: 'documents',
    title: 'Generate from Documents',
    description:
      'Turn PDFs, presentations, markdown files, Word documents, and text files into engaging LinkedIn content.',
    path: `${CONTENT_REPURPOSE_HUB_PATH}/documents`,
    tags: ['PDF', 'DOCX', 'PPTX', 'TXT', 'MD'],
  },
  'web-content': {
    id: 'web-content',
    title: 'Generate from Web Content',
    description:
      'Transform blog posts, newsletters, landing pages, and online articles into LinkedIn-ready posts.',
    path: `${CONTENT_REPURPOSE_HUB_PATH}/web-content`,
    tags: ['Articles', 'Newsletters', 'Landing pages'],
  },
  youtube: {
    id: 'youtube',
    title: 'Generate from YouTube Video',
    description:
      'Extract insights, lessons, and key moments from YouTube videos and convert them into posts.',
    path: `${CONTENT_REPURPOSE_HUB_PATH}/youtube`,
    tags: ['YouTube', 'Transcripts', 'Podcasts'],
  },
  notes: {
    id: 'notes',
    title: 'Generate from Notes',
    description:
      'Convert rough thoughts, bullet points, meeting notes, and brainstorms into polished LinkedIn posts.',
    path: `${CONTENT_REPURPOSE_HUB_PATH}/notes`,
    tags: ['Notes', 'Brainstorms', 'Meeting notes'],
  },
  'multi-source': {
    id: 'multi-source',
    title: 'Generate Using Multiple Sources',
    description:
      'Combine documents, notes, videos, and web content together to create richer AI-generated LinkedIn posts.',
    path: `${CONTENT_REPURPOSE_HUB_PATH}/multi-source`,
    tags: ['Multi-Source', 'Documents', 'Web', 'Video'],
    premium: true,
  },
};

/** Hub grid order: row 1 (2 wide), row 2 (3 wide on desktop). */
export const CONTENT_REPURPOSE_HUB_ORDER: ContentRepurposeSourceId[] = [
  'documents',
  'web-content',
  'youtube',
  'notes',
  'multi-source',
];

const sourceBySlug = new Map(
  Object.values(CONTENT_REPURPOSE_SOURCES).map((source) => [
    source.path.split('/').pop()!,
    source,
  ])
);

export function getContentRepurposeSourcePath(id: string): string | undefined {
  return CONTENT_REPURPOSE_SOURCES[id as ContentRepurposeSourceId]?.path;
}

export function getContentRepurposeSourceBySlug(
  slug: string
): ContentRepurposeSourceConfig | undefined {
  return sourceBySlug.get(slug);
}

export function isContentRepurposeSourceId(value: string): value is ContentRepurposeSourceId {
  return value in CONTENT_REPURPOSE_SOURCES;
}
