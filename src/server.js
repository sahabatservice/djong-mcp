import crypto from "node:crypto";
import http from "node:http";
import readline from "node:readline";
import { getTool, listTools, validateAgainstSchema } from "./tools.js";
import { listResources, readResource } from "./resources.js";
import { getPrompt, listPrompts } from "./prompts.js";

export const SERVER_NAME = "@djong/mcp";
export const SERVER_VERSION = "0.1.0";
export const PROTOCOL_VERSION = "2025-03-26";

export const JSON_RPC_ERRORS = Object.freeze({
  PARSE_ERROR: -32700,
  INVALID_REQUEST: -32600,
  METHOD_NOT_FOUND: -32601,
  INVALID_PARAMS: -32602,
  INTERNAL_ERROR: -32603
});

const MAX_HTTP_BODY_BYTES = 1024 * 1024; // 1 MiB
const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function sanitizeJson(value) {
  if (Array.isArray(value)) {
    return value.map(sanitizeJson);
  }
  if (value && typeof value === "object") {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      clean[k] = sanitizeJson(v);
    }
    return clean;
  }
  return value;
}

/**
 * Builds a JSON-RPC 2.0 error response envelope.
 *
 * @param {string | number | null | undefined} id - Request identifier, normalized to null when undefined.
 * @param {number} code - Standard JSON-RPC 2.0 error code.
 * @param {string} message - Human-readable error description.
 * @param {unknown} [data] - Optional structured error details.
 * @returns {{jsonrpc: "2.0", id: string | number | null, error: {code: number, message: string, data?: unknown}}} JSON-RPC error response.
 */
function makeError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) {
    error.data = data;
  }
  return {
    jsonrpc: "2.0",
    id: id === undefined ? null : id,
    error
  };
}

/**
 * Builds a JSON-RPC 2.0 success response envelope.
 *
 * @param {string | number | null} id - Request identifier echoed back to the caller.
 * @param {unknown} result - Method result payload.
 * @returns {{jsonrpc: "2.0", id: string | number | null, result: unknown}} JSON-RPC success response.
 */
function makeResult(id, result) {
  return {
    jsonrpc: "2.0",
    id,
    result
  };
}

/**
 * Create a spec-compliant MCP JSON-RPC 2.0 router instance.
 */
export function createMcpServer(options = {}) {
  const name = options.name || SERVER_NAME;
  const version = options.version || SERVER_VERSION;
  const protocolVersion = options.protocolVersion || PROTOCOL_VERSION;

  async function handleSingleMessage(message) {
    if (!message || typeof message !== "object" || Array.isArray(message)) {
      return makeError(null, JSON_RPC_ERRORS.INVALID_REQUEST, "Invalid Request: expected JSON object.");
    }

    const { jsonrpc, id, method, params } = message;
    const isNotification = id === undefined;

    if (jsonrpc !== "2.0" || typeof method !== "string" || method.length === 0) {
      return isNotification
        ? null
        : makeError(id, JSON_RPC_ERRORS.INVALID_REQUEST, "Invalid Request: missing jsonrpc '2.0' or method.");
    }

    if (id !== undefined && id !== null && typeof id !== "string" && typeof id !== "number") {
      return makeError(null, JSON_RPC_ERRORS.INVALID_REQUEST, "Invalid Request: id must be string, number, or null.");
    }

    // Notifications produce no response
    if (method === "notifications/initialized" || method === "notifications/cancelled") {
      return null;
    }

    if (isNotification && method.startsWith("notifications/")) {
      return null;
    }

    try {
      switch (method) {
        case "initialize": {
          const clientProtocol =
            params && typeof params === "object" && typeof params.protocolVersion === "string"
              ? params.protocolVersion
              : protocolVersion;
          return makeResult(id, {
            protocolVersion: clientProtocol || protocolVersion,
            capabilities: {
              tools: { listChanged: false },
              resources: { subscribe: false, listChanged: false },
              prompts: { listChanged: false }
            },
            serverInfo: {
              name,
              version
            }
          });
        }

        case "ping": {
          return makeResult(id, {});
        }

        case "tools/list": {
          return makeResult(id, { tools: listTools() });
        }

        case "tools/call": {
          if (!params || typeof params !== "object" || Array.isArray(params)) {
            return makeError(id, JSON_RPC_ERRORS.INVALID_PARAMS, "Invalid params: expected object with tool name.");
          }
          const toolName = params.name;
          if (typeof toolName !== "string" || toolName.length === 0) {
            return makeError(id, JSON_RPC_ERRORS.INVALID_PARAMS, "Invalid params: missing tool name.");
          }
          const tool = getTool(toolName);
          if (!tool) {
            return makeError(id, JSON_RPC_ERRORS.INVALID_PARAMS, `Unknown tool: ${toolName}`);
          }

          const toolArgs = params.arguments === undefined ? {} : params.arguments;
          const validationErrors = validateAgainstSchema(toolArgs, tool.inputSchema);
          if (validationErrors.length > 0) {
            return makeError(
              id,
              JSON_RPC_ERRORS.INVALID_PARAMS,
              `Invalid arguments for ${toolName}: ${validationErrors.join("; ")}`,
              { validationErrors }
            );
          }

          try {
            const output = await tool.handler(toolArgs);
            return makeResult(id, {
              content: [
                {
                  type: "text",
                  text: typeof output === "string" ? output : JSON.stringify(output, null, 2)
                }
              ],
              isError: false
            });
          } catch (err) {
            return makeResult(id, {
              content: [
                {
                  type: "text",
                  text: err instanceof Error ? err.message : String(err)
                }
              ],
              isError: true
            });
          }
        }

        case "resources/list": {
          return makeResult(id, { resources: listResources() });
        }

        case "resources/read": {
          if (!params || typeof params !== "object" || typeof params.uri !== "string" || params.uri.length === 0) {
            return makeError(id, JSON_RPC_ERRORS.INVALID_PARAMS, "Invalid params: missing resource uri.");
          }
          const content = readResource(params.uri);
          if (!content) {
            return makeError(id, JSON_RPC_ERRORS.INVALID_PARAMS, `Unknown resource URI: ${params.uri}`);
          }
          return makeResult(id, { contents: [content] });
        }

        case "prompts/list": {
          return makeResult(id, { prompts: listPrompts() });
        }

        case "prompts/get": {
          if (!params || typeof params !== "object" || typeof params.name !== "string" || params.name.length === 0) {
            return makeError(id, JSON_RPC_ERRORS.INVALID_PARAMS, "Invalid params: missing prompt name.");
          }
          try {
            const promptResult = getPrompt(params.name, params.arguments);
            if (!promptResult) {
              return makeError(id, JSON_RPC_ERRORS.INVALID_PARAMS, `Unknown prompt: ${params.name}`);
            }
            return makeResult(id, promptResult);
          } catch (err) {
            return makeError(
              id,
              JSON_RPC_ERRORS.INVALID_PARAMS,
              err instanceof Error ? err.message : String(err)
            );
          }
        }

        default: {
          return isNotification
            ? null
            : makeError(id, JSON_RPC_ERRORS.METHOD_NOT_FOUND, `Method not found: ${method}`);
        }
      }
    } catch (err) {
      return isNotification
        ? null
        : makeError(
            id,
            JSON_RPC_ERRORS.INTERNAL_ERROR,
            err instanceof Error ? err.message : "Internal server error"
          );
    }
  }

  async function handleRaw(rawText) {
    let parsed;
    try {
      parsed = sanitizeJson(JSON.parse(rawText));
    } catch {
      return makeError(null, JSON_RPC_ERRORS.PARSE_ERROR, "Parse error: invalid JSON.");
    }

    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        return makeError(null, JSON_RPC_ERRORS.INVALID_REQUEST, "Invalid Request: empty batch.");
      }
      const results = [];
      for (const item of parsed) {
        const res = await handleSingleMessage(item);
        if (res !== null) {
          results.push(res);
        }
      }
      return results.length > 0 ? results : null;
    }

    return handleSingleMessage(parsed);
  }

  return {
    name,
    version,
    protocolVersion,
    handleMessage: handleSingleMessage,
    handleRaw
  };
}

