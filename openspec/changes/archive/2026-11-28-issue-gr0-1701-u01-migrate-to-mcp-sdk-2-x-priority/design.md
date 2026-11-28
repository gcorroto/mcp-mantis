# Design

## Context

The server factory in `src/server.ts` registers tools across several modules using 1.x imports and raw Zod shapes. `src/mcp.ts` connects a stdio transport and prints a status line; configuration is evaluated on import. `src/index.ts` is a separate Express health service, not an MCP endpoint. See the proposal and capability spec for the compatibility boundary.

## Goals / Non-Goals

**Goals:** Migrate the transport, schemas and dependencies while keeping the exported factory and observable behavior stable. Verify the 2.x invalid-argument behavior explicitly.

**Non-Goals:** Redesign tools, Mantis operations, configuration, the health service, or release process.

## Decisions

- Use `@modelcontextprotocol/server` 2.4.0 or later and Zod `^4.2.0`, update imports and lockfile, and add the 2.x client package only if a client is actually used. Retaining the monolithic 1.x package would not satisfy the migration.
- Adapt existing registrations to 2.x `z.object` input schemas, retaining all field metadata and defaults; use explicit key and value schemas for any Zod records. Avoid wholesale tool rewrites to reduce contract drift.
- Start stdio with `serveStdio(() => buildServer())` without awaiting its handle, retaining the existing factory export, configuration initialization and stderr messages. Preserve their observed timing and failure behavior as far as the new API permits. Do not create an Express MCP transport for the health endpoints.
- Compare discovery and representative calls against the original for configuration variants, and verify invalid inputs as 2.x tool errors. Use deterministic local fixtures for backend responses. If a smoke test compiles TypeScript, invoke its compiler through `process.execPath`, not npm, for Windows compatibility.

## Risks / Trade-offs

- Schema conversion can change required fields, defaults or descriptions → compare `tools/list` field by field, including read-only and search variants.
- Startup lifecycle changes can alter diagnostics or exit codes → exercise successful and failed startup with captured stdout, stderr and status.
- Zod 4 parsing can affect valid calls → compare representative results and boundary inputs with the original, while accepting the specified invalid-argument change.

## Migration Plan

Update dependencies and code together, run local checks and parity verification, then deploy through the existing release process. Roll back the combined change if compatibility verification fails after release.
