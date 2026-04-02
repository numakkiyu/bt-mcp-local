import { createHash, createHmac } from "node:crypto";

import type { PluginClientConfig, PluginEnvelope, SignedRequest } from "../types/plugin.js";
import { PluginApiError } from "../types/plugin.js";

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function signRequest(
  method: string,
  path: string,
  timestamp: string,
  body: string,
  secret: string
): SignedRequest {
  const canonical = [method.toUpperCase(), path, timestamp, sha256(body)].join("\n");
  const signature = createHmac("sha256", secret).update(canonical).digest("hex");

  return {
    body,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "x-bt-mcp-key": "",
      "x-bt-mcp-timestamp": timestamp,
      "x-bt-mcp-signature": signature
    }
  };
}

export class BtPluginClient {
  constructor(private readonly config: PluginClientConfig) {}

  async getGatewayHealth(): Promise<Record<string, unknown>> {
    const response = await fetch(new URL("/healthz", this.config.gatewayBaseUrl), {
      method: "GET",
      headers: {
        accept: "application/json"
      }
    });

    return this.parseResponse(response);
  }

  async getStatus(): Promise<Record<string, unknown>> {
    return this.call("get_status", {});
  }

  async getDashboard(): Promise<Record<string, unknown>> {
    return this.call("get_dashboard", {});
  }

  async getPermissionProfile(): Promise<Record<string, unknown>> {
    return this.call("get_permission_profile", {});
  }

  async getRecentAudit(payload: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return this.call("get_recent_audit", payload);
  }

  async listSites(payload: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return this.call("list_sites", payload);
  }

  async getSite(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("get_site", payload);
  }

  async createSite(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("create_site", payload);
  }

  async bindDomain(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("bind_domain", payload);
  }

  async readTextFile(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("read_text_file", payload);
  }

  async writeTextFile(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("write_text_file", payload);
  }

  async writeBinaryFile(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("write_binary_file", payload);
  }

  async listDatabases(payload: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return this.call("list_databases", payload);
  }

  async getDatabaseConnectionInfo(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("get_database_connection_info", payload);
  }

  async listSoftware(payload: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return this.call("list_software", payload);
  }

  async issueSsl(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("issue_ssl", payload);
  }

  async reloadService(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("reload_service", payload);
  }

  async deployPlan(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("deploy_plan", payload);
  }

  async deployStart(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("deploy_start", payload);
  }

  async listDeployments(payload: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return this.call("list_deployments", payload);
  }

  async tailLogs(payload: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    return this.call("tail_logs", payload);
  }

  async deleteSite(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("delete_site", payload);
  }

  async deleteDatabase(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("delete_database", payload);
  }

  async deletePath(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("delete_path", payload);
  }

  async rollbackRelease(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.call("rollback_release", payload);
  }

  async call<T extends Record<string, unknown>>(
    method: string,
    payload: Record<string, unknown>
  ): Promise<T> {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const body = JSON.stringify(payload);
    const signed = signRequest("POST", this.config.signingPath, timestamp, body, this.config.key.keySecret);
    signed.headers["x-bt-mcp-key"] = this.config.key.keyId;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.requestTimeoutMs);

    try {
      const response = await fetch(new URL(`/v1/plugin/${method}`, this.config.gatewayBaseUrl), {
        method: "POST",
        headers: signed.headers,
        body: signed.body,
        signal: controller.signal
      });
      return this.parseResponse<T>(response);
    } finally {
      clearTimeout(timeout);
    }
  }

  private async parseResponse<T extends Record<string, unknown>>(response: Response): Promise<T> {
    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new PluginApiError("Plugin response is not valid JSON", {
        httpStatus: response.status,
        details: { raw: text }
      });
    }

    if (!response.ok) {
      throw new PluginApiError(`Plugin HTTP error ${response.status}`, {
        httpStatus: response.status,
        details: parsed
      });
    }

    const envelope = parsed as PluginEnvelope<T>;
    if (!envelope || typeof envelope !== "object" || !("status" in envelope)) {
      return parsed as T;
    }

    if (!envelope.status) {
      throw new PluginApiError(envelope.msg || "Plugin request failed", {
        code: envelope.code,
        httpStatus: response.status,
        pluginStatusCode: envelope.status_code,
        details: envelope
      });
    }

    return (envelope.data ?? {}) as T;
  }
}
