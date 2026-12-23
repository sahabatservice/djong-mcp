#!/usr/bin/env node
import { SERVER_NAME, SERVER_VERSION, startHttp, startStdio } from "../src/index.js";

/**
 * Parses CLI arguments for the `djong-mcp` executable.
 *
 * @param {string[]} argv - Command-line arguments excluding the Node executable and script path.
 * @returns {{http: boolean, port: number, host: string, help: boolean, version: boolean}} Parsed CLI options.
 */
function parseArgs(argv) {
  const args = {
    http: false,
    port: 3333,
    host: "127.0.0.1",
    help: false,
    version: false
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--http") {
      args.http = true;
    } else if (token === "--port" || token === "-p") {
      const next = argv[i + 1];
      if (!next || Number.isNaN(Number(next))) {
        throw new Error(`Invalid value for ${token}: ${next ?? ""}`);
      }
      args.port = Number(next);
      i += 1;
    } else if (token.startsWith("--port=")) {
      const val = Number(token.slice("--port=".length));
      if (Number.isNaN(val)) {
        throw new Error(`Invalid value for --port: ${token}`);
      }
      args.port = val;
    } else if (token === "--host") {
      const next = argv[i + 1];
      if (!next) {
        throw new Error("Missing value for --host");
      }
      args.host = next;
      i += 1;
    } else if (token.startsWith("--host=")) {
      args.host = token.slice("--host=".length);
    } else if (token === "--help" || token === "-h") {
      args.help = true;
    } else if (token === "--version" || token === "-v") {
      args.version = true;
    } else {
      throw new Error(`Unknown option: ${token}`);
    }
  }

  return args;
}

/**
 * Writes CLI usage and option help text to stderr.
 */
function printHelp() {
  process.stderr.write(
    [
      `${SERVER_NAME} v${SERVER_VERSION} - Zero-dependency MCP server for the Djong ecosystem`,
      "",
      "Usage:",
      "  djong-mcp                         Start in stdio MCP mode (default)",
      "  djong-mcp --http [--port 3333]    Start in Streamable HTTP mode (POST /mcp, GET /health)",
      "",
      "Options:",
      "  --http              Enable Streamable HTTP transport",
      "  --port, -p <port>   HTTP listen port (default: 3333)",
      "  --host <host>       HTTP listen host (default: 127.0.0.1)",
      "  --version, -v       Print server version",
      "  --help, -h          Show this help message",
      ""
    ].join("\n")
  );
}

/**
 * Entry point for the `djong-mcp` CLI; starts either Streamable HTTP or stdio MCP transport.
 *
 * @returns {Promise<void>}
 */
async function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }

  if (parsed.help) {
    printHelp();
    process.exit(0);
  }

  if (parsed.version) {
    process.stdout.write(`${SERVER_VERSION}\n`);
    process.exit(0);
  }

  if (parsed.http) {
    const handle = await startHttp({ host: parsed.host, port: parsed.port });
    process.stderr.write(
      `[${SERVER_NAME}] Streamable HTTP MCP server listening on ${handle.url}/mcp (health: ${handle.url}/health)\n`
    );
    const shutdown = async () => {
      await handle.close();
      process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
    return;
  }

  startStdio();
  process.stderr.write(`[${SERVER_NAME}] stdio MCP server ready (v${SERVER_VERSION})\n`);
}

main().catch((err) => {
  process.stderr.write(`[${SERVER_NAME}] fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
