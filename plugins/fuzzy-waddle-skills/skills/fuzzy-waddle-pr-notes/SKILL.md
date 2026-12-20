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


## Screenshots

- When screenshots belong on a PR, use GitHub's [gh-pr-artifact extension](https://github.com/github/gh-pr-artifact). Install it with `gh extension install github/gh-pr-artifact` if needed. PR artifact access is in preview and depends on the authenticated account.
- Create or find the PR first. Write a Markdown report with descriptive image alt text and paths relative to the report. Publish it with `gh pr-artifact publish <pr> --name screenshots --body-file <report.md> --attach <first.png> --attach <second.png>`. Pass one `--attach` per image.
- Use `gh pr-artifact list <pr> --json number,name,url` and `gh pr-artifact view <pr> <artifact-number> --json body` to confirm that the images have uploaded GitHub URLs. Link the artifact from the PR description. If the description needs inline previews, reuse those uploaded URLs.
- Check the publish exit status and read back the artifact body. An artifact can be saved even if an attachment fails. If preview access is unavailable, try GitHub's PR editor to upload the files directly.
