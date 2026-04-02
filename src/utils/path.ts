import { realpathSync, statSync } from "node:fs";
import { resolve } from "node:path";

export function normalizeExistingPath(inputPath: string): string {
  return realpathSync(resolve(inputPath));
}

export function normalizePath(inputPath: string): string {
  return resolve(inputPath);
}

export function ensurePathInsideRoots(inputPath: string, roots: string[]): string {
  const normalized = normalizePath(inputPath);
  const realTarget = normalizeExistingPathSafe(normalized);
  const normalizedRoots = roots.map((root) => normalizeExistingPathSafe(root));

  for (const root of normalizedRoots) {
    if (realTarget === root || realTarget.startsWith(`${root}/`)) {
      return normalized;
    }
  }

  throw new Error(`Path is outside allowed workspace roots: ${normalized}`);
}

export function fileSize(inputPath: string): number {
  return statSync(inputPath).size;
}

function normalizeExistingPathSafe(inputPath: string): string {
  try {
    return realpathSync(inputPath);
  } catch {
    return resolve(inputPath);
  }
}
