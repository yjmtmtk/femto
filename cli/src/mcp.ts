import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { ApiError, type Client, type Operation } from "./client.ts";

function toolName(op: Operation) {
  if (op.collection === "actions") return op.name.replaceAll("-", "_");
  return op.collection + "_" + op.name.replaceAll(".", "_");
}
function tool(op: Operation) {
  const hasId = Object.hasOwn(op.arguments, "id");
  return {
    name: toolName(op),
    description: op.description,
    inputSchema: {
      type: "object" as const,
      properties: {
        ...(hasId ? { id: { type: "string" } } : {}),
        ...op.input?.properties,
      },
      required: [...(hasId ? ["id"] : []), ...(op.input?.required ?? [])],
      additionalProperties: false,
    },
  };
}
export async function serve(api: Client) {
  const server = new Server(
    { name: "femto", version: "0.3.0-alpha.0" },
    { capabilities: { tools: {} } },
  );
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const { operations } = await api.describe();
    return { tools: operations.map(tool) };
  });
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      const { operations } = await api.describe();
      const op = operations.find((entry) => toolName(entry) === params.name);
      if (!op) throw new ApiError(403, "forbidden");
      const body = { ...params.arguments };
      const id = Object.hasOwn(op.arguments, "id") ? body.id : undefined;
      if (Object.hasOwn(op.arguments, "id")) delete body.id;
      if (!op.input && Object.keys(body).length)
        throw new ApiError(422, "invalid_input");
      const value = await api.invoke(op, id, op.input ? body : undefined);
      return {
        content: [{ type: "text" as const, text: JSON.stringify(value) }],
      };
    } catch (error) {
      const failure =
        error instanceof ApiError ? error : new ApiError(0, "connection_error");
      return {
        isError: true,
        content: [{ type: "text" as const, text: JSON.stringify(failure) }],
      };
    }
  });
  await server.connect(new StdioServerTransport());
}
