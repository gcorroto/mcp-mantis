# Tasks

## 1. Dependencies and registrations

- [ ] 1.1 Replace the 1.x SDK with `@modelcontextprotocol/server` 2.4.0 or later and Zod `^4.2.0`, update the lockfile and any verification scripts referencing the old SDK or `zod-to-json-schema`, and verify installation succeeds.
- [ ] 1.2 Update MCP imports, tool registrations and Zod schemas across server and tool modules, preserving exports, metadata and defaults; verify TypeScript compilation and compare `tools/list` for read-only and search configuration combinations against the original.
- [ ] 1.3 Verify valid tool calls and outputs against the original using deterministic backend fixtures, including boundary inputs and conditional tools; verify invalid arguments return `isError: true` without emulating 1.x protocol errors.

## 2. Stdio lifecycle

- [ ] 2.1 Replace stdio startup with `serveStdio(() => buildServer())` without awaiting the handle, preserve configuration initialization and stderr diagnostics, and verify startup and MCP exchange with a smoke test.
- [ ] 2.2 Compare stdout, stderr and exit codes with the original for successful startup and missing or invalid configuration; ensure any smoke-test compilation invokes TypeScript via `process.execPath` rather than npm.

## 3. Integrated verification

- [ ] 3.1 Install dependencies with `npm ci` and run the project's build, typecheck, lint, format check and existing tests without weakening or skipping tests; resolve migration-related failures.
- [ ] 3.2 Run the available original-versus-migrated contract and behavior corpus, including tool discovery, valid calls, stderr and exit codes, and record any differences limited to the specified 2.x invalid-argument behavior.
