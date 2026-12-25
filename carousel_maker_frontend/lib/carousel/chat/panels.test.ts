import { readdirSync, readFileSync } from 'node:fs';
import { CHAT_TOOLS, type ChatToolName } from '@vb/schema';
import { expect, test } from 'vitest';

/**
 * Every function of the panels, menus and keys beside the chat (docs/carousel-frontend-plan.md 5.10 B): with the tool that does
 * the same in a message, or the reason why it is only for the hand. A panel that uses something new fails here until it stands
 * in one of the three lists.
 */

const IN_CHAT: Partial<Record<ChatToolName, string>> = {
  restyle: 'alternate change looks recolor setColor setField setLook setRoleFont setWhole toggleLine',
  background: 'addLayer addPictureBehind changeLayer moveLayer removeLayer setBackground',
  add_part: 'addDecoration addEmoji addIcon addPicture addShape addTextToType addWords putAt startTyping',
  arrange: 'addPair align backToPlace duplicate group linkTo mirror nudgeBy placeAt putStyle replacePicture setFilling setHidden setIconColor setOver setPinned shiftLayer sizeTo spread startMove startPainting startSize startTurn toLayer turnTo ungroup',
  apply_edit: 'deleteParts rename setBorder setDrawnColor setFill setList setPadding setRadius setStroke startCropDrag startCropping styleWords typeDrawn',
  brand: 'putMyBrand setForm showOn showSign takeMyLook',
  use_template: 'takeLook askPlan',
  make_readable: 'makeReadable',
  write_post_text: 'savePost writePost',
  edit_slides: 'addSlide deleteSlide duplicateSlide moveSlide',
  undo_last_version: 'doUndo undo',
};

const ONLY_BY_HAND: Record<string, string> = {
  'saveKit setKitPicture runBrand': 'The brand is entered once, by the person it belongs to. The chat uses it and never writes it.',
  'chooseFile uploadPicture pickPictureFor': 'A file comes from the computer of the user. In the chat they send it with the message.',
  takePlan: 'Words that go into other slides are looked at first: the chat opens the view, the user decides there.',
  surpriseMe: 'Chance. The chat has a reason for what it chooses, and does it with restyle.',
  'copyParts pasteParts onCopy onPaste startCopy canPaste': 'The clipboard. The chat copies with arrange (duplicate, slides) and edit_slides.',
  'redo doRedo': 'It brings back what the user has just undone; the chat makes the change again when it is asked to.',
  restoreVersion: 'An older version is chosen from the list, by its picture.',
  renameLocal: 'The name of the project is not on the slides.',
  newCarousel: 'Another carousel is another conversation; the chat offers it with a button.',
  'redrawInChat fixInChat askAboutText': 'It is a message to the chat itself.',
  setEffect: 'The agents get text effects after the paid test of phase 3, so that the instructions tested there are the ones that were read.',
  takeForAll: 'The chat changes all slides at once with restyle and apply_edit; it needs no question afterwards.',
  fixProblems: 'A repair the server tried and found good. In the chat the agent has the same checks and repairs what it changed itself.',
  leaveProblem: 'Only the user knows that something is meant to be so. No slide changes.',
  exportAs: 'The files go to the computer of the user.',
  acceptTexts: 'The user answers for words that no fact supports. An agent must not do it for them.',
};
/** One function does both, and the chat has only one half of it. */
const HALF = { setPinned: 'The chat locks. Only the user unlocks: the padlock is their word against every agent.' };

/** Reads, shows, or moves around in the editor: nothing on the slides changes. */
const NO_CHANGE = `
  SHAPES SIGNS SIGN_NAME ZOOMS DEFAULT_MARGIN FILTERS above activeDoc api around askInChat alternateOf boxLook boxOf canGoOver canMirror canPutStyle canType chainNow choose closeProject connectionIsBack
  contains cropOf deeper design dismiss docOf drawnColors elementFor elementOf endGesture endMarquee entriesNow fieldFor fillTarget fillingOf filtered fixedColors fontOptions forSlide formNow frameOf goBy goTo handlesOf
  hasLine inGesture inside isBehind isDrawnText isElementNode isGroup isPicture isPinned isShifted isText keepTyping kindOf learnIcons linkOf loadBrand loadTemplates lookAgain lookForChanges lookOf mountSlide
  nameAll nameOf nodeOf notify onKeyDown onSlide openPanel openProject pageNow partsNow pick pointing pointingAt patternInside readyPattern readyTexture redraw refreshFrame select selectAll selectGround setZoom settleGestures
  shownOn siblings signOn slideHtml slidesOf startMarquee stepGesture stepMarquee stopCropping stopTyping strokeOf styleKind styleOfWords swatches tagName toggle tokensNow touches useBrand useCarousel useChat useFontsOf useLive
  useReading useExport useSame canFix closeExport copyText cornersOf fileName linesOf onlyHere openExport openProblems openTexts preview showOnSlide showProblem signOf useTemplates useStage useUi valuesOf withGroup withTexture`;

const words = (s: string) => s.split(/\s+/).filter(Boolean);
/** What the panels, the menus and the keys import from the hands and from the editor. */
function used(): string[] {
  const root = new URL('../../../', import.meta.url);
  const files = [...readdirSync(new URL('components/carousel/', root)).filter((f) => f.endsWith('.tsx')).map((f) => `components/carousel/${f}`), 'lib/carousel/menu.ts', 'lib/carousel/keys.ts'];
  const names = files.flatMap((f) => [...readFileSync(new URL(f, root), 'utf8').matchAll(/^import (?!type)\{([^}]*)\} from '([^']+)'/gm)]
    .filter(([, , from]) => /^@vb\/(hands|ops)$|^@\/lib\/carousel\//.test(from!) || (f.startsWith('lib/') && from!.startsWith('./')))
    .flatMap(([, list]) => list!.split(',').map((n) => n.trim()).filter((n) => n && !n.startsWith('type ')).map((n) => n.split(' as ')[0]!)));
  return [...new Set(names)].sort();
}

test('every function of the panels has a tool of the chat, or a reason why not', () => {
  const lists = [...Object.values(IN_CHAT).flatMap(words), ...Object.keys(ONLY_BY_HAND).flatMap(words), ...words(NO_CHANGE)];
  expect(lists.filter((n, i) => lists.indexOf(n) !== i), 'in two lists').toEqual([]);
  expect(used().filter((n) => !lists.includes(n)), 'in no list: give the chat a tool for it, or say why not').toEqual([]);
  expect(lists.filter((n) => !used().includes(n)), 'no panel uses it any more').toEqual([]);
  for (const tool of Object.keys(IN_CHAT)) expect(CHAT_TOOLS).toContain(tool);
  for (const [name, reason] of [...Object.entries(ONLY_BY_HAND), ...Object.entries(HALF)]) expect(reason.length, name).toBeGreaterThan(20);
});
