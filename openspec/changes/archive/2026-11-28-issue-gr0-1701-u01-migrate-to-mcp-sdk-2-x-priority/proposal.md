# Proposal

## Why

The Mantis MCP server uses the 1.x SDK and Zod 3. Migrating to the 2.x server package keeps the service on the requested supported API while retaining its existing client-facing contract.

## What Changes

- Replace the legacy SDK with the 2.x server package and upgrade Zod; migrate registrations and stdio startup while preserving configuration diagnostics and tool behavior.
- Preserve tool discovery and valid-call results across read-only and search configurations. Invalid tool arguments follow the 2.x result convention (`isError: true`).
- Verify the migration against the original contract and behavior, including startup stderr and exit codes.

## Capabilities

### New Capabilities

- `mcp-tool-interface`: MCP tool discovery, invocation and stdio lifecycle compatibility, including 2.x invalid-argument results.

### Modified Capabilities

None; there are no existing main capability specs.

## Impact

Impacts npm dependencies and lockfile, MCP server and tool registration modules, stdio entry point, and verification coverage. The Express entry point exposes health endpoints rather than an MCP transport; its existing behavior remains unchanged.
