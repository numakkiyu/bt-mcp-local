import type { McpResource, McpResourceContents } from "../types/mcp.js";

type ResourceDefinition = {
  resource: McpResource;
  text: string;
};

export class BtResourceRegistry {
  private readonly resources: Map<string, ResourceDefinition>;

  constructor() {
    this.resources = new Map(buildResources().map((item) => [item.resource.uri, item]));
  }

  list(): McpResource[] {
    return [...this.resources.values()].map((item) => item.resource);
  }

  read(uri: string): McpResourceContents[] | null {
    const resource = this.resources.get(uri);
    if (!resource) {
      return null;
    }
    return [
      {
        uri,
        mimeType: resource.resource.mimeType ?? "text/markdown",
        text: resource.text
      }
    ];
  }
}

function buildResources(): ResourceDefinition[] {
  return [
    {
      resource: {
        uri: "bt://guides/deploy-workflow",
        name: "deploy-workflow",
        title: "Standard Deployment Workflow",
        description: "Unified safe deployment order for Claude Code, Codex, and Cursor.",
        mimeType: "text/markdown"
      },
      text: [
        "# BT MCP Standard Deployment Workflow",
        "",
        "1. `bt_detect_project_type`",
        "2. `bt_recommend_stack`",
        "3. `bt_validate_deploy_target`",
        "4. `bt_create_site` (only when the site does not exist)",
        "5. `bt_upload_artifact`",
        "6. `bt_deploy_plan`",
        "7. `bt_deploy_release`",
        "8. `bt_issue_ssl_certificate` (when the domain resolves and can be issued)",
        "",
        "Do not skip validation steps by default, and do not start with dangerous tools."
      ].join("\n")
    },
    {
      resource: {
        uri: "bt://guides/risk-policy",
        name: "risk-policy",
        title: "Risk Policy",
        description: "Explains how tool exposure works in safe and dangerous profiles.",
        mimeType: "text/markdown"
      },
      text: [
        "# Risk Policy",
        "",
        "- `safe`: default profile. Exposes read operations, site creation, artifact upload, release, certificate issuance, and service reload.",
        "- `dangerous`: additionally exposes site deletion, database deletion, remote path deletion, and release rollback.",
        "",
        "Dangerous tools require all of the following:",
        "",
        "- Set `BT_MCP_PROFILE=dangerous` at startup",
        "- Pass `confirm_high_risk=true` explicitly when calling the tool",
        "- Enable the corresponding high-risk switch inside the plugin",
        "",
        "All three layers are required."
      ].join("\n")
    },
    {
      resource: {
        uri: "bt://guides/client-conventions",
        name: "client-conventions",
        title: "Client Conventions",
        description: "Shared calling conventions for Claude Code, Codex, and Cursor.",
        mimeType: "text/markdown"
      },
      text: [
        "# Client Conventions",
        "",
        "- Claude Code: prefer the skill plus MCP prompt flow. Read the workflow first, then call tools.",
        "- Codex: follow the repository `AGENTS.md` first. Explicit confirmation is required before any dangerous tool call.",
        "- Cursor: follow `.cursor/rules` first. Do not bypass the high-level `bt_*` tools and write raw panel API calls directly.",
        "",
        "General principles:",
        "",
        "- Detect the project first, recommend a stack second, and deploy last.",
        "- Do not delete sites, databases, directories, or roll back unless the user explicitly asks for it.",
        "- Only read local files inside workspace roots."
      ].join("\n")
    }
  ];
}
