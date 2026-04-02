import { BtPromptRegistry } from "../prompts/index.js";
import { BtResourceRegistry } from "../resources/index.js";
import { BtToolRegistry } from "../tools/index.js";
import type {
  JsonRpcError,
  JsonRpcId,
  JsonRpcNotification,
  JsonRpcRequest,
  JsonRpcResponse
} from "../types/mcp.js";
import type { PluginClientConfig } from "../types/plugin.js";
import type { BtPluginClient } from "../clients/btPluginClient.js";

type FramingMode = "newline" | "content-length" | null;

const SUPPORTED_PROTOCOL_VERSIONS = ["2025-03-26", "2024-11-05"] as const;
const JSON_RPC_VERSION = "2.0";
type SupportedProtocolVersion = (typeof SUPPORTED_PROTOCOL_VERSIONS)[number];

export class BtMcpApp {
  private readonly toolRegistry = new BtToolRegistry();
  private readonly promptRegistry = new BtPromptRegistry();
  private readonly resourceRegistry = new BtResourceRegistry();
  private readonly stdin = process.stdin;
  private readonly stdout = process.stdout;
  private buffer = "";
  private framingMode: FramingMode = null;
  private initialized = false;
  private negotiatedProtocolVersion: SupportedProtocolVersion = SUPPORTED_PROTOCOL_VERSIONS[0];

  constructor(
    private readonly pluginClient: BtPluginClient,
    private readonly config: PluginClientConfig
  ) {}

  async boot(): Promise<void> {
    this.stdin.setEncoding("utf8");
    this.stdin.on("data", (chunk: string) => {
      void this.handleChunk(chunk);
    });
    this.stdin.on("end", () => process.exit(0));
    this.stdin.resume();
  }

  private async handleChunk(chunk: string): Promise<void> {
    this.buffer += chunk;
    if (this.framingMode === null) {
      const trimmed = this.buffer.trimStart();
      if (!trimmed) {
        return;
      }
      this.framingMode = trimmed.startsWith("Content-Length:") ? "content-length" : "newline";
    }

    if (this.framingMode === "newline") {
      await this.drainNewlineBuffer();
      return;
    }

    await this.drainContentLengthBuffer();
  }

  private async drainNewlineBuffer(): Promise<void> {
    let newlineIndex = this.buffer.indexOf("\n");
    while (newlineIndex >= 0) {
      const raw = this.buffer.slice(0, newlineIndex).trim();
      this.buffer = this.buffer.slice(newlineIndex + 1);
      if (raw) {
        await this.handleMessage(raw);
      }
      newlineIndex = this.buffer.indexOf("\n");
    }
  }

  private async drainContentLengthBuffer(): Promise<void> {
    while (true) {
      const separator = this.buffer.indexOf("\r\n\r\n");
      if (separator < 0) {
        return;
      }
      const headerBlock = this.buffer.slice(0, separator);
      const headers = parseHeaders(headerBlock);
      const contentLength = Number(headers["content-length"] ?? "0");
      if (!Number.isFinite(contentLength) || contentLength < 0) {
        this.buffer = "";
        return;
      }
      const messageStart = separator + 4;
      if (this.buffer.length < messageStart + contentLength) {
        return;
      }
      const raw = this.buffer.slice(messageStart, messageStart + contentLength);
      this.buffer = this.buffer.slice(messageStart + contentLength);
      if (raw.trim()) {
        await this.handleMessage(raw);
      }
    }
  }

  private async handleMessage(raw: string): Promise<void> {
    let parsed: JsonRpcRequest | JsonRpcNotification | JsonRpcRequest[];
    try {
      parsed = JSON.parse(raw) as JsonRpcRequest | JsonRpcNotification | JsonRpcRequest[];
    } catch {
      this.writeError(null, errorObject(-32700, "Parse error"));
      return;
    }

    if (Array.isArray(parsed)) {
      for (const message of parsed) {
        await this.dispatch(message);
      }
      return;
    }

    await this.dispatch(parsed);
  }

  private async dispatch(message: JsonRpcRequest | JsonRpcNotification): Promise<void> {
    if (!message || typeof message !== "object" || message.jsonrpc !== JSON_RPC_VERSION || !message.method) {
      this.writeError("id" in message ? message.id : null, errorObject(-32600, "Invalid Request"));
      return;
    }

    const requestId = "id" in message ? message.id : null;
    const params = isRecord(message.params) ? message.params : {};

    try {
      const result = await this.route(message.method, params);
      if ("id" in message) {
        this.writeResult(requestId, result);
      }
    } catch (error) {
      const payload = error instanceof Error && "code" in error
        ? errorObject(Number((error as Error & { code?: number }).code ?? -32000), error.message)
        : errorObject(-32000, error instanceof Error ? error.message : String(error));
      if ("id" in message) {
        this.writeError(requestId, payload);
      }
    }
  }

