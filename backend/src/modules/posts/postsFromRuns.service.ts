import { Prisma } from '@prisma/client';
import prisma from '../../shared/database/prisma';
import { HttpError } from '../../shared/http/httpError';
import { OpenAINotConfiguredError } from '../postGeneration/postGeneration.llm';
import { runPostQualityReviewLlm } from '../postGeneration/postGeneration.qualityReview.agent';
import { isPostQualityMetricId } from '../postGeneration/postGeneration.qualityReview.constants';
import { runPostQualityRemediateLlm } from '../postGeneration/postGeneration.qualityReview.remediate';
import { parseQualityReviewFromDb } from '../postGeneration/postGeneration.qualityReview.schema';
import { postsService, type CreatePostInput, type PostDetail, type PostViewer } from './posts.service';

type Opened = { post: PostDetail; created: boolean };

const isTaken = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const findPlanItem = (workspaceId: string, id: string) =>
  prisma.contentPlanItem.findFirst({
    where: { id, plan: { workspaceId } },
    select: { id: true, post: { select: { id: true } } },
  });

/** The post of a finished generation run. It is created once; later calls answer the same post. */
export async function openRunAsPost(
  viewer: PostViewer,
  workspaceId: string,
  input: { runId: string; text?: string; planItemId?: string }
): Promise<Opened> {
  const existing = async (): Promise<Opened | null> => {
    const post = await prisma.post.findFirst({
      where: { generationRunId: input.runId, workspaceId },
      select: { id: true },
    });
    return post && { post: await postsService.get(viewer, workspaceId, post.id), created: false };
  };
  const found = await existing();
  if (found) return found;

  const run = await prisma.postGenerationRun.findFirst({
    where: { id: input.runId, workspaceId, userId: viewer.userId },
  });
  if (!run) throw new HttpError(404, 'This generated text does not exist.');
  const generated = record(run.final).postText;
  if (run.status !== 'COMPLETED' || typeof generated !== 'string' || !generated.trim()) {
    throw new HttpError(400, 'This text is not finished yet.');
  }

  const intake = record(run.intake);
  const isRepurpose = typeof intake.source === 'string' && intake.source.startsWith('content_repurpose');
  const sessionId = record(intake.templateFields).contentRepurposeSessionId;
  const session =
    isRepurpose && typeof sessionId === 'string'
      ? await prisma.contentRepurposeSession.findFirst({ where: { id: sessionId, workspaceId }, select: { id: true } })
      : null;

  const create = async (planItemId: string | undefined): Promise<Opened> => {
    const post: CreatePostInput = {
      origin: isRepurpose ? 'REPURPOSE' : planItemId ? 'PLAN_ITEM' : 'GENERATION',
      text: input.text ?? generated,
      generationRunId: run.id,
      planItemId,
      repurposeSessionId: session?.id,
      qualityReview: parseQualityReviewFromDb(run.postQualityReview) ?? undefined,
    };
    return { post: await postsService.create(viewer, workspaceId, post), created: true };
  };

  // An item that already has a post, or is gone, must not cost the text
  const item = input.planItemId ? await findPlanItem(workspaceId, input.planItemId) : null;
  const freeItemId = item && !item.post ? item.id : undefined;
  try {
    return await create(freeItemId);
  } catch (error) {
    if (!isTaken(error)) throw error;
    // Someone was faster: with this run, or with the plan item
    return (await existing()) ?? create(undefined);
  }
}

/** The post of a content plan item, for writing by hand. It is created once. */
export async function openPlanItemAsPost(
  viewer: PostViewer,
  workspaceId: string,
  planItemId: string
): Promise<Opened> {
  const open = async (): Promise<Opened | null> => {
    const item = await findPlanItem(workspaceId, planItemId);
    if (!item) throw new HttpError(404, 'This content plan item does not exist.');
    return item.post && { post: await postsService.get(viewer, workspaceId, item.post.id), created: false };
  };
  const found = await open();
  if (found) return found;
  try {
    const post = await postsService.create(viewer, workspaceId, { origin: 'PLAN_ITEM', text: '', planItemId });
    return { post, created: true };
  } catch (error) {
    const faster = isTaken(error) && (await open());
    if (faster) return faster;
    throw error;
  }
}

/** Calls the AI; a failure there becomes a sentence for the user. */
async function askAi<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof OpenAINotConfiguredError) {
      throw new HttpError(503, 'AI is not configured. Set OPENAI_API_KEY on the server.', {
        code: 'OPENAI_NOT_CONFIGURED',
      });
    }
    console.error('[posts] quality check failed', error);
    throw new HttpError(502, 'The AI did not answer. Please try again.');
  }
}

function requireText(postText: unknown): string {
  if (typeof postText !== 'string' || !postText.trim()) throw new HttpError(400, 'Write some text first.');
  return postText;
}

export async function reviewPostQuality(viewer: PostViewer, workspaceId: string, postId: string, postText: unknown) {
  await postsService.assertCanEdit(viewer, workspaceId, postId);
  const text = requireText(postText);
  const review = await askAi(() => runPostQualityReviewLlm(text));
  // Raw, because a score is not a change of the post: `updatedAt` must stay
  await prisma.$executeRaw`UPDATE posts SET "qualityReview" = ${JSON.stringify(review)}::jsonb WHERE id = ${postId}`;
  return review;
}

export async function remediatePostQuality(
  viewer: PostViewer,
  workspaceId: string,
  postId: string,
  body: { postText?: unknown; metricId?: unknown; improvements?: unknown }
) {
  await postsService.assertCanEdit(viewer, workspaceId, postId);
  const postText = requireText(body.postText);
  const metricId = body.metricId;
  if (typeof metricId !== 'string' || !isPostQualityMetricId(metricId)) {
    throw new HttpError(400, 'This part of the score does not exist.');
  }
  const improvements = (Array.isArray(body.improvements) ? body.improvements : [])
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { generationRun: { select: { brief: true } } },
  });
  return askAi(() =>
    runPostQualityRemediateLlm({
      postText,
      metricId,
      improvements,
      brief: post?.generationRun?.brief ?? undefined,
    })
  );
}
