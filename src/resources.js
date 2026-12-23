/**
 * Built-in MCP resources and shared Djong ecosystem data.
 */

export const ECOSYSTEM_CATALOG = {
  ecosystem: "Djong",
  philosophy: "Zero external runtime dependencies, single-runtime standard library foundations, Zero-API RPC, and MCP-ready tooling.",
  organization: "https://github.com/sahabatservice",
  packages: [
    {
      id: "js",
      name: "jongJS",
      packageName: "@djong/js",
      category: "framework",
      language: "JavaScript / TypeScript",
      runtime: "Node.js 22+",
      registry: "npm",
      install: "npm install @djong/js",
      cliCreate: "npx @djong/cli init my-app --framework js",
      repository: "https://github.com/sahabatservice/jongJS",
      dependencies: 0,
      summary: "Zero-dependency Node.js web framework with Zero-API RPC, built-in schema validation, and native HTTP/2 and WebSocket primitives."
    },
    {
      id: "py",
      name: "djongPY",
      packageName: "djongpy",
      category: "framework",
      language: "Python",
      runtime: "Python 3.12+",
      registry: "PyPI",
      install: "pip install djongpy",
      cliCreate: "npx @djong/cli init my-app --framework py",
      repository: "https://github.com/sahabatservice/djongPY",
      dependencies: 0,
      summary: "Zero-dependency Python web and RPC framework built strictly on the Python standard library."
    },
    {
      id: "php",
      name: "djongPHP",
      packageName: "djong/php",
      category: "framework",
      language: "PHP",
      runtime: "PHP 8.3+",
      registry: "Packagist",
      install: "composer require djong/php",
      cliCreate: "npx @djong/cli init my-app --framework php",
      repository: "https://github.com/sahabatservice/djongPHP",
      dependencies: 0,
      summary: "Zero-dependency PHP 8.3+ framework with typed Zero-API RPC actions and native attribute routing."
    },
    {
      id: "net",
      name: "djongNET",
      packageName: "Djong.Net",
      category: "framework",
      language: "C# / .NET",
      runtime: ".NET 9+",
      registry: "NuGet",
      install: "dotnet add package Djong.Net",
      cliCreate: "npx @djong/cli init my-app --framework net",
      repository: "https://github.com/sahabatservice/djongNET",
      dependencies: 0,
      summary: "Zero-dependency .NET 9 framework built directly on System.Net and System.Text.Json for low-overhead RPC services."
    },
    {
      id: "go",
      name: "djongGO",
      packageName: "github.com/sahabatservice/djongGO",
      category: "framework",
      language: "Go",
      runtime: "Go 1.23+",
      registry: "Go Modules",
      install: "go get github.com/sahabatservice/djongGO",
      cliCreate: "npx @djong/cli init my-app --framework go",
      repository: "https://github.com/sahabatservice/djongGO",
      dependencies: 0,
      summary: "Zero-dependency Go HTTP and RPC framework leveraging net/http ServeMux patterns and standard library encoding/json."
    },
    {
      id: "rs",
      name: "djongRS",
      packageName: "djong-rs",
      category: "framework",
      language: "Rust",
      runtime: "Rust 1.82+",
      registry: "crates.io",
      install: "cargo add djong-rs",
      cliCreate: "npx @djong/cli init my-app --framework rs",
      repository: "https://github.com/sahabatservice/djongRS",
      dependencies: 0,
      summary: "Zero-dependency Rust HTTP/RPC server built strictly on std::net and std::thread for predictable compile times and binary size."
    },
    {
      id: "djong",
      name: "djong CLI",
      packageName: "@djong/cli",
      category: "cli",
      language: "JavaScript",
      runtime: "Node.js 22+",
      registry: "npm",
      install: "npm install -g @djong/cli",
      cliCreate: "npx -y @djong/cli",
      repository: "https://github.com/sahabatservice/djong-cli",
      dependencies: 0,
      summary: "Unified zero-dependency command-line interface for scaffolding, auditing, and managing Djong projects."
    },
    {
      id: "mcp",
      name: "djong MCP",
      packageName: "@djong/mcp",
      category: "mcp",
      language: "JavaScript",
      runtime: "Node.js 22+",
      registry: "npm",
      install: "npx -y @djong/mcp",
      cliCreate: "npx -y @djong/mcp --http --port 3333",
      repository: "https://github.com/sahabatservice/djong-mcp",
      dependencies: 0,
      summary: "Official zero-dependency Model Context Protocol (MCP) server exposing Djong scaffolding, action generation, security auditing, and ecosystem metadata."
    }
  ]
};

