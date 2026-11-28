# mcp-tool-interface Specification

## Purpose

Provide a stable MCP interface to Mantis tools over standard input and output, with discoverable schemas and predictable invocation results.

## Requirements

### Requirement: Tool discovery compatibility
The server SHALL preserve the original tool names, descriptions, and each input field's type, required status, default and description for the same configuration.

#### Scenario: Configuration controls discovery
- **WHEN** tools are listed with read-only and search settings varied
- **THEN** the same tools and field contracts are returned as before migration for each configuration

### Requirement: Tool invocation compatibility
The server SHALL preserve valid tool calls and their outputs, including existing read-only and search behavior.

#### Scenario: Valid tool call
- **WHEN** a client calls an available tool with valid arguments under the same configuration and backend responses
- **THEN** the result matches the original server's result

#### Scenario: Invalid tool arguments
- **WHEN** a client calls a tool with invalid arguments
- **THEN** the tool returns a result with `isError: true`

### Requirement: Startup compatibility
The stdio service SHALL retain startup diagnostics on stderr, protocol output on stdout, and original startup exit behavior.

#### Scenario: Startup with missing or invalid configuration
- **WHEN** the service starts with missing or invalid configuration
- **THEN** its diagnostics and exit code match the original behavior

#### Scenario: Successful startup
- **WHEN** the service starts with valid configuration
- **THEN** it emits the original startup diagnostics to stderr and accepts MCP messages over stdio
