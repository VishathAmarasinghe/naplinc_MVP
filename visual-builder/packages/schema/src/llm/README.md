Model-output schemas use `.nullable()`, never `.optional()` or `.default()` (OpenAI strict structured outputs need every field present); every schema here gets a test that `findOptionalFields(s)` is `[]`.
Free-form values are JSON strings (`valueJson`) parsed and validated by code, not open objects.
