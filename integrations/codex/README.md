# CutList Pro in Codex

Codex (the CLI and the app) uses CutList Pro through two pieces:

| Piece | What it is | Updates |
|---|---|---|
| MCP server | The six CutList Pro tools, on the backend Worker at `/mcp`. | Always the latest: nothing to update on each computer. |
| Skill `photo-to-cutlist` | How to read a furniture photo into a design. | Download it again from this repo. |

The token is the same `MCP_TOKEN` the Claude plugin uses. Send it apart from
the prompt (a password manager, never in the same message), and never commit it.

## Install or update: paste this into Codex

```text
Instala o actualiza CutList Pro en este Codex a la última versión:

1. Revisa si el servidor MCP ya está con: codex mcp get cutlist-pro
   - Si ya existe, no lo toques.
   - Si no existe, pídeme el token (no lo busques ni lo inventes) y corre:
     codex mcp add cutlist-pro --url "https://cutlist-pro.jussmor.workers.dev/mcp/EL_TOKEN"
     cambiando EL_TOKEN por el que te dé. No repitas el token en tu respuesta.
2. Descarga la última versión de la habilidad:
   mkdir -p ~/.codex/skills/photo-to-cutlist
   curl -fsSL -o ~/.codex/skills/photo-to-cutlist/SKILL.md https://raw.githubusercontent.com/JussMor/cutlist-pro/main/integrations/claude/skills/photo-to-cutlist/SKILL.md
3. Confirma que el archivo quedó y que menciona "plinth_cm" (así sé que es la versión nueva).
4. Dime que cierre y vuelva a abrir Codex para que tome los cambios.
```

Codex may ask to allow the `curl` download (it reaches the internet) and the
`codex mcp add` change. Allow both.

## Use it

Attach a furniture photo and ask: "Diseña este mueble en CutList Pro". Give
the real total width or height if you have it; every other size is scaled
from it. Codex replies with the project link.

## By hand

```bash
codex mcp add cutlist-pro --url "https://cutlist-pro.jussmor.workers.dev/mcp/PASTE_TOKEN_HERE"
```

```bash
mkdir -p ~/.codex/skills/photo-to-cutlist && curl -fsSL -o ~/.codex/skills/photo-to-cutlist/SKILL.md https://raw.githubusercontent.com/JussMor/cutlist-pro/main/integrations/claude/skills/photo-to-cutlist/SKILL.md
```

Without the skill Codex still works: the server's instructions and its
`get_photo_guide` tool carry a short version of the method.
