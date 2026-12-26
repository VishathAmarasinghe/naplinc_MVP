import { POST_QUALITY_METRICS } from './postGeneration.qualityReview.constants';
import { computeOverallScoreNumeric, normalizeLlmQualityReview } from './postGeneration.qualityReview.schema';

function baseMetric(metricId: string, score: number | null) {
  return {
    metricId,
    score,
    naReason: score === null ? 'No call to action by design.' : undefined,
    summary: `Summary for ${metricId}.`,
    strengths: ['Concrete strength tied to draft.'],
    improvements: score !== null && score < 8 ? ['Tighten one paragraph for scanning.'] : [],
    confidence: 'high' as const,
  };
}

function validLlmPayload() {
  return {
    overallSummary: 'Strong draft with room to sharpen the hook.',
    metrics: POST_QUALITY_METRICS.map((m, i) =>
      baseMetric(m.id, i === POST_QUALITY_METRICS.length - 1 ? null : 7 + (i % 3))
    ),
  };
}

try {
  const out = normalizeLlmQualityReview(validLlmPayload(), {
    model: 'gpt-test',
    postTextSha256: 'abc',
  });
  if (out.metrics.length !== POST_QUALITY_METRICS.length) {
    throw new Error('Expected full metric set');
  }
  const expectedMean = computeOverallScoreNumeric(out.metrics);
  if (Math.abs(out.overallScore - expectedMean) > 0.0001) {
    throw new Error(`Overall mismatch: ${out.overallScore} vs ${expectedMean}`);
  }

  const both = validLlmPayload();
  both.metrics[0] = { ...both.metrics[0], score: 7, naReason: 'A remark.' };
  const kept = normalizeLlmQualityReview(both, { model: 'gpt-test', postTextSha256: 'abc' }).metrics[0];
  if (kept.score !== 7 || kept.naReason !== null) throw new Error('Expected the score to count');

  try {
    const dup = validLlmPayload();
    dup.metrics[4] = { ...dup.metrics[0], summary: 'Duplicate metric row.' };
    normalizeLlmQualityReview(dup, { model: 'gpt-test', postTextSha256: 'abc' });
    throw new Error('Expected duplicate metric failure');
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (!msg.includes('Duplicate metricId')) throw e;
  }

  console.log('postGeneration.qualityReview.schema.spec: ok');
} catch (e) {
  console.error(e);
  process.exit(1);
}
