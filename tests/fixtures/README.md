# Provider fixtures

Sanitised, deterministic payloads used by unit/integration tests. They are shaped exactly like the provider docs but
contain **no real PII, keys or live identifiers**.

- `hepaid/` — derived from https://hepaid-docs.tobee.dev/openapi/product.json and event samples. Files marked
  `"source": "docs-sample"` contain the documented example payload; files marked `"source": "synthetic"` were built
  from documented field lists and are schema-accurate but not a captured live response.
- `dojah/` — derived from https://docs.dojah.io/ API reference and sandbox test values. All identities are sandbox
  mock values.

When a live sandbox call is finally made, replace/add captured responses here (after stripping headers, keys and any
non-sandbox PII) so the contract tests track reality.
