import fs from "node:fs";
import path from "node:path";
import { ECOSYSTEM_CATALOG } from "./resources.js";

const SAFE_PROJECT_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const SAFE_ACTION_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/;
const SAFE_FIELD_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/;

const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "target",
  "vendor",
  ".venv",
  "venv",
  "__pycache__",
  "dist",
  "build",
  "bin",
  "obj",
  ".next",
  "coverage"
]);

const MAX_SCAN_FILE_BYTES = 1024 * 1024; // 1 MiB

/**
 * Strict JSON Schema validator (subset used by MCP tool definitions).
 */
export function validateAgainstSchema(value, schema, fieldPath = "arguments") {
  const errors = [];
  if (!schema || typeof schema !== "object") {
    return errors;
  }

  if (schema.type) {
    const validType = checkType(value, schema.type);
    if (!validType) {
      errors.push(`${fieldPath}: expected type ${schema.type}`);
      return errors;
    }
  }

  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${fieldPath}: must be one of ${schema.enum.join(", ")}`);
  }

  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${fieldPath}: length must be >= ${schema.minLength}`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(`${fieldPath}: length must be <= ${schema.maxLength}`);
    }
    if (schema.pattern !== undefined) {
      const re = new RegExp(schema.pattern);
      if (!re.test(value)) {
        errors.push(`${fieldPath}: does not match pattern ${schema.pattern}`);
      }
    }
  }

  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${fieldPath}: must be >= ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${fieldPath}: must be <= ${schema.maximum}`);
    }
  }

  if (Array.isArray(value) && schema.items) {
    for (let i = 0; i < value.length; i += 1) {
      errors.push(...validateAgainstSchema(value[i], schema.items, `${fieldPath}[${i}]`));
    }
  }

  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (value[reqKey] === undefined) {
          errors.push(`${fieldPath}.${reqKey}: is required`);
        }
      }
    }

    const props = schema.properties || {};
    for (const [key, val] of Object.entries(value)) {
      if (Object.hasOwn(props, key)) {
        errors.push(...validateAgainstSchema(val, props[key], `${fieldPath}.${key}`));
      } else if (schema.additionalProperties === false) {
        errors.push(`${fieldPath}.${key}: unexpected property`);
      }
    }
  }

  return errors;
}

/**
 * Checks whether a value matches a JSON Schema primitive or container type.
 *
 * @param {unknown} value - Value to inspect.
 * @param {string} expected - Expected JSON Schema type (`object`, `array`, `string`, `boolean`, `number`, or `integer`).
 * @returns {boolean} True when the value matches the expected type.
 */
function checkType(value, expected) {
  switch (expected) {
    case "object":
      return value !== null && typeof value === "object" && !Array.isArray(value);
    case "array":
      return Array.isArray(value);
    case "string":
      return typeof value === "string";
    case "boolean":
      return typeof value === "boolean";
    case "number":
      return typeof value === "number" && Number.isFinite(value);
    case "integer":
      return typeof value === "number" && Number.isInteger(value);
    default:
      return true;
  }
}

/**
 * Converts a hyphen-, underscore-, or space-delimited identifier to camelCase.
 *
 * @param {string} input - Raw identifier string.
 * @returns {string} camelCase identifier, defaulting to `"action"` if empty.
 */
function toCamelCase(input) {
  const parts = input.split(/[-_\s]+/).filter(Boolean);
  if (parts.length === 0) return "action";
  return parts
    .map((p, idx) => (idx === 0 ? p[0].toLowerCase() + p.slice(1) : p[0].toUpperCase() + p.slice(1)))
    .join("");
}

/**
 * Converts an identifier string to PascalCase.
 *
 * @param {string} input - Raw identifier string.
 * @returns {string} PascalCase identifier.
 */
function toPascalCase(input) {
  const camel = toCamelCase(input);
  return camel[0].toUpperCase() + camel.slice(1);
}

/**
 * Converts a camelCase, PascalCase, or delimited identifier to snake_case.
 *
 * @param {string} input - Raw identifier string.
 * @returns {string} Lowercase snake_case identifier.
 */
function toSnakeCase(input) {
  return input
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[-\s]+/g, "_")
    .toLowerCase();
}

/**
 * Generates starter project file definitions for a given Djong framework or workspace.
 *
 * @param {string} framework - Target framework identifier (`js`, `py`, `php`, `net`, `go`, `rs`, or `djong`).
 * @param {string} name - Validated project name.
 * @returns {Array<{path: string, content: string}>} Relative file paths and their UTF-8 contents.
 */
function buildScaffoldFiles(framework, name) {
  const snake = toSnakeCase(name).replace(/[^a-z0-9_]/g, "_") || "djong_app";
  const pascal = toPascalCase(name).replace(/[^a-zA-Z0-9]/g, "") || "DjongApp";

  switch (framework) {
    case "js":
      return [
        {
          path: "package.json",
          content: JSON.stringify(
            {
              name,
              version: "0.1.0",
              type: "module",
              scripts: {
                start: "node src/server.js",
                test: "node --test tests/*.test.js"
              },
              engines: { node: ">=22.0.0" },
              dependencies: {}
            },
            null,
            2
          ) + "\n"
        },
        {
          path: "src/server.js",
          content: [
            'import http from "node:http";',
            "",
            "const PORT = Number(process.env.PORT || 3000);",
            "",
            "export const actions = {",
            "  ping() {",
            `    return { ok: true, service: ${JSON.stringify(name)}, timestamp: new Date().toISOString() };`,
            "  }",
            "};",
            "",
            "export function createServer() {",
            "  return http.createServer(async (req, res) => {",
            '    if (req.method === "GET" && req.url === "/health") {',
            '      res.writeHead(200, { "content-type": "application/json" });',
            '      res.end(JSON.stringify({ status: "ok" }));',
            "      return;",
            "    }",
            '    if (req.method === "POST" && req.url === "/rpc") {',
            "      let raw = \"\";",
            "      for await (const chunk of req) raw += chunk;",
            "      try {",
            "        const { action, params = {} } = JSON.parse(raw || \"{}\");",
            "        if (!Object.hasOwn(actions, action)) {",
            '          res.writeHead(404, { "content-type": "application/json" });',
            '          res.end(JSON.stringify({ error: "Unknown action" }));',
            "          return;",
            "        }",
            "        const result = await actions[action](params);",
            '        res.writeHead(200, { "content-type": "application/json" });',
            "        res.end(JSON.stringify({ result }));",
            "      } catch (err) {",
            '        res.writeHead(400, { "content-type": "application/json" });',
            "        res.end(JSON.stringify({ error: err.message }));",
            "      }",
            "      return;",
            "    }",
            '    res.writeHead(404, { "content-type": "application/json" });',
            '    res.end(JSON.stringify({ error: "Not found" }));',
            "  });",
            "}",
            "",
            'if (import.meta.url === `file://${process.argv[1]}`) {',
            '  createServer().listen(PORT, "127.0.0.1");',
            "}",
            ""
          ].join("\n")
        },
        {
          path: "tests/server.test.js",
          content: [
            'import test from "node:test";',
            'import assert from "node:assert/strict";',
            'import { actions } from "../src/server.js";',
            "",
            'test("ping action returns ok", () => {',
            "  const res = actions.ping();",
            "  assert.equal(res.ok, true);",
            `  assert.equal(res.service, ${JSON.stringify(name)});`,
            "});",
            ""
          ].join("\n")
        }
      ];

    case "py":
      return [
        {
          path: "pyproject.toml",
          content: [
            "[project]",
            `name = ${JSON.stringify(name)}`,
            'version = "0.1.0"',
            'requires-python = ">=3.12"',
            "dependencies = []",
            ""
          ].join("\n")
        },
        {
          path: "src/app.py",
          content: [
            "from http.server import BaseHTTPRequestHandler, HTTPServer",
            "import json",
            "",
            "def action_ping(_params: dict) -> dict:",
            `    return {"ok": True, "service": ${JSON.stringify(name)}}`,
            "",
            'ACTIONS = {"ping": action_ping}',
            "",
            "class RpcHandler(BaseHTTPRequestHandler):",
            "    def do_POST(self) -> None:",
            '        if self.path != "/rpc":',
            "            self.send_error(404)",
            "            return",
            '        length = int(self.headers.get("Content-Length", "0"))',
            '        payload = json.loads(self.rfile.read(length).decode("utf-8") or "{}")',
            '        fn = ACTIONS.get(payload.get("action", ""))',
            "        if fn is None:",
            "            self.send_response(404)",
            "            self.end_headers()",
            '            self.wfile.write(b\'{"error":"Unknown action"}\')',
            "            return",
            '        body = json.dumps({"result": fn(payload.get("params", {}))}).encode("utf-8")',
            "        self.send_response(200)",
            '        self.send_header("Content-Type", "application/json")',
            "        self.end_headers()",
            "        self.wfile.write(body)",
            "",
            'if __name__ == "__main__":',
            '    HTTPServer(("127.0.0.1", 8000), RpcHandler).serve_forever()',
            ""
          ].join("\n")
        },
        {
          path: "tests/test_app.py",
          content: [
            "import unittest",
            "from src.app import action_ping",
            "",
            "class TestApp(unittest.TestCase):",
            "    def test_ping(self) -> None:",
            "        res = action_ping({})",
            '        self.assertTrue(res["ok"])',
            "",
            'if __name__ == "__main__":',
            "    unittest.main()",
            ""
          ].join("\n")
        }
      ];

    case "php":
      return [
        {
          path: "composer.json",
          content: JSON.stringify(
            {
              name: `djong/${snake}`,
              description: "Zero-dependency Djong PHP starter service.",
              type: "project",
              require: {
                php: ">=8.3"
              },
              autoload: {
                "psr-4": {
                  "App\\": "src/"
                }
              }
            },
            null,
            2
          ) + "\n"
        },
        {
          path: "public/index.php",
          content: [
            "<?php",
            "declare(strict_types=1);",
            "",
            "header('Content-Type: application/json');",
            "$uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);",
            "if ($uri === '/health') {",
            "    echo json_encode(['status' => 'ok']);",
            "    exit;",
            "}",
            "if ($uri === '/rpc' && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {",
            "    $payload = json_decode(file_get_contents('php://input') ?: '{}', true);",
            "    if (($payload['action'] ?? '') === 'ping') {",
            `        echo json_encode(['result' => ['ok' => true, 'service' => '${name}']]);`,
            "        exit;",
            "    }",
            "    http_response_code(404);",
            "    echo json_encode(['error' => 'Unknown action']);",
            "    exit;",
            "}",
            "http_response_code(404);",
            "echo json_encode(['error' => 'Not found']);",
            ""
          ].join("\n")
        }
      ];

    case "net":
      return [
        {
          path: `${pascal}.csproj`,
          content: [
            '<Project Sdk="Microsoft.NET.Sdk">',
            "  <PropertyGroup>",
            "    <OutputType>Exe</OutputType>",
            "    <TargetFramework>net9.0</TargetFramework>",
            "    <Nullable>enable</Nullable>",
            "    <ImplicitUsings>enable</ImplicitUsings>",
            "  </PropertyGroup>",
            "</Project>",
            ""
          ].join("\n")
        },
        {
          path: "Program.cs",
          content: [
            "using System.Net;",
            "using System.Text;",
            "using System.Text.Json;",
            "",
            "var listener = new HttpListener();",
            'listener.Prefixes.Add("http://127.0.0.1:5000/");',
            "listener.Start();",
            "",
            "while (true)",
            "{",
            "    var ctx = await listener.GetContextAsync();",
            '    var payload = JsonSerializer.Serialize(new { ok = true, service = "' + name + '" });',
            "    var bytes = Encoding.UTF8.GetBytes(payload);",
            '    ctx.Response.ContentType = "application/json";',
            "    ctx.Response.ContentLength64 = bytes.Length;",
            "    await ctx.Response.OutputStream.WriteAsync(bytes);",
            "    ctx.Response.Close();",
            "}",
            ""
          ].join("\n")
        }
      ];

    case "go":
      return [
        {
          path: "go.mod",
          content: `module example.com/${snake}\n\ngo 1.23\n`
        },
        {
          path: "main.go",
          content: [
            "package main",
            "",
            "import (",
            '\t"encoding/json"',
            '\t"net/http"',
            ")",
            "",
            "func main() {",
            "\tmux := http.NewServeMux()",
            '\tmux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {',
            '\t\tw.Header().Set("Content-Type", "application/json")',
            '\t\t_ = json.NewEncoder(w).Encode(map[string]any{"status": "ok"})',
            "\t})",
            '\tmux.HandleFunc("POST /rpc", func(w http.ResponseWriter, r *http.Request) {',
            '\t\tw.Header().Set("Content-Type", "application/json")',
            `\t\t_ = json.NewEncoder(w).Encode(map[string]any{"result": map[string]any{"ok": true, "service": ${JSON.stringify(name)}}})`,
            "\t})",
            '\t_ = http.ListenAndServe("127.0.0.1:8080", mux)',
            "}",
            ""
          ].join("\n")
        }
      ];

    case "rs":
      return [
        {
          path: "Cargo.toml",
          content: [
            "[package]",
            `name = ${JSON.stringify(snake)}`,
            'version = "0.1.0"',
            'edition = "2021"',
            "",
            "[dependencies]",
            ""
          ].join("\n")
        },
        {
          path: "src/main.rs",
          content: [
            "use std::io::{Read, Write};",
            "use std::net::TcpListener;",
            "",
            "fn main() {",
            '    let listener = TcpListener::bind("127.0.0.1:8080").expect("bind failed");',
            "    for stream in listener.incoming().flatten() {",
            "        let mut stream = stream;",
            "        let mut buf = [0u8; 4096];",
            "        let _ = stream.read(&mut buf);",
            `        let body = r#"{"ok":true,"service":"${name}"}"#;`,
            '        let response = format!("HTTP/1.1 200 OK\\r\\nContent-Type: application/json\\r\\nContent-Length: {}\\r\\n\\r\\n{}", body.len(), body);',
            "        let _ = stream.write_all(response.as_bytes());",
            "    }",
            "}",
            ""
          ].join("\n")
        }
      ];

    case "djong":
      return [
        {
          path: "djong.json",
          content: JSON.stringify(
            {
              name,
              version: "0.1.0",
              zeroDependencies: true,
              mcp: {
                enabled: true,
                server: "@djong/mcp"
              },
              services: []
            },
            null,
            2
          ) + "\n"
        },
        {
          path: "README.md",
          content: [
            `# ${name}`,
            "",
            "Zero-dependency Djong workspace.",
            "",
            "## Commands",
            "",
            "```bash",
            "npx -y @djong/mcp",
            "```",
            ""
          ].join("\n")
        }
      ];

    default:
      throw new Error(`Unsupported framework: ${framework}`);
  }
}

