# Velka brand

Regenerate the platform icons with `pnpm --dir apps/desktop exec tauri icon velka.svg -o src-tauri/icons`.
The launcher icon alone uses a violet-to-cyan stroke (`#A855F7` to `#67E8F9`) on dark ink.

## Palette

| Token | Hex | Usage |
|---|---|---|
| Violet 500 | `#8B5CF6` | Primary accent, brand bar, active states |
| Violet 400 | `#C084FC` | Secondary accent, dark-mode highlights |
| Paper | `#FAF8F4` | Light background |
| Ink | `#1B1725` | Primary text |
| Muted | `#6F6579` | Secondary text |
| Line | `#E4DDEB` | Borders and dividers |
| Surface | `#FFFFFF` | Cards and panels |

Dark mode swaps Paper to `#121016`, Ink to `#F5F1FA`, Muted to `#B7AEC5`, Line to `#2A2433`
and Surface to `#1A1620`.

## Rules

- 60/30/10: paper dominates, ink carries the text, violet stays an accent.
- Violet is for eyebrows, the brand bar, focus rings, active states and small highlights.
- Do not set long body copy in violet. Body stays in Ink.
- On light backgrounds, use Violet 500 for thin accents and borders. For small text on paper,
  prefer Ink or Muted.
- Gradients go from Violet 500 to Violet 400, left to right.
- Never introduce a third hue without adding it here.
