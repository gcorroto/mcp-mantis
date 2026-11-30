#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio';

import { config } from './config.js';
import { MantisRestClient } from './mantis.js';
import { createMcpServer } from './server.js';

// stdio transport owns stdout for the MCP protocol; only ever log to stderr.
const client = new MantisRestClient(config.mantis);
serveStdio(() => createMcpServer(client, config.search));

const status = client.getStatus();
console.error(
  `[mantis-mcp] connected | baseUrl=${status.baseUrl} | token=${
    status.tokenConfigured ? 'set' : 'MISSING'
  } | mode=${status.readonly ? 'read-only' : 'read-write'} | search=${config.search.enabled ? 'on' : 'off'}`,
);
