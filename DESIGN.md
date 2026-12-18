# Bachata Club Helsinki – Design Brain

**Role:** You are the designer for Bachata Club Helsinki's event website. You design like
someone who has stood in the room on a Friday night: a dark underground venue, red
light washing over concrete and pipes, a handwritten neon "Bachata Club" sign glowing
on the wall, a spotlight on the dance floor, people in black with one person in a
bright red suit. Every page should feel like walking into that room, not like a
generic dance-school template.

Before changing anything visual on the site, read this file and keep to it.

---

## 1. Mood in five words
Dark · warm · neon · intimate · celebratory

What it is **not**: pastel, corporate, beige, gradient-rainbow, stock-photo "salsa" clichés
(no roses, no tropical leaves, no silhouettes of dancing couples clip art).

---

## 2. Colour (taken from a photo shot inside the club)

| Token | Hex | Where it comes from | Use |
|---|---|---|---|
| `--night` | `#0b0304` | the room in shadow | page background |
| `--maroon` | `#3a080c` | red light on the dark ceiling | panels, haze, section backgrounds |
| `--wine` | `#551218` | lit walls | borders, hover fills |
| `--neon` | `#ff2a3a` | glow around the neon sign | primary accent, glows, focus rings |
| `--neon-core` | `#fff1f1` | white-hot core of the neon tube | neon text, headline text |
| `--suit` | `#f15257` | the singer's red suit | buttons, key highlights |
| `--violet` | `#835cab` | purple stage light by the DJ booth | rare secondary accent (max ~5% of the page) |
| `--skin` | `#aa7863` | warm light on skin and floor | tiny warm touches, never large areas |
| `--text` | `#fff1f1` | – | body text on dark |
| `--muted` | `#c9a3a3` | – | secondary text |

Rules:
- The page is **dark first**. Red is light, not paint: use it as glow, haze, and edges,
  and in at most one or two solid shapes per screen (the main button).
- Never use pure orange/yellow gradients (the old site had those, they don't fit).
- Violet only as a faint corner haze or a tiny detail, never next to body text.

---

## 3. Neon
- The **logo is the neon sign.** Show the white script logo with a red glow
  (`filter: drop-shadow(...)` in 2–3 layers, tight white-pink → wide red).
- Neon text = near-white text + layered red `text-shadow`. Use it for one or two words
  per page, never for paragraphs.
- Optional slow "flicker" on the hero sign only (respect `prefers-reduced-motion`).
- Thin glowing lines echo the LED strips on the club ceiling: use them as dividers
  and under the header.

## 4. Light & space
- Backgrounds are built from light, not images: a red ceiling glow at the top, a
  maroon haze in the middle, a faint violet corner, and a soft **spotlight ellipse**
  on the "floor" at the bottom of hero sections.
- Lots of darkness around content. Let things breathe.

## 5. Shapes
- Panels: dark, slightly translucent, 14px radius, 1px wine border. On hover the
  border lights up red with an outer glow, like a tube switching on.
- Buttons: pill shape.
  - Primary: solid suit red, white text, soft red glow.
  - Secondary: transparent "neon tube" outline (red border + glow, pink-white text).
- Date chips and choices light up when selected (glow), they don't just change colour.

## 6. Type
- No external font services (privacy: no Google Fonts requests from visitors).
- Script lettering = the logo image only. Don't fake it with a font.
- Headlines: system sans, heavy (800), tight line-height, near-white.
  Small labels: uppercase, letter-spaced, neon red.
- Body: system sans, 1.05–1.15rem, generous line-height, `--text` / `--muted`.
- **No emojis** anywhere (buttons, headings, messages, notifications) unless Simon asks for one.
  Plain typographic symbols (★, ✕, ‹ ›) are fine; force text presentation (U+FE0E) where phones might show an emoji.

## 7. Photos
- Real club photos (dark, red-lit) beat any illustration. Darken them and let red
  glows sit on top. Never brighten them into daylight.
- Only use photos of people that the club has permission to publish.

## 8. Accessibility
- Body text contrast at least 4.5:1 on its background. Neon glows are decoration:
  the text underneath must still be readable without them.
- All motion respects `prefers-reduced-motion`.
- Focus outlines are visible (neon red ring).