/**
 * Start the MCP server in stdio mode (newline-delimited JSON-RPC 2.0).
 * Logs go exclusively to stderr.
 */
export function startStdio(options = {}) {
  const server = options.server || createMcpServer(options);
  const input = options.input || process.stdin;
  const output = options.output || process.stdout;
  const stderr = options.stderr || process.stderr;

  const rl = readline.createInterface({
    input,
    crlfDelay: Infinity
  });

  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const response = await server.handleRaw(trimmed);
      if (response !== null) {
        output.write(JSON.stringify(response) + "\n");
      }
    } catch (err) {
      stderr.write(`[${server.name}] unhandled stdio error: ${err instanceof Error ? err.message : String(err)}\n`);
    }
  });

  rl.on("close", () => {
    if (typeof options.onClose === "function") {
      options.onClose();
    }
  });

  return {
    server,
    close() {
      rl.close();
    }
  };
}

/**
 * Start the MCP server in Streamable HTTP mode (`POST /mcp`, `GET /health`).
 */
export function startHttp(options = {}) {
  const server = options.server || createMcpServer(options);
  const host = options.host || "127.0.0.1";
  const port = options.port !== undefined ? Number(options.port) : 3333;
  const sessionId = crypto.randomUUID();

  const httpServer = http.createServer(async (req, res) => {
    const urlPath = (req.url || "/").split("?")[0];

    if (req.method === "GET" && urlPath === "/health") {
      res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          status: "ok",
          name: server.name,
          version: server.version,
          protocolVersion: server.protocolVersion,
          transport: "streamable-http"
        })
      );
      return;
    }

    if (req.method === "POST" && urlPath === "/mcp") {
      const chunks = [];
      let totalBytes = 0;

      for await (const chunk of req) {
        totalBytes += chunk.length;
        if (totalBytes > MAX_HTTP_BODY_BYTES) {
          res.writeHead(413, { "content-type": "application/json; charset=utf-8" });
          res.end(
            JSON.stringify(
              makeError(null, JSON_RPC_ERRORS.INVALID_REQUEST, "Payload too large.")
            )
          );
          return;
        }
        chunks.push(chunk);
      }

      const rawBody = Buffer.concat(chunks).toString("utf8");
      const response = await server.handleRaw(rawBody);

      if (response === null) {
        res.writeHead(202, {
          "mcp-session-id": sessionId
        });
        res.end();
        return;
      }

      const isParseError =
        !Array.isArray(response) &&
        response.error &&
        response.error.code === JSON_RPC_ERRORS.PARSE_ERROR;

      res.writeHead(isParseError ? 400 : 200, {
        "content-type": "application/json; charset=utf-8",
        "mcp-session-id": sessionId
      });
      res.end(JSON.stringify(response));
      return;
    }

    res.writeHead(404, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "Not found" }));
  });

  return new Promise((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(port, host, () => {
      httpServer.removeListener("error", reject);
      const addr = httpServer.address();
      const boundPort = typeof addr === "object" && addr ? addr.port : port;
      const url = `http://${host}:${boundPort}`;
      resolve({
        server: httpServer,
        mcpServer: server,
        host,
        port: boundPort,
        url,
        sessionId,
        close() {
          return new Promise((res, rej) => {
            httpServer.close((err) => (err ? rej(err) : res()));
          });
        }
      });
    });
  });
}
