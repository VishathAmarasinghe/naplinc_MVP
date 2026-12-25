import { expect, test } from 'vitest';
import { paragraphsOf, wordsOfParagraph } from './start.ts';

test('empty lines part the slides; without any every line is one', () => {
  expect(paragraphsOf('One\r\nmore\r\n \r\n\r\nTwo\n')).toEqual(['One\nmore', 'Two']);
  expect(paragraphsOf('One\nTwo\n\u200B')).toEqual(['One', 'Two']);
  expect(paragraphsOf(' \n ')).toEqual([]);
});

const read = (text: string) => { const { words } = wordsOfParagraph(text, undefined); return [words.head?.text, words.units.map((u) => u.text.text)]; };
test('the first line or first short sentence is the title, lines with a sign are points, and no word is lost', () => {
  expect(read('Write it down\nTimes first.')).toEqual(['Write it down', ['Times first.']]);
  expect(read('Write it down. Then talk about causes with everybody who was there on that day.')).toEqual(['Write it down.', ['Then talk about causes with everybody who was there on that day.']]);
  expect(read('Before you start\n- a plan\n2) an owner')).toEqual(['Before you start', ['a plan', 'an owner']]);
  expect(read('- a plan\n- an owner')).toEqual([undefined, ['a plan', 'an owner']]);
  const long = 'this sentence has no end that comes early enough to be a title, and it goes on for quite a while without one';
  expect(read(long)).toEqual([undefined, [long]]);
});