/**
 * Resolves a relative file path inside a base directory while rejecting null bytes and path traversal.
 *
 * @param {string} baseDir - Allowed root directory path.
 * @param {string} relativeFile - Relative target path within `baseDir`.
 * @returns {string} Verified absolute path inside `baseDir`.
 */
function resolveSafeSubpath(baseDir, relativeFile) {
  if (relativeFile.includes("\0") || path.isAbsolute(relativeFile)) {
    throw new Error(`Unsafe file path: ${relativeFile}`);
  }
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relativeFile);
  const rel = path.relative(resolvedBase, resolvedTarget);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path traversal detected: ${relativeFile}`);
  }
  return resolvedTarget;
}

/**
 * Generates idiomatic Zero-API RPC action code, input validation, and an MCP tool definition for a framework.
 *
 * @param {string} framework - Target framework identifier (`js`, `py`, `php`, `net`, `go`, or `rs`).
 * @param {string} actionName - Action identifier name.
 * @param {string | undefined} description - Optional human-readable description of the action.
 * @param {Array<{name: string, type: string, required?: boolean}> | undefined} fields - Optional input field definitions.
 * @returns {{framework: string, actionName: string, language: string, mcpToolDefinition: object, code: string}} Generated action artifact.
 */
function generateActionCode(framework, actionName, description, fields) {
  const camel = toCamelCase(actionName);
  const pascal = toPascalCase(actionName);
  const snake = toSnakeCase(actionName);
  const desc = description || `Execute ${actionName} Zero-API RPC action.`;
  const normalizedFields = Array.isArray(fields) && fields.length > 0
    ? fields
    : [
        { name: "id", type: "string", required: true },
        { name: "active", type: "boolean", required: false }
      ];

  const jsonSchema = {
    type: "object",
    properties: Object.fromEntries(
      normalizedFields.map((f) => [f.name, { type: f.type }])
    ),
    required: normalizedFields.filter((f) => f.required !== false).map((f) => f.name),
    additionalProperties: false
  };

  let code = "";
  let language = "javascript";

  switch (framework) {
    case "js": {
      language = "javascript";
      const checks = normalizedFields.map((f) => {
        const jsType = f.type === "integer" ? "number" : f.type;
        const intCheck = f.type === "integer" ? ` || !Number.isInteger(input.${f.name})` : "";
        if (f.required !== false) {
          return `  if (typeof input.${f.name} !== "${jsType}"${intCheck}) throw new TypeError("${f.name} must be ${f.type}");`;
        }
        return `  if (input.${f.name} !== undefined && (typeof input.${f.name} !== "${jsType}"${intCheck})) throw new TypeError("${f.name} must be ${f.type}");`;
      });
      code = [
        `export const ${camel}Action = {`,
        `  name: ${JSON.stringify(actionName)},`,
        `  description: ${JSON.stringify(desc)},`,
        `  inputSchema: ${JSON.stringify(jsonSchema, null, 2).replace(/\n/g, "\n  ")},`,
        "  validate(input) {",
        '    if (!input || typeof input !== "object" || Array.isArray(input)) {',
        '      throw new TypeError("input must be an object");',
        "    }",
        ...checks.map((c) => `  ${c}`),
        "    return input;",
        "  },",
        "  async execute(input) {",
        "    const validated = this.validate(input);",
        `    return { ok: true, action: ${JSON.stringify(actionName)}, data: validated };`,
        "  }",
        "};",
        ""
      ].join("\n");
      break;
    }

    case "py": {
      language = "python";
      const pyTypeMap = { string: "str", number: "float", integer: "int", boolean: "bool" };
      const fieldsCode = normalizedFields.map((f) => {
        const pyT = pyTypeMap[f.type] || "str";
        return f.required !== false ? `    ${f.name}: ${pyT}` : `    ${f.name}: ${pyT} | None = None`;
      });
      const checks = normalizedFields.map((f) => {
        const pyT = pyTypeMap[f.type] || "str";
        if (f.required !== false) {
          return `    if "${f.name}" not in payload or not isinstance(payload["${f.name}"], ${pyT}): raise ValueError("${f.name} must be ${f.type}")`;
        }
        return `    if "${f.name}" in payload and payload["${f.name}"] is not None and not isinstance(payload["${f.name}"], ${pyT}): raise ValueError("${f.name} must be ${f.type}")`;
      });
      code = [
        "from dataclasses import dataclass",
        "",
        "@dataclass(frozen=True)",
        `class ${pascal}Input:`,
        ...fieldsCode,
        "",
        `${snake.toUpperCase()}_SCHEMA = ${JSON.stringify(jsonSchema, null, 2)}`,
        "",
        `def ${snake}(payload: dict) -> dict:`,
        `    """${desc}"""`,
        ...checks,
        `    return {"ok": True, "action": ${JSON.stringify(actionName)}, "data": payload}`,
        ""
      ].join("\n");
      break;
    }

    case "php": {
      language = "php";
      const phpTypeMap = { string: "string", number: "float", integer: "int", boolean: "bool" };
      const checks = normalizedFields.map((f) => {
        const checkFn = { string: "is_string", number: "is_numeric", integer: "is_int", boolean: "is_bool" }[f.type] || "is_string";
        if (f.required !== false) {
          return `        if (!array_key_exists('${f.name}', $input) || !${checkFn}($input['${f.name}'])) { throw new \\InvalidArgumentException('${f.name} must be ${f.type}'); }`;
        }
        return `        if (array_key_exists('${f.name}', $input) && !${checkFn}($input['${f.name}'])) { throw new \\InvalidArgumentException('${f.name} must be ${f.type}'); }`;
      });
      const props = normalizedFields.map((f) => {
        const t = phpTypeMap[f.type] || "string";
        return f.required !== false ? `        public ${t} $${f.name},` : `        public ?${t} $${f.name} = null,`;
      });
      code = [
        "<?php",
        "declare(strict_types=1);",
        "",
        `final readonly class ${pascal}Action`,
        "{",
        "    public function __construct(",
        ...props,
        "    ) {}",
        "",
        "    public static function schema(): array",
        "    {",
        `        return json_decode('${JSON.stringify(jsonSchema)}', true, 512, JSON_THROW_ON_ERROR);`,
        "    }",
        "",
        "    public static function execute(array $input): array",
        "    {",
        ...checks,
        `        return ['ok' => true, 'action' => '${actionName}', 'data' => $input];`,
        "    }",
        "}",
        ""
      ].join("\n");
      break;
    }

    case "net": {
      language = "csharp";
      const csTypeMap = { string: "string", number: "double", integer: "int", boolean: "bool" };
      const recordParams = normalizedFields.map((f) => {
        const t = csTypeMap[f.type] || "string";
        const propName = toPascalCase(f.name);
        return f.required !== false ? `${t} ${propName}` : `${t}? ${propName} = null`;
      });
      code = [
        "using System.Text.Json;",
        "",
        `public sealed record ${pascal}Input(${recordParams.join(", ")});`,
        "",
        `public static class ${pascal}Action`,
        "{",
        `    public const string Name = ${JSON.stringify(actionName)};`,
        `    public const string Description = ${JSON.stringify(desc)};`,
        `    public const string InputSchemaJson = ${JSON.stringify(JSON.stringify(jsonSchema))};`,
        "",
        `    public static object Execute(${pascal}Input input)`,
        "    {",
        "        ArgumentNullException.ThrowIfNull(input);",
        `        return new { ok = true, action = Name, data = input };`,
        "    }",
        "}",
        ""
      ].join("\n");
      break;
    }

    case "go": {
      language = "go";
      const goTypeMap = { string: "string", number: "float64", integer: "int", boolean: "bool" };
      const structFields = normalizedFields.map((f) => {
        const t = goTypeMap[f.type] || "string";
        const fieldName = toPascalCase(f.name);
        return f.required !== false
          ? `\t${fieldName} ${t} \`json:"${f.name}"\``
          : `\t${fieldName} *${t} \`json:"${f.name},omitempty"\``;
      });
      code = [
        "package actions",
        "",
        'import "errors"',
        "",
        `type ${pascal}Input struct {`,
        ...structFields,
        "}",
        "",
        `const ${pascal}Schema = \`${JSON.stringify(jsonSchema)}\``,
        "",
        `func ${pascal}(input ${pascal}Input) (map[string]any, error) {`,
        normalizedFields.some((f) => f.required !== false && f.type === "string")
          ? `\tif input.${toPascalCase(normalizedFields.find((f) => f.required !== false && f.type === "string").name)} == "" {\n\t\treturn nil, errors.New("required string field is empty")\n\t}`
          : "\t// Input struct validated via JSON decoder.",
        `\treturn map[string]any{"ok": true, "action": ${JSON.stringify(actionName)}, "data": input}, nil`,
        "}",
        ""
      ].join("\n");
      break;
    }

    case "rs": {
      language = "rust";
      const rsTypeMap = { string: "String", number: "f64", integer: "i64", boolean: "bool" };
      const structFields = normalizedFields.map((f) => {
        const t = rsTypeMap[f.type] || "String";
        const fieldName = toSnakeCase(f.name);
        return f.required !== false ? `    pub ${fieldName}: ${t},` : `    pub ${fieldName}: Option<${t}>,`;
      });
      code = [
        `pub const ${snake.toUpperCase()}_SCHEMA: &str = r#"${JSON.stringify(jsonSchema)}"#;`,
        "",
        "#[derive(Debug, Clone)]",
        `pub struct ${pascal}Input {`,
        ...structFields,
        "}",
        "",
        `pub fn ${snake}(input: &${pascal}Input) -> Result<String, &'static str> {`,
        `    Ok(format!(r#"{{"ok":true,"action":"${actionName}","input":"{:?}"}}"#, input))`,
        "}",
        ""
      ].join("\n");
      break;
    }

    default:
      throw new Error(`Unsupported framework: ${framework}`);
  }

  return {
    framework,
    actionName,
    language,
    mcpToolDefinition: {
      name: snake,
      description: desc,
      inputSchema: jsonSchema
    },
    code
  };
}

