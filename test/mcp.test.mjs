import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

function startMcp(t, { search = false } = {}) {
  const entryPoint = fileURLToPath(new URL('../dist/mcp.js', import.meta.url));
  const baseUrl = 'http://127.0.0.1:9/api/rest/index.php';
  const child = spawn(process.execPath, [entryPoint], {
    env: {
      ...process.env,
      PORT: '',
      MANTIS_REST_BASE_URL: baseUrl,
      MANTIS_TOKEN: '',
      MANTIS_READONLY: 'false',
      MANTIS_SEARCH_ENABLED: String(search),
    },
  });
  const closed = once(child, 'close');
  t.after(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (chunk) => {
    stderr += chunk;
  });

  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  let id = 0;
  function send(message) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  }
  async function requestResponse(method, params) {
    send({ id: ++id, method, params });
    const line = await lines.next();
    assert.equal(line.done, false, stderr);
    const response = JSON.parse(line.value);
    assert.equal(response.id, id);
    return response;
  }

  async function request(method, params) {
    const response = await requestResponse(method, params);
    assert.equal(response.error, undefined);
    return response.result;
  }

  async function initialize() {
    const result = await request('initialize', {
      protocolVersion: '2025-11-25',
      capabilities: {},
      clientInfo: { name: 'mcp-smoke-test', version: '1.0.0' },
    });
    send({ method: 'notifications/initialized' });
    return result;
  }

  async function close() {
    child.stdin.end();
    assert.deepEqual(await closed, [0, null]);
    return stderr;
  }

  return { baseUrl, initialize, request, requestResponse, close };
}

// npm test builds dist before running this smoke test.
test('serves the MCP contract over stdio', { timeout: 10_000 }, async (t) => {
  const { baseUrl, initialize, request, requestResponse, close } = startMcp(t);
  const initialized = await initialize();
  assert.equal(initialized.serverInfo.name, 'mcp-stdio-mantis-soap');

  const { tools } = await request('tools/list');
  const update = tools.find(({ name }) => name === 'mantis_update_issue');
  assert.equal(update.inputSchema.properties.dry_run.type, 'boolean');
  assert.deepEqual(update.inputSchema.required, ['id', 'fields']);
  assert.equal(
    tools.some(({ name }) => name === 'mantis_search_index_status'),
    false,
  );

  const idBeyondSafeInteger = 9_007_199_254_740_992;
  const entry = { field: { id: 1 } };
  const preview = await request('tools/call', {
    name: 'mantis_update_issue',
    arguments: {
      id: idBeyondSafeInteger,
      fields: JSON.stringify({ custom_fields: [entry] }),
      dry_run: 'true',
    },
  });
  assert.deepEqual(JSON.parse(preview.content[0].text), {
    dry_run: true,
    id: idBeyondSafeInteger,
    would_patch: { custom_fields: [{ ...entry, value: 'undefined' }] },
    would_add_note: null,
  });

  const invalid = await request('tools/call', {
    name: 'mantis_get_issue',
    arguments: { issue_id: 1e-30 },
  });
  assert.equal(invalid.isError, true);

  const unavailable = await requestResponse('tools/call', {
    name: 'mantis_search_index_status',
    arguments: {},
  });
  assert.equal(unavailable.result, undefined);
  assert.deepEqual(unavailable.error, {
    code: -32602,
    message: 'Tool mantis_search_index_status not found',
  });

  const stderr = await close();
  assert.ok(
    stderr.includes(
      `[mantis-mcp] connected | baseUrl=${baseUrl} | token=MISSING | mode=read-write | search=off\n`,
    ),
    stderr,
  );
});

test('reports missing required arguments in MCP tool results', { timeout: 10_000 }, async (t) => {
  const { initialize, request, close } = startMcp(t, { search: true });
  await initialize();

  const cases = [
    ['mantis_get_config', { options: 'array' }, {}],
    ['mantis_get_issue', { issue_id: 'number' }, {}],
    ['mantis_get_issue_attachment', { issue_id: 'number' }, { file_id: 1 }],
    ['mantis_get_issue_attachment', { issue_id: 'number', file_id: 'number' }, {}],
    ['mantis_get_issues', { ids: 'array' }, {}],
    ['mantis_get_project', { project_id: 'number' }, {}],
    ['mantis_list_project_users', { project_id: 'number' }, {}],
    ['mantis_search_issues', { query: 'string' }, {}],
  ];
  for (const [name, required, args] of cases) {
    const issues = Object.entries(required).map(
      ([field, expected]) => `${field}: Invalid input: expected ${expected}, received undefined`,
    );
    const result = await request('tools/call', { name, arguments: args });
    assert.deepEqual(result, {
      content: [
        {
          type: 'text',
          text: `Input validation error: Invalid arguments for tool ${name}: ${issues.join(', ')}`,
        },
      ],
      isError: true,
    });
  }
  await close();
});
