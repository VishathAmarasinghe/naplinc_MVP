'use client';

import React from 'react';
import { PostGenerationTemplateCard } from './postGeneration/PostGenerationTemplateCard';
import type { PostGenerationTemplateMethodId } from './postGenerationRoutes';
import { useRouter } from 'next/navigation';

import { getPostGenerationMethodPath } from './postGenerationRoutes';
import { BotIcon, MessageSquareIcon, MicIcon, PencilIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';

type IconCardItem = {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  color: string;
};

type TemplateCardItem = {
  id: PostGenerationTemplateMethodId;
  title: string;
  description: string;
};

const startMethodItems: IconCardItem[] = [
  {
    id: 'scratch',
    title: 'Generate Post From Scratch',
    description:
      'Start with an idea, topic, question, or pasted notes — AI turns it into a full LinkedIn post.',
    icon: <PencilIcon className="size-5" />,
    color: '#8B5CF6',
  },
  {
    id: 'audio',
    title: 'Generate Post From Audio',
    description: 'Record your thoughts and convert them into a structured LinkedIn post.',
    icon: <MicIcon className="size-5" />,
    color: '#3B82F6',
  },
  {
    id: 'ghostwriter',
    title: 'AI Ghostwriter',
    description: 'Answer focused questions step by step — AI drafts your post when you are ready.',
    icon: <BotIcon className="size-5" />,
    color: '#6366F1',
  },
  {
    id: 'conversation',
    title: 'Ideation Chat',
    description: 'Think out loud with AI, explore freely, then draft when the idea feels clear.',
    icon: <MessageSquareIcon className="size-5" />,
    color: '#EC4899',
  },
];

const templateItems: TemplateCardItem[] = [
  {
    id: 'book-learnings',
    title: 'Share Your Learnings From A Book',
    description: 'Turn book insights into a structured LinkedIn post.',
  },
  {
    id: 'recent-learning',
    title: 'Share Your Recent Learning',
    description: 'Convert something you recently learned into a post.',
  },
  {
    id: 'tool-love',
    title: 'Share A Tool You Love',
    description: 'Explain why a tool is useful and how you use it.',
  },
  {
    id: 'recent-struggle',
    title: 'Share A Recent Struggle',
    description: 'Turn a challenge or failure into a storytelling post.',
  },
  {
    id: 'tips-topic',
    title: 'Share Tips On A Topic',
    description: 'Provide value-driven tips on any topic of interest.',
  },
];

export const PostGenerationView = () => {
  const router = useRouter();

  const handleCardClick = (id: string) => {
    const path = getPostGenerationMethodPath(id);
    if (path) {
      router.push(path);
    }
  };

  const renderStartMethodsSection = () => (
    <div className="mb-10">
      <div className="grid grid-cols-1 @xl/page:grid-cols-2 @min-[100rem]/page:grid-cols-4 gap-4">
        {startMethodItems.map((item) => (
          <Card
            className="h-full gap-0 py-0 transition-shadow hover:shadow-md hover:ring-(--card-accent)"
            style={{ '--card-accent': item.color } as React.CSSProperties}
            key={item.id}
          >
            <button
              type="button"
              className="block w-full cursor-pointer text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 h-full"
              onClick={() => handleCardClick(item.id)}
            >
              <div className="p-4 flex flex-row items-start gap-3">
                <div
                  className="shrink-0 w-10 h-10 rounded-lg flex items-center justify-center [&_svg]:text-2xl"
                  style={{
                    backgroundColor: `color-mix(in oklab, ${item.color} 10%, transparent)`,
                    color: item.color,
                  }}
                >
                  {item.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <h6 className="text-sm font-medium mb-1">{item.title}</h6>
                  <span className="text-xs text-muted-foreground block">{item.description}</span>
                </div>
              </div>
            </button>
          </Card>
        ))}
      </div>
    </div>
  );

  const renderTemplateSection = () => (
    <div className="mb-4">
      <div className="mb-5">
        <h5 className="tracking-tight font-medium text-base text-muted-foreground mb-1">
          Popular Post Templates
        </h5>
      </div>

      <div className="grid grid-cols-1 @md/page:grid-cols-2 @3xl/page:grid-cols-3 @5xl/page:grid-cols-5 gap-4">
        {templateItems.map((item) => (
          <PostGenerationTemplateCard
            key={item.id}
            templateId={item.id}
            title={item.title}
            description={item.description}
            onClick={() => handleCardClick(item.id)}
          />
        ))}
      </div>
    </div>
  );

  return (
    <div>
      {renderStartMethodsSection()}
      {renderTemplateSection()}
    </div>
  );
};
