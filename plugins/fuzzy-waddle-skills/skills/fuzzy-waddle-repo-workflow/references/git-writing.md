# Commit messages and pull requests

## Commit messages

Read the staged diff and describe only that change. Prefer a short `<type>: <summary>` subject and include a ticket reference when useful. For a requested multi-section draft, use `## Summary` with optional `## Reasons for Change` and `## Notes` sections.

## PR descriptions

- Start with `## Summary` and describe the problem and resulting behavior. Group a broad diff by the responsibilities a reviewer needs to understand. Use the [repository template](../../../../../PULL_REQUEST_TEMPLATE.md) when applicable and omit empty sections.
- Explain significant compatibility and implementation decisions. Use tables when exact variants, defaults, triggers or timings matter. When the PR adds reviewer-facing debug or preview controls, give the option names, runnable examples and availability constraints.
- Include a PR section for checks or verification only when the user requests it. Report check results and closure evidence in the task handoff. Mention a material review limitation in `## Notes` if it affects the reviewer's decision.
- For `gh pr create` or `gh pr edit`, write the Markdown to a UTF-8 file and pass `--body-file`. In PowerShell, use a single-quoted here-string to preserve backticks. Read the body back with `gh pr view <number> --json body -q .body` and check headings, bullets, code spans and line breaks.


## Screenshots

- When screenshots belong on a PR, use GitHub's [gh-pr-artifact extension](https://github.com/github/gh-pr-artifact). Install it with `gh extension install github/gh-pr-artifact` if needed. PR artifact access is in preview and depends on the authenticated account.
- Create or find the PR first. Write a Markdown report with descriptive image alt text and paths relative to the report. Publish it with `gh pr-artifact publish <pr> --name screenshots --body-file <report.md> --attach <first.png> --attach <second.png>`. Pass one `--attach` per image.
- Use `gh pr-artifact list <pr> --json number,name,url` and `gh pr-artifact view <pr> <artifact-number> --json body` to confirm that the images have uploaded GitHub URLs. Link the artifact from the PR description. If the description needs inline previews, reuse those uploaded URLs.
- Check the publish exit status and read back the artifact body. An artifact can be saved even if an attachment fails. If preview access is unavailable, try GitHub's PR editor to upload the files directly.
