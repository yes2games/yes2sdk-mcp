# @yes2games/yes2sdk-mcp

One integration ships your HTML5 game to every supported web game platform. Docs and the checks that catch a rejection before you submit, for AI assistants.

A [Model Context Protocol](https://modelcontextprotocol.io) server for the **Yes2SDK**, reachable
over **Streamable HTTP** (hosted, nothing to install) or **stdio** (local). It speaks to any MCP
client: Claude, Claude Code, Cursor, Windsurf, VS Code Copilot, Cline, Zed, and the rest.

It gives the AI *tools it can run*, not just text it can read — most importantly
`validate_integration`, which lets the AI self-check a game against real platform rejection
rules before upload.

The server calls **no LLM** and is purely a tool provider. The docs and validation tools need no
key. The dashboard tools, which edit games and upload builds, act with the caller's own dashboard API key (see
[Dashboard tools](#dashboard-tools-edit-games-and-upload-builds)).

## Tools

The docs and validation tools below are read-only (`readOnlyHint`); none write to the consumer
filesystem or call the network.

| Tool | Input | What it does |
|------|-------|--------------|
| `get_install_instructions` | `{ engine, platform? }` | Version-pinned install + post-install steps for `unity` \| `defold` \| `js`, plus how to verify the SDK is importable. For `js` that is the `@yes2games/js` npm package, the dev-only mock, the Phaser and three.js helpers, the no-build classic-script path, Vite `base: './'` and `data-yes2-canvas`. Call before generating any SDK code. |
| `detect_sdk` | `{ projectPath }` or `{ files }` | Inspect a project (read-only): engine, whether the SDK is installed, the version, and any install steps still required. For JS it reads the `@yes2games/js` dependency (version from the lockfile), detects Phaser, three.js and Vite, and lists what is still missing (mock, Vite base, canvas marker, loading progress, engine helpers); a `package.json` without the package reports `js` with the package not installed. `projectPath` reads disk (local stdio only); `files` takes the engine-marker files inline, which is how the hosted server sees a project. |
| `search_docs` | `{ query }` | Keyword search across all bundled docs; returns top sections with their doc slug. |
| `get_quickstart` | `{ platform }` | Full quickstart guide for `poki` \| `crazygames` \| `yandex` \| `gamedistribution` \| `youtube` \| `jest`. |
| `get_api_reference` | `{ module }` | Full API reference for one module (`overview`, `lifecycle`, `ads`, `analytics`, `auth`, `banners`, `data`, `errors`, `friends`, `game`, `player`, `score`, `session`, `leaderboard`, `stats`, `iap`, `referrals`, `config`, `review`, `upcoming`). |
| `list_sdk_modules` | `{}` | List all API reference module names. |
| `get_platform_capabilities` | `{ platform?, module? }` | Module × platform support matrix (`Ready` / `Partial` / not offered); optionally filter to one platform column or one module row. |
| `get_platform_requirements` | `{ platform }` | The compliance rules a build must satisfy for a platform, as `id [severity]: description`. For Jest, whose automated rules are pending, it says so and lists the launch checklist as `[manual]` items. |
| `get_compliance_rule` | `{ ruleId }` | One compliance rule by id (e.g. `P-002`): severity, platform, what it checks, and the fix. |
| `troubleshoot` | `{ symptom }` | Map an error string or description to its likely cause and the ordered fix. |
| `validate_integration` | `{ platform, buildPath? \| inline build, eventLogJson? }` | Static build checks and/or behavioral compliance checks (see below). |

### Dashboard tools: edit games and upload builds

These nine call the Yes2 dashboard's machine API (`DASHBOARD_API_URL`, default
`https://dashboard.yes2games.com/api/v1`) with the caller's own API key, so they are
`openWorldHint: true`. They are always listed; with no key they return the setup steps below.

| Tool | Input | What it does |
|------|-------|--------------|
| `list_games` | `{}` | The studio's games, newest first, with each `gameId`. |
| `create_game` | `{ name, engine?, description?, orientation? }` | Creates a game and returns its `gameId`. `engine` is `unity` \| `defold` \| `playcanvas` \| `cocos` \| `vanilla` \| `other`; `orientation` is `portrait` \| `landscape` \| `both`. |
| `prepare_upload` | `{ gameId, version, size, notes?, name?, zipPath? }` | Reserves the version and returns an `uploadId`, an expiry, and a ready-to-run `curl -X PUT --data-binary @<zip> …` to a presigned URL signed to exactly `size` bytes. |
| `finalize_upload` | `{ gameId, uploadId }` | Tells the dashboard the zip is in storage; processing runs after it returns. Idempotent. |
| `get_build_status` | `{ gameId, uploadId }` or `{ gameId, buildId }` | `pending` / `processing` / `ready` / `failed`. When ready: build id, engine, upload warnings, bundle errors and the `inspectorUrl`. |
| `update_game` | `{ gameId, name?, description?, engine?, category?, tags?, orientation?, yandexMetricaCounterId?, jestAutoLoginReminders? }` | `PATCH`es only the fields given (at least one). `null` clears `description`, `engine`, `category` or `yandexMetricaCounterId`; `tags` (up to 20, each up to 50 characters) replaces the list; `category` is up to 100 characters. |
| `set_game_image` | `{ gameId, kind, size, contentType? \| imagePath?, remove? }` | `kind` is `icon` \| `banner`. Prepares a presigned image upload (type from `contentType`, or from `imagePath`'s extension; `size` is the exact byte count) and returns an `uploadId` plus a ready-to-run `curl -X PUT` with no credential in it. PNG, JPEG or WebP, up to 15 MB, no dimension check; the URL lasts 10 minutes. `remove: true` deletes the image through the server instead. |
| `finalize_image_upload` | `{ gameId, uploadId }` | After the PUT, makes the uploaded image the game's icon or banner (finalize within 60 minutes). Idempotent. |
| `rename_build` | `{ gameId, buildId, name }` | Sets a build's display name (up to 100 characters, trimmed); `null` or blank clears it back to the zip file name. |

The flow: zip the build with `index.html` at the zip root → `prepare_upload` (size from
`stat -f%z build.zip` on macOS, `stat -c%s build.zip` on Linux) → run the returned `curl` →
`finalize_upload` → poll `get_build_status` every few seconds until `ready` or `failed`.

**The server never touches the zip or an image.** The `curl` runs on the user's machine and sends the file
straight to storage, so a build never passes through this process. `set_game_image` →
`curl` → `finalize_image_upload` works the same way for an icon or banner, with the same
presigned URL pattern, so no key ever appears in a command.

**The key.** Create a personal key in the dashboard (avatar → **Settings → Personal API keys**)
and export it as `YES2_API_KEY`. Then hand it to the server:

- Claude Code, hosted, in `.mcp.json`:
  ```json
  { "mcpServers": { "yes2sdk": { "type": "http", "url": "https://mcp.yes2games.com/mcp",
    "headers": { "Authorization": "Bearer ${YES2_API_KEY:-}" } } } }
  ```
  The `:-` default keeps the server starting when the variable is unset; an empty `Bearer` is
  treated as no key, so the docs tools keep working.
- Codex, in `~/.codex/config.toml`:
  ```toml
  [mcp_servers.yes2sdk]
  url = "https://mcp.yes2games.com/mcp"
  env_http_headers = { "X-Yes2-Api-Key" = "YES2_API_KEY" }
  ```
  `X-Yes2-Api-Key` carries the bare key, for clients that can map an env var onto a header but
  cannot add a `Bearer ` prefix. Codex skips the header when the variable is unset, so the
  server still starts. `Authorization` wins when both are sent.
- Local stdio: put `YES2_API_KEY` in the server entry's `env`.

Over HTTP the key arrives as `Authorization: Bearer y2g_…` (or `X-Yes2-Api-Key: y2g_…`) on each request and is forwarded to
the dashboard for that request only. It is never stored, logged or returned in tool output. The
claude.ai connector cannot send a key; there, sign in instead (below).

**Sign-in (opt-in, hosted server with `MCP_OAUTH_ENABLED=1`).** Not signing in behaves like the
original server: the docs and validation tools never need it, and a dashboard tool without a
credential answers with the sign-in steps instead of failing the connection. Sign-in is a
feature of the hosted server only; the local stdio server has no OAuth and uses an API key
(`YES2_API_KEY`). To sign in, ask your assistant to "sign in to Yes2". That calls the `sign_in`
tool, which does **not** open a browser by itself. The next step depends on the client:

- **Claude Code**: `sign_in` marks the server as needing sign-in. Run `/mcp`, pick the Yes2SDK
  server (`claude.ai/yes2sdk` for the claude.ai connector) and choose **Authenticate**; the
  dashboard opens in the browser. Until Authenticate finishes, Claude Code pauses all of the
  server's tools, docs included. To go back to anonymous use without signing in, choose
  **Disable** and then **Enable** on the server in `/mcp`.
- **claude.ai**: a **Connect** card appears in the chat; click it to sign in.
- **Codex**: run `codex mcp login yes2sdk` (the name you gave the server).

Once signed in, `sign_in` reports the account, studio and scopes.

`sign_in` is listed only when the flag is on, so the hosted server lists 21 tools and the stdio
server 20.

API keys keep working unchanged. To keep Claude Code's sign-in available alongside a key, send the
key as `X-Yes2-Api-Key` rather than `Authorization` (a configured `Authorization` header turns
Claude Code's OAuth off). The local stdio server only ever uses `YES2_API_KEY`.

### `validate_integration` — two modes

1. **Static build checks** — give it the build, either as `buildPath` (absolute path to an
   *already-extracted* build folder, local stdio only) or inline as `indexHtml`, `fileList`
   and `jsContents`, which is what the hosted server needs. `jsContents` is what makes the
   bundling check possible; without it that one check is skipped. Checks:
   - The engine the dashboard would record (`vanilla` is "HTML5 / JavaScript").
   - The game's own code calls the SDK (scans `.js`, `.mjs`, inline scripts, `.js.br`, `.js.gz`
     with the dashboard's marker rules; `yes2-runtime.js` and the mock do not count).
   - No external `<script src="http…">` tags in `index.html` (platforms block them → **FAIL**).
   - `index.html` entry file present (Poki also needs `index.json`).
   - Responsive full-viewport canvas heuristic (`width/height:100%`, `100vw/100vh`).
   - Root-absolute paths in `index.html` and emitted JS (**WARN**, as the dashboard's upload
     warning; **FAIL** for Jest on `index.html`, as its Jest bundle gate).
   - JavaScript/TypeScript builds only, all **WARN** because the dashboard handles them rather
     than rejecting: a copy of `yes2sdk.umd.js` in the build, the `@yes2games/js` mock in a
     production build, and no `data-yes2-canvas` marker.
2. **Behavioral compliance checks** — pass `eventLogJson`: a JSON string of an **exported
   Yes2SDK Inspector event log** (an array of `LogEntry`). Runs the platform's compliance
   rules (e.g. `gameplayStop` before ads, reward only on `adViewed`, no ads in the first
   30 s). These require running the game in the QA Inspector and exporting its log.

You may pass one or both. Always pass `platform`.

For a platform with no automated rules of its own yet (currently Jest), only the universal
rules run, and the result says so: the verdict is never a platform pass, and it points to the
launch checklist in `get_platform_requirements`.

## Connecting

Three ways in. None of them need a checkout.

### 1. Claude connector (no setup)

Claude → **Settings → Connectors → YES2SDK**. Connecting exposes all 21 tools (20 plus `sign_in`), each with its
own permission control. This is the shortest path for anyone not running a local checkout.

### 2. Hosted HTTP

Point any MCP client at `https://mcp.yes2games.com/mcp`. Claude Code:

```json
{
  "mcpServers": {
    "yes2sdk": {
      "type": "http",
      "url": "https://mcp.yes2games.com/mcp"
    }
  }
}
```

The [Claude Code plugin](https://github.com/yes2games/yes2sdk-claude-plugins) registers exactly
this for you, alongside integrate/verify slash commands:

```
/plugin marketplace add yes2games/yes2sdk-claude-plugins
/plugin install yes2sdk@yes2games
```

The hosted server has **no disk access**, so the two tools that inspect a project take inline
content instead of a path — see the `validate_integration` and `detect_sdk` notes above.

### 3. Local, over stdio

Published on npm, so the client spawns it directly. Requires Node 20+. The package carries its
own copy of the docs (`docs/`), so a local run needs no other checkout.

The local server has no sign-in and no `sign_in` tool: OAuth is a hosted-server feature. Its
dashboard tools use an API key instead, read from `YES2_API_KEY` in the server entry's `env`
(see "The key" above). The docs and validation tools need neither.

```bash
npx -y @yes2games/yes2sdk-mcp
```

The client blocks below spawn exactly that. To pin a version, use
`@yes2games/yes2sdk-mcp@<version>`.

### Cursor — `.cursor/mcp.json` (or Settings → MCP)

```json
{
  "mcpServers": {
    "yes2sdk": {
      "command": "npx",
      "args": ["-y", "@yes2games/yes2sdk-mcp"]
    }
  }
}
```

### Claude Code — `.mcp.json` in your project (or `claude mcp add`)

Only needed to run stdio locally; the plugin or the hosted URL above covers normal use.

```json
{
  "mcpServers": {
    "yes2sdk": {
      "command": "npx",
      "args": ["-y", "@yes2games/yes2sdk-mcp"]
    }
  }
}
```

Or: `claude mcp add yes2sdk -- npx -y @yes2games/yes2sdk-mcp`

### Windsurf — `~/.codeium/windsurf/mcp_config.json`

```json
{
  "mcpServers": {
    "yes2sdk": {
      "command": "npx",
      "args": ["-y", "@yes2games/yes2sdk-mcp"]
    }
  }
}
```

### VS Code (Copilot agent mode) — `.vscode/mcp.json`

```json
{
  "servers": {
    "yes2sdk": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@yes2games/yes2sdk-mcp"]
    }
  }
}
```

To run a checkout instead of the published package, build it and swap the command for
`node /ABSOLUTE/PATH/TO/dist/index.js`:

```bash
git clone https://github.com/yes2games/yes2sdk-mcp.git
cd yes2sdk-mcp
npm install
npm run build      # tsc -> dist/
```

## Keeping it in sync

The docs, the compliance engine and the engine SDK metadata are **copied** in from the repos
that own them:

```bash
npm run sync-docs        # copies ../../yes2sdk-www/content/docs/**/*.md -> ./docs
npm run sync-compliance  # copies compliance-rules.ts + inspector types -> src/lib
npm run sync-sdk-meta    # engine package versions + install steps (unity, defold, js) -> src/lib
```

The docs corpus is owned by the documentation site, so what ships here is what a
reader sees published. The compliance rules are application code and stay owned by
the dashboard. The engine metadata comes from the engine SDK repos themselves, so the
pinned versions are derived rather than typed. Run these (then `npm run build`) whenever
a source changes. `src/lib/compliance.ts`, `src/lib/inspector-types.ts` and
`src/lib/sdk-meta.ts` are generated — do not edit them by hand.

A pinned version that has gone stale is silent: `get_install_instructions` and
`detect_sdk` keep handing developers an install URL for an SDK release that is no
longer current. `npm run check:sdk-meta` catches that — it regenerates the metadata
from the sibling engine SDK repos and diffs it against the committed file:

```bash
npm run check:sdk-meta   # exit 0 in sync, 1 on drift, 2 when the sibling repos are absent
```

Run it after every engine SDK release, and before committing a change to either side.
It reads `../../yes2sdk-unity`, `../../yes2sdk-defold` and `../../yes2sdk-js` and never clones them
(ADR-0010), so CI cannot run it — an isolated runner has no access to those private
repos. This is a local gate by design.

The server version lives only in `package.json`. `src/lib/version.ts` reads it at startup and
`createServer()` reports it, so bumping the package is the whole job — there is no second copy
to keep in step.

## Releasing

**Tag-driven, published by CI through npm Trusted Publishing.** The hosted container and the
connector are the primary channels and deploy on merge to `main`; npm is the slow lane for the
local stdio server. No npm token exists anywhere: `.github/workflows/publish.yml` is registered on
npmjs.com as the package's trusted publisher (repository `yes2games/yes2sdk-mcp`, workflow
`publish.yml`, environment `npm`), and npm exchanges the job's OIDC token for a short-lived
publish credential. Never run `npm publish` from a laptop.

1. Open a PR that bumps `version` in `package.json` (`npm version <x.y.z> --no-git-tag-version`
   keeps the lockfile in step) and adds the `CHANGELOG.md` entry. The phase-1 parity fixture
   records `serverInfo.version`, so re-record it (`npx tsx test/helpers/capture-phase1.ts "$PWD"`
   after `npm run build`) and check that only the version changed. Merge when CI is green.
2. Tag the merge commit and push the tag:
   ```bash
   git switch main && git pull
   git tag v<x.y.z> && git push origin v<x.y.z>
   ```
3. Run the workflow: `gh workflow run publish.yml -f tag=v<x.y.z>` (or Actions → Publish to npm
   → Run workflow). It checks that the tag is `vX.Y.Z` and matches `package.json`, checks out the
   tag, builds, runs the tests and the smoke test, publishes with provenance, and creates the
   GitHub release (generated notes) if there is none. A re-run skips a version already on npm.
4. Verify: `npm view @yes2games/yes2sdk-mcp version`, then `npx -y @yes2games/yes2sdk-mcp@<x.y.z>`
   with a stdio `tools/list`.

Notes:

- `publishConfig.access` is `public`; the scope would otherwise default to restricted and the
  first publish would fail `402`.
- `prepare` runs `tsc` on publish, so `dist/` is always built from the tagged source.
- Trusted publishing needs npm 11.5.1 or newer; the workflow installs 11.6.2.
- The registry's read path lags its write path by roughly a minute. A `404` from `npm view`
  straight after a publish is that lag, not a failure.

## Architecture

- `src/server.ts` — `createServer()` factory returning a configured `McpServer`. Registers every
  tool, resource and prompt, and carries the server `instructions`. Transport-agnostic: both
  entry points build through it, so tool logic is never forked per transport.
- `src/index.ts` — stdio entry, connecting a `StdioServerTransport`. **stdout is the JSON-RPC
  channel**, so anything logged there corrupts the stream; log to stderr only.
- `src/http.ts` — Streamable HTTP entry. Stateless: a fresh server + transport per request.
- `src/tools/` — one registration per tool file: `install.ts`, `detect.ts`, `docs.ts`
  (the four docs tools), `validate.ts`, `requirements.ts`, `capabilities.ts`, `rule.ts`,
  `troubleshoot.ts`, and `dashboard.ts` (the nine dashboard tools).
- `src/resources/`, `src/prompts/` — the `yes2sdk://` module resources and the integrate prompts.
- `src/lib/` — the leaf layer, importing nothing from `tools/`: docs scanner/search (`docs.ts`),
  the copied compliance engine and its types (`compliance.ts`, `inspector-types.ts`), engine
  metadata (`sdk-meta.ts`), static build checks (`build-checks.ts`), hand-written platform
  launch checklists (`launch-checklists.ts`), shared tool annotations
  (`annotations.ts`), the per-request API key (`auth.ts`), the dashboard API client
  (`dashboard.ts`), the canonical positioning line (`positioning.ts`) and the version lookup
  (`version.ts`).
- `docs/` — bundled markdown docs, shipped with the package and with the container.

## HTTP transport

The transport behind the hosted endpoint and the Claude connector, and the one to run locally
for any client that cannot spawn a process.

### Running

```bash
npm run build      # compile TypeScript to dist/ (required before first run)
npm run http       # node dist/http.js
```

### Configuration

| Env var | Default | Description |
|---------|---------|-------------|
| `PORT` | `8091` | TCP port the server binds on `0.0.0.0`. |
| `MCP_ALLOWED_ORIGINS` | *(empty)* | Comma-separated browser origins allowed to call the server, e.g. `https://a.example,https://b.example`. Empty means no browser page is trusted. See Origin validation below. |
| `OPENAI_APPS_CHALLENGE` | *(empty)* | Domain verification token from the OpenAI plugin submission portal, served at `/.well-known/openai-apps-challenge`. Empty means that path 404s. |
| `DASHBOARD_API_URL` | `https://dashboard.yes2games.com/api/v1` | Dashboard machine API the dashboard tools call. Also read by the stdio entry. |

The stdio entry also reads `YES2_API_KEY`, the user's own dashboard key. The HTTP entry never
does: over HTTP the key comes from each request's `Authorization` header, and the container
holds no secrets.

There is no `HOST` variable — the server always binds `0.0.0.0`.

### Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/mcp` | Stateless Streamable HTTP MCP endpoint. A fresh server + transport is created per request. Bodies over 1 MB answer `413`. |
| `GET` | `/health` | Returns `{"status":"ok"}`. Used for container healthchecks; exempt from host validation. |
| `GET` | `/robots.txt` | Disallows crawling everything except the verification token. |
| `GET` | `/.well-known/openai-apps-challenge` | The `OPENAI_APPS_CHALLENGE` token as plain text, nothing else. 404 when unset. Keep it set after verification; later scans may re-check it. |
| Other | `/mcp` | Returns 405. |
| Any | anything else | Returns 404. |

### DNS-rebinding protection

Host-header validation is enabled. Only the following `Host` values are accepted on
`POST /mcp`:

- `mcp.yes2games.com` — the public hostname behind Cloudflare/NGINX.
- `127.0.0.1:<PORT>` — loopback access (e.g. `127.0.0.1:8091`).

`GET /health` is served outside the transport and bypasses this check entirely, so
container probes on `127.0.0.1` work without needing to be in the allowlist.

Clients connecting from any other host must be added to `ALLOWED_HOSTS` in `src/http.ts`.

### Origin validation

The MCP spec requires servers to validate the `Origin` header so a web page the user
happens to visit cannot drive the server (DNS rebinding / CSRF). Any request carrying
an `Origin` that is not in `MCP_ALLOWED_ORIGINS` gets `403` on every route, and no
`Access-Control-Allow-Origin` header.

Requests with **no** `Origin` header are unaffected. That covers every current
consumer: CLI MCP hosts and server-side `fetch` do not send one. Only browser-based
clients need an entry in `MCP_ALLOWED_ORIGINS`.

CORS advertises only what is served — `GET,POST,OPTIONS` and
`Content-Type, Mcp-Protocol-Version, Authorization, X-Yes2-Api-Key` (the last two carry the caller's dashboard key). The server is stateless, so it never mints or
echoes `Mcp-Session-Id`.

### Security note: docs stay unauthenticated, uploads use the caller's key

The docs and validation tools are unauthenticated by decision, not by omission. Everything they
serve is already public: the SDK docs as published on `developer.yes2games.com`, and a stateless
compliance validator that holds no state between requests. An auth wall would cost every
consumer a credential to read documentation they can read anyway. They are read-only, none
touches the consumer filesystem or the network, and the hosted server has no disk access at all.

The dashboard tools are the exception, and the server still holds no credential of its own.
They act with the caller's own dashboard API key, sent as `Authorization: Bearer y2g_…`. The
key is passed through to the dashboard on that request only: it is bound to the per-request
server instance, never kept in module state, never logged, and redacted from anything a tool
returns. The dashboard enforces what the key may do, which is exactly what its holder could do
with `curl`. Without a key those tools return setup steps and call nothing. Builds never pass
through this server: `prepare_upload` hands back a presigned URL and the upload runs on the
user's machine. Request bodies are capped at 1 MB.

The Host allowlist and the `Origin` check above stop a web page the user happens to visit from
driving the server.

Revisit this if the server ever needs a credential of its own, or a tool that reads anything
the caller's key could not.

### Production deployment

DNS, TLS termination, NGINX reverse proxy, and rootless Podman Quadlet service on the
deploy host (`bakso`) are tracked in the **yes2infra** repo, maintained by @atqamz.

## License

MIT — see [LICENSE](LICENSE).
