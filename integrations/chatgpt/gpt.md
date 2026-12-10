# CutList Pro custom GPT: setup sheet

Build the GPT once (about 5 minutes), then share its link. Anyone who opens
the link can send a photo and get a CutList Pro project: no connector, no
token, no setup on their side.

Open ChatGPT → Explore GPTs → Create → Configure, and fill in:

| Field | Value |
|---|---|
| Name | CutList Pro |
| Description | Envía la foto de un mueble y recibe el proyecto en CutList Pro con su lista de corte. |
| Instructions | Everything below the line in `instructions.md`. |
| Conversation starters | `Diseña este mueble en CutList Pro` · `Usa estas medidas reales: ancho … cm, alto … cm` · `Cambia los colores del proyecto` · `Muéstrame mis proyectos` |
| Capabilities | All off. Photos work without them. |

## Action

Under Actions → Create new action:

1. **Import from URL:** `https://cutlist-pro.jussmor.workers.dev/gpt/openapi.json`.
   Six actions appear: get_photo_guide, list_materials, list_designs,
   get_design, create_design, update_design.
2. **Authentication:** API Key → Auth Type **Bearer** → paste the token from
   `~/.config/cutlist-pro/mcp-token`. ChatGPT stores it; people who use the
   GPT never see it.
3. **Privacy policy:** `https://cutlist-pro.jussmor.workers.dev/gpt/privacy`.
   ChatGPT asks for one before a GPT with actions can be shared. Review its
   text in `workers/gpt.ts` first.

Test in the Preview pane: attach a furniture photo and send
"Diseña este mueble en CutList Pro". ChatGPT asks to allow the call to
cutlist-pro.jussmor.workers.dev; allow it.

## Share

Save → Share: **Anyone with the link** (or only your workspace on a Business
plan). Send that link to your team.

## Good to know

- Every user of the GPT writes to the same CutList Pro projects, with the
  GPT's one token. Revoking it (a new `MCP_TOKEN`) stops the GPT and the
  connectors until you paste the new token here.
- ChatGPT asks each user to confirm create_design and update_design.
- When the method changes (`lib/mcp/guide.ts`), run `npm run mcp:guides` and
  paste the new `instructions.md` into the GPT again.
