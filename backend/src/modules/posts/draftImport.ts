import { HttpError } from '../../shared/http/httpError';
import { POST_TEXT_STORE_MAX } from './postRules';

const DRAFTS_MAX = 100;

export type ImportedDraft = { source: string; text: string };

const refuse = (name: string, reason: string) => new HttpError(400, `${name}: ${reason}`);

/**
 * German Excel writes semicolons. The first row decides: whichever it has more of, outside quotes.
 * With neither there is one column, and a comma in a text is only a comma.
 */
function delimiterOf(content: string): string | null {
  let commas = 0;
  let semicolons = 0;
  let quoted = false;
  for (const char of content) {
    if (char === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (char === '\n') break;
    else if (char === ',') commas += 1;
    else if (char === ';') semicolons += 1;
  }
  if (!commas && !semicolons) return null;
  return semicolons > commas ? ';' : ',';
}

/** RFC 4180: quoted cells may hold separators, line breaks and doubled quotes. */
function parseCsv(name: string, content: string): string[][] {
  const delimiter = delimiterOf(content);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    rows.push([...row, cell]);
    row = [];
    cell = '';
  };

  for (let i = 0; i < content.length; i += 1) {
    const char = content[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (content[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (char === '"' && !cell) quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n') endRow();
    else cell += char;
  }
  if (quoted) throw refuse(name, 'a quotation mark is opened but never closed.');
  if (cell || row.length) endRow();
  return rows;
}

function draftsOfCsv(name: string, content: string): ImportedDraft[] {
  const [header = [], ...rows] = parseCsv(name, content);
  const column = header.findIndex((title) => title.trim().toLowerCase() === 'text');
  if (column < 0) throw refuse(name, 'the first row needs a column with the name "text".');
  return rows.map((row, i) => {
    const source = `${name}, row ${i + 2}`;
    if (row.slice(header.length).some((cell) => cell.trim())) {
      throw refuse(source, 'it has more cells than the first row. Put texts with commas or semicolons in quotation marks.');
    }
    return { source, text: (row[column] ?? '').trim() };
  });
}

/** Drafts from CSV files (one per row) and text files (one per file). Empty ones are left out. */
export function parseDraftFiles(files: { name: string; content: string }[]): ImportedDraft[] {
  const drafts = files
    .flatMap(({ name, content }) => {
      const type = name.toLowerCase().match(/\.(csv|txt|md)$/)?.[1];
      if (!type) throw refuse(name, 'only CSV or text files (.csv, .txt, .md) can be uploaded.');
      if (/[\uFFFD\u0000]/.test(content)) throw refuse(name, 'the file was not saved as UTF-8. Save it again as UTF-8.');
      const clean = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
      return type === 'csv' ? draftsOfCsv(name, clean) : [{ source: name, text: clean.trim() }];
    })
    .filter((draft) => draft.text);

  if (!drafts.length) throw new HttpError(400, 'No drafts were found in these files.');
  if (drafts.length > DRAFTS_MAX) {
    throw new HttpError(400, `These files hold ${drafts.length} drafts. At most ${DRAFTS_MAX} can be uploaded at once.`);
  }
  const tooLong = drafts.find((draft) => draft.text.length > POST_TEXT_STORE_MAX);
  if (tooLong) throw refuse(tooLong.source, 'the text is longer than 10,000 characters.');
  return drafts;
}
