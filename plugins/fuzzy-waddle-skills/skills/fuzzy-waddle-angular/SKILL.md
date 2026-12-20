---
name: fuzzy-waddle-angular
description: Implement or review Fuzzy Waddle Angular components, templates, reactive state, routes, styles, and services.
---

# Fuzzy Waddle Angular

- Use standalone components without an explicit `standalone: true`. Use `ChangeDetectionStrategy.OnPush`, `inject()`, `input()`, `output()`, and template control flow via `@if`, `@for`, and `@switch`.
- Keep state ownership in the feature. Use `computed()` for derived state, `set()` or `update()` for signal writes, and `effect()` for side effects. Check signal and RxJS interop, subscriptions and DI lifetimes. Prefer reactive forms.
- Keep templates simple with relative paths for external templates and styles. Put functions and global-dependent expressions in the component. Keep feature Sass imports and tokens with the component and document non-obvious SCSS block responsibilities.
- New services implement a named contract and provide a stub that implements or satisfies it. Add or update tests for every new or behaviorally changed component or service. Documentation, styling and moves alone do not require test changes.
- Use shared route IDs and entity keys. Use discriminated event payloads when the event determines the shape, especially across the Angular/Phaser boundary.
- Derive feature availability from executable behavior when the feature exposes planned or authored content. Document that boundary with the owning service or contract.
