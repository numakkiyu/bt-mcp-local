import { loadPluginClientConfig } from "./config/env.js";
import { BtPluginClient } from "./clients/btPluginClient.js";
import { BtMcpApp } from "./server/app.js";

async function main(): Promise<void> {
  const config = loadPluginClientConfig();
  const client = new BtPluginClient(config);
  const app = new BtMcpApp(client, config);
  await app.boot();
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
