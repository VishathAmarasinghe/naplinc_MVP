import type { WebAnalysisStepId } from './webContentTypes';

/** Query param for resuming a web repurpose session (`?session=<uuid>`). */
export const WEB_CONTENT_SESSION_QUERY_PARAM = 'session';

export const WEB_CONTENT_MAX_URLS = 3;

/** Hostnames (and suffixes) that are not allowed — social, video, private docs, etc. */
export const WEB_CONTENT_BLOCKED_HOST_SUFFIXES = [
  'linkedin.com',
  'lnkd.in',
  'youtube.com',
  'youtu.be',
  'instagram.com',
  'facebook.com',
  'fb.com',
  'twitter.com',
  'x.com',
  'tiktok.com',
  'pinterest.com',
  'snapchat.com',
  'threads.net',
  'reddit.com',
  'discord.com',
  'discord.gg',
  'twitch.tv',
  'vimeo.com',
  'dailymotion.com',
  'drive.google.com',
  'docs.google.com',
  'dropbox.com',
  'onedrive.live.com',
  'sharepoint.com',
  'notion.so',
  'notion.site',
  'figma.com',
  'canva.com',
  'spotify.com',
  'apple.com/music',
  'music.apple.com',
] as const;

export const WEB_CONTENT_BLOCKED_HOST_EXACT = new Set([
  'google.com',
  'www.google.com',
  'bing.com',
  'www.bing.com',
  'duckduckgo.com',
  'localhost',
  '127.0.0.1',
]);

export const WEB_CONTENT_URL_GUIDANCE =
  'Use direct article URLs only. LinkedIn, YouTube, social profiles, Google Drive, Notion pages, and search homepages are not supported.';

export const WEB_CONTENT_URL_PLACEHOLDER = 'https://example.com/blog/your-article';

export const WEB_CONTENT_EXAMPLE_HINTS = [
  'https://company.com/blog/your-article',
  'https://newsletter.substack.com/p/post-slug',
  'https://dev.to/author/article-title',
];

export const WEB_ANALYSIS_STEPS: {
  id: WebAnalysisStepId;
  label: string;
  description: string;
}[] = [
  {
    id: 'fetching',
    label: 'Fetching pages',
    description: 'Loading publicly accessible HTML from your URLs',
  },
  {
    id: 'extracting',
    label: 'Extracting article content',
    description: 'Removing navigation, ads, and boilerplate',
  },
  {
    id: 'structuring',
    label: 'Structuring sections',
    description: 'Headings, lists, and key passages',
  },
  {
    id: 'themes',
    label: 'Extracting themes',
    description: 'What topics matter for LinkedIn',
  },
  {
    id: 'insights',
    label: 'Identifying insights',
    description: 'Takeaways worth sharing',
  },
  {
    id: 'knowledge',
    label: 'Building knowledge layer',
    description: 'Connecting angles into post-ready briefs',
  },
];

export const WEB_CONTENT_CHAT_PROMPTS = [
  'Give me post ideas from this article',
  'What is the strongest insight?',
  'Summarize this for a LinkedIn audience',
  'Turn this into a hook',
];
