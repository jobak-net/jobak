/**
 * Calls the MCP endpoint in-process with JSON-RPC, the way an MCP client
 * would over Streamable HTTP. The answer may come as JSON or as one
 * server-sent event; both are read.
 */
import { LATEST_PROTOCOL_VERSION } from "@modelcontextprotocol/server";

type Handler = (request: Request) => Promise<Response>;

export interface McpResponse {
    status: number;
    result?: any; // eslint-disable-line @typescript-eslint/no-explicit-any -- JSON-RPC results differ by method
    error?: { code: number; message: string };
}

/** Where the request goes (default `http://localhost/api/mcp`) and the bearer token it carries, if any. */
export interface McpRequestOptions {
    url?: string;
    token?: string;
}

let nextId = 1;

export async function mcpRequest(handler: Handler, method: string, params: object = {}, options: McpRequestOptions = {}): Promise<McpResponse> {
    const response = await handler(
        new Request(options.url ?? "http://localhost/api/mcp", {
            method: "POST",
            headers: {
                "content-type": "application/json",
                accept: "application/json, text/event-stream",
                "mcp-protocol-version": LATEST_PROTOCOL_VERSION,
                ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
            },
            body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method, params }),
        }),
    );
    const text = await response.text();
    const json = (response.headers.get("content-type") ?? "").includes("text/event-stream")
        ? text.split("\n").find((line) => line.startsWith("data: "))?.slice("data: ".length)
        : text;
    const body = json ? JSON.parse(json) : {};
    return { status: response.status, result: body.result, error: body.error };
}

export interface ToolCall {
    /** A JSON-RPC error (bad arguments) or a tool error result. */
    refused: boolean;
    text: string;
    /** The parsed result, when the call succeeded. */
    data?: any; // eslint-disable-line @typescript-eslint/no-explicit-any -- each tool returns its own shape
}

export async function callTool(handler: Handler, name: string, args: object = {}, options: McpRequestOptions = {}): Promise<ToolCall> {
    const response = await mcpRequest(handler, "tools/call", { name, arguments: args }, options);
    if (response.status !== 200) return { refused: true, text: `HTTP ${response.status}` };
    if (response.error) return { refused: true, text: response.error.message };
    const text: string = response.result?.content?.[0]?.text ?? "";
    if (response.result?.isError) return { refused: true, text };
    return { refused: false, text, data: JSON.parse(text) };
}
