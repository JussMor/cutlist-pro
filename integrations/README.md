# CutList Pro for Claude and ChatGPT

Send a furniture photo to Claude or ChatGPT and get a CutList Pro project
with its cut list.

The assistant only reads the photo and writes a small JSON spec. Everything
after that is plain code: the same project you would build by hand in the
editor (tests/mcp.test.ts checks the closet from the photo gives the same
174 pieces as the one built by hand).

## Pick your install

| Where | Install | Effort for each person |
|---|---|---|
| **ChatGPT** | Custom GPT, shared by link (`chatgpt/gpt.md`) | Open the link. Nothing else. |
| **Claude Code** | Plugin from this repo (`claude/`) | Two commands, then paste the token once. |
| **Codex** | MCP server + skill (`codex/README.md`) | Paste one prompt into Codex, then the token once. |
| Claude.ai / Claude Desktop | Custom connector + skill zip | Add a URL, upload a zip. |
| ChatGPT, without the GPT | Connector in developer mode + Project instructions | Add a URL, paste instructions. |

## What runs where

| Piece | What it does | Where it lives |
|---|---|---|
| MCP server | Six tools that validate a design, build it with the editor's own library, save it and report what was built. No AI inside. The `/mcp` route of the backend Worker. | `workers/mcp.ts`, `lib/mcp/` |
| GPT actions | The same six tools as REST, for the custom GPT. The `/gpt` routes of the backend Worker. | `workers/gpt.ts`, `lib/mcp/openapi.ts` |
| Photo method | How to read a photo into columns, blocks, sizes, doors, drawers, colors. One source, copied into the skill and the GPT instructions. | `lib/mcp/guide.ts` |
| Claude Code plugin | MCP server + skill + `/cutlist-pro:from-photo`, installed together. | `claude/`, `../.claude-plugin/marketplace.json` |

| Tool | Writes? | Use |
|---|---|---|
| `get_photo_guide` | no | The photo-reading method. |
| `list_materials` | no | Catalog sheets with id, color (hex), price and stock. |
| `list_designs` | no | Saved projects with links. |
| `get_design` | no | A project as a spec, plus its summary. |
| `create_design` | yes | New project from a spec. Returns link and summary. |
| `update_design` | yes | Replace a project's design with a new spec. |

## 0. Turn on the server (once, already done)

Both routes ship with the backend Worker: every push to `main` deploys them.
They refuse every call until the Worker has a token.

```bash
openssl rand -hex 24 > ~/.config/cutlist-pro/mcp-token
```

```bash
npx wrangler secret put MCP_TOKEN < ~/.config/cutlist-pro/mcp-token
```

Treat the token like a password: anyone who has it can create and change
projects. To revoke it, put a new `MCP_TOKEN`, then update the GPT's action
key and tell plugin users to run `/plugin configure cutlist-pro@cutlist-pro`.

Local test: `npm run worker:dev -- --var MCP_TOKEN:dev-token --var APP_URL:http://localhost:3000`
serves `http://localhost:8787/mcp/dev-token` and `http://localhost:8787/gpt/...`.

## 1. ChatGPT: custom GPT (recommended)

Set it up once with `chatgpt/gpt.md`: import the actions from
`https://cutlist-pro.jussmor.workers.dev/gpt/openapi.json`, paste the
instructions, paste the token as the Bearer key, share the link. People who
open the link only send photos.

## 2. Claude Code: plugin

```text
/plugin marketplace add JussMor/cutlist-pro
/plugin install cutlist-pro@cutlist-pro
```

Claude Code asks for the token once (masked, kept in the system credential
store). Then:

```text
/cutlist-pro:from-photo ~/Desktop/closet.jpg ancho total 380 cm
```

Details: `claude/README.md`.

## 3. Claude.ai and Claude Desktop

1. Settings → Connectors → Add custom connector. Name it `CutList Pro`, URL
   `https://cutlist-pro.jussmor.workers.dev/mcp/<MCP_TOKEN>`. Leave OAuth empty.
2. Zip the folder `claude/skills/photo-to-cutlist` (the zip must contain
   `photo-to-cutlist/SKILL.md`).
3. Settings → Capabilities: turn on code execution, then upload the zip under
   Skills.
4. In a chat, turn on the connector, attach a photo and ask
   "Diseña este mueble en CutList Pro".

## 4. ChatGPT without the GPT: connector

1. Settings → Apps & Connectors → Advanced settings: turn on Developer mode
   (on plans that require it).
2. Create a connector: name `CutList Pro`, MCP server URL
   `https://cutlist-pro.jussmor.workers.dev/mcp/<MCP_TOKEN>`, Authentication =
   No authentication.
3. Create a Project and paste everything below the line in
   `chatgpt/instructions.md` into its instructions.
4. In a chat of that Project, turn on the connector, attach a photo and ask
   for the design.

Menu names change often in both apps. If a step does not match, look for
"custom connector" (Claude), "developer mode" / "create connector" or
"Actions" (ChatGPT) in their help centers.

## Changing the method

Edit `lib/mcp/guide.ts`, then:

```bash
npm run mcp:guides
```

```bash
npm test
```

The first copies the guide into the skill and the GPT instructions; the tests
fail if a copy is out of date. A push to `main` updates `get_photo_guide` and
the plugin. Paste the new `chatgpt/instructions.md` into the GPT by hand.

## Limits

- What the spec covers: columns, stacked blocks, shelves, drawers, rails,
  doors (one, two, flip-up, fixed, 2-6 across), equal splits, corners (L/U),
  wall mounting, depth, board thickness and colors.
- Not in the spec (edit in the app after): worktops, plinths, casings, doors
  shared across columns, blocks with their own width or depth, removed boards.
  `update_design` on a project that has them drops them and says so in
  `get_design` notes.
- One shared token: everyone with the GPT link, the plugin or a connector
  writes to the same projects. Per-person accounts need OAuth.
- Sizes from a photo are estimates. The assistant reports its scale anchor;
  measure on site before cutting.
