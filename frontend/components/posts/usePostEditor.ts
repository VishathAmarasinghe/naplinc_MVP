'use client';

import * as React from 'react';
import { createSaveQueue, type SaveState } from '@/lib/posts/saveQueue';
import { APIService } from '@/services/api';
import {
  conflictPost,
  errorStatus,
  postsService,
  type PostChange,
  type PostDetail,
  type PostMediaItem,
  type ServerPost,
} from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';

/** What the person sees and edits. It may be ahead of the server. */
export type PostDraft = {
  text: string;
  media: PostMediaItem[];
  mediaTitle: string | null;
  profileId: string | null;
  statusId: string;
};

const draftOf = (post: PostDetail): PostDraft => ({
  text: post.text,
  media: post.media,
  mediaTitle: post.mediaTitle,
  profileId: post.profileId,
  statusId: post.status.id,
});

const isPdf = (item: { mimeType: string }) => item.mimeType === 'application/pdf';

function matches(server: ServerPost, change: PostChange): boolean {
  return (
    (change.text === undefined || change.text === server.text) &&
    (change.profileId === undefined || change.profileId === server.profileId) &&
    (change.statusId === undefined || change.statusId === server.status.id) &&
    // The server keeps a title only for a PDF
    (change.mediaTitle === undefined || change.mediaTitle === server.mediaTitle || !server.media.some(isPdf)) &&
    (change.media === undefined ||
      (change.media.length === server.media.length &&
        change.media.every(
          (item, i) => item.assetId === server.media[i].assetId && item.altText === server.media[i].altText,
        )))
  );
}

/** Whether both hold the same content, whatever their status is. */
const sameContent = (a: PostDetail, b: PostDetail) =>
  matches(a, { text: b.text, media: b.media, mediaTitle: b.mediaTitle, profileId: b.profileId });

const ignore = () => {};

/** The post in the editor: the draft on the screen, and the queue that saves it. */
export function usePostEditor(workspaceId: string, initialPost: PostDetail) {
  const [post, setPost] = React.useState(initialPost);
  const [draft, setDraft] = React.useState(() => draftOf(initialPost));
  const [saveState, setSaveState] = React.useState<SaveState>({ kind: 'saved' });

  const [queue] = React.useState(() => {
    const postId = initialPost.id;
    let known = initialPost;
    /** The newest draft, also for uploads that end later than the render that started them. */
    let latest = draftOf(initialPost);
    const show = (next: PostDraft) => {
      latest = next;
      setDraft(next);
    };

    /** Takes over the server's post, except for what is still on its way there. */
    const adopt = (server: PostDetail, unsaved: PostChange) => {
      const own = Object.fromEntries(
        Object.keys(unsaved).map((key) => [key, latest[key as keyof PostDraft]]),
      );
      known = server;
      setPost(server);
      show({ ...draftOf(server), ...own });
    };

    let isSaved = true;
    const saves = createSaveQueue({
      revision: initialPost.revision,
      save: async (revision, change) => {
        const before = known.status;
        const server = await postsService.save(workspaceId, postId, revision, change);
        adopt(server, saves.unsaved());
        if (change.statusId === undefined && before.group === 'READY' && server.status.group === 'PREPARING') {
          emitToast(`The post no longer fits LinkedIn, so it is back in ${server.status.name}.`, 'warning');
        }
        return server;
      },
      isConflict: conflictPost,
      isRefused: (e) => errorStatus(e) === 400,
      matches,
      onlyMoved: (server) => !server.locked && !server.archivedAt && server.canEdit && sameContent(server, known),
      onMoved: (server) => adopt(server, saves.unsaved()),
      errorMessage: APIService.getErrorMessage,
      onState: (state) => {
        isSaved = state.kind === 'saved';
        setSaveState(state);
      },
      onRefused: (message, dropped) => {
        emitToast(message, 'error');
        show({
          ...latest,
          ...('statusId' in dropped ? { statusId: known.status.id } : {}),
          ...('profileId' in dropped ? { profileId: known.profileId } : {}),
        });
      },
    });
    return { ...saves, adopt, show, latest: () => latest, isSaved: () => isSaved };
  });

  /** Shows a change at once and saves it: after a pause in typing, or right away. */
  const change = React.useCallback(
    (next: Partial<PostDraft>, when: 'typing' | 'now' = 'typing') => {
      queue.show({ ...queue.latest(), ...next });
      const { media, ...rest } = next;
      queue.push({
        ...rest,
        ...(media ? { media: media.map(({ assetId, altText }) => ({ assetId, altText })) } : {}),
      });
      if (when === 'now') queue.flush().catch(ignore);
    },
    [queue],
  );

  const takeServerPost = React.useCallback(
    (server: PostDetail) => {
      queue.adopt(server, {});
      queue.resolve(server.revision, { discard: true });
    },
    [queue],
  );

  /** Shows what happened elsewhere, for example an answer by email. Never replaces unsaved text. */
  const refresh = React.useCallback(async () => {
    if (!queue.isSaved()) return;
    const before = queue.revision();
    const server = await postsService.get(workspaceId, initialPost.id).catch(() => null);
    if (server && queue.isSaved() && queue.revision() === before) takeServerPost(server);
  }, [queue, takeServerPost, workspaceId, initialPost.id]);

  const keepMine = React.useCallback(
    (server: ServerPost) => {
      queue.adopt(server, queue.unsaved());
      queue.resolve(server.revision);
    },
    [queue],
  );

  // Closing the tab with unsaved changes asks; moving inside the app saves them
  const unsaved = saveState.kind !== 'saved';
  React.useEffect(() => {
    if (!unsaved) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsaved]);
  React.useEffect(
    () => () => {
      queue.flush().catch(() => emitToast('The last change of the post was not saved.', 'error'));
    },
    [queue],
  );

  return {
    post,
    setPost,
    draft,
    latest: queue.latest,
    saveState,
    change,
    revision: queue.revision,
    flush: queue.flush,
    retry: queue.retry,
    keepMine,
    takeServerPost,
    refresh,
  };
}

export type PostEditorState = ReturnType<typeof usePostEditor>;
