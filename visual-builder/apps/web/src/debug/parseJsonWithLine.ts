type Result = { ok: true; value: unknown } | { ok: false; message: string };

class Stop {
  constructor(readonly at: number) {}
}

/** Finds where JSON goes wrong: browsers word and place JSON.parse errors differently, so this scans it itself. */
function errorAt(text: string): number {
  let i = 0;
  const n = text.length;
  const stop = (): never => {
    throw new Stop(i);
  };
  const ws = () => {
    while (i < n && ' \t\n\r'.includes(text[i]!)) i++;
  };
  const expect = (ch: string) => {
    ws();
    if (text[i] !== ch) stop();
    i++;
  };
  const string = () => {
    i++; // opening quote
    while (i < n) {
      const c = text[i]!;
      if (c === '"') return void i++;
      if (c === '\\') {
        i++;
        if (text[i] === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 1, i + 5))) stop();
          i += 5;
        } else if (i < n && '"\\/bfnrt'.includes(text[i]!)) i++;
        else stop();
        continue;
      }
      if (c < ' ') stop();
      i++;
    }
    stop();
  };
  const value = (): void => {
    ws();
    const c = text[i];
    if (c === '{') {
      i++;
      ws();
      if (text[i] === '}') return void i++;
      for (;;) {
        ws();
        if (text[i] !== '"') stop();
        string();
        expect(':');
        value();
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === '}') return void i++;
        stop();
      }
    }
    if (c === '[') {
      i++;
      ws();
      if (text[i] === ']') return void i++;
      for (;;) {
        value();
        ws();
        if (text[i] === ',') { i++; continue; }
        if (text[i] === ']') return void i++;
        stop();
      }
    }
    if (c === '"') return string();
    const num = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
    num.lastIndex = i;
    const m = num.exec(text);
    if (m && m[0] !== '-') return void (i += m[0].length);
    for (const word of ['true', 'false', 'null']) if (text.startsWith(word, i)) return void (i += word.length);
    stop();
  };
  try {
    value();
    ws();
    if (i < n) stop();
  } catch (e) {
    if (e instanceof Stop) return e.at;
    throw e;
  }
  return n;
}

/** JSON.parse, with failures as "Line 4: Unexpected token }". */
export function parseJsonWithLine(text: string): Result {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    const at = errorAt(text);
    const line = text.slice(0, at).split('\n').length;
    return { ok: false, message: `Line ${line}: ${at >= text.length ? 'Unexpected end of JSON' : `Unexpected token ${text[at]}`}` };
  }
}