const SECRET_RULES = [
  { id: "github_pat", severity: "critical", pattern: new RegExp("ghp_[A-Za-z0-9]{36}") },
  { id: "github_fine_grained_pat", severity: "critical", pattern: new RegExp("github_pat_[A-Za-z0-9_]{22,}") },
  { id: "npm_token", severity: "critical", pattern: new RegExp("npm_[A-Za-z0-9]{36}") },
  { id: "pypi_token", severity: "critical", pattern: new RegExp("pypi-[A-Za-z0-9_-]{32,}") },
  { id: "aws_access_key", severity: "critical", pattern: new RegExp("(?:AKIA|ASIA)[0-9A-Z]{16}") },
  { id: "openai_key", severity: "critical", pattern: new RegExp("sk-(?:proj-)?[A-Za-z0-9_-]{20,}") },
  { id: "private_key_block", severity: "critical", pattern: new RegExp("-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----") }
];

const SSRF_RULES = [
  { id: "aws_imds_ip", severity: "high", pattern: new RegExp("169\\.254\\.169\\.254") },
  { id: "ecs_metadata_ip", severity: "high", pattern: new RegExp("169\\.254\\.170\\.2") },
  { id: "gcp_metadata_host", severity: "high", pattern: new RegExp("metadata\\.google\\.internal") }
];

