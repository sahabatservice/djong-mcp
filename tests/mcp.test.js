import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import readline from "node:readline";
import { fileURLToPath } from "node:url";
import {
  createMcpServer,
  startHttp,
  JSON_RPC_ERRORS,
  SERVER_NAME,
  SERVER_VERSION
} from "../src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_PATH = path.resolve(__dirname, "../bin/djong-mcp.js");

function parseToolPayload(response) {
  assert.equal(response.error, undefined);
  assert.equal(response.result.isError, false);
  assert.equal(response.result.content[0].type, "text");
  return JSON.parse(response.result.content[0].text);
}

test("MCP core protocol methods: initialize, notifications/initialized, ping, errors", async () => {
  const server = createMcpServer();

  const initRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-03-26", clientInfo: { name: "test-client", version: "1.0.0" } }
  });
  assert.equal(initRes.jsonrpc, "2.0");
  assert.equal(initRes.id, 1);
  assert.equal(initRes.result.serverInfo.name, SERVER_NAME);
  assert.equal(initRes.result.serverInfo.version, SERVER_VERSION);
  assert.equal(initRes.result.protocolVersion, "2025-03-26");
  assert.ok(initRes.result.capabilities.tools);
  assert.ok(initRes.result.capabilities.resources);
  assert.ok(initRes.result.capabilities.prompts);

  const notifRes = await server.handleMessage({
    jsonrpc: "2.0",
    method: "notifications/initialized"
  });
  assert.equal(notifRes, null);

  const pingRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 2,
    method: "ping"
  });
  assert.deepEqual(pingRes, { jsonrpc: "2.0", id: 2, result: {} });

  const parseErr = await server.handleRaw("{not valid json");
  assert.equal(parseErr.error.code, JSON_RPC_ERRORS.PARSE_ERROR);

  const invalidReq = await server.handleMessage({ jsonrpc: "1.0", id: 3, method: "ping" });
  assert.equal(invalidReq.error.code, JSON_RPC_ERRORS.INVALID_REQUEST);

  const unknownMethod = await server.handleMessage({ jsonrpc: "2.0", id: 4, method: "unknown/method" });
  assert.equal(unknownMethod.error.code, JSON_RPC_ERRORS.METHOD_NOT_FOUND);

  const invalidParams = await server.handleMessage({
    jsonrpc: "2.0",
    id: 5,
    method: "tools/call",
    params: { name: "nonexistent_tool", arguments: {} }
  });
  assert.equal(invalidParams.error.code, JSON_RPC_ERRORS.INVALID_PARAMS);
});

test("MCP resources/list and resources/read", async () => {
  const server = createMcpServer();

  const listRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 10,
    method: "resources/list"
  });
  const uris = listRes.result.resources.map((r) => r.uri);
  assert.deepEqual(uris, [
    "djong://ecosystem/catalog",
    "djong://ecosystem/registries",
    "djong://guides/security-checklist"
  ]);

  const catalogRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 11,
    method: "resources/read",
    params: { uri: "djong://ecosystem/catalog" }
  });
  assert.equal(catalogRes.result.contents.length, 1);
  assert.equal(catalogRes.result.contents[0].mimeType, "application/json");
  const parsedCatalog = JSON.parse(catalogRes.result.contents[0].text);
  assert.equal(parsedCatalog.ecosystem, "Djong");
  assert.ok(parsedCatalog.packages.length >= 6);

  const checklistRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 12,
    method: "resources/read",
    params: { uri: "djong://guides/security-checklist" }
  });
  assert.equal(checklistRes.result.contents[0].mimeType, "text/markdown");
  assert.match(checklistRes.result.contents[0].text, /Djong Security Checklist/);
});

test("MCP prompts/list and prompts/get", async () => {
  const server = createMcpServer();

  const listRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 20,
    method: "prompts/list"
  });
  const names = listRes.result.prompts.map((p) => p.name);
  assert.deepEqual(names, ["djong_new_service", "djong_security_review"]);

  const newSvcRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 21,
    method: "prompts/get",
    params: {
      name: "djong_new_service",
      arguments: { framework: "go", serviceName: "billing-rpc", domain: "invoice processing" }
    }
  });
  assert.equal(newSvcRes.result.messages.length, 1);
  assert.match(newSvcRes.result.messages[0].content.text, /billing-rpc/);

  const secRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 22,
    method: "prompts/get",
    params: {
      name: "djong_security_review",
      arguments: { targetDir: "/tmp/example" }
    }
  });
  assert.match(secRes.result.messages[0].content.text, /djong_security_audit/);

  const missingArgRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 23,
    method: "prompts/get",
    params: { name: "djong_new_service", arguments: { framework: "go" } }
  });
  assert.equal(missingArgRes.error.code, JSON_RPC_ERRORS.INVALID_PARAMS);
});

