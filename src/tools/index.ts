import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";

import type { BtPluginClient } from "../clients/btPluginClient.js";
import type { McpTool, McpToolResult } from "../types/mcp.js";
import type { PluginClientConfig, RiskProfile } from "../types/plugin.js";
import { PluginApiError } from "../types/plugin.js";
import { inspectProject, recommendStack } from "../utils/localProject.js";
import { ensurePathInsideRoots, fileSize } from "../utils/path.js";

type ToolHandlerContext = {
  pluginClient: BtPluginClient;
  config: PluginClientConfig;
};

type ToolDefinition = {
  tool: McpTool;
  riskProfile: RiskProfile;
  handler: (input: Record<string, unknown>, context: ToolHandlerContext) => Promise<McpToolResult>;
};

export class BtToolRegistry {
  private readonly definitions: Map<string, ToolDefinition>;

  constructor() {
    this.definitions = new Map(buildToolDefinitions().map((definition) => [definition.tool.name, definition]));
  }

  list(profile: RiskProfile): McpTool[] {
    return [...this.definitions.values()]
      .filter((definition) => profile === "dangerous" || definition.riskProfile === "safe")
      .map((definition) => definition.tool);
  }

  async call(
    name: string,
    input: Record<string, unknown>,
    context: ToolHandlerContext
  ): Promise<McpToolResult> {
    const definition = this.definitions.get(name);
    if (!definition) {
      return errorResult(`Unknown tool: ${name}`);
    }
    if (context.config.riskProfile !== "dangerous" && definition.riskProfile === "dangerous") {
      return errorResult(`Tool ${name} is disabled in safe profile. Set BT_MCP_PROFILE=dangerous to expose it.`);
    }

    try {
      return await definition.handler(input, context);
    } catch (error) {
      return errorResult(formatError(error), normalizeErrorDetails(error));
    }
  }
}

