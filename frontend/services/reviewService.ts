import axios from 'axios';
import { API_CONFIG } from '@/config/api.config';
import type { ReviewDecision } from './postsService';

export type ReviewPageData = {
  post: {
    text: string;
    media: { url: string; mimeType: string; altText: string }[];
    mediaTitle: string | null;
    authorName: string;
    authorImageUrl: string | null;
  };
  note: string | null;
  dueAt: string | null;
  requestedBy: string;
  sentTo: string;
  decision: ReviewDecision | null;
  comments: { author: string; text: string; createdAt: string; mine: boolean }[];
};

// Without cookies: whoever has the link acts as the link, also when someone is signed in
const client = axios.create({ baseURL: `${API_CONFIG.BASE_URL}/review`, withCredentials: false, timeout: 30_000 });
/** The token travels in a header, so that no log of addresses holds it. */
const as = (token: string) => ({ headers: { 'x-review-token': token } });

export const reviewService = {
  async read(token: string): Promise<ReviewPageData> {
    return (await client.get<{ review: ReviewPageData }>('', as(token))).data.review;
  },
  async decide(token: string, decision: ReviewDecision, comment?: string): Promise<ReviewPageData> {
    const body = { decision, comment };
    return (await client.post<{ review: ReviewPageData }>('/decision', body, as(token))).data.review;
  },
  async comment(token: string, text: string): Promise<ReviewPageData> {
    return (await client.post<{ review: ReviewPageData }>('/comments', { text }, as(token))).data.review;
  },
};
