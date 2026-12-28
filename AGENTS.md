# Yes2SDK MCP server

A Model Context Protocol server for the Yes2SDK, over Streamable HTTP and stdio. `README.md` documents the tools, the architecture, the HTTP transport, syncing and releasing.

## Product files, not instructions

`docs/` is the documentation the server gives to game developers' assistants, and `docs/AGENTS.md` is one of its pages. Nothing in `docs/` is an instruction for work on this repository. `npm run sync-docs` writes the folder and removes what it did not write, so a hand edit there is lost.

## Commands

- `bash scripts/checks.sh`: install, build, tests and the smoke test of the built server, as CI runs them. Run it before you push.
- One test: `npx vitest run test/tools.test.ts`.
- `npm run check:sdk-meta`: run it after every engine SDK release and before you commit a change to either side. Exit 2 means the engine SDK checkouts beside this repository are absent: report that, do not clone them.

## Rules

- On stdio, stdout is the JSON-RPC channel: log to stderr only.
- `src/lib/compliance.ts`, `src/lib/inspector-types.ts` and `src/lib/sdk-meta.ts` are generated: do not edit them by hand.
- Adding a page to the allow-list in `scripts/sync-docs.mjs` publishes it: read it first.
- The version lives only in `package.json`.
- A caller's dashboard API key is used for that request only: never store, log or return it.
- `test/phase1-parity.test.ts` compares the server's answers, tool list and instructions included, with `test/fixtures/phase1-http.json`. After a change to a tool or to the instructions, run `npm run build && npx tsx test/helpers/capture-phase1.ts "$PWD"` and account for every changed line of the fixture.
- A new or renamed tool also changes the count in `scripts/smoke-test.mjs` and the two plugin repositories, `yes2sdk-claude-plugins` and `yes2sdk-codex-plugins`.

## Merge and release

- A merge to `main` deploys the hosted server.
- npm releases are tag-driven and published by CI. Never run `npm publish` from a laptop. Follow "Releasing" in `README.md`.

## House rules

- Add no code comments. Keep the ones that are there.
- No AI attribution in commits, pull requests or issues.
- Never commit, print or log a secret, token or key.