const SINK_RULES = [
  { id: "js_eval", severity: "high", pattern: new RegExp("\\beval\\s*\\(") },
  { id: "js_new_function", severity: "high", pattern: new RegExp("\\bnew\\s+Function\\s*\\(") },
  { id: "shell_exec", severity: "high", pattern: new RegExp("\\b(?:child_process\\.exec|shell_exec|os\\.system)\\s*\\(") },
  { id: "generic_exec_call", severity: "medium", pattern: new RegExp("(?:^|[^.\\w])exec\\s*\\(") },
  { id: "python_subprocess_shell", severity: "high", pattern: new RegExp("subprocess\\.[a-zA-Z_]+\\([^\\n]*shell\\s*=\\s*True") }
];

/**
 * Trims a source line and masks a matched secret token so sensitive values are not exposed in audit output.
 *
 * @param {string} line - Original source line containing the match.
 * @param {string} matchText - Matched secret substring to partially redact.
 * @returns {string} Truncated line snippet with the secret masked.
 */
function redactSnippet(line, matchText) {
  const safe = line.trim().slice(0, 140);
  if (!matchText || matchText.length < 8) {
    return safe;
  }
  const masked = `${matchText.slice(0, 4)}***${matchText.slice(-2)}`;
  return safe.split(matchText).join(masked);
}

