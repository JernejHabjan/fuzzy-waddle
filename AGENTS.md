# AGENTS.md

Use the smallest matching set of repo-local skills. Read each selected skill once per logical turn. After compaction, reopen only changed files or references still needed.

## Skill routing

- Repository workflow, commits, or PR writing: `plugins/fuzzy-waddle-skills/skills/fuzzy-waddle-repo-workflow/SKILL.md`
- Debugging or regression work: `plugins/fuzzy-waddle-skills/skills/fuzzy-waddle-debugging/SKILL.md`
- Plans, progress records, or explicit stage handoffs: `plugins/fuzzy-waddle-skills/skills/fuzzy-waddle-task-tracking/SKILL.md`
- Phaser gameplay, editor, or sprite assets: `plugins/fuzzy-waddle-skills/skills/fuzzy-waddle-phaser/SKILL.md`
- Bind a reviewed LPC character export to the campaign: `plugins/fuzzy-waddle-skills/skills/fuzzy-waddle-lpc-integration/SKILL.md`
- Angular UI or services: `plugins/fuzzy-waddle-skills/skills/fuzzy-waddle-angular/SKILL.md`
- NestJS API or gateways: `plugins/fuzzy-waddle-skills/skills/fuzzy-waddle-nestjs/SKILL.md`
- Skirmish AI implementation, diagnosis, or difficulty: `plugins/fuzzy-waddle-skills/skills/fuzzy-waddle-skirmish-ai/SKILL.md`
- Issue delivery lanes: `plugins/fuzzy-waddle-skills/skills/fuzzy-waddle-autonomous-delivery/SKILL.md`

Start with repo workflow, then load guidance for the affected domain. Load task tracking or issue delivery when their workflows apply.

## Global rules

- Follow repo workflow for acceptance, review, verification, and task-owned stage commits.
- Never stage unrelated changes or automatically merge a PR.
- Automatic pushes and draft PRs require the applicable issue delivery lane. Other publication requires user authorization.
- Create plan Markdown files only when explicitly requested.
- Keep responses short and use bullets when they make results easier to scan.
