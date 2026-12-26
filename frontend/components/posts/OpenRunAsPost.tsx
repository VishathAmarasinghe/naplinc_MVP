'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { markdownEmphasisToLinkedInUnicode } from '@/lib/markdownLinkedInNormalize';
import { APIService } from '@/services/api';
import { postGenerationService } from '@/services/postGenerationService';
import { postsService } from '@/services/postsService';

type RunToOpen = {
  workspaceId: string;
  runId: string;
  /** The generated text, when it is already here. Otherwise it is read from the run. */
  text?: string;
  planItemId?: string;
};

/** The address of the run's post. The post is created the first time. */
async function postPathOfRun({ workspaceId, runId, text, planItemId }: RunToOpen): Promise<string> {
  const generated =
    text ??
    ((await postGenerationService.getRun(workspaceId, runId)).final as { postText?: unknown } | null)?.postText;
  const { post } = await postsService.fromRun(workspaceId, {
    runId,
    // Never cut: the editor shows what is too long
    text: typeof generated === 'string' ? markdownEmphasisToLinkedInUnicode(generated) : undefined,
    planItemId,
  });
  return `/posts/${post.id}`;
}

/** Where every writing flow ends: turns the finished run into a post and opens the editor. */
export function OpenRunAsPost({ workspaceId, runId, text, planItemId }: RunToOpen) {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    postPathOfRun({ workspaceId, runId, text, planItemId }).then(
      (path) => !cancelled && router.replace(path),
      (e) => !cancelled && setError(APIService.getErrorMessage(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [workspaceId, runId, text, planItemId, attempt, router]);

  return (
    <div className="flex min-h-80 w-full flex-1 flex-col items-center justify-center gap-4 p-6 text-center text-sm">
      {error ? (
        <>
          <p>Your text is ready, but the editor could not be opened. {error}</p>
          <Button
            onClick={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </>
      ) : (
        <p role="status" className="flex items-center gap-2 text-muted-foreground">
          <Spinner className="size-5 text-primary" /> Opening the editor…
        </p>
      )}
    </div>
  );
}