/**
 * Counts key-value dependency entries inside a specific TOML table section (such as `[dependencies]`).
 *
 * @param {string} content - Raw TOML file content.
 * @param {string} sectionHeader - Exact section header line to match.
 * @returns {number} Number of dependency entries found in the section.
 */
function countTomlSectionDependencies(content, sectionHeader) {
  const lines = content.split(/\r?\n/);
  let inSection = false;
  let count = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (line.startsWith("[")) {
      inSection = line === sectionHeader;
      continue;
    }
    if (inSection && line.includes("=")) {
      count += 1;
    }
  }
  return count;
}

/**
 * Counts quoted dependency entries in a `pyproject.toml` `dependencies = [...]` array.
 *
 * @param {string} content - Raw `pyproject.toml` file content.
 * @returns {number} Number of declared runtime dependencies.
 */
function countPyprojectDependencies(content) {
  const match = content.match(/dependencies\s*=\s*\[([\s\S]*?)\]/);
  if (!match) return 0;
  const items = match[1]
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !s.startsWith("#") && (s.startsWith('"') || s.startsWith("'")));
  return items.length;
}

/**
 * Recursively scans a directory for leaked secrets, committed `.env` files, SSRF literals,
 * dangerous execution sinks, and external dependencies in package manifests.
 *
 * @param {string} targetDir - Directory path to audit.
 * @param {number} [maxFiles=500] - Maximum number of files to inspect before stopping.
 * @returns {{targetDir: string, summary: object, dependencyManifests: Array<object>, findings: Array<object>}} Structured audit report.
 */
