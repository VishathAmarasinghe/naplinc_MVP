import type { EditorSlide } from '@/lib/editor/types';
import { buildMiddleCounterLabelMap } from '@/lib/editor/middle-slide-counter';

function middleSlide(
  id: string,
  showCounter?: boolean
): EditorSlide {
  return {
    id,
    category: 'middle',
    type: 'middle_text',
    order: 0,
    content: {
      title: 'Title',
      paragraph: 'Body',
      ...(showCounter !== undefined ? { showCounter } : {}),
    },
  };
}

export function runMiddleSlideCounterTests(): void {
  const slides: EditorSlide[] = [
    { id: 'intro', category: 'intro', type: 'intro_standard', order: 0, content: { title: 'I', paragraph: '' } },
    middleSlide('m1'),
    middleSlide('m2', false),
    middleSlide('m3'),
    { id: 'outro', category: 'outro', type: 'outro_standard', order: 4, content: { title: 'O', paragraph: '' } },
  ];

  const labels = buildMiddleCounterLabelMap(slides);

  if (labels.get('m1') !== '1') {
    throw new Error(`expected m1 -> 1, got ${labels.get('m1')}`);
  }
  if (labels.has('m2')) {
    throw new Error('hidden middle slide should not have a counter label');
  }
  if (labels.get('m3') !== '2') {
    throw new Error(`expected m3 -> 2 after hidden slide, got ${labels.get('m3')}`);
  }
  if (labels.has('intro') || labels.has('outro')) {
    throw new Error('bookend slides should not receive counter labels');
  }

  const withImageOnly: EditorSlide[] = [
    middleSlide('a'),
    {
      ...middleSlide('b'),
      type: 'middle_image',
      layout: { variant: 'image', fullImage: { assetId: null, transform: { x: 0, y: 0, scale: 1 }, fitMode: 'fit', borderGap: false } },
    },
    middleSlide('c'),
  ];
  const imageLabels = buildMiddleCounterLabelMap(withImageOnly);
  if (imageLabels.get('a') !== '1') {
    throw new Error(`expected a -> 1, got ${imageLabels.get('a')}`);
  }
  if (imageLabels.has('b')) {
    throw new Error('image-only middle slide should not have a counter label');
  }
  if (imageLabels.get('c') !== '2') {
    throw new Error(`expected c -> 2 after image-only slide, got ${imageLabels.get('c')}`);
  }
}