export const REGISTRIES_DATA = {
  updatedAt: "2026-12-23",
  registries: [
    {
      registry: "npm",
      url: "https://www.npmjs.com",
      packages: [
        { name: "@djong/js", command: "npm install @djong/js" },
        { name: "@djong/cli", command: "npm install -g @djong/cli" },
        { name: "@djong/mcp", command: "npx -y @djong/mcp" }
      ]
    },
    {
      registry: "PyPI",
      url: "https://pypi.org",
      packages: [
        { name: "djongpy", command: "pip install djongpy" }
      ]
    },
    {
      registry: "Packagist",
      url: "https://packagist.org",
      packages: [
        { name: "djong/php", command: "composer require djong/php" }
      ]
    },
    {
      registry: "NuGet",
      url: "https://www.nuget.org",
      packages: [
        { name: "Djong.Net", command: "dotnet add package Djong.Net" }
      ]
    },
    {
      registry: "Go Modules",
      url: "https://pkg.go.dev",
      packages: [
        { name: "github.com/sahabatservice/djongGO", command: "go get github.com/sahabatservice/djongGO" }
      ]
    },
    {
      registry: "crates.io",
      url: "https://crates.io",
      packages: [
        { name: "djong-rs", command: "cargo add djong-rs" }
      ]
    }
  ]
};

export const SECURITY_CHECKLIST_MD = `# Djong Security Checklist

## 1. Supply Chain and Dependencies
- Keep runtime dependencies at zero whenever the language standard library covers HTTP, JSON, crypto, and filesystem primitives.
- Audit manifest files (\`package.json\`, \`pyproject.toml\`, \`composer.json\`, \`Cargo.toml\`, \`go.mod\`) in CI to fail builds if unapproved dependencies are introduced.
- Publish packages using OIDC Trusted Publishing with provenance attestations rather than long-lived static tokens.

## 2. Secrets Management
- Never commit \`.env\`, \`.env.local\`, or credential files to version control.
- Scan repositories continuously for cloud keys (AWS \`AKIA\`/\`ASIA\`), GitHub tokens (\`ghp_\`, \`github_pat_\`), npm tokens (\`npm_\`), PyPI tokens (\`pypi-\`), OpenAI keys (\`sk-\`), and PEM private keys.
- Rotate any credential immediately if it appears in git history or logs.

## 3. Input Validation and Path Safety
- Validate every RPC and HTTP input against a strict schema before executing business logic.
- Reject path traversal attempts by resolving paths with \`path.resolve\` and verifying that the target remains inside the allowed base directory.
- Enforce maximum request body sizes on HTTP endpoints to prevent memory exhaustion.

## 4. SSRF and Dangerous Sinks
- Block outbound requests to link-local and cloud metadata endpoints (\`169.254.169.254\`, \`169.254.170.2\`, \`metadata.google.internal\`).
- Avoid dynamic code execution sinks (\`eval\`, \`new Function\`, \`exec\`, \`shell_exec\`, \`os.system\`, \`subprocess\` with \`shell=True\`).
- Parameterize all database queries and subprocess arguments.

## 5. Transport and Runtime Hardening
- Bind local development and MCP HTTP servers to \`127.0.0.1\` by default.
- Return structured JSON-RPC errors without leaking stack traces or internal filesystem paths in production.
- Write diagnostic logs to \`stderr\` in stdio-based MCP servers so \`stdout\` remains strictly valid JSON-RPC frames.
`;

export const resources = [
  {
    uri: "djong://ecosystem/catalog",
    name: "Djong Ecosystem Catalog",
    description: "Structured catalog of all Djong frameworks, CLI tools, MCP server, and install commands.",
    mimeType: "application/json",
    read() {
      return JSON.stringify(ECOSYSTEM_CATALOG, null, 2);
    }
  },
  {
    uri: "djong://ecosystem/registries",
    name: "Djong Official Registries",
    description: "Official package registries and installation commands across npm, PyPI, Packagist, NuGet, Go Modules, and crates.io.",
    mimeType: "application/json",
    read() {
      return JSON.stringify(REGISTRIES_DATA, null, 2);
    }
  },
  {
    uri: "djong://guides/security-checklist",
    name: "Djong Security Checklist",
    description: "Zero-dependency supply chain, secret hygiene, SSRF, and runtime hardening checklist.",
    mimeType: "text/markdown",
    read() {
      return SECURITY_CHECKLIST_MD;
    }
  }
];

/**
 * Returns metadata for all built-in MCP resources without their content readers.
 *
 * @returns {Array<{uri: string, name: string, description: string, mimeType: string}>} List of resource descriptors.
 */
export function listResources() {
  return resources.map(({ uri, name, description, mimeType }) => ({
    uri,
    name,
    description,
    mimeType
  }));
}

/**
 * Reads the content of a built-in MCP resource by its URI.
 *
 * @param {string} uri - Resource URI (for example, `djong://ecosystem/catalog`).
 * @returns {{uri: string, mimeType: string, text: string} | null} Resource content object, or null if not found.
 */
export function readResource(uri) {
  const resource = resources.find((item) => item.uri === uri);
  if (!resource) {
    return null;
  }
  return {
    uri: resource.uri,
    mimeType: resource.mimeType,
    text: resource.read()
  };
}
