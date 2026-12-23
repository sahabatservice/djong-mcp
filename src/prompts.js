/**
 * Built-in MCP prompts for Djong workflows.
 */

const VALID_FRAMEWORKS = ["js", "py", "php", "net", "go", "rs", "djong"];

export const prompts = [
  {
    name: "djong_new_service",
    description: "Design and scaffold a new zero-dependency Djong service with Zero-API RPC actions and tests.",
    arguments: [
      {
        name: "framework",
        description: "Target Djong framework (js, py, php, net, go, rs, or djong).",
        required: true
      },
      {
        name: "serviceName",
        description: "Name of the service to design and scaffold.",
        required: true
      },
      {
        name: "domain",
        description: "Brief description of the service domain or primary responsibilities.",
        required: false
      }
    ],
    build(args) {
      const framework = String(args.framework || "").trim().toLowerCase();
      if (!VALID_FRAMEWORKS.includes(framework)) {
        throw new Error(`Invalid framework "${framework}". Expected one of: ${VALID_FRAMEWORKS.join(", ")}.`);
      }
      const serviceName = String(args.serviceName || "").trim();
      if (!serviceName) {
        throw new Error("Missing required argument: serviceName.");
      }
      const domain = String(args.domain || "general backend RPC service").trim();

      return {
        description: `Design and scaffold the ${serviceName} service using Djong (${framework}).`,
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                `Build a zero-dependency Djong (${framework}) service named "${serviceName}" for: ${domain}.`,
                "",
                "Follow these steps:",
                `1. Call \`djong_scaffold\` with framework="${framework}", name="${serviceName}", and dryRun=true to inspect the starter file layout.`,
                "2. Define the core Zero-API RPC actions needed for this domain and generate their schemas and handlers using `djong_generate_action`.",
                "3. Keep external runtime dependencies at 0, relying strictly on the language standard library.",
                "4. Include unit tests covering schema validation, happy-path execution, and error handling.",
                "5. Run `djong_security_audit` on the resulting project directory to verify zero leaked secrets, zero dangerous sinks, and zero external dependencies."
              ].join("\n")
            }
          }
        ]
      };
    }
  },
  {
    name: "djong_security_review",
    description: "Run a structured security and supply-chain audit on a Djong or polyglot repository.",
    arguments: [
      {
        name: "targetDir",
        description: "Absolute or relative directory path to audit.",
        required: true
      },
      {
        name: "framework",
        description: "Optional framework context (js, py, php, net, go, rs).",
        required: false
      }
    ],
    build(args) {
      const targetDir = String(args.targetDir || "").trim();
      if (!targetDir) {
        throw new Error("Missing required argument: targetDir.");
      }
      const framework = args.framework ? String(args.framework).trim() : "unspecified";

      return {
        description: `Security review workflow for ${targetDir}.`,
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                `Perform a security and dependency audit on "${targetDir}" (framework: ${framework}).`,
                "",
                "Execution plan:",
                "1. Read the `djong://guides/security-checklist` resource for baseline criteria.",
                `2. Invoke \`djong_security_audit\` with targetDir="${targetDir}".`,
                "3. Triage all findings by severity (critical: leaked secrets and private keys; high: SSRF metadata literals and dangerous execution sinks; medium: committed .env files and unexpected external dependencies).",
                "4. Provide concrete remediation patches and confirm the repository maintains zero unnecessary runtime dependencies."
              ].join("\n")
            }
          }
        ]
      };
    }
  }
];

/**
 * Returns metadata for all built-in MCP prompts without their builder functions.
 *
 * @returns {Array<{name: string, description: string, arguments: Array<object>}>} List of prompt descriptors.
 */
export function listPrompts() {
  return prompts.map(({ name, description, arguments: promptArgs }) => ({
    name,
    description,
    arguments: promptArgs
  }));
}

/**
 * Resolves a prompt by name, validates its required arguments, and builds the prompt payload.
 *
 * @param {string} name - Prompt identifier to look up.
 * @param {Record<string, unknown>} [args={}] - Argument map supplied to the prompt builder.
 * @returns {{description: string, messages: Array<object>} | null} Built prompt object, or null if not found.
 */
export function getPrompt(name, args = {}) {
  const prompt = prompts.find((item) => item.name === name);
  if (!prompt) {
    return null;
  }
  if (args !== undefined && (typeof args !== "object" || args === null || Array.isArray(args))) {
    throw new Error("Prompt arguments must be a JSON object.");
  }
  const safeArgs = args || {};
  for (const spec of prompt.arguments) {
    if (spec.required && (safeArgs[spec.name] === undefined || safeArgs[spec.name] === null || String(safeArgs[spec.name]).trim() === "")) {
      throw new Error(`Missing required prompt argument: ${spec.name}`);
    }
  }
  return prompt.build(safeArgs);
}
