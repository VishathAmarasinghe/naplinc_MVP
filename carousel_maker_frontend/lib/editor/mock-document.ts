import type { EditorSlide } from './types';

/** Placeholder carousel for frontend-only editor layout. */
export const MOCK_SLIDES: EditorSlide[] = [
  {
    id: 'slide-intro',
    category: 'intro',
    type: 'intro_standard',
    order: 0,
    content: {
      tagline: 'And you will read this last',
      title:
        'You will read <span style="color:var(--slide-accent)">this</span><br>first',
      paragraph: 'Then you will read this.',
      swipeLabel: 'Swipe',
    },
  },
  {
    id: 'slide-1',
    category: 'middle',
    type: 'middle_text',
    order: 1,
    content: {
      title: 'Amazing title here!',
      paragraph: 'A message that will leave viewers wanting more.',
      showCounter: true,
    },
  },
  {
    id: 'slide-2',
    category: 'middle',
    type: 'middle_text',
    order: 2,
    content: {
      title: 'Another strong point',
      paragraph: 'Keep the story moving with clear, scannable copy on every slide.',
      showCounter: true,
    },
  },
  {
    id: 'slide-3',
    category: 'middle',
    type: 'middle_text',
    order: 3,
    content: {
      title: 'Build momentum',
      paragraph: 'Each slide should earn the next swipe from your audience.',
      showCounter: true,
    },
  },
  {
    id: 'slide-outro',
    category: 'outro',
    type: 'outro_standard',
    order: 4,
    content: {
      tagline: 'Before you go',
      title: 'Thanks for reading',
      paragraph: 'Add your CTA, link, or follow prompt here.',
      swipeLabel: 'Follow',
    },
  },
];
