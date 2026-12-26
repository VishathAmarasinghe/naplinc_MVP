'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDownIcon, PenLineIcon, SparklesIcon } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { POST_GENERATION_METHODS } from '@/components/contentCreation/postGenerationRoutes';
import { APIService } from '@/services/api';
import { postsService } from '@/services/postsService';
import { emitToast } from '@/utils/toastEvents';
import type { ContentPlanItem } from '../types';

/** Opens the post of a plan item, or offers the two ways to write it. */
export function PlanItemPostActions({
  workspaceId,
  planId,
  item,
}: {
  workspaceId: string;
  planId: string;
  item: ContentPlanItem;
}) {
  const router = useRouter();
  const [opening, setOpening] = React.useState(false);

  if (item.post) {
    return (
      <Link href={`/posts/${item.post.id}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
        Open post
      </Link>
    );
  }

  const writeByHand = async () => {
    setOpening(true);
    try {
      const post = await postsService.create(workspaceId, item.id);
      router.push(`/posts/${post.id}`);
    } catch (error) {
      setOpening(false);
      emitToast(APIService.getErrorMessage(error), 'error');
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button size="sm" disabled={opening} />}>
        Write this post
        <ChevronDownIcon data-icon="inline-end" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-44">
        <DropdownMenuItem
          onClick={() =>
            router.push(
              `${POST_GENERATION_METHODS.scratch.path}?${new URLSearchParams({ planId, planItemId: item.id })}`,
            )
          }
        >
          <SparklesIcon /> Generate with AI
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void writeByHand()}>
          <PenLineIcon /> Write by hand
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
