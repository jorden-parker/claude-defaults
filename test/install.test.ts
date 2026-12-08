import { beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { install, uninstall, type Options } from "../src/install";
import { BLOCK_START } from "../src/rules-block";

const sourceDir = resolve(import.meta.dir, "..");
let home: string;
let lines: string[];

const options = (overrides: Partial<Options> = {}): Options => ({
  home, sourceDir, dryRun: false, now: new Date("2026-12-08T00:00:00Z"), log: (line) => lines.push(line), ...overrides,
});
const settingsPath = () => join(home, ".claude", "settings.json");
const readSettings = () => JSON.parse(readFileSync(settingsPath(), "utf8"));
const writeSettings = (value: object) => {
  mkdirSync(join(home, ".claude"), { recursive: true });
  writeFileSync(settingsPath(), JSON.stringify(value));
};

beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "claude-defaults-"));
  lines = [];
});

describe("install", () => {
  test("layers settings over yours and keeps every other key", () => {
    writeSettings({ theme: "dark", permissions: { allow: ["Read"] } });
    install(options());
    expect(readSettings()).toEqual({ theme: "dark", permissions: { allow: ["Read"] }, attribution: false, model: "sonnet" });
  });

  test("leaves defaults you already set", () => {
    writeSettings({ model: "opus", effortLevel: "high" });
    install(options());
    expect(readSettings().model).toBe("opus");
    expect(readSettings().effortLevel).toBe("high");
    expect(lines.join("\n")).toContain("model is already");
  });

  test.each([["low", undefined], ["high", "high"]])(
    "upgrades a previous install with effort %s",
    (effortLevel, expectedEffort) => {
      writeSettings({ model: "opus", effortLevel });
      const stateDir = join(home, ".claude-defaults");
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(join(stateDir, "state.json"), JSON.stringify({
        version: 1,
        previousSettings: {},
        defaultsSet: { model: "opus", effortLevel: "low" },
        createdClaudeMd: true,
        createdAgents: [],
      }));

      install(options());

      expect(readSettings().model).toBe("sonnet");
      expect(readSettings().effortLevel).toBe(expectedEffort);
      uninstall(options());
      expect(readSettings().effortLevel).toBe(expectedEffort);
    },
  );

  test("on reinstall keeps a default you changed after the first install", () => {
    install(options());
    writeSettings({ ...readSettings(), model: "haiku" });
    install(options());
    expect(readSettings().model).toBe("haiku");
  });

  test("adds the rules block to CLAUDE.md once, after your own text", () => {
    mkdirSync(join(home, ".claude"), { recursive: true });
    writeFileSync(join(home, ".claude", "CLAUDE.md"), "# Mine\n");
    install(options());
    install(options());
    const text = readFileSync(join(home, ".claude", "CLAUDE.md"), "utf8");
    expect(text.startsWith("# Mine\n")).toBe(true);
    expect(text.split(BLOCK_START).length).toBe(2);
    expect(text).toContain("## Personal conventions");
  });

  test("writes the Explore agent but never replaces one you wrote", () => {
    install(options());
    expect(readFileSync(join(home, ".claude", "agents", "Explore.md"), "utf8")).toContain("model: sonnet");

    home = mkdtempSync(join(tmpdir(), "claude-defaults-"));
    mkdirSync(join(home, ".claude", "agents"), { recursive: true });
    writeFileSync(join(home, ".claude", "agents", "Explore.md"), "mine");
    install(options());
    expect(readFileSync(join(home, ".claude", "agents", "Explore.md"), "utf8")).toBe("mine");
  });

  test("backs up settings before changing them", () => {
    writeSettings({ theme: "dark" });
    install(options());
    expect(existsSync(`${settingsPath()}.claude-defaults-backup-2026-12-08T00-00-00-000Z`)).toBe(true);
  });

  test("dry run changes nothing", () => {
    install(options({ dryRun: true }));
    expect(existsSync(join(home, ".claude"))).toBe(false);
    expect(lines.join("\n")).toContain("attribution");
  });
});

describe("uninstall", () => {
  test("puts back your earlier values and removes everything it added", () => {
    writeSettings({ attribution: { commit: "x" }, theme: "dark" });
    install(options());
    uninstall(options());
    expect(readSettings()).toEqual({ attribution: { commit: "x" }, theme: "dark" });
    expect(existsSync(join(home, ".claude", "CLAUDE.md"))).toBe(false);
    expect(existsSync(join(home, ".claude", "agents", "Explore.md"))).toBe(false);
    expect(existsSync(join(home, ".claude-defaults", "state.json"))).toBe(false);
  });

  test("keeps a default you changed after install", () => {
    install(options());
    writeSettings({ ...readSettings(), model: "haiku" });
    uninstall(options());
    expect(readSettings().model).toBe("haiku");
    expect(readSettings().effortLevel).toBeUndefined();
  });

  test("keeps your own CLAUDE.md text", () => {
    mkdirSync(join(home, ".claude"), { recursive: true });
    writeFileSync(join(home, ".claude", "CLAUDE.md"), "# Mine\n");
    install(options());
    uninstall(options());
    expect(readFileSync(join(home, ".claude", "CLAUDE.md"), "utf8")).toBe("# Mine\n");
  });
});