test("tools/list and all 5 Djong tools", async () => {
  const server = createMcpServer();

  const toolsRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 30,
    method: "tools/list"
  });
  const toolNames = toolsRes.result.tools.map((t) => t.name);
  assert.deepEqual(toolNames, [
    "djong_list_ecosystem",
    "djong_scaffold",
    "djong_generate_action",
    "djong_security_audit",
    "djong_compare_framework"
  ]);

  // 1. djong_list_ecosystem
  const ecoRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 31,
    method: "tools/call",
    params: { name: "djong_list_ecosystem", arguments: { category: "framework" } }
  });
  const ecoData = parseToolPayload(ecoRes);
  assert.equal(ecoData.count, 6);
  assert.ok(ecoData.packages.every((p) => p.dependencies === 0));

  // 2a. djong_scaffold (dryRun)
  const dryRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 32,
    method: "tools/call",
    params: {
      name: "djong_scaffold",
      arguments: { framework: "js", name: "orders-api", dryRun: true }
    }
  });
  const dryData = parseToolPayload(dryRes);
  assert.equal(dryData.dryRun, true);
  assert.ok(dryData.files.some((f) => f.path === "package.json"));

  // 2b. djong_scaffold (real temp directory)
  const scaffoldTempDir = fs.mkdtempSync(path.join(os.tmpdir(), "djong-mcp-scaffold-"));
  try {
    const writeRes = await server.handleMessage({
      jsonrpc: "2.0",
      id: 33,
      method: "tools/call",
      params: {
        name: "djong_scaffold",
        arguments: {
          framework: "go",
          name: "ledger-svc",
          targetDir: scaffoldTempDir,
          dryRun: false
        }
      }
    });
    const writeData = parseToolPayload(writeRes);
    assert.equal(writeData.dryRun, false);
    assert.ok(fs.existsSync(path.join(scaffoldTempDir, "go.mod")));
    assert.ok(fs.existsSync(path.join(scaffoldTempDir, "main.go")));
  } finally {
    fs.rmSync(scaffoldTempDir, { recursive: true, force: true });
  }

  // 3. djong_generate_action
  const actionRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 34,
    method: "tools/call",
    params: {
      name: "djong_generate_action",
      arguments: {
        framework: "py",
        actionName: "createOrder",
        description: "Create a customer order",
        fields: [
          { name: "order_id", type: "string", required: true },
          { name: "amount", type: "integer", required: true }
        ]
      }
    }
  });
  const actionData = parseToolPayload(actionRes);
  assert.equal(actionData.language, "python");
  assert.match(actionData.code, /def create_order/);
  assert.equal(actionData.mcpToolDefinition.name, "create_order");

  // 4. djong_security_audit on temp dir with synthetic findings
  const auditTempDir = fs.mkdtempSync(path.join(os.tmpdir(), "djong-mcp-audit-"));
  try {
    const syntheticAwsKey = "AKIA" + "0123456789ABCDEF";
    const syntheticImds = ["169", "254", "169", "254"].join(".");
    fs.writeFileSync(path.join(auditTempDir, ".env"), "SECRET=1\n", "utf8");
    fs.writeFileSync(
      path.join(auditTempDir, "app.js"),
      [
        `const key = "${syntheticAwsKey}";`,
        `const meta = "http://${syntheticImds}/latest/meta-data/";`,
        "const out = eval('1 + 1');"
      ].join("\n"),
      "utf8"
    );
    fs.writeFileSync(
      path.join(auditTempDir, "package.json"),
      JSON.stringify({ name: "audit-target", dependencies: { lodash: "^4.17.21" } }),
      "utf8"
    );

    const auditRes = await server.handleMessage({
      jsonrpc: "2.0",
      id: 35,
      method: "tools/call",
      params: { name: "djong_security_audit", arguments: { targetDir: auditTempDir } }
    });
    const auditData = parseToolPayload(auditRes);
    assert.equal(auditData.summary.totalExternalRuntimeDependencies, 1);
    const rulesFound = new Set(auditData.findings.map((f) => f.rule));
    assert.ok(rulesFound.has("committed_env_file"));
    assert.ok(rulesFound.has("aws_access_key"));
    assert.ok(rulesFound.has("aws_imds_ip"));
    assert.ok(rulesFound.has("js_eval"));
    // Verify secret redaction in snippet
    const secretFinding = auditData.findings.find((f) => f.rule === "aws_access_key");
    assert.ok(!secretFinding.snippet.includes(syntheticAwsKey));
  } finally {
    fs.rmSync(auditTempDir, { recursive: true, force: true });
  }

  // 5. djong_compare_framework
  const cmpRes = await server.handleMessage({
    jsonrpc: "2.0",
    id: 36,
    method: "tools/call",
    params: { name: "djong_compare_framework", arguments: { framework: "rs" } }
  });
  const cmpData = parseToolPayload(cmpRes);
  assert.equal(cmpData.framework, "rs");
  assert.ok(cmpData.alternatives.includes("Axum"));
  assert.ok(cmpData.strengths.length > 0);
  assert.ok(cmpData.tradeoffs.length > 0);
});