  private async route(method: string, params: Record<string, unknown>): Promise<unknown> {
    switch (method) {
      case "initialize":
        return this.handleInitialize(params);
      case "notifications/initialized":
        this.initialized = true;
        return {};
      case "ping":
        return {};
      case "tools/list":
        return { tools: this.toolRegistry.list(this.config.riskProfile) };
      case "tools/call":
        return this.handleToolCall(params);
      case "resources/list":
        return { resources: this.resourceRegistry.list() };
      case "resources/read":
        return this.handleResourceRead(params);
      case "prompts/list":
        return { prompts: this.promptRegistry.list() };
      case "prompts/get":
        return this.handlePromptGet(params);
      default:
        throw withCode(-32601, `Method not found: ${method}`);
    }
  }

  private handleInitialize(params: Record<string, unknown>): Record<string, unknown> {
    const requestedVersion = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
    if (SUPPORTED_PROTOCOL_VERSIONS.includes(requestedVersion as (typeof SUPPORTED_PROTOCOL_VERSIONS)[number])) {
      this.negotiatedProtocolVersion = requestedVersion as (typeof SUPPORTED_PROTOCOL_VERSIONS)[number];
    }

    return {
      protocolVersion: this.negotiatedProtocolVersion,
      serverInfo: {
        name: "bt-mcp-local",
        version: "0.2.0"
      },
      capabilities: {
        tools: { listChanged: false },
        prompts: { listChanged: false },
        resources: { listChanged: false, subscribe: false }
      },
      instructions: [
        "Prefer the high-level bt_* tools. Do not treat this server as a raw BT panel API passthrough.",
        "Only safe tools are exposed by default. Dangerous tools require BT_MCP_PROFILE=dangerous and confirm_high_risk=true.",
        "Use this deployment sequence by default: detect project -> recommend stack -> validate target -> upload artifact -> release."
      ].join("\n")
    };
  }

  private async handleToolCall(params: Record<string, unknown>): Promise<unknown> {
    const name = typeof params.name === "string" ? params.name : "";
    if (!name) {
      throw withCode(-32602, "tools/call requires name");
    }
    const argumentsObject = isRecord(params.arguments) ? params.arguments : {};
    return this.toolRegistry.call(name, argumentsObject, {
      pluginClient: this.pluginClient,
      config: this.config
    });
  }

  private handleResourceRead(params: Record<string, unknown>): Record<string, unknown> {
    const uri = typeof params.uri === "string" ? params.uri : "";
    if (!uri) {
      throw withCode(-32602, "resources/read requires uri");
    }
    const contents = this.resourceRegistry.read(uri);
    if (!contents) {
      throw withCode(-32002, `Unknown resource: ${uri}`);
    }
    return { contents };
  }

  private handlePromptGet(params: Record<string, unknown>): Record<string, unknown> {
    const name = typeof params.name === "string" ? params.name : "";
    if (!name) {
      throw withCode(-32602, "prompts/get requires name");
    }
    const argumentsObject = isRecord(params.arguments) ? params.arguments : {};
    const prompt = this.promptRegistry.get(name, argumentsObject);
    if (!prompt) {
      throw withCode(-32002, `Unknown prompt: ${name}`);
    }
    return prompt;
  }

  private writeResult(id: JsonRpcId, result: unknown): void {
    this.writeMessage({
      jsonrpc: JSON_RPC_VERSION,
      id,
      result
    });
  }

  private writeError(id: JsonRpcId, error: JsonRpcError): void {
    this.writeMessage({
      jsonrpc: JSON_RPC_VERSION,
      id,
      error
    });
  }

  private writeMessage(message: JsonRpcResponse): void {
    const body = JSON.stringify(message);
    if (this.framingMode === "content-length") {
      this.stdout.write(`Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n${body}`);
      return;
    }
    this.stdout.write(`${body}\n`);
  }
}

function parseHeaders(headerBlock: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of headerBlock.split("\r\n")) {
    const index = line.indexOf(":");
    if (index <= 0) {
      continue;
    }
    const key = line.slice(0, index).trim().toLowerCase();
    const value = line.slice(index + 1).trim();
    headers[key] = value;
  }
  return headers;
}

function errorObject(code: number, message: string, data?: unknown): JsonRpcError {
  return { code, message, data };
}

function withCode(code: number, message: string): Error & { code: number } {
  const error = new Error(message) as Error & { code: number };
  error.code = code;
  return error;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
