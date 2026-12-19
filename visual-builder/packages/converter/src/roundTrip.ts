export type Diff = (a: Buffer, b: Buffer) => { diffPixels: number; percent: number };

/** Screenshot the baseline and the converted render and compare their pixels. */
export async function roundTrip(args: { baselineHtml: string; designHtml: string; screenshot: (html: string) => Promise<Buffer>; diff: Diff }): Promise<{ percent: number; diffPixels: number }> {
  const [a, b] = await Promise.all([args.screenshot(args.baselineHtml), args.screenshot(args.designHtml)]);
  const d = args.diff(a, b);
  return { percent: d.percent, diffPixels: d.diffPixels };
}
