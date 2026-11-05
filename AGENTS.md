# svykhoa-admin Agent Configuration Guide

App-specific canon for coding agents operating in the `svykhoa-admin` (admin frontend) project. When
Codex is launched from the parent `production/` runner, also follow its `AGENTS.md`. This file is
self-contained when the repository is opened directly. Dev server runs at `:5174`.

## Core Tech Stack

- **Framework & Build**: React 19, Vite, TypeScript 5.9
- **Routing**: `react-router-dom` v7
- **Styling**: Tailwind CSS v4, Ant Design (`antd` v6)
- **State Management**: `zustand`
- **Forms & Validation**: `react-hook-form`, `zod`
- **HTTP/API**: `axios`
- **Charts**: `chart.js`, `react-chartjs-2`

## Global Design Rules

- All newly generated interactive UI elements MUST respect an 8px border radius using Tailwind (`rounded-lg`).
- Avoid heavy drop shadows. Default to soft, ambient shadows (`shadow-sm` or equivalent custom variable).
- Do not use hardcoded hex colors or arbitrary Tailwind color variables (e.g. `bg-blue-500`). Stick strictly to the global CSS variables defined in Tailwind config/index.css (e.g., `text-primary`, `bg-background`, `border-border`, etc.).

## Code Structure & Architecture

- **Pages**: Divided strictly by authentication context into `src/pages/authentication/` and `src/pages/unauthentication/`. The auth section is further split by functional domains (e.g., `DocumentPage`, `UserPage`).
- **Services**: All API queries via `axios` must be modularized into domain-specific folders inside `src/services/` (e.g., `src/services/User/`).
- **Store**: Minimal, focused state slices using `zustand` located in `src/store/`.
- **Typing & Formatting**: Follow existing `eslint.config.js` and `.prettierrc`. Enforce `import type` for TypeScript types (`@typescript-eslint/consistent-type-imports`).

## Always Do (admin-specific — differs from svykhoa-client)

- **Axios directly, NO TanStack Query.** Unlike `svykhoa-client`, admin does not use a query cache — services in `src/services/<Domain>/` are called directly; manage loading/error yourself and keep state in `src/store/` (zustand). Don't introduce TanStack Query to match client.
- **antd v6** (client is on v5). Component APIs can differ between the two majors — verify against v6 when you copy a pattern from client.
- **`ProtectedRoute` only checks logged-in, NOT role.** It is not a security boundary — real authorization is enforced server-side. Never rely on FE route guards for access control.
- **Cross-project awareness.** When the API contract changes on `svykhoa-server`, update the matching service + model/type here to stay in sync.
- **Verify** by exercising the path in the running app (`:5174`), not just typecheck.

## Detailed local rule docs

Before changing the matching area, read the relevant file under `.agents/rules/`:

- `architecture.md` for routes, pages, services, stores, components, and layouts.
- `design-system.md` for UI shape, shadow, color, Tailwind, and Ant Design conventions.
- `tech-stack.md` before adding or replacing a dependency.
- `testing-and-formatting.md` for Prettier, ESLint, TypeScript, and React Refresh constraints.

These Markdown files are agent guidance, not Codex command-policy `.rules` files.

## Behavioral guidelines

- **Think before coding.** State assumptions; surface multiple interpretations; prefer the simpler
  approach and say so.
- **Simplicity first.** Minimum code; no speculative abstraction or unrequested flexibility.
- **Surgical changes.** Touch only what the request needs; match existing style; don't refactor
  working code the change doesn't require. Remove only the imports/variables your change orphaned.
- **Verify.** Admin has no test runner (`package.json` scripts: `lint`, `build`, `format:check`) —
  verify with `npm run lint` + `npm run build` and by exercising the path at `:5174`.

<!-- gitnexus:start -->

# GitNexus — Code Intelligence

This project is indexed by GitNexus as **svykhoa-admin** (2872 symbols, 5336 relationships, 177 execution flows). Use the GitNexus MCP tools to understand code, assess impact, and navigate safely.

> If any GitNexus tool warns the index is stale, run `npx gitnexus analyze` in terminal first.

## Always Do

- **MUST run impact analysis before editing any symbol.** Before modifying a function, class, or method, run `gitnexus_impact({target: "symbolName", direction: "upstream"})` and report the blast radius (direct callers, affected processes, risk level) to the user.
- **MUST run `gitnexus_detect_changes()` before committing** to verify your changes only affect expected symbols and execution flows.
- **MUST warn the user** if impact analysis returns HIGH or CRITICAL risk before proceeding with edits.
- When exploring unfamiliar code, use `gitnexus_query({query: "concept"})` to find execution flows instead of grepping. It returns process-grouped results ranked by relevance.
- When you need full context on a specific symbol — callers, callees, which execution flows it participates in — use `gitnexus_context({name: "symbolName"})`.

## Never Do

- NEVER edit a function, class, or method without first running `gitnexus_impact` on it.
- NEVER ignore HIGH or CRITICAL risk warnings from impact analysis.
- NEVER rename symbols with find-and-replace — use `gitnexus_rename` which understands the call graph.
- NEVER commit changes without running `gitnexus_detect_changes()` to check affected scope.

## Resources

| Resource                                       | Use for                                  |
| ---------------------------------------------- | ---------------------------------------- |
| `gitnexus://repo/svykhoa-admin/context`        | Codebase overview, check index freshness |
| `gitnexus://repo/svykhoa-admin/clusters`       | All functional areas                     |
| `gitnexus://repo/svykhoa-admin/processes`      | All execution flows                      |
| `gitnexus://repo/svykhoa-admin/process/{name}` | Step-by-step execution trace             |

## CLI

| Task                                         | Read this skill file                                        |
| -------------------------------------------- | ----------------------------------------------------------- |
| Understand architecture / "How does X work?" | `.claude/skills/gitnexus/gitnexus-exploring/SKILL.md`       |
| Blast radius / "What breaks if I change X?"  | `.claude/skills/gitnexus/gitnexus-impact-analysis/SKILL.md` |
| Trace bugs / "Why is X failing?"             | `.claude/skills/gitnexus/gitnexus-debugging/SKILL.md`       |
| Rename / extract / split / refactor          | `.claude/skills/gitnexus/gitnexus-refactoring/SKILL.md`     |
| Tools, resources, schema reference           | `.claude/skills/gitnexus/gitnexus-guide/SKILL.md`           |
| Index, status, clean, wiki CLI commands      | `.claude/skills/gitnexus/gitnexus-cli/SKILL.md`             |

<!-- gitnexus:end -->