function runSecurityAudit(targetDir, maxFiles = 500) {
  if (typeof targetDir !== "string" || !targetDir.trim() || targetDir.includes("\0")) {
    throw new Error("Invalid targetDir containing null byte.");
  }
  if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(targetDir)) {
    throw new Error("Path traversal detected in targetDir.");
  }
  const resolvedRoot = path.resolve(targetDir);
  if (!fs.existsSync(resolvedRoot)) {
    throw new Error(`Target directory does not exist: ${resolvedRoot}`);
  }
  const stat = fs.statSync(resolvedRoot);
  if (!stat.isDirectory()) {
    throw new Error(`Target path is not a directory: ${resolvedRoot}`);
  }

  const findings = [];
  const dependencyManifests = [];
  let filesScanned = 0;

  function walk(dir) {
    if (filesScanned >= maxFiles) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (filesScanned >= maxFiles) return;
      const fullPath = path.join(dir, entry.name);
      const relPath = path.relative(resolvedRoot, fullPath).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) {
          walk(fullPath);
        }
        continue;
      }

      if (!entry.isFile()) continue;
      filesScanned += 1;

      if (
        entry.name === ".env" ||
        (entry.name.startsWith(".env.") &&
          !entry.name.endsWith(".example") &&
          !entry.name.endsWith(".sample") &&
          !entry.name.endsWith(".template"))
      ) {
        findings.push({
          file: relPath,
          line: 1,
          category: "env_file",
          severity: "medium",
          rule: "committed_env_file",
          snippet: entry.name
        });
      }

      let fileStat;
      try {
        fileStat = fs.statSync(fullPath);
      } catch {
        continue;
      }
      if (fileStat.size > MAX_SCAN_FILE_BYTES) continue;

      let buf;
      try {
        buf = fs.readFileSync(fullPath);
      } catch {
        continue;
      }
      // Skip binary files (null byte heuristic in first 4 KiB)
      if (buf.subarray(0, Math.min(buf.length, 4096)).includes(0)) {
        continue;
      }

      const content = buf.toString("utf8");

      // Dependency manifest accounting
      if (entry.name === "package.json") {
        try {
          const pkg = JSON.parse(content);
          const runtimeDeps = Object.keys(pkg.dependencies || {}).length;
          const devDeps = Object.keys(pkg.devDependencies || {}).length;
          dependencyManifests.push({
            file: relPath,
            ecosystem: "npm",
            runtimeDependencies: runtimeDeps,
            devDependencies: devDeps
          });
        } catch {
          // Ignore invalid JSON
        }
      } else if (entry.name === "composer.json") {
        try {
          const comp = JSON.parse(content);
          const runtimeDeps = Object.keys(comp.require || {}).filter(
            (k) => k !== "php" && !k.startsWith("ext-")
          ).length;
          const devDeps = Object.keys(comp["require-dev"] || {}).length;
          dependencyManifests.push({
            file: relPath,
            ecosystem: "composer",
            runtimeDependencies: runtimeDeps,
            devDependencies: devDeps
          });
        } catch {
          // Ignore invalid JSON
        }
      } else if (entry.name === "pyproject.toml") {
        dependencyManifests.push({
          file: relPath,
          ecosystem: "python",
          runtimeDependencies: countPyprojectDependencies(content),
          devDependencies: 0
        });
      } else if (entry.name === "Cargo.toml") {
        dependencyManifests.push({
          file: relPath,
          ecosystem: "cargo",
          runtimeDependencies: countTomlSectionDependencies(content, "[dependencies]"),
          devDependencies: countTomlSectionDependencies(content, "[dev-dependencies]")
        });
      }

      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];

        for (const rule of SECRET_RULES) {
          const m = line.match(rule.pattern);
          if (m) {
            findings.push({
              file: relPath,
              line: i + 1,
              category: "secret",
              severity: rule.severity,
              rule: rule.id,
              snippet: redactSnippet(line, m[0])
            });
          }
        }

        for (const rule of SSRF_RULES) {
          if (rule.pattern.test(line)) {
            findings.push({
              file: relPath,
              line: i + 1,
              category: "ssrf",
              severity: rule.severity,
              rule: rule.id,
              snippet: line.trim().slice(0, 140)
            });
          }
        }

        for (const rule of SINK_RULES) {
          if (rule.pattern.test(line)) {
            findings.push({
              file: relPath,
              line: i + 1,
              category: "dangerous_sink",
              severity: rule.severity,
              rule: rule.id,
              snippet: line.trim().slice(0, 140)
            });
          }
        }
      }
    }
  }

  walk(resolvedRoot);

  const severityCounts = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of findings) {
    severityCounts[f.severity] = (severityCounts[f.severity] || 0) + 1;
  }

  return {
    targetDir: resolvedRoot,
    summary: {
      filesScanned,
      totalFindings: findings.length,
      severityCounts,
      totalExternalRuntimeDependencies: dependencyManifests.reduce(
        (sum, m) => sum + m.runtimeDependencies,
        0
      )
    },
    dependencyManifests,
    findings
  };
}

