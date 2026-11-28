import {
  type CallToolResult,
  type McpServer,
  ProtocolErrorCode,
  type StandardSchemaWithJSON,
  type ToolAnnotations,
  type ToolCallback,
} from '@modelcontextprotocol/server';
import { z } from 'zod';

import { MantisApiError, type MantisRestClient } from '../mantis.js';

// Zod 4's int() rejects integers outside the safe-integer range.
export const integer = z.number().refine(Number.isInteger).meta({ type: 'integer' });

/** MantisBT reference: at least one of id or name must be provided. */
export const ref = z
  .object({ id: integer.optional(), name: z.string().optional() })
  .refine((o) => o.id !== undefined || o.name !== undefined, {
    message: "At least one of 'id' or 'name' must be provided",
  })
  .meta({ mantisReference: true });

export const customFieldEntry = z.object({
  field: ref.describe('Custom field reference: { id } or { name }'),
  // The original coercion also converted an omitted value to "undefined".
  value: z.coerce.string().optional().transform(String).describe('Field value as string'),
});

function describeToolInput(schema: z.ZodObject) {
  const json = z.toJSONSchema(schema, { target: 'draft-07', io: 'input' });
  let firstReference: string | undefined;

  function visit(node: z.core.JSONSchema.BaseSchema | boolean, pointer: string): void {
    if (typeof node === 'boolean') return;
    if (node.mantisReference) {
      delete node.mantisReference;
      if (firstReference !== undefined) {
        node.$ref = firstReference;
        delete node.type;
        delete node.properties;
        return;
      }
      firstReference = pointer;
    }
    const properties = Object.entries(node.properties ?? {});
    // The original listing described stripped keys as additionalProperties: false.
    if (properties.length > 0) node.additionalProperties ??= false;
    for (const [name, property] of properties) {
      const token = name.replaceAll('~', '~0').replaceAll('/', '~1');
      visit(property, `${pointer}/properties/${token}`);
    }
    if (node.items && !Array.isArray(node.items)) visit(node.items, `${pointer}/items`);
    node.anyOf?.forEach((option, index) => visit(option, `${pointer}/anyOf/${index}`));
  }

  visit(json, '#');
  return json;
}

export function registerTool<S extends z.ZodObject>(
  server: McpServer,
  name: string,
  config: { title: string; description: string; annotations: ToolAnnotations; inputSchema: S },
  callback: ToolCallback<StandardSchemaWithJSON<z.input<S>, z.output<S>>>,
): void {
  const standard = config.inputSchema['~standard'];
  const inputSchema: StandardSchemaWithJSON<z.input<S>, z.output<S>> = {
    '~standard': {
      ...standard,
      jsonSchema: { ...standard.jsonSchema, input: () => describeToolInput(config.inputSchema) },
      async validate(args) {
        const parsed = await config.inputSchema.safeParseAsync(args, { reportInput: true });
        if (parsed.success) return { value: parsed.data };

        const issues = parsed.error.issues.map((issue) => {
          if (issue.code !== 'invalid_type' || issue.input !== undefined) return undefined;
          return {
            code: issue.code,
            expected: issue.expected,
            received: 'undefined',
            path: issue.path,
            message: 'Required',
          };
        });

        if (issues.every((issue) => issue !== undefined)) {
          // Preserve the original missing-argument text. The SDK catches this Error
          // and returns it in a tool result with isError: true.
          throw new Error(
            `MCP error ${ProtocolErrorCode.InvalidParams}: Input validation error: Invalid arguments for tool ${name}: ${JSON.stringify(issues, null, 2)}`,
          );
        }
        return { issues: parsed.error.issues.map(({ message, path }) => ({ message, path })) };
      },
    },
  };
  const tool = server.registerTool(name, { ...config, inputSchema }, callback);
  tool.execution = { taskSupport: 'forbidden' };
}

export function jsonResult(data: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

export function errorResult(error: unknown): CallToolResult {
  let text: string;
  if (error instanceof MantisApiError) {
    const code = error.code === undefined ? '' : ` code=${error.code}`;
    text = `Mantis error (HTTP ${error.status}${code}): ${error.message}`;
  } else if (error instanceof Error) {
    text = `Error: ${error.message}`;
  } else {
    text = `Error: ${String(error)}`;
  }
  return { content: [{ type: 'text', text }], isError: true };
}

/** Wraps a handler so thrown errors become clean, model-readable tool errors. */
export function handler<A>(
  fn: (args: A) => Promise<CallToolResult>,
): (args: A) => Promise<CallToolResult> {
  return async (args: A) => {
    try {
      return await fn(args);
    } catch (error) {
      return errorResult(error);
    }
  };
}

type IssueLike = { id?: number; notes?: Array<{ id?: number } & Record<string, unknown>> } & Record<
  string,
  unknown
>;

/** Adds view_url to an issue and each of its notes so humans can jump to the UI. */
export function enrichIssue(
  client: MantisRestClient,
  issue: IssueLike,
  fallbackId?: number,
): IssueLike {
  const id = issue.id ?? fallbackId;
  if (id === undefined) return issue;
  const enriched: IssueLike = { ...issue, view_url: client.buildIssueViewUrl(id) };
  if (Array.isArray(issue.notes)) {
    enriched.notes = issue.notes.map((note) =>
      note.id === undefined ? note : { ...note, view_url: client.buildNoteViewUrl(id, note.id) },
    );
  }
  return enriched;
}

/** Extracts the single issue object from a `{ issues: [...] }` REST response. */
export function unwrapIssue(result: unknown, fallbackId?: number): IssueLike {
  const record = (result ?? {}) as { issues?: IssueLike[]; issue?: IssueLike };
  const issue = record.issues?.[0] ?? record.issue ?? (result as IssueLike);
  if (issue.id === undefined && fallbackId !== undefined) issue.id = fallbackId;
  return issue;
}

/** Worker-pool: run `fn` over items with at most `concurrency` in flight at once. */
export async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]!, i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}