function buildToolDefinitions(): ToolDefinition[] {
  return [
    {
      riskProfile: "safe",
      tool: {
        name: "bt_get_panel_info",
        title: "Read Panel Status",
        description: "Read BT plugin status, permission model, gateway health, and summary information.",
        inputSchema: objectSchema({}),
        annotations: { readOnlyHint: true, idempotentHint: true, title: "Read Panel Status" }
      },
      handler: async (_input, context) => {
        const [status, dashboard, permissions] = await Promise.all([
          context.pluginClient.getStatus(),
          context.pluginClient.getDashboard(),
          context.pluginClient.getPermissionProfile()
        ]);
        return successResult(
          [
            `Gateway URL: ${String((status.sidecar as Record<string, unknown> | undefined)?.url ?? "-")}`,
            `Panel URL: ${String(status.panel_base_url ?? "-")}`,
            `Allow remote signed requests: ${status.allow_local_only ? "No, local only" : "Yes"}`,
            `Enabled high-risk features: ${String((dashboard.summary as Record<string, unknown> | undefined)?.high_risk_enabled_count ?? 0)}`
          ].join("\n"),
          { status, dashboard, permissions }
        );
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_list_sites",
        title: "List Sites",
        description: "Read the BT site list with optional search and pagination.",
        inputSchema: objectSchema({
          search: { type: "string", description: "Site name or note keyword" },
          limit: { type: "integer", minimum: 1, maximum: 100, description: "Number of items to return, default 20" },
          page: { type: "integer", minimum: 1, description: "Page number, default 1" }
        }),
        annotations: { readOnlyHint: true, idempotentHint: true, title: "List Sites" }
      },
      handler: async (input, context) => {
        const sites = await context.pluginClient.listSites({
          search: stringValue(input.search),
          limit: numberValue(input.limit),
          p: numberValue(input.page)
        });
        return successResult(`Returned ${(sites.sites as unknown[] | undefined)?.length ?? 0} sites.`, sites);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_get_site",
        title: "Read Site Details",
        description: "Read a single site by site_id or site_name.",
        inputSchema: locatorSchema(
          {
            site_id: { type: "string", description: "Site ID" },
            site_name: { type: "string", description: "Site name" }
          }
        ),
        annotations: { readOnlyHint: true, idempotentHint: true, title: "Read Site Details" }
      },
      handler: async (input, context) => {
        const payload = siteLocatorPayload(input);
        const site = await context.pluginClient.getSite(payload);
        return successResult("Site details loaded.", site);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_detect_project_type",
        title: "Detect Project Type",
        description: "Detect project language, framework, suggested output directory, and deployment mode inside the local workspace.",
        inputSchema: objectSchema({
          project_path: { type: "string", description: "Local project directory. Defaults to the first workspace root." }
        }),
        annotations: { readOnlyHint: true, idempotentHint: true, title: "Detect Project Type" }
      },
      handler: async (input, context) => {
        const projectPath = resolveLocalProjectPath(input.project_path, context.config.workspaceRoots);
        const inspection = inspectProject(projectPath);
        return successResult(
          `Detection result: ${inspection.frameworks.join(", ") || "unrecognized"}. Recommended mode: ${inspection.deploymentModes[0] ?? "static"}.`,
          inspection as unknown as Record<string, unknown>
        );
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_recommend_stack",
        title: "Recommend Deployment Stack",
        description: "Recommend a BT deployment approach from the local project structure, while avoiding unstable generic operations when possible.",
        inputSchema: objectSchema({
          project_path: { type: "string", description: "Local project directory" },
          prefer_docker: { type: "boolean", description: "Prefer a Docker-based recommendation when the project supports Docker" }
        }),
        annotations: { readOnlyHint: true, idempotentHint: true, title: "Recommend Deployment Stack" }
      },
      handler: async (input, context) => {
        const projectPath = resolveLocalProjectPath(input.project_path, context.config.workspaceRoots);
        const inspection = inspectProject(projectPath);
        const recommendation = recommendStack(inspection, booleanValue(input.prefer_docker));
        return successResult("Deployment recommendation generated.", {
          inspection,
          recommendation
        });
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_validate_deploy_target",
        title: "Validate Deployment Target",
        description: "Before creating a site or releasing, check gateway status, permission switches, panel API setup, and the recommended deployment mode.",
        inputSchema: objectSchema({
          project_path: { type: "string", description: "Local project directory" },
          site_name: { type: "string", description: "Target site name" },
          domain: { type: "string", description: "Primary domain" }
        }),
        annotations: { readOnlyHint: true, idempotentHint: true, title: "Validate Deployment Target" }
      },
      handler: async (input, context) => {
        const projectPath = resolveLocalProjectPath(input.project_path, context.config.workspaceRoots);
        const inspection = inspectProject(projectPath);
        const recommendation = recommendStack(inspection, false);
        const [status, permissions, sites] = await Promise.all([
          context.pluginClient.getStatus(),
          context.pluginClient.getPermissionProfile(),
          context.pluginClient.listSites({ search: stringValue(input.site_name), limit: 20, p: 1 })
        ]);
        const sidecar = status.sidecar as Record<string, unknown> | undefined;
        const checks = [
          {
            name: "sidecar_running",
            ok: Boolean(sidecar?.running) && Boolean(sidecar?.healthy),
            detail: sidecar?.url ?? "Gateway did not return a URL"
          },
          {
            name: "panel_api_key_configured",
            ok: Boolean(status.panel_api_key_configured),
            detail: status.panel_api_key_configured ? "Configured" : "Not configured"
          },
          {
            name: "site_exists",
            ok: Boolean((sites.sites as unknown[] | undefined)?.length),
            detail: stringValue(input.site_name) || "No site name provided"
          },
          {
            name: "recommended_mode",
            ok: true,
            detail: String(recommendation.recommended_mode)
          }
        ];
        return successResult("Pre-deployment validation completed.", {
          inspection,
          recommendation,
          checks,
          permissions
        });
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_create_site",
        title: "Create Site",
        description: "Create a BT site. By default, only the site is created, without a database or FTP account.",
        inputSchema: objectSchema({
          domain: { type: "string", description: "Primary domain" },
          site_name: { type: "string", description: "Site name. Optional, defaults to the domain." },
          path: { type: "string", description: "Site directory. Optional." },
          project_type: { type: "string", description: "Site type, usually PHP or HTML" },
          version: { type: "string", description: "PHP version code, default 00" },
          ps: { type: "string", description: "Note" },
          create_database: { type: "boolean", description: "Create a database together with the site, default false" },
          create_ftp: { type: "boolean", description: "Create an FTP account together with the site, default false" }
        }, ["domain"]),
        annotations: { title: "Create Site" }
      },
      handler: async (input, context) => {
        const domain = requiredString(input.domain, "domain");
        const payload: Record<string, unknown> = {
          domain,
          path: stringValue(input.path) || `/www/wwwroot/${domain}`,
          project_type: stringValue(input.project_type) || "PHP",
          version: stringValue(input.version) || "00",
          ps: stringValue(input.ps) || stringValue(input.site_name) || domain,
          create_database: booleanValue(input.create_database),
          create_ftp: booleanValue(input.create_ftp)
        };
        const result = await context.pluginClient.createSite(payload);
        return successResult(`Create site request submitted for ${domain}.`, result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_bind_domain",
        title: "Bind Domain",
        description: "Bind an additional domain to an existing site.",
        inputSchema: objectSchema({
          site_id: { type: "string", description: "Site ID" },
          site_name: { type: "string", description: "Site name" },
          domain: { type: "string", description: "Domain to bind" }
        }, ["domain"]),
        annotations: { title: "Bind Domain" }
      },
      handler: async (input, context) => {
        const locator = siteLocatorPayload(input);
        if (!locator.site_id && locator.site_name) {
          const site = await context.pluginClient.getSite(locator);
          locator.site_id = String((site.site as Record<string, unknown>).id);
          locator.site_name = String((site.site as Record<string, unknown>).name);
        }
        const result = await context.pluginClient.bindDomain({
          ...locator,
          domain: requiredString(input.domain, "domain")
        });
        return successResult("Bind domain request submitted.", result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_upload_artifact",
        title: "Upload Deployment Artifact",
        description: "Upload a local file into the BT plugin artifacts directory for later release use.",
        inputSchema: objectSchema({
          local_path: { type: "string", description: "Local file path. Must stay inside a workspace root." },
          remote_name: { type: "string", description: "Remote file name. Optional, defaults to the local file name." },
          remote_dir: { type: "string", description: "Remote directory. Optional, defaults to the plugin artifacts directory." }
        }, ["local_path"]),
        annotations: { title: "Upload Deployment Artifact" }
      },
      handler: async (input, context) => {
        const localPath = ensurePathInsideRoots(requiredString(input.local_path, "local_path"), context.config.workspaceRoots);
        const stats = statSync(localPath);
        if (!stats.isFile()) {
          throw new Error("local_path must be a file");
        }
        if (fileSize(localPath) > context.config.maxUploadBytes) {
          throw new Error(`local_path exceeds BT_MCP_MAX_UPLOAD_BYTES (${context.config.maxUploadBytes})`);
        }

        const remoteDir =
          stringValue(input.remote_dir) || "/www/server/panel/plugin/bt_mcp_agent/data/artifacts";
        const remoteName = stringValue(input.remote_name) || basename(localPath);
        const remotePath = join(remoteDir, remoteName);
        const buffer = readFileSync(localPath);
        const result = await context.pluginClient.writeBinaryFile({
          path: remotePath,
          content_base64: buffer.toString("base64")
        });

        return successResult("Artifact upload completed.", {
          local_path: localPath,
          remote_path: remotePath,
          bytes: buffer.length,
          sha256: createHash("sha256").update(buffer).digest("hex"),
          upload: result
        });
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_deploy_plan",
        title: "Generate Release Plan",
        description: "Generate a release plan from the site name, artifact path, and runtime path without switching the live version.",
        inputSchema: objectSchema({
          site_name: { type: "string", description: "Site name" },
          artifact_path: { type: "string", description: "Artifact path on the server" },
          runtime_path: { type: "string", description: "Runtime path, for example / or /public" },
          release_id: { type: "string", description: "Custom release identifier" }
        }, ["site_name", "artifact_path"]),
        annotations: { readOnlyHint: true, title: "Generate Release Plan" }
      },
      handler: async (input, context) => {
        const result = await context.pluginClient.deployPlan({
          site_name: requiredString(input.site_name, "site_name"),
          artifact_path: requiredString(input.artifact_path, "artifact_path"),
          runtime_path: stringValue(input.runtime_path),
          release_id: stringValue(input.release_id)
        });
        return successResult("Release plan generated.", result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_deploy_release",
        title: "Execute Release",
        description: "Release the specified artifact to the target site and switch the current symlink.",
        inputSchema: objectSchema({
          site_name: { type: "string", description: "Site name" },
          artifact_path: { type: "string", description: "Artifact path on the server" },
          runtime_path: { type: "string", description: "Runtime path, for example / or /public" },
          release_id: { type: "string", description: "Custom release identifier" }
        }, ["site_name", "artifact_path"]),
        annotations: { title: "Execute Release" }
      },
      handler: async (input, context) => {
        const result = await context.pluginClient.deployStart({
          site_name: requiredString(input.site_name, "site_name"),
          artifact_path: requiredString(input.artifact_path, "artifact_path"),
          runtime_path: stringValue(input.runtime_path),
          release_id: stringValue(input.release_id)
        });
        return successResult("Release executed.", result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_list_deployments",
        title: "List Deployment Records",
        description: "Read deployment and rollback records.",
        inputSchema: objectSchema({
          site_name: { type: "string", description: "Filter by site" },
          status: { type: "string", description: "Filter by status" },
          search: { type: "string", description: "Keyword search" },
          limit: { type: "integer", minimum: 1, maximum: 100, description: "Number of items, default 20" },
          page: { type: "integer", minimum: 1, description: "Page number, default 1" }
        }),
        annotations: { readOnlyHint: true, idempotentHint: true, title: "List Deployment Records" }
      },
      handler: async (input, context) => {
        const result = await context.pluginClient.listDeployments({
          site_name: stringValue(input.site_name),
          status: stringValue(input.status),
          search: stringValue(input.search),
          limit: numberValue(input.limit),
          p: numberValue(input.page)
        });
        return successResult("Deployment records returned.", result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_issue_ssl_certificate",
        title: "Issue Free Certificate",
        description: "Request a free certificate for the specified site, preferring the plugin-side safe candidate interface.",
        inputSchema: objectSchema({
          site_id: { type: "string", description: "Site ID" },
          domain: { type: "string", description: "Single domain" },
          domains: {
            type: "array",
            items: { type: "string" },
            description: "Domain list. Use either this field or domain."
          },
          auth_type: { type: "string", description: "Validation type, default http" }
        }, ["site_id"]),
        annotations: { title: "Issue Free Certificate" }
      },
      handler: async (input, context) => {
        const domainList = stringArray(input.domains);
        if (!domainList.length && !stringValue(input.domain)) {
          throw new Error("domain or domains is required");
        }
        const result = await context.pluginClient.issueSsl({
          site_id: requiredString(input.site_id, "site_id"),
          domain: stringValue(input.domain),
          domains: domainList,
          auth_type: stringValue(input.auth_type) || "http"
        });
        return successResult("Certificate request submitted.", result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_reload_service",
        title: "Reload Service",
        description: "Safely reload a Web or PHP service without performing a dangerous hard restart.",
        inputSchema: objectSchema({
          service_name: { type: "string", description: "web, nginx, apache, httpd, or php" },
          php_version: { type: "string", description: "Required when service_name=php" }
        }),
        annotations: { title: "Reload Service", idempotentHint: true }
      },
      handler: async (input, context) => {
        const result = await context.pluginClient.reloadService({
          service_name: stringValue(input.service_name),
          php_version: stringValue(input.php_version)
        });
        return successResult("Service reload executed.", result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_read_remote_file",
        title: "Read Remote Text File",
        description: "Read a remote text file inside the BT allowlisted directories.",
        inputSchema: objectSchema({
          path: { type: "string", description: "Remote absolute path" }
        }, ["path"]),
        annotations: { readOnlyHint: true, title: "Read Remote Text File" }
      },
      handler: async (input, context) => {
        const result = await context.pluginClient.readTextFile({
          path: requiredString(input.path, "path")
        });
        return successResult("Remote text file loaded.", result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_write_remote_file",
        title: "Write Remote Text File",
        description: "Write a remote text file inside the BT allowlisted directories.",
        inputSchema: objectSchema({
          path: { type: "string", description: "Remote absolute path" },
          content: { type: "string", description: "File content" }
        }, ["path", "content"]),
        annotations: { title: "Write Remote Text File" }
      },
      handler: async (input, context) => {
        const result = await context.pluginClient.writeTextFile({
          path: requiredString(input.path, "path"),
          content: requiredString(input.content, "content")
        });
        return successResult("Remote file written.", result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_tail_logs",
        title: "Read Log Tail",
        description: "Read the tail of the BT plugin audit log or another allowlisted log file.",
        inputSchema: objectSchema({
          path: { type: "string", description: "Log file path. Defaults to the plugin audit log." },
          lines: { type: "integer", minimum: 1, maximum: 500, description: "Number of lines to return, default 100" }
        }),
        annotations: { readOnlyHint: true, title: "Read Log Tail" }
      },
      handler: async (input, context) => {
        const result = await context.pluginClient.tailLogs({
          path: stringValue(input.path),
          lines: numberValue(input.lines) || 100
        });
        return successResult("Log tail loaded.", result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_list_databases",
        title: "List Databases",
        description: "Read the database list.",
        inputSchema: objectSchema({
          search: { type: "string", description: "Database name or username keyword" },
          limit: { type: "integer", minimum: 1, maximum: 100, description: "Number of items to return, default 20" },
          page: { type: "integer", minimum: 1, description: "Page number, default 1" }
        }),
        annotations: { readOnlyHint: true, title: "List Databases" }
      },
      handler: async (input, context) => {
        const result = await context.pluginClient.listDatabases({
          search: stringValue(input.search),
          limit: numberValue(input.limit),
          p: numberValue(input.page)
        });
        return successResult("Database list returned.", result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_get_database_connection_info",
        title: "Read Database Connection Info",
        description: "Read connection details by database name. The result may contain a password.",
        inputSchema: objectSchema({
          db_name: { type: "string", description: "Database name or username" }
        }, ["db_name"]),
        annotations: { readOnlyHint: true, title: "Read Database Connection Info", openWorldHint: false }
      },
      handler: async (input, context) => {
        const result = await context.pluginClient.getDatabaseConnectionInfo({
          db_name: requiredString(input.db_name, "db_name")
        });
        return successResult("Database connection info loaded. Protect any returned credentials.", result);
      }
    },
    {
      riskProfile: "safe",
      tool: {
        name: "bt_list_software",
        title: "List Software Environment",
        description: "Read software store and runtime information to determine whether Nginx, Apache, PHP, MySQL, and related services are ready.",
        inputSchema: objectSchema({
          query: { type: "string", description: "Keyword" },
          page: { type: "integer", minimum: 1, description: "Page number, default 1" },
          row: { type: "integer", minimum: 1, maximum: 100, description: "Items per page, default 15" }
        }),
        annotations: { readOnlyHint: true, title: "List Software Environment" }
      },
      handler: async (input, context) => {
        const result = await context.pluginClient.listSoftware({
          query: stringValue(input.query),
          p: numberValue(input.page) || 1,
          row: numberValue(input.row) || 15
        });
        return successResult("Software environment information loaded.", result);
      }
    },
    {
      riskProfile: "dangerous",
      tool: {
        name: "bt_delete_site",
        title: "Delete Site",
        description: "High-risk operation. Delete a site, optionally removing its directory, FTP account, and database as well.",
        inputSchema: objectSchema({
          site_id: { type: "string", description: "Site ID" },
          site_name: { type: "string", description: "Site name" },
          delete_site_path: { type: "boolean", description: "Delete the site directory" },
          delete_ftp: { type: "boolean", description: "Delete the FTP account" },
          delete_database: { type: "boolean", description: "Delete the database" },
          confirm_high_risk: { type: "boolean", description: "Must be true" }
        }, ["confirm_high_risk"]),
        annotations: { destructiveHint: true, title: "Delete Site" }
      },
      handler: async (input, context) => {
        ensureHighRiskConfirmed(input);
        const result = await context.pluginClient.deleteSite({
          ...siteLocatorPayload(input),
          delete_site_path: booleanValue(input.delete_site_path),
          delete_ftp: booleanValue(input.delete_ftp),
          delete_database: booleanValue(input.delete_database),
          confirm_high_risk: true
        });
        return successResult("Site deletion request executed.", result);
      }
    },
    {
      riskProfile: "dangerous",
      tool: {
        name: "bt_delete_database",
        title: "Delete Database",
        description: "High-risk operation. Delete the database record and the database itself.",
        inputSchema: objectSchema({
          db_name: { type: "string", description: "Database name" },
          confirm_high_risk: { type: "boolean", description: "Must be true" }
        }, ["db_name", "confirm_high_risk"]),
        annotations: { destructiveHint: true, title: "Delete Database" }
      },
      handler: async (input, context) => {
        ensureHighRiskConfirmed(input);
        const result = await context.pluginClient.deleteDatabase({
          db_name: requiredString(input.db_name, "db_name"),
          confirm_high_risk: true
        });
        return successResult("Database deletion request executed.", result);
      }
    },
    {
      riskProfile: "dangerous",
      tool: {
        name: "bt_delete_remote_path",
        title: "Delete Remote Path",
        description: "High-risk operation. Delete a file or directory inside the allowlisted remote paths.",
        inputSchema: objectSchema({
          path: { type: "string", description: "Remote absolute path" },
          recursive: { type: "boolean", description: "Delete recursively when the target is a directory" },
          confirm_high_risk: { type: "boolean", description: "Must be true" }
        }, ["path", "confirm_high_risk"]),
        annotations: { destructiveHint: true, title: "Delete Remote Path" }
      },
      handler: async (input, context) => {
        ensureHighRiskConfirmed(input);
        const result = await context.pluginClient.deletePath({
          path: requiredString(input.path, "path"),
          recursive: booleanValue(input.recursive),
          confirm_high_risk: true
        });
        return successResult("Remote path deletion request executed.", result);
      }
    },
    {
      riskProfile: "dangerous",
      tool: {
        name: "bt_rollback_release",
        title: "Rollback Release",
        description: "High-risk operation. Switch the current symlink back to a specified historical release.",
        inputSchema: objectSchema({
          site_name: { type: "string", description: "Site name" },
          release_path: { type: "string", description: "Release directory to roll back to" },
          confirm_high_risk: { type: "boolean", description: "Must be true" }
        }, ["site_name", "release_path", "confirm_high_risk"]),
        annotations: { destructiveHint: true, title: "Rollback Release" }
      },
      handler: async (input, context) => {
        ensureHighRiskConfirmed(input);
        const result = await context.pluginClient.rollbackRelease({
          site_name: requiredString(input.site_name, "site_name"),
          release_path: requiredString(input.release_path, "release_path"),
          confirm_high_risk: true
        });
        return successResult("Rollback request executed.", result);
      }
    }
  ];
}

function resolveLocalProjectPath(rawPath: unknown, roots: string[]): string {
  const value = stringValue(rawPath);
  if (!value) {
    return roots[0];
  }
  return ensurePathInsideRoots(value, roots);
}

function siteLocatorPayload(input: Record<string, unknown>): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  const siteId = stringValue(input.site_id);
  const siteName = stringValue(input.site_name);
  if (siteId) {
    payload.site_id = siteId;
  }
  if (siteName) {
    payload.site_name = siteName;
  }
  if (!payload.site_id && !payload.site_name) {
    throw new Error("site_id or site_name is required");
  }
  return payload;
}

function successResult(text: string, structuredContent: Record<string, unknown>): McpToolResult {
  return {
    content: [{ type: "text", text }],
    structuredContent
  };
}

function errorResult(message: string, details?: Record<string, unknown>): McpToolResult {
  return {
    content: [{ type: "text", text: message }],
    structuredContent: details,
    isError: true
  };
}

function formatError(error: unknown): string {
  if (error instanceof PluginApiError) {
    return `Plugin error: ${error.message}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function normalizeErrorDetails(error: unknown): Record<string, unknown> | undefined {
  if (error instanceof PluginApiError) {
    return {
      code: error.code,
      httpStatus: error.httpStatus,
      pluginStatusCode: error.pluginStatusCode,
      details: error.details
    };
  }
  return undefined;
}

function requiredString(value: unknown, fieldName: string): string {
  const result = stringValue(value);
  if (!result) {
    throw new Error(`${fieldName} is required`);
  }
  return result;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function numberValue(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function booleanValue(value: unknown): boolean {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
  }
  if (typeof value === "number") {
    return value !== 0;
  }
  return false;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((item) => String(item).trim()).filter(Boolean);
}

function ensureHighRiskConfirmed(input: Record<string, unknown>): void {
  if (!booleanValue(input.confirm_high_risk)) {
    throw new Error("confirm_high_risk must be true for dangerous tools");
  }
}

function objectSchema(
  properties: Record<string, Record<string, unknown>>,
  required: string[] = [],
  note?: string
): Record<string, unknown> {
  const schema: Record<string, unknown> = {
    type: "object",
    additionalProperties: false,
    properties
  };
  if (required.length > 0) {
    schema.required = required;
  }
  if (note) {
    schema.description = note;
  }
  return schema;
}

function locatorSchema(properties: Record<string, Record<string, unknown>>): Record<string, unknown> {
  return {
    type: "object",
    additionalProperties: false,
    properties,
    anyOf: [{ required: ["site_id"] }, { required: ["site_name"] }],
    description: "Provide at least one of site_id or site_name"
  };
}
