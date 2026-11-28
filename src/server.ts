import {
  type CallToolRequest,
  type CallToolResult,
  McpServer,
  ProtocolError,
  ProtocolErrorCode,
  type ServerContext,
} from '@modelcontextprotocol/server';

import type { SearchConfig } from './config.js';
import type { MantisRestClient } from './mantis.js';
import { Embedder } from './search/embedder.js';
import { VectorStore } from './search/store.js';
import { registerSearchTools } from './search/tools.js';
import { registerIssueTools } from './tools/issues.js';
import { registerMetaTools } from './tools/meta.js';
import { registerNoteTools } from './tools/notes.js';
import { registerRelationshipTools } from './tools/relationships.js';

function preserveUnavailableToolErrors(server: McpServer): void {
  const protocol = server.server;
  const setRequestHandler = protocol.setRequestHandler;

  // MCP 2.x throws for unregistered tools (including tools hidden by config).
  // Preserve the original result for those calls and use native SDK validation.
  protocol.setRequestHandler = (...args: unknown[]) => {
    if (args[0] !== 'tools/call' || typeof args[1] !== 'function') {
      Reflect.apply(setRequestHandler, protocol, args);
      return;
    }
    protocol.setRequestHandler = setRequestHandler;
    const call = args[1] as (
      request: CallToolRequest,
      ctx: ServerContext,
    ) => Promise<CallToolResult>;
    protocol.setRequestHandler('tools/call', async (request, ctx) => {
      try {
        return await call(request, ctx);
      } catch (error) {
        const { name } = request.params;
        if (
          error instanceof ProtocolError &&
          error.code === ProtocolErrorCode.InvalidParams &&
          [`Tool ${name} not found`, `Tool ${name} disabled`].includes(error.message)
        ) {
          return {
            content: [{ type: 'text', text: `MCP error ${error.code}: ${error.message}` }],
            isError: true,
          };
        }
        throw error;
      }
    });
  };
}

/**
 * Builds the MCP surface over the Mantis REST client. Read tools are always
 * registered; write tools (notes, issue updates, relationships) only when the
 * client is not read-only. Semantic search tools are registered when enabled.
 */
export function createMcpServer(client: MantisRestClient, search: SearchConfig): McpServer {
  const server = new McpServer({
    name: 'mcp-stdio-mantis-soap',
    version: '0.3.0',
  });
  preserveUnavailableToolErrors(server);

  registerMetaTools(server, client);
  registerIssueTools(server, client); // read tools always; write tools guarded internally

  if (!client.isReadonly) {
    registerNoteTools(server, client);
    registerRelationshipTools(server, client);
  }

  if (search.enabled) {
    const store = new VectorStore(search.dir);
    const embedder = new Embedder(search.modelName, search.numThreads);
    registerSearchTools(server, client, store, embedder);
  }

  return server;
}
