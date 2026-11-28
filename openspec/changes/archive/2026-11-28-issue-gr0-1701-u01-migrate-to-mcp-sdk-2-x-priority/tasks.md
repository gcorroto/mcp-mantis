# Tasks

## 1. Dependencies and registrations

- [x] 1.1 Replace the 1.x SDK with `@modelcontextprotocol/server` 2.4.0 or later and Zod `^4.2.0`, update the lockfile and any verification scripts referencing the old SDK or `zod-to-json-schema`, and verify installation succeeds.
- [x] 1.2 Update MCP imports, tool registrations and Zod schemas across server and tool modules, preserving exports, metadata and defaults; verify TypeScript compilation and compare `tools/list` for read-only and search configuration combinations against the original.
- [x] 1.3 Verify valid tool calls and outputs against the original using deterministic backend fixtures, including boundary inputs and conditional tools; verify invalid arguments return `isError: true` without emulating 1.x protocol errors.

## 2. Stdio lifecycle

- [x] 2.1 Replace stdio startup with `serveStdio(() => buildServer())` without awaiting the handle, preserve configuration initialization and stderr diagnostics, and verify startup and MCP exchange with a smoke test.
- [x] 2.2 Compare stdout, stderr and exit codes with the original for successful startup and missing or invalid configuration; ensure any smoke-test compilation invokes TypeScript via `process.execPath` rather than npm.

## 3. Integrated verification

- [x] 3.1 Install dependencies with `npm ci` and run the project's build, typecheck, lint, format check and existing tests without weakening or skipping tests; resolve migration-related failures.
- [x] 3.2 Run the available original-versus-migrated contract and behavior corpus, including tool discovery, valid calls, stderr and exit codes, and record any differences limited to the specified 2.x invalid-argument behavior.

The 20-case corpus and 41 deterministic fixture cases matched the original apart from the
SDK-generated validation messages for invalid arguments. The original lockfile resolves SDK 1.29.0,
which also returned `isError: true` in these cases. Tool discovery matched in all four read-only
and search combinations, and startup matched in nine configurations plus the MCP handshake.

After review, the local comparison against the original matched 13 of 20 corpus cases exactly.
The other seven returned native SDK 2.x validation messages with `isError: true`, as recorded
in TheLine's intended decisions. Tool discovery matched in all four configurations. Startup
stdout, stderr and exit codes matched in nine configurations after normalizing checkout paths.
The stdio smoke test also verified the SDK 2.x protocol error for an unavailable search tool.
