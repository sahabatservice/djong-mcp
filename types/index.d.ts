import type http from "node:http";
import type { Readable, Writable } from "node:stream";

export const SERVER_NAME: string;
export const SERVER_VERSION: string;
export const PROTOCOL_VERSION: string;

export const JSON_RPC_ERRORS: Readonly<{
  PARSE_ERROR: -32700;
  INVALID_REQUEST: -32600;
  METHOD_NOT_FOUND: -32601;
  INVALID_PARAMS: -32602;
  INTERNAL_ERROR: -32603;
}>;

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: JsonRpcError;
}

export interface McpServerOptions {
  name?: string;
  version?: string;
  protocolVersion?: string;
}

export interface McpServer {
  name: string;
  version: string;
  protocolVersion: string;
  handleMessage(message: unknown): Promise<JsonRpcResponse | null>;
  handleRaw(rawText: string): Promise<JsonRpcResponse | JsonRpcResponse[] | null>;
}

export interface StdioOptions extends McpServerOptions {
  server?: McpServer;
  input?: Readable;
  output?: Writable;
  stderr?: Writable;
  onClose?: () => void;
}

export interface StdioHandle {
  server: McpServer;
  close(): void;
}

export interface HttpOptions extends McpServerOptions {
  server?: McpServer;
  host?: string;
  port?: number;
}

export interface HttpHandle {
  server: http.Server;
  mcpServer: McpServer;
  host: string;
  port: number;
  url: string;
  sessionId: string;
  close(): Promise<void>;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  handler(args: Record<string, unknown>): unknown | Promise<unknown>;
}

export interface McpResourceDefinition {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
  read(): string;
}

export interface McpPromptArgument {
  name: string;
  description: string;
  required: boolean;
}

export interface McpPromptDefinition {
  name: string;
  description: string;
  arguments: McpPromptArgument[];
  build(args: Record<string, unknown>): {
    description: string;
    messages: Array<{
      role: string;
      content: {
        type: "text";
        text: string;
      };
    }>;
  };
}

export const tools: McpToolDefinition[];
export const resources: McpResourceDefinition[];
export const prompts: McpPromptDefinition[];

export function createMcpServer(options?: McpServerOptions): McpServer;
export function startStdio(options?: StdioOptions): StdioHandle;
export function startHttp(options?: HttpOptions): Promise<HttpHandle>;
export function listTools(): Array<Omit<McpToolDefinition, "handler">>;
export function getTool(name: string): McpToolDefinition | null;
export function validateAgainstSchema(
  value: unknown,
  schema: Record<string, unknown>,
  fieldPath?: string
): string[];
export function listResources(): Array<Omit<McpResourceDefinition, "read">>;
export function readResource(uri: string): { uri: string; mimeType: string; text: string } | null;
export function listPrompts(): Array<Omit<McpPromptDefinition, "build">>;
export function getPrompt(
  name: string,
  args?: Record<string, unknown>
): {
  description: string;
  messages: Array<{
    role: string;
    content: {
      type: "text";
      text: string;
    };
  }>;
} | null;
