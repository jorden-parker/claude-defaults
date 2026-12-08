# claude-defaults

Personal Claude Code settings, rules and agents, layered over your own `~/.claude` without replacing it.

## Install

Needs [Bun](https://bun.sh).

```sh
bunx github:jorden-parker/claude-defaults install --dry-run   # shows every change, makes none
bunx github:jorden-parker/claude-defaults install
```

Run it again after this repository changes to pick up the new values. Start a new Claude Code session afterwards.

To remove everything it added and put back what you had: `bunx github:jorden-parker/claude-defaults uninstall`.

## What it changes

| File here | Goes to | How |
| --- | --- | --- |
| `settings.json` | `~/.claude/settings.json` | Always set. Your earlier value of each key is kept and restored on uninstall. |
| `defaults.json` | `~/.claude/settings.json` | Set only if you haven't set the key yourself. Reinstall updates or removes defaults that still match the values this tool installed. |
| `rules.md` | `~/.claude/CLAUDE.md` | Added inside a marked block after your own text; reinstall replaces only the block. |
| `agents/*.md` | `~/.claude/agents/` | Written unless you already have an agent with that file name. |

Every other setting is left as it was, and `settings.json` is backed up before each install. State for uninstall lives in `~/.claude-defaults/`.

The current defaults turn off commit and PR attribution, select Sonnet for the main session and the read-only Explore agent, and add personal coding conventions. Claude Code determines effort from its usual settings.

Settings in your project's `.claude/settings.json` and your organization's managed settings still take precedence, as usual.

## Tests

```sh
bun test
```
