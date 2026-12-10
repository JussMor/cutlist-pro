# CutList Pro for Claude and ChatGPT

Send a furniture photo to Claude or ChatGPT and get a CutList Pro project
with its cut list. Two pieces work together:

| Piece | What it does | Where it lives |
|---|---|---|
| MCP server | Tools that validate a design, build it with the editor's own library, save it and report what was built. No AI inside. It is the `/mcp` route of the backend Worker (`cutlist-pro`). | `workers/mcp.ts`, `lib/mcp/` |
| Skill / instructions | How to read a photo into a design: columns, blocks, sizes, doors, colors. | `claude/photo-to-cutlist/SKILL.md`, `chatgpt/instructions.md` |

The assistant only reads the photo and writes a small JSON spec. Everything
after that is plain code: the same project you would build by hand in the
editor (tests/mcp.test.ts checks the closet from the photo gives the same
174 pieces as the one built by hand).

## Tools

| Tool | Writes? | Use |
|---|---|---|
| `get_photo_guide` | no | The photo-reading method. |
| `list_materials` | no | Catalog sheets with id, color (hex), price and stock. |
| `list_designs` | no | Saved projects with links. |
| `get_design` | no | A project as a spec, plus its summary. |
| `create_design` | yes | New project from a spec. Returns link and summary. |
| `update_design` | yes | Replace a project's design with a new spec. |

## 1. Turn on the server (once)

The server ships with the backend Worker: every push to `main` deploys it.
It refuses every call until it has a token.

```bash
openssl rand -hex 24 > ~/.config/cutlist-pro/mcp-token
```

```bash
npx wrangler secret put MCP_TOKEN < ~/.config/cutlist-pro/mcp-token
```

The connector URL is the backend address plus `/mcp/` plus the token:

```
https://cutlist-pro.jussmor.workers.dev/mcp/<MCP_TOKEN>
```

Treat that URL like a password: anyone who has it can create and change
projects. To revoke it, put a new `MCP_TOKEN` and update the connectors.

Local test: `npm run worker:dev -- --var MCP_TOKEN:dev-token --var APP_URL:http://localhost:3000`
serves `http://localhost:8787/mcp/dev-token`.

## 2. Claude

**Claude.ai and Claude Desktop**
1. Settings → Connectors → Add custom connector. Name it `CutList Pro` and
   paste the connector URL. Leave OAuth empty.
2. Zip the folder `claude/photo-to-cutlist` (the zip must contain
   `photo-to-cutlist/SKILL.md`).
3. Settings → Capabilities: turn on code execution, then upload the zip under
   Skills.
4. In a chat, turn on the CutList Pro connector, attach a photo and ask
   "Diseña este mueble en CutList Pro".

**Claude Code**

```bash
claude mcp add --transport http cutlist-pro https://cutlist-pro.jussmor.workers.dev/mcp --header "Authorization: Bearer <MCP_TOKEN>"
```

```bash
cp -R integrations/claude/photo-to-cutlist ~/.claude/skills/
```

## 3. ChatGPT

1. Settings → Apps & Connectors → Advanced settings: turn on Developer mode
   (on plans that require it).
2. Create a connector: name `CutList Pro`, MCP server URL = the connector
   URL, Authentication = No authentication.
3. Create a Project, and paste everything below the line in
   `chatgpt/instructions.md` into its instructions.
4. In a chat of that Project, turn on the connector (+ → Developer mode or
   Connectors), attach a photo and ask for the design. ChatGPT asks you to
   confirm before `create_design` and `update_design` write.

Menu names change often in both apps. If a step does not match, look for
"custom connector" (Claude) or "developer mode" / "create connector" (ChatGPT)
in their help centers.

## Changing the method

Edit `lib/mcp/guide.ts`, then:

```bash
npm run mcp:guides
```

```bash
npm test
```

The first copies the guide into the skill and the ChatGPT instructions; the
tests fail if a copy is out of date. Deploy the backend so its
`get_photo_guide` tool serves the new text (a push to `main` does it).

## Limits

- What the spec covers: columns, stacked blocks, shelves, drawers, rails,
  doors (one, two, flip-up, fixed, 2-6 across), equal splits, corners (L/U),
  wall mounting, depth, board thickness and colors.
- Not in the spec (edit in the app after): worktops, plinths, casings, doors
  shared across columns, blocks with their own width or depth, removed boards.
  `update_design` on a project that has them drops them and says so in
  `get_design` notes.
- Sizes from a photo are estimates. The assistant reports its scale anchor;
  measure on site before cutting.
