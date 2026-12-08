import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { installBlock, removeBlock } from "./rules-block";
import { backupFile, flattenKeys, getKey, readJson, restoreKey, setKey, writeJson, type JsonObject, type PreviousValue } from "./settings";

export type Options = {
  home: string;
  sourceDir: string;
  dryRun: boolean;
  now: Date;
  log: (line: string) => void;
};

type InstallState = {
  version: 1;
  previousSettings: Record<string, PreviousValue>;
  defaultsSet: Record<string, unknown>;
  createdClaudeMd: boolean;
  createdAgents: string[];
};

function paths(options: Options) {
  const claudeDir = join(options.home, ".claude");
  return {
    claudeDir,
    settings: join(claudeDir, "settings.json"),
    claudeMd: join(claudeDir, "CLAUDE.md"),
    agentsDir: join(claudeDir, "agents"),
    state: join(options.home, ".claude-defaults", "state.json"),
    sourceSettings: join(options.sourceDir, "settings.json"),
    sourceDefaults: join(options.sourceDir, "defaults.json"),
    sourceRules: join(options.sourceDir, "rules.md"),
    sourceAgentsDir: join(options.sourceDir, "agents"),
  };
}

function readState(path: string): InstallState | undefined {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as InstallState) : undefined;
}

const agentFiles = (sourceAgentsDir: string) =>
  existsSync(sourceAgentsDir) ? new Bun.Glob("*.md").scanSync(sourceAgentsDir) : [];

export function install(options: Options): void {
  const where = paths(options);
  const priorState = readState(where.state);
  const settings = readJson(where.settings);
  const applied = flattenKeys(readJson(where.sourceSettings));
  const defaults = flattenKeys(readJson(where.sourceDefaults));

  const previousSettings: Record<string, PreviousValue> = { ...priorState?.previousSettings };
  for (const [key, value] of applied) {
    if (!(key in previousSettings)) previousSettings[key] = getKey(settings, key);
    options.log(`- ${where.settings}: set ${key} to ${JSON.stringify(value)}`);
  }

  const defaultsSet: Record<string, unknown> = {};
  for (const [key, value] of defaults) {
    const current = getKey(settings, key);
    const ownedBefore = priorState !== undefined && key in priorState.defaultsSet && current.value === priorState.defaultsSet[key];
    if (current.present && !ownedBefore) {
      options.log(`  ${key} is already ${JSON.stringify(current.value)}, so it stays.`);
      continue;
    }
    defaultsSet[key] = value;
    options.log(`- ${where.settings}: set ${key} to ${JSON.stringify(value)}`);
  }

  const configuredKeys = new Set([...applied, ...defaults].map(([key]) => key));
  const retiredDefaults = Object.entries(priorState?.defaultsSet ?? {}).filter(([key, value]) =>
    !configuredKeys.has(key) && getKey(settings, key).value === value,
  );
  for (const [key] of retiredDefaults) options.log(`- ${where.settings}: remove retired default ${key}`);

  options.log(`- ${where.claudeMd}: add or update the claude-defaults block`);

  const createdAgents: string[] = [];
  const agentsToWrite: string[] = [];
  for (const name of agentFiles(where.sourceAgentsDir)) {
    const target = join(where.agentsDir, name);
    const owned = priorState?.createdAgents.includes(target) ?? false;
    if (existsSync(target) && !owned) {
      options.log(`  ! ${target} already exists and is left alone.`);
      continue;
    }
    options.log(`- ${target}: write`);
    agentsToWrite.push(name);
    createdAgents.push(target);
  }
  if (options.dryRun) return;

  mkdirSync(where.claudeDir, { recursive: true });
  const backup = backupFile(where.settings, options.now);
  if (backup) options.log(`Backed up settings to ${backup}`);
  for (const [key] of retiredDefaults) restoreKey(settings, key, { present: false });
  for (const [key, value] of applied) setKey(settings, key, value);
  for (const [key, value] of Object.entries(defaultsSet)) setKey(settings, key, value);
  writeJson(where.settings, settings);

  const createdClaudeMd = priorState?.createdClaudeMd ?? !existsSync(where.claudeMd);
  installBlock(where.claudeMd, readFileSync(where.sourceRules, "utf8"));

  for (const name of agentsToWrite) {
    mkdirSync(where.agentsDir, { recursive: true });
    writeFileSync(join(where.agentsDir, name), readFileSync(join(where.sourceAgentsDir, name), "utf8"));
  }

  mkdirSync(dirname(where.state), { recursive: true });
  const state: InstallState = { version: 1, previousSettings, defaultsSet, createdClaudeMd, createdAgents };
  writeJson(where.state, state);
  options.log("Done. Start a new Claude Code session to pick up the changes.");
}

export function uninstall(options: Options): void {
  const where = paths(options);
  const state = readState(where.state);
  if (!state) {
    options.log("claude-defaults is not installed.");
    return;
  }
  options.log(`- ${where.settings}: restore ${Object.keys(state.previousSettings).join(", ")}`);
  for (const key of Object.keys(state.defaultsSet)) options.log(`- ${where.settings}: remove ${key} if unchanged`);
  options.log(`- ${where.claudeMd}: remove the claude-defaults block`);
  for (const agent of state.createdAgents) options.log(`- ${agent}: remove`);
  if (options.dryRun) return;

  const settings: JsonObject = readJson(where.settings);
  for (const [key, previous] of Object.entries(state.previousSettings)) restoreKey(settings, key, previous);
  for (const [key, value] of Object.entries(state.defaultsSet)) {
    const current = getKey(settings, key);
    if (current.present && current.value === value) restoreKey(settings, key, { present: false });
  }
  writeJson(where.settings, settings);
  removeBlock(where.claudeMd, state.createdClaudeMd);
  for (const agent of state.createdAgents) if (existsSync(agent)) unlinkSync(agent);
  unlinkSync(where.state);
  options.log("Done.");
}
