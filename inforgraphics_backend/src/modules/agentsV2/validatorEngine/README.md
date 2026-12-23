# Validator Engine (Phase 4)

Deterministic layout validation — no LLM.

## API

```typescript
validateLayoutDocument({
  document,
  mode: "section" | "full",
  context?: { sectionId, subgrid, iconPrefix, layoutPatternId },
});
```

Returns structured `{ valid, errors[], warnings[], fixes[] }`.

## Subsystems

- Grid constraints (12×24, subgrid bounds)
- Collision detection (occupancy matrix)
- Schema / node tree rules
- Component contracts (stat-card rows)
- Icon prefix validation

## Fix layer

- `suggestFixes` — machine-readable fix hints
- `autoRecoverSection` — safe clamp/sanitize (no overlap shifting)
