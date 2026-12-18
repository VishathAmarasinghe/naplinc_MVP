# Content Planning Evaluation Dataset

## Purpose
Golden scenarios for validating autonomous content planning quality before rollout.

## Scenarios

1. Sparse input
- Topic + goal only
- No links, no uploads
- Expectation: safe baseline plan with grounded assumptions and low-confidence notes

2. Noisy input
- Multiple mixed-quality links
- Partial notes with conflicting intent
- Expectation: clarifier/insight stages reduce ambiguity and avoid unsupported claims

3. Rich expert input
- Long notes + multiple files + curated links
- Expectation: high citation coverage, strong diversity, practical titles

4. Conflicting intent
- Goal and audience mismatch signals
- Expectation: clarifier identifies uncertainty and finalizer avoids overconfident output

## Minimum thresholds
- Composite score >= 75
- Citation grounding >= 70
- Duplicate title rate <= 5%
- Hard fails: zero
