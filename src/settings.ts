import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

export type JsonObject = Record<string, unknown>;
export type PreviousValue = { present: boolean; value?: unknown };

export function readJson(path: string): JsonObject {
  if (!existsSync(path)) return {};
  const text = readFileSync(path, "utf8");
  if (text.trim() === "") return {};
  const parsed = JSON.parse(text);
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`${path} does not hold a JSON object`);
  return parsed as JsonObject;
}

export function writeJson(path: string, value: unknown): void {
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
}

export function backupFile(path: string, now: Date): string | undefined {
  if (!existsSync(path)) return undefined;
  const backupPath = `${path}.claude-defaults-backup-${now.toISOString().replace(/[:.]/g, "-")}`;
  copyFileSync(path, backupPath);
  return backupPath;
}

const isObject = (value: unknown): value is JsonObject => value !== null && typeof value === "object" && !Array.isArray(value);

export function flattenKeys(settings: JsonObject, prefix = ""): [string, unknown][] {
  return Object.entries(settings).flatMap(([key, value]) =>
    isObject(value) && Object.keys(value).length > 0 ? flattenKeys(value, `${prefix}${key}.`) : [[`${prefix}${key}`, value] as [string, unknown]],
  );
}

export function getKey(settings: JsonObject, key: string): PreviousValue {
  let node: unknown = settings;
  for (const part of key.split(".")) {
    if (!isObject(node) || !(part in node)) return { present: false };
    node = node[part];
  }
  return { present: true, value: node };
}

export function setKey(settings: JsonObject, key: string, value: unknown): void {
  const parts = key.split(".");
  let node = settings;
  for (const part of parts.slice(0, -1)) {
    if (node[part] === undefined) node[part] = {};
    else if (!isObject(node[part])) throw new Error(`cannot set ${key}: ${part} is not an object`);
    node = node[part] as JsonObject;
  }
  node[parts[parts.length - 1]] = value;
}

export function deleteKey(settings: JsonObject, key: string): void {
  const parts = key.split(".");
  const parents: JsonObject[] = [settings];
  for (const part of parts.slice(0, -1)) {
    const child = parents[parents.length - 1][part];
    if (!isObject(child)) return;
    parents.push(child);
  }
  delete parents[parents.length - 1][parts[parts.length - 1]];
  for (let depth = parents.length - 1; depth > 0; depth--) {
    if (Object.keys(parents[depth]).length > 0) break;
    delete parents[depth - 1][parts[depth - 1]];
  }
}

export function restoreKey(settings: JsonObject, key: string, previous: PreviousValue): void {
  if (previous.present) setKey(settings, key, previous.value);
  else deleteKey(settings, key);
}
