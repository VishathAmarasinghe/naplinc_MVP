import { createDefaultCarouselDocument } from '@/lib/editor/carousel-document/defaults';
import {
  createDefaultIntroLayout,
  DEFAULT_SWIPE_PLACEMENT,
  getIntroLayout,
  switchIntroLayoutVariant,
} from '@/lib/editor/carousel-document/intro-layout';
import {
  mapImageSideToTextAlign,
  resolveSlideLayout,
  shouldShowHandlePersonalAvatar,
} from '@/lib/editor/layout-engine/resolve-slide-layout';

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function runLayoutEngineTests() {
  assert(mapImageSideToTextAlign('center') === 'center', 'center align');
  assert(mapImageSideToTextAlign('right') === 'left', 'right image -> left text');
  assert(mapImageSideToTextAlign('left') === 'right', 'left image -> right text');

  const doc = createDefaultCarouselDocument();
  const intro = doc.slides.find((s) => s.category === 'intro')!;
  intro.layout = createDefaultIntroLayout('headshot');
  const headshotLayout = getIntroLayout(intro);
  assert(headshotLayout.variant === 'headshot', 'headshot variant');
  assert(
    shouldShowHandlePersonalAvatar(doc, intro) === false,
    'hide handle avatar on headshot intro'
  );

  intro.layout = createDefaultIntroLayout('standard');
  assert(shouldShowHandlePersonalAvatar(doc, intro) === true, 'show avatar on standard');

  doc.theme.typography.textAlign = 'center';
  intro.type = 'intro_image';
  intro.layout = createDefaultIntroLayout('image');
  const imageLayout = getIntroLayout(intro);
  if (imageLayout.variant === 'image') {
    imageLayout.heroImage.side = 'right';
  }
  assert(
    resolveSlideLayout(doc, intro.id).textAlign === 'center',
    'global text align applies on image intro'
  );

  const middle = doc.slides.find((s) => s.category === 'middle');
  if (middle) {
    doc.theme.typography.textAlign = 'right';
    assert(
      resolveSlideLayout(doc, middle.id).textAlign === 'right',
      'global text align applies on middle slides'
    );
  }

  doc.branding.personal.orientation = 'top';
  intro.type = 'intro_standard';
  intro.layout = createDefaultIntroLayout('standard');
  const standardLayout = getIntroLayout(intro);
  standardLayout.swipePlacement = 'bottom_left';
  intro.layout = standardLayout;
  assert(resolveSlideLayout(doc, intro.id).swipePlacement === 'bottom_left', 'swipe override');

  const resetLayout = getIntroLayout(intro);
  delete resetLayout.swipePlacement;
  intro.layout = resetLayout;
  assert(
    resolveSlideLayout(doc, intro.id).swipePlacement === DEFAULT_SWIPE_PLACEMENT,
    'swipe default'
  );

  const headshotSetup = createDefaultIntroLayout('headshot');
  if (headshotSetup.variant === 'headshot') {
    headshotSetup.headshot.sizePercent = 72;
    headshotSetup.swipePlacement = 'before_content';
  }
  intro.layout = headshotSetup;
  const toBasic = switchIntroLayoutVariant(intro, 'standard');
  intro.type = toBasic.type;
  intro.layout = toBasic.layout;
  intro.introVariantCache = toBasic.introVariantCache;
  assert(getIntroLayout(intro).variant === 'standard', 'switched to basic');

  const backHeadshot = switchIntroLayoutVariant(intro, 'headshot');
  assert(backHeadshot.layout.variant === 'headshot', 'back to headshot');
  if (backHeadshot.layout.variant === 'headshot') {
    assert(
      backHeadshot.layout.headshot.sizePercent === 72,
      'headshot settings restored from cache'
    );
    assert(
      backHeadshot.layout.swipePlacement === 'before_content',
      'swipe carried across variant switch'
    );
  }
}

if (typeof process !== 'undefined' && process.env.NODE_ENV === 'test') {
  runLayoutEngineTests();
}

export { runLayoutEngineTests };
