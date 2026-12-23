import { IMAGE_SIZES, type ImageAspect, type ImageModelConfig } from '@vb/schema';

/** One picture to make: the model settings from models.json plus the prompt and size. */
export type ImageRequest = { model: string; prompt: string; size: (typeof IMAGE_SIZES)[ImageAspect]; quality: ImageModelConfig['quality']; timeoutMs: number };
/** The picture as PNG, with the token usage when the provider reports it. */
export type ImageAnswer = { png: Buffer; usage?: { input: number; output: number } };
export type ImageImpl = (req: ImageRequest) => Promise<ImageAnswer>;

export const IMAGES_URL = 'https://api.openai.com/v1/images/generations';

type ImagesResponse = { data?: { b64_json?: string }[]; usage?: { input_tokens?: number; output_tokens?: number }; error?: { message?: string } };

/** OpenAI's image endpoint: one PNG per call. An HTTP error carries its status, so the client can tell what is worth a retry. */
export function openAiImage(apiKey: string, fetchImpl: typeof fetch = fetch): ImageImpl {
  return async ({ model, prompt, size, quality, timeoutMs }) => {
    const res = await fetchImpl(IMAGES_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, prompt, size, quality, n: 1, output_format: 'png' }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = (await res.json().catch(() => null)) as ImagesResponse | null;
    if (!res.ok) throw Object.assign(new Error(body?.error?.message ?? `The image request failed (${res.status})`), { status: res.status });
    const b64 = body?.data?.[0]?.b64_json;
    if (!b64) throw new Error('The image answer held no picture');
    const { input_tokens: input, output_tokens: output } = body.usage ?? {};
    return { png: Buffer.from(b64, 'base64'), ...(typeof input === 'number' && typeof output === 'number' && output > 0 ? { usage: { input, output } } : {}) };
  };
}
