import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { env } from "node:process";

import type { PluginClientConfig, RiskProfile } from "../types/plugin.js";

function loadDotEnvFile(): void {
  const candidates = [resolve(process.cwd(), ".env"), resolve(process.cwd(), "mcp/.env")];
  for (const filePath of candidates) {
    if (!existsSync(filePath)) {
      continue;
    }
    const body = readFileSync(filePath, "utf8");
    for (const line of body.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        continue;
      }
      const match = trimmed.match(/^([A-Z0-9_]+)\s*=\s*(.*)$/i);
      if (!match) {
        continue;
      }
      const key = match[1];
      let value = match[2] ?? "";
      if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (!(key in env)) {
        env[key] = value;
      }
    }
  }
}

function required(name: string): string {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function optional(...names: string[]): string {
  for (const name of names) {
    if (env[name]) {
      return String(env[name]);
    }
  }
  return "";
}

function toNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value ?? "");
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return parsed;
}

function normalizeRoots(raw: string | undefined): string[] {
  const source = raw?.trim();
  if (!source) {
    return [resolve(process.cwd())];
  }

  const values = source
    .split(/[\n,;]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => resolve(item));

  return values.length > 0 ? [...new Set(values)] : [resolve(process.cwd())];
}

function normalizeRiskProfile(raw: string | undefined): RiskProfile {
  return raw === "dangerous" ? "dangerous" : "safe";
}

export function loadPluginClientConfig(): PluginClientConfig {
  loadDotEnvFile();

  const gatewayBaseUrl = optional("BT_MCP_GATEWAY_BASE_URL", "BT_PANEL_PLUGIN_BASE_URL");
  if (!gatewayBaseUrl) {
    throw new Error("Missing required environment variable: BT_MCP_GATEWAY_BASE_URL");
  }

  return {
    gatewayBaseUrl: gatewayBaseUrl.replace(/\/+$/, ""),
    key: {
      keyId: required("BT_MCP_KEY_ID"),
      keySecret: required("BT_MCP_KEY_SECRET")
    },
    signingPath: env.BT_MCP_SIGN_PATH ?? "/plugin",
    requestTimeoutMs: toNumber(env.BT_MCP_TIMEOUT_MS, 10000),
    workspaceRoots: normalizeRoots(env.BT_MCP_WORKSPACE_ROOTS),
    riskProfile: normalizeRiskProfile(env.BT_MCP_PROFILE),
    maxUploadBytes: toNumber(env.BT_MCP_MAX_UPLOAD_BYTES, 8 * 1024 * 1024)
  };
}