const COMPARISONS = {
  js: {
    djongFramework: "jongJS (@djong/js)",
    alternatives: ["Express", "Fastify", "Next.js"],
    strengths: [
      "Zero external runtime dependencies eliminates transitive npm supply-chain risk.",
      "Native Node.js 22+ HTTP, test runner, and ESM support with minimal startup overhead.",
      "Built-in Zero-API RPC and MCP-compatible schema conventions reduce boilerplate."
    ],
    tradeoffs: [
      "Smaller third-party middleware ecosystem compared to Express or Fastify.",
      "Does not bundle a full-stack React compiler or SSR bundler like Next.js.",
      "Teams requiring specialized OAuth/ORM adapters must write thin standard-library wrappers or integrate focused packages."
    ],
    bestFit: "Internal APIs, MCP servers, edge/container microservices, and security-sensitive Node.js services."
  },
  py: {
    djongFramework: "djongPY (djongpy)",
    alternatives: ["FastAPI", "Django", "Flask"],
    strengths: [
      "Zero third-party packages required; deploys cleanly in air-gapped or restricted Python 3.12+ environments.",
      "Fast cold starts and trivial packaging without compiled native wheel conflicts (e.g., pydantic-core).",
      "Straightforward standard-library debugging and predictable upgrade path."
    ],
    tradeoffs: [
      "No built-in ORM, admin panel, or migration engine like Django.",
      "Lower raw async HTTP throughput than ASGI servers (uvicorn + FastAPI) under high concurrency.",
      "Requires explicit schema definitions rather than Pydantic's extensive ecosystem of plugins."
    ],
    bestFit: "Lightweight RPC microservices, automation agents, CLI daemons, and zero-dependency Python tooling."
  },
  php: {
    djongFramework: "djongPHP (djong/php)",
    alternatives: ["Laravel", "Symfony", "Slim"],
    strengths: [
      "Zero Composer runtime dependencies avoids large vendor/ trees and slow autoloader overhead.",
      "Leverages modern PHP 8.3+ typed properties, readonly classes, and attributes directly.",
      "Fast request bootstrap suitable for PHP-FPM and serverless PHP runtimes."
    ],
    tradeoffs: [
      "Does not include Eloquent ORM, Blade templating, queue workers, or first-party SaaS packages like Laravel.",
      "Smaller community and fewer pre-built integrations than Symfony bundles.",
      "Teams building content-heavy monoliths may prefer Laravel or Symfony."
    ],
    bestFit: "Focused PHP 8.3+ JSON/RPC backends, webhook receivers, and minimal-footprint APIs."
  },
  net: {
    djongFramework: "djongNET (Djong.Net)",
    alternatives: ["ASP.NET Core", "Minimal APIs", "FastEndpoints"],
    strengths: [
      "Zero external NuGet packages beyond the .NET 9 BCL (System.Net, System.Text.Json).",
      "Minimal DI container ceremony and compact single-file or AOT-friendly binaries.",
      "Predictable memory footprint with zero third-party reflection heavyweights."
    ],
    tradeoffs: [
      "ASP.NET Core Kestrel provides superior HTTP/2, HTTP/3, TLS termination, and battle-tested middleware pipelines.",
      "No built-in Identity, SignalR, or OpenAPI UI ecosystem.",
      "Better placed behind a reverse proxy (Caddy/Nginx/Envoy) in internet-facing deployments."
    ],
    bestFit: "Internal .NET 9 RPC workers, sidecars, and minimal-dependency enterprise utilities."
  },
  go: {
    djongFramework: "djongGO (github.com/sahabatservice/djongGO)",
    alternatives: ["Gin", "Fiber", "Echo"],
    strengths: [
      "Zero external modules in go.mod; builds directly on Go 1.23+ net/http ServeMux routing.",
      "100% compatible with standard http.Handler middleware and Go's stdlib tooling.",
      "Minimal binary bloat and zero breaking changes from third-party HTTP engines (e.g., fasthttp)."
    ],
    tradeoffs: [
      "Slightly less syntactic sugar for request binding and validation than Gin or Echo.",
      "Does not use fasthttp's zero-allocation tricks that Fiber uses for synthetic microbenchmarks.",
      "Specialized middleware (rate limiting, Swagger generation) must be composed explicitly."
    ],
    bestFit: "Production Go microservices, platform CLIs, and long-lived infrastructure services."
  },
  rs: {
    djongFramework: "djongRS (djong-rs)",
    alternatives: ["Axum", "Actix Web", "Rocket"],
    strengths: [
      "Zero external crates dramatically reduces compile times and Cargo.lock audit surface.",
      "No async runtime coupling (Tokio/hyper/tower version churn).",
      "Small, deterministic release binaries built purely on std::net and std::thread."
    ],
    tradeoffs: [
      "Thread-per-connection or thread-pool concurrency does not match Tokio/Axum for tens of thousands of idle keep-alive sockets.",
      "No built-in HTTP/2, TLS, or Serde derive macro ergonomics without opting into crates.",
      "Best deployed behind a TLS-terminating reverse proxy for public internet traffic."
    ],
    bestFit: "Embedded Rust services, local daemons, security-audited appliances, and fast-compiling internal RPC tools."
  }
};

