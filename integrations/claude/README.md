# CutList Pro plugin for Claude Code

Turn a furniture photo into a CutList Pro project with its cut list.

It installs, in one step:

- **MCP server** `cutlist-pro`: six tools to read the catalog and create,
  read and update projects (`.mcp.json`).
- **Skill** `photo-to-cutlist`: how to read a photo into columns, blocks,
  sizes, doors, drawers and colors (`skills/`).
- **Command** `/cutlist-pro:from-photo <photo path> [notes]` (`commands/`).

## Install

In Claude Code:

```text
/plugin marketplace add JussMor/cutlist-pro
/plugin install cutlist-pro@cutlist-pro
```

Claude Code asks for the **CutList Pro token** (the backend's `MCP_TOKEN`).
It is masked and kept in your system's credential store, never in a file.
Change it later with `/plugin configure cutlist-pro@cutlist-pro`.

## Use

```text
/cutlist-pro:from-photo ~/Desktop/closet.jpg ancho total 380 cm
```

Or attach a photo and ask "Diseña este mueble en CutList Pro".

## Other assistants

Claude.ai, Claude Desktop and ChatGPT: see `../README.md`.
