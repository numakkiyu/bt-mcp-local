import type { McpPrompt, McpPromptResult } from "../types/mcp.js";

type PromptDefinition = {
  prompt: McpPrompt;
  render: (args: Record<string, unknown>) => McpPromptResult;
};

export class BtPromptRegistry {
  private readonly prompts: Map<string, PromptDefinition>;

  constructor() {
    this.prompts = new Map(buildPromptDefinitions().map((item) => [item.prompt.name, item]));
  }

  list(): McpPrompt[] {
    return [...this.prompts.values()].map((item) => item.prompt);
  }

  get(name: string, args: Record<string, unknown>): McpPromptResult | null {
    const prompt = this.prompts.get(name);
    if (!prompt) {
      return null;
    }
    return prompt.render(args);
  }
}

function buildPromptDefinitions(): PromptDefinition[] {
  return [
    {
      prompt: {
        name: "bt_deploy_site",
        title: "BT Safe Deployment Workflow",
        description: "Standard safe deployment steps for Claude Code, Codex, and Cursor.",
        arguments: [
          { name: "project_path", description: "Local project path" },
          { name: "site_name", description: "Site name" },
          { name: "domain", description: "Primary domain" }
        ]
      },
      render: (args) => ({
        description: "Safe deployment prompt that detects first, validates second, and releases last.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                "Complete the deployment in the following order without skipping steps:",
                "1. Call bt_detect_project_type and bt_recommend_stack.",
                "2. Call bt_validate_deploy_target to confirm the sidecar, permissions, and panel API are ready.",
                `3. If the site does not exist, call bt_create_site. Target site_name=${stringArg(args.site_name) || "not provided"}.`,
                `4. Upload the local artifact into the plugin artifacts directory, project_path=${stringArg(args.project_path) || "not provided"}.`,
                "5. Call bt_deploy_plan first, then bt_deploy_release.",
                `6. If a domain is provided (${stringArg(args.domain) || "not provided"}), call bt_issue_ssl_certificate last.`,
                "Do not use any dangerous tools by default unless the user explicitly requests and confirms them."
              ].join("\n")
            }
          }
        ]
      })
    },
    {
      prompt: {
        name: "bt_release_diagnose",
        title: "BT Release Troubleshooting",
        description: "Investigate failed releases or site issues with the least destructive approach.",
        arguments: [
          { name: "site_name", description: "Site name" },
          { name: "symptom", description: "Observed symptom, such as 502, blank page, or certificate failure" }
        ]
      },
      render: (args) => ({
        description: "Read status and logs first. Do not roll back or delete anything up front.",
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                `Investigate the issue for site ${stringArg(args.site_name) || "not provided"}.`,
                `Symptom: ${stringArg(args.symptom) || "not described"}.`,
                "Run this sequence first: bt_get_panel_info -> bt_list_deployments -> bt_tail_logs -> bt_read_remote_file.",
                "If configuration is suspected, inspect the Nginx or Apache config and the current release after that.",
                "Do not directly use dangerous tools such as bt_rollback_release, site deletion, or file deletion unless the user explicitly confirms."
              ].join("\n")
            }
          }
        ]
      })
    }
  ];
}

function stringArg(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