export const tools = [
  {
    name: "djong_list_ecosystem",
    description: "Returns a structured catalog of all Djong frameworks, CLI tools, MCP server, and official registry install commands.",
    inputSchema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: ["all", "framework", "cli", "mcp"],
          description: "Optional category filter."
        },
        language: {
          type: "string",
          description: "Optional case-insensitive substring filter on language (e.g. 'python', 'rust', 'go')."
        }
      },
      additionalProperties: false
    },
    handler(args = {}) {
      const category = args.category || "all";
      const langFilter = args.language ? args.language.toLowerCase() : null;

      let packages = ECOSYSTEM_CATALOG.packages;
      if (category !== "all") {
        packages = packages.filter((p) => p.category === category);
      }
      if (langFilter) {
        packages = packages.filter((p) => p.language.toLowerCase().includes(langFilter));
      }

      return {
        ecosystem: ECOSYSTEM_CATALOG.ecosystem,
        philosophy: ECOSYSTEM_CATALOG.philosophy,
        count: packages.length,
        packages
      };
    }
  },
  {
    name: "djong_scaffold",
    description: "Scaffolds a zero-dependency starter project for js, py, php, net, go, rs, or djong. Supports dryRun preview or safe writing to a target directory without path traversal.",
    inputSchema: {
      type: "object",
      properties: {
        framework: {
          type: "string",
          enum: ["js", "py", "php", "net", "go", "rs", "djong"],
          description: "Target Djong framework or workspace type."
        },
        name: {
          type: "string",
          minLength: 1,
          maxLength: 64,
          pattern: "^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$",
          description: "Project name (alphanumeric, dots, hyphens, underscores)."
        },
        targetDir: {
          type: "string",
          minLength: 1,
          description: "Target directory path. Required when dryRun is false."
        },
        dryRun: {
          type: "boolean",
          description: "When true, returns planned file paths and contents without writing to disk."
        }
      },
      required: ["framework", "name"],
      additionalProperties: false
    },
    handler(args) {
      if (!SAFE_PROJECT_NAME_RE.test(args.name)) {
        throw new Error(`Invalid project name: ${args.name}`);
      }
      const dryRun = args.dryRun !== undefined ? args.dryRun : !args.targetDir;
      const files = buildScaffoldFiles(args.framework, args.name);

      if (dryRun) {
        return {
          dryRun: true,
          framework: args.framework,
          name: args.name,
          fileCount: files.length,
          files: files.map((f) => ({
            path: f.path,
            bytes: Buffer.byteLength(f.content, "utf8"),
            content: f.content
          }))
        };
      }

      if (!args.targetDir || args.targetDir.includes("\0")) {
        throw new Error("A valid targetDir is required when dryRun is false.");
      }
      if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(args.targetDir)) {
        throw new Error("Path traversal detected in targetDir.");
      }

      const resolvedRoot = path.resolve(args.targetDir);
      const written = [];
      for (const file of files) {
        const safeDest = resolveSafeSubpath(resolvedRoot, file.path);
        fs.mkdirSync(path.dirname(safeDest), { recursive: true });
        fs.writeFileSync(safeDest, file.content, "utf8");
        written.push({
          path: file.path,
          absolutePath: safeDest,
          bytes: Buffer.byteLength(file.content, "utf8")
        });
      }

      return {
        dryRun: false,
        framework: args.framework,
        name: args.name,
        targetDir: resolvedRoot,
        fileCount: written.length,
        files: written
      };
    }
  },
  {
    name: "djong_generate_action",
    description: "Generates idiomatic Zero-API RPC + schema validation + MCP-ready action code for js, py, php, net, go, or rs.",
    inputSchema: {
      type: "object",
      properties: {
        framework: {
          type: "string",
          enum: ["js", "py", "php", "net", "go", "rs"],
          description: "Target Djong framework."
        },
        actionName: {
          type: "string",
          minLength: 1,
          maxLength: 64,
          pattern: "^[a-zA-Z][a-zA-Z0-9_-]{0,63}$",
          description: "Action identifier (e.g. createOrder, get_user)."
        },
        description: {
          type: "string",
          maxLength: 240,
          description: "Short human-readable description of the action."
        },
        fields: {
          type: "array",
          description: "Optional list of input schema fields.",
          items: {
            type: "object",
            properties: {
              name: {
                type: "string",
                minLength: 1,
                maxLength: 64,
                pattern: "^[a-zA-Z][a-zA-Z0-9_]{0,63}$"
              },
              type: {
                type: "string",
                enum: ["string", "number", "integer", "boolean"]
              },
              required: {
                type: "boolean"
              }
            },
            required: ["name", "type"],
            additionalProperties: false
          }
        }
      },
      required: ["framework", "actionName"],
      additionalProperties: false
    },
    handler(args) {
      if (!SAFE_ACTION_NAME_RE.test(args.actionName)) {
        throw new Error(`Invalid actionName: ${args.actionName}`);
      }
      if (args.fields) {
        for (const f of args.fields) {
          if (!SAFE_FIELD_NAME_RE.test(f.name)) {
            throw new Error(`Invalid field name: ${f.name}`);
          }
        }
      }
      return generateActionCode(args.framework, args.actionName, args.description, args.fields);
    }
  },
  {
    name: "djong_security_audit",
    description: "Scans a target directory for leaked secret patterns, committed .env files, SSRF metadata literals, dangerous execution sinks, and external dependency counts in package manifests.",
    inputSchema: {
      type: "object",
      properties: {
        targetDir: {
          type: "string",
          minLength: 1,
          description: "Directory path to audit."
        },
        maxFiles: {
          type: "integer",
          minimum: 1,
          maximum: 5000,
          description: "Maximum number of files to scan (default 500)."
        }
      },
      required: ["targetDir"],
      additionalProperties: false
    },
    handler(args) {
      return runSecurityAudit(args.targetDir, args.maxFiles ?? 500);
    }
  },
  {
    name: "djong_compare_framework",
    description: "Returns objective engineering trade-offs comparing a Djong framework (js, py, php, net, go, rs) against mainstream alternatives.",
    inputSchema: {
      type: "object",
      properties: {
        framework: {
          type: "string",
          enum: ["js", "py", "php", "net", "go", "rs"],
          description: "Djong framework identifier to compare."
        }
      },
      required: ["framework"],
      additionalProperties: false
    },
    handler(args) {
      const entry = COMPARISONS[args.framework];
      if (!entry) {
        throw new Error(`Unknown framework: ${args.framework}`);
      }
      return {
        framework: args.framework,
        ...entry
      };
    }
  }
];

/**
 * Returns public metadata and input schemas for all registered MCP tools.
 *
 * @returns {Array<{name: string, description: string, inputSchema: object}>} List of tool descriptors.
 */
export function listTools() {
  return tools.map(({ name, description, inputSchema }) => ({
    name,
    description,
    inputSchema
  }));
}

/**
 * Looks up a registered MCP tool definition (including its handler) by name.
 *
 * @param {string} name - Tool identifier.
 * @returns {object | null} Matching tool definition, or null if not found.
 */
export function getTool(name) {
  return tools.find((t) => t.name === name) || null;
}
