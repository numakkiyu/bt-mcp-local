export type RiskProfile = "safe" | "dangerous";

export type PluginAccessKey = {
  keyId: string;
  keySecret: string;
};

export type PluginClientConfig = {
  gatewayBaseUrl: string;
  key: PluginAccessKey;
  signingPath: string;
  requestTimeoutMs: number;
  workspaceRoots: string[];
  riskProfile: RiskProfile;
  maxUploadBytes: number;
};

export type SignedRequest = {
  headers: Record<string, string>;
  body: string;
};

export type PluginEnvelope<T> = {
  status: boolean;
  msg: string;
  data?: T;
  code?: string;
  status_code?: number;
};

export type PluginErrorDetails = {
  code?: string;
  httpStatus?: number;
  pluginStatusCode?: number;
  details?: unknown;
};

export class PluginApiError extends Error {
  readonly code?: string;
  readonly httpStatus?: number;
  readonly pluginStatusCode?: number;
  readonly details?: unknown;

  constructor(message: string, details: PluginErrorDetails = {}) {
    super(message);
    this.name = "PluginApiError";
    this.code = details.code;
    this.httpStatus = details.httpStatus;
    this.pluginStatusCode = details.pluginStatusCode;
    this.details = details.details;
  }
}