test("stdio transport: spawn bin/djong-mcp.js child process and exchange JSON-RPC", async () => {
  const child = spawn(process.execPath, [BIN_PATH], {
    stdio: ["pipe", "pipe", "pipe"]
  });

  const rl = readline.createInterface({ input: child.stdout });
  const received = [];
  const nextMessage = () =>
    new Promise((resolve, reject) => {
      if (received.length > 0) {
        resolve(received.shift());
        return;
      }
      const onLine = (line) => {
        rl.removeListener("close", onClose);
        resolve(JSON.parse(line));
      };
      const onClose = () => reject(new Error("Child stdout closed before response"));
      rl.once("line", onLine);
      rl.once("close", onClose);
    });

  try {
    child.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", id: 100, method: "initialize", params: {} }) + "\n"
    );
    const init = await nextMessage();
    assert.equal(init.id, 100);
    assert.equal(init.result.serverInfo.name, SERVER_NAME);

    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 101, method: "tools/list" }) + "\n");
    const toolsList = await nextMessage();
    assert.equal(toolsList.id, 101);
    assert.equal(toolsList.result.tools.length, 5);
  } finally {
    rl.close();
    child.stdin.end();
    child.kill();
  }
});

test("Streamable HTTP transport: GET /health and POST /mcp", async () => {
  const handle = await startHttp({ port: 0 });
  try {
    const healthRes = await fetch(`${handle.url}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, "ok");
    assert.equal(healthJson.name, SERVER_NAME);
    assert.equal(healthJson.transport, "streamable-http");

    const initRes = await fetch(`${handle.url}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 200, method: "initialize", params: {} })
    });
    assert.equal(initRes.status, 200);
    assert.ok(initRes.headers.get("mcp-session-id"));
    const initJson = await initRes.json();
    assert.equal(initJson.id, 200);
    assert.equal(initJson.result.serverInfo.version, SERVER_VERSION);

    const notifRes = await fetch(`${handle.url}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })
    });
    assert.equal(notifRes.status, 202);

    const badJsonRes = await fetch(`${handle.url}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{bad"
    });
    assert.equal(badJsonRes.status, 400);
    const badJson = await badJsonRes.json();
    assert.equal(badJson.error.code, JSON_RPC_ERRORS.PARSE_ERROR);
  } finally {
    await handle.close();
  }
});

test("security hardening: blocks path traversal in scaffold/audit and strips prototype-pollution keys", async () => {
  const server = createMcpServer();

  // Prototype-pollution keys stripped during raw JSON-RPC parsing
  const protoRes = await server.handleRaw(
    '{"jsonrpc":"2.0","id":301,"method":"tools/call","params":{"name":"djong_list_ecosystem","arguments":{"__proto__":{"polluted":true},"constructor":"bad","category":"all"}}}'
  );
  assert.equal(protoRes.result.isError, false);
  assert.equal(({}).polluted, undefined);

  // Path traversal rejected in djong_scaffold
  const travScaffold = await server.handleMessage({
    jsonrpc: "2.0",
    id: 302,
    method: "tools/call",
    params: {
      name: "djong_scaffold",
      arguments: { framework: "js", name: "demo", targetDir: "../escape-dir", dryRun: false }
    }
  });
  assert.equal(travScaffold.result.isError, true);
  assert.match(travScaffold.result.content[0].text, /Path traversal/i);

  // Path traversal rejected in djong_security_audit
  const travAudit = await server.handleMessage({
    jsonrpc: "2.0",
    id: 303,
    method: "tools/call",
    params: {
      name: "djong_security_audit",
      arguments: { targetDir: "../../etc" }
    }
  });
  assert.equal(travAudit.result.isError, true);
  assert.match(travAudit.result.content[0].text, /Path traversal/i);
});
