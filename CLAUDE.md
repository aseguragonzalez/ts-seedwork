# CLAUDE.md

`@aseguragonzalez/ts-seedwork`: DDD/CQRS building blocks published to npm. Every export is a public contract for the
projects that depend on it.

## Environment and checks

Run npm commands inside the devcontainer (`devcontainer up --workspace-folder .`, then
`devcontainer exec --workspace-folder . npm run <script>`): it pins the Node.js version CI uses, and other machines
may have no usable host toolchain. `git` and `gh` run on the host.

- CI (`.github/workflows/quality.yml`) runs `audit`, `lint`, `format:check`, `type:check`, `test:coverage` and `build`
  on Node.js 22 and 26; run the same before opening a pull request.
- Jest transpiles with `@swc/jest` and does not type-check: type errors in `tests/` only show in `npm run type:check`.
- No git hooks are committed (there is no `.husky/`), so nothing checks commit messages or formatting before CI.
- Before adding an npm `overrides` entry, a Dependabot `ignore` rule or an `audit-ci.jsonc` allowlist entry, read
  `.github/SECURITY_EXCEPTIONS.md`: each mechanism has its own staleness check.

## Architecture and standards

The shipped docs are the source of truth: `docs/best-practices.md`, `docs/coding-standards.md`,
`docs/component-reference.md`, `docs/architecture.md`, and `docs/examples/bank-account/` as the reference
implementation. The `claude-plugin/` skill indexes them for consuming projects. A public API change updates
`docs/component-reference.md`, and the example when it adds a building block.

## Releases

semantic-release publishes on every push to `main` and commits the version and `CHANGELOG.md` itself; don't edit them.
`main` only squash-merges, so the pull request title is the commit semantic-release reads. Pick its type by what
reaches npm (`package.json` `files`):

- `fix:` / `feat:`: `src/` behaviour changed.
- `fix:`: shipped docs changed (`docs/*.md`, `docs/examples/`), so they get a patch release.
- `docs:`: `README.md`, `CLAUDE.md`, or `docs/` files the package doesn't ship (such as `docs/.vitepress/`).
  `README.md` ships too, but the plugin skill doesn't read it and a README-only change goes out with the next release.
- `chore:` for `.claude/` and `claude-plugin/` (not shipped); `ci:`, `test:`, `refactor:` don't release either.
  `perf:` releases a patch.
- `fix(deps)`, `fix(deps-dev)`, `perf(deps)` and `perf(deps-dev)` don't release (`.releaserc.json`).

The "API surface check" job diffs `dist/*.d.ts` against `main` and reads the branch's commit messages
(`git log origin/main..HEAD`), not the title: an added export needs a `feat:` commit; a removed export or changed
signature needs a `feat!:` commit or a `BREAKING CHANGE` footer (`fix!:` alone fails). Give the title the same type so
the release matches.

A breaking change doesn't release as major today: `.releaserc.json` uses the default `angular` preset, which ignores
`!` in `feat!:`, and the squash commit has no body, so a `BREAKING CHANGE` footer never reaches `main`. Ask the
maintainer before merging one.

Bump `claude-plugin/.claude-plugin/plugin.json` `version` whenever the skill changes: installed plugins are cached by
version.
