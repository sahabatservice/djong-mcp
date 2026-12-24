# @djong/mcp

[![npm](https://img.shields.io/npm/v/%40djong%2Fmcp?style=flat-square&color=CB3837)](https://www.npmjs.com/package/@djong/mcp)

Official zero-dependency Model Context Protocol (MCP) server for the Djong ecosystem.

Built strictly on the Node.js 22+ standard library (`node:http`, `node:fs`, `node:path`, `node:readline`, `node:crypto`) with zero runtime or development dependencies.

[Bahasa Indonesia](README.id.md)

## Features

- **Zero dependencies**: `"dependencies": {}` in `package.json`.
- **Dual transport**:
  - **stdio** (default): Newline-delimited JSON-RPC 2.0 on `stdin`/`stdout` (diagnostics on `stderr`).
  - **Streamable HTTP** (`--http --port 3333`): `POST /mcp` and `GET /health` bound to `127.0.0.1` by default.
- **5 Built-in Tools**:
  - `djong_list_ecosystem`: Catalog of Djong frameworks, CLI, MCP server, and official registry install commands.
  - `djong_scaffold`: Scaffolds zero-dependency starter projects (`js`, `py`, `php`, `net`, `go`, `rs`, `djong`) with `dryRun` preview and path-traversal protection.
  - `djong_generate_action`: Generates idiomatic Zero-API RPC + schema validation + MCP-ready action code for `js`, `py`, `php`, `net`, `go`, or `rs`.
  - `djong_security_audit`: Scans directories for leaked secret patterns, committed `.env` files, SSRF metadata literals, dangerous sinks, and external dependency counts in manifests.
  - `djong_compare_framework`: Objective engineering trade-offs comparing any Djong framework against mainstream alternatives.
- **3 Built-in Resources**:
  - `djong://ecosystem/catalog`
  - `djong://ecosystem/registries`
  - `djong://guides/security-checklist`
- **2 Built-in Prompts**:
  - `djong_new_service`
  - `djong_security_review`

## Quick Start

### stdio (default)

```bash
npx -y @djong/mcp
```

### Streamable HTTP

```bash
npx -y @djong/mcp --http --port 3333
```

Health check:

```bash
curl http://127.0.0.1:3333/health
```

## Client Configuration

### Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "djong": {
      "command": "npx",
      "args": ["-y", "@djong/mcp"]
    }
  }
}
```

### Cursor

Add to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "djong": {
      "command": "npx",
      "args": ["-y", "@djong/mcp"]
    }
  }
}
```

### VS Code

Add to `.vscode/mcp.json`:

```json
{
  "servers": {
    "djong": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@djong/mcp"]
    }
  }
}
```

### Antigravity

Add to your Antigravity MCP configuration (`mcp_config.json`):

```json
{
  "mcpServers": {
    "djong": {
      "command": "npx",
      "args": ["-y", "@djong/mcp"]
    }
  }
}
```

## Programmatic API

```js
import { createMcpServer, startStdio, startHttp } from "@djong/mcp";

const server = createMcpServer();
const response = await server.handleMessage({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/list"
});

// Start Streamable HTTP on an ephemeral port
const httpHandle = await startHttp({ port: 0 });
console.log(httpHandle.url);
await httpHandle.close();
```

## Testing

Requires Node.js 22 or newer:

```bash
npm test
```

## License

MIT
