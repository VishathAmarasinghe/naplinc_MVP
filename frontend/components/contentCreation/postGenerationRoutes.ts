export type PostGenerationMethodId =
  | 'scratch'
  | 'audio'
  | 'ghostwriter'
  | 'conversation'
  | 'book-learnings'
  | 'recent-learning'
  | 'tool-love'
  | 'recent-struggle'
  | 'tips-topic';

export type PostGenerationStartMethodId = 'scratch' | 'audio' | 'ghostwriter' | 'conversation';

export type PostGenerationTemplateMethodId = Exclude<
  PostGenerationMethodId,
  PostGenerationStartMethodId
>;

export type PostGenerationMethodConfig = {
  id: PostGenerationMethodId;
  title: string;
  path: string;
};

export const POST_GENERATION_METHODS: Record<
  PostGenerationMethodId,
  PostGenerationMethodConfig
> = {
  scratch: {
    id: 'scratch',
    title: 'Generate Post From Scratch',
    path: '/content-creation/post-generation/from-scratch',
  },
  audio: {
    id: 'audio',
    title: 'Generate Post From Audio',
    path: '/content-creation/post-generation/from-audio',
  },
  ghostwriter: {
    id: 'ghostwriter',
    title: 'AI Ghostwriter',
    path: '/content-creation/post-generation/ai-ghostwriter',
  },
  conversation: {
    id: 'conversation',
    title: 'Ideation Chat',
    path: '/content-creation/post-generation/from-conversation',
  },
  'book-learnings': {
    id: 'book-learnings',
    title: 'Share Your Learnings From A Book',
    path: '/content-creation/post-generation/book-learnings',
  },
  'recent-learning': {
    id: 'recent-learning',
    title: 'Share Your Recent Learning',
    path: '/content-creation/post-generation/recent-learning',
  },
  'tool-love': {
    id: 'tool-love',
    title: 'Share A Tool You Love',
    path: '/content-creation/post-generation/tool-love',
  },
  'recent-struggle': {
    id: 'recent-struggle',
    title: 'Share A Recent Struggle',
    path: '/content-creation/post-generation/recent-struggle',
  },
  'tips-topic': {
    id: 'tips-topic',
    title: 'Share Tips On A Topic',
    path: '/content-creation/post-generation/tips-topic',
  },
};

/** Old hub routes → consolidated entry (from-scratch). */
export const POST_GENERATION_LEGACY_SLUG_REDIRECTS: Record<string, string> = {
  'from-one-line-idea': POST_GENERATION_METHODS.scratch.path,
  'from-brain-dump': POST_GENERATION_METHODS.scratch.path,
  'from-question': POST_GENERATION_METHODS.scratch.path,
  'from-topic': POST_GENERATION_METHODS.scratch.path,
};

const methodByPath = new Map(
  Object.values(POST_GENERATION_METHODS).map((method) => [method.path, method])
);

const methodBySlug = new Map(
  Object.values(POST_GENERATION_METHODS)
    .filter((method) => method.path.startsWith('/content-creation/post-generation/'))
    .map((method) => [method.path.split('/').pop()!, method])
);

export function getPostGenerationMethodPath(id: string): string | undefined {
  return POST_GENERATION_METHODS[id as PostGenerationMethodId]?.path;
}

export function getPostGenerationLegacyRedirect(slug: string): string | undefined {
  return POST_GENERATION_LEGACY_SLUG_REDIRECTS[slug];
}

export function getPostGenerationMethodBySlug(
  slug: string
): PostGenerationMethodConfig | undefined {
  return methodBySlug.get(slug);
}

export function getPostGenerationMethodByPath(
  pathname: string
): PostGenerationMethodConfig | undefined {
  const normalized = pathname.replace(/\/$/, '');
  return methodByPath.get(normalized);
}

/** From-scratch flow: immersive agent/edit URL — hides breadcrumbs and stretches content (paired with LayoutChrome hide). */
export const FROM_SCRATCH_IMMERSIVE_PARAM = 'editor';
export const FROM_SCRATCH_IMMERSIVE_VALUE = '1';

export function isFromScratchImmersiveSearchParams(
  searchParams: Pick<URLSearchParams, 'get'>
): boolean {
  return (
    searchParams.get(FROM_SCRATCH_IMMERSIVE_PARAM) === FROM_SCRATCH_IMMERSIVE_VALUE ||
    /** Allow human-readable bookmark */
    searchParams.get('view') === 'post-editor'
  );
}
