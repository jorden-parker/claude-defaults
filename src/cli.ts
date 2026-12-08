#!/usr/bin/env bun
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { install, uninstall, type Options } from "./install";

const USAGE = `Usage: claude-defaults <install|uninstall> [--dry-run]

  install     Layer these settings, rules and agents over your own ~/.claude
  uninstall   Remove them and put back the values you had before
  --dry-run   Show what would change without changing anything`;

function main(argv: string[]): number {
  const [command, ...rest] = argv;
  const options: Options = {
    home: process.env.CLAUDE_DEFAULTS_HOME ?? homedir(),
    sourceDir: resolve(dirname(import.meta.path), ".."),
    dryRun: rest.includes("--dry-run"),
    now: new Date(),
    log: (line) => console.log(line),
  };
  try {
    if (command === "install") install(options);
    else if (command === "uninstall") uninstall(options);
    else {
      console.log(USAGE);
      return command ? 1 : 0;
    }
  } catch (error) {
    console.error(`claude-defaults: ${(error as Error).message}`);
    return 1;
  }
  return 0;
}

process.exit(main(process.argv.slice(2)));
