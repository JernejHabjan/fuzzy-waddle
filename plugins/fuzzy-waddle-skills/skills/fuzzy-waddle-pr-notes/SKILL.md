---
name: fuzzy-waddle-pr-notes
description: Use when the user explicitly asks for concise PR notes or a short change summary for this repository.
---

# Fuzzy Waddle PR Notes

## Rules

- Match the level of detail to the scope; keep a small change concise, and explain distinct behaviors in a larger change.
- Lead with the problem and resulting behavior; group a broad summary by meaningful review areas rather than listing files.
- State verification and closure-audit status concisely
- Do not add generic value statements
- Mention follow-up risks only when they matter

## Preferred shape

```md
## Summary
- ...
- ...

## Reasons for Change
- ...

## Notes
- ...
```

## Section rules

- `## Summary` is expected
- For a broad change, use descriptive `###` subsections within `## Summary` when they make independent areas easier to review; explain significant behavior and constraints in each.
- `## Reasons for Change` is optional
- `## Notes` is optional
- Add `## Verification` when verification ran, was blocked, or requires disclosure
- Omit empty sections
- Keep bullets factual and specific; use concise paragraphs when they explain a behavior more clearly.
