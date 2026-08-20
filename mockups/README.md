# CIS Cloud Delivery — Design Directions

Four complete, animated, clickable UI mockups for a sales-grade **Cloud Delivery Support**
experience. Same story, same data, same interaction model — four different visual and motion
languages. Pick one, and it becomes the design system.

Open **`index.html`** to see them side by side.

---

## The story every mockup tells

```
VIEW 1  Hyperscalers we support
        AWS · Azure · GCP · Private & Hybrid
        → click a hyperscaler
VIEW 2  Inside that cloud
        Accounts in spotlight · managed resources · applications hosted · engineers ·
        tickets/month · availability · resource-estate breakdown · automation-coverage dial ·
        the support areas we cover
        → click a support area
VIEW 3  Inside that area
        Which accounts run it · how much is automated · what LEVEL of automation ·
        every automation with its tooling and status
```

Every view is animated on entry, on hover, and on exit. There is no static frame anywhere.

---

## The four directions

| # | Direction | Mood | Best for | Signature motion |
|---|---|---|---|---|
| 01 | **Aurora Glass** | Cinematic, premium, calm | Keynote opener | Orbiting hyperscaler nodes collapse into the hero on click |
| 02 | **Kinetic Grid** | Bold, engineered, confident | Bid defence | Full-bleed row floods with brand colour; text scrambles into place |
| 03 | **Editorial Light** | Considered, warm, boardroom | Printed leave-behind | Hand-drawn underline draws itself; cards lift with real weight |
| 04 | **Command Center** | Instrumented, live, credible | Proving we actually run it | Radar sweep with per-cloud contacts; target-lock exit |

**01 Aurora Glass** — deep-space canvas, living aurora mesh, glassmorphic panels, starfield,
cursor spotlight. The most emotive of the four. Opens a room.

**02 Kinetic Grid** — near-black engineering canvas, blueprint rulings, electric lime. Nothing
floats; everything snaps, slides and scrambles on rails. Closest to the AutoCloud reference.

**03 Editorial Light** — warm paper, optical serif display, generous rag. The only light
direction. Survives a bad projector, prints beautifully, reads as consultancy rather than product.

**04 Command Center** — the NOC wall, made presentable. Radar, live ticker, running clock,
drifting ECG traces, monospace numerals. Sells one message: *we are watching this right now.*

---

## Reference inspiration → where it landed

| Reference | What we took | Where it shows |
|---|---|---|
| ESDS Swaraj Cloud | Sectioned reveal choreography, scroll-linked state, continuous ambience | All four — the `reveal()` stagger and per-view ambient layers |
| AutoCloud (Dribbble) | Oversized type, hard grid, high-contrast accent on near-black | Direction 02 |
| Cloud Consulting UI (Figma) | Calm enterprise hierarchy, restrained cards, editorial rhythm | Direction 03 |
| Lollypop — scalable cloud UX | Progressive disclosure; complexity revealed one level at a time | The 3-view drill-down itself |

---

## Files

```
index.html              Gallery — start here
01-aurora-glass.html    Direction 01
02-kinetic-grid.html    Direction 02
03-editorial-light.html Direction 03
04-command-center.html  Direction 04

engine.js               Shared behaviour — routing, motion primitives, icons, motion tokens
data.js                 Generated content layer
build_data.py           Regenerates data.js from backend/cis_ops.db
```

All four prototypes share `engine.js` and `data.js`. **Only the CSS and the composition differ** —
which is the proof that one design system can carry any of these skins.

### Running

Open `index.html` directly in a browser. No build, no server, no dependencies.
(Google Fonts are loaded from CDN; offline they fall back gracefully.)

### Content

`data.js` is generated from the live CIS Ops database so the mockups read as real rather than
lorem-ipsum. Regenerate with:

```bash
python3 mockups/build_data.py
```

A few figures have no field in the schema yet (applications hosted, regions, availability,
tickets/month) and are placeholders. `build_data.py` marks these in `confidenceMap` and documents
every derivation rule at the top of the file.

---

## What becomes the design system

Once you approve a direction, this is what gets built. The prototypes are already structured to
make it a port, not a rewrite.

### 1 · Token layer

Extends the existing `frontend/src/index.css` custom-property system — no new CSS framework.

- **Colour** — surfaces, strokes, ink, semantic states, per-hyperscaler brand tints, the four
  automation-level colours.
- **Type** — display / body / mono scales with the clamp-based fluid sizes already used here.
- **Space & radius** — one 4px-based ramp.
- **Motion** — the piece that matters most, and the piece most design systems skip:

  ```
  --e-out    cubic-bezier(.16,1,.3,1)      entrances, decelerate
  --e-spring cubic-bezier(.34,1.56,.64,1)  playful pops, overshoot
  --e-io     cubic-bezier(.65,0,.35,1)     exits and ambience
  --e-snap   cubic-bezier(.85,0,.15,1)     mechanical, direction 02 only
  --t-fast   220ms   --t-base 520ms   --t-slow 900ms
  --stagger  55ms
  ```

### 2 · Motion primitives

Already written and proven in `engine.js`: `reveal()`, `countUp()`, `lines()`, `scramble()`,
`fill()`, `tilt()`, `trackPointer()`, `starfield()`, `particleMesh()`, `spotlight()`.
These port to React hooks (`useReveal`, `useCountUp`) or Framer Motion variants directly.

### 3 · Components

`HyperscalerCard`, `KpiTile`, `AreaTile`, `AutomationLadder`, `AccountRow`, `AutomationCard`,
`CoverageDial`, `EstateBar`, `Crumbs`, `ViewShell`. Each with documented motion states, not just
visual states.

### 4 · Patterns

The drill-down choreography (exit → route → staggered enter), the breadcrumb thread, the
shared-element transition, and the reduced-motion contract. Every prototype already honours
`prefers-reduced-motion`.

### 5 · Integration

Ported into `frontend/src/` as a new route, reusing `api/client.js` so the views run on live API
data instead of `data.js`.

---

## Recommended tools & connectors

### Already connected in this workspace — usable immediately

| Tool | What it does for the design system |
|---|---|
| **Figma MCP** | The big one. Push the approved direction into Figma as a real library: colour/type/motion **variables**, components with variants, and a documented page set. Also works in reverse — read a Figma file and generate matching code, and use **Code Connect** to bind each Figma component to its React component so design and code never drift. |
| **Vercel MCP** | Deploy the approved prototype to a private URL in one step, so the sales team can open it on a laptop in front of a client instead of running files locally. |
| **Notion MCP** | Host the living design-system documentation — token tables, component specs, motion guidelines, do/don't examples — next to the rest of the practice's docs. |

**Suggested sequence:** approve a direction here → build the token + component library in Figma via
the Figma MCP → wire Code Connect to the React components → deploy the prototype with Vercel for
sales → publish the spec to Notion.

### Worth adding

| Tool | Why |
|---|---|
| **Framer Motion** (`npm i framer-motion`) | The single biggest upgrade for the React port. Layout animations, `AnimatePresence` for the view transitions, and shared-element `layoutId` — which is exactly the effect direction 01's orbit-to-hero zoom hand-rolls today. |
| **Tokens Studio for Figma** | Keeps Figma variables and CSS custom properties in one source of truth. |
| **Style Dictionary** | Compiles that source into CSS vars, JS objects and JSON — one token change propagates everywhere. |
| **Storybook + Chromatic** | Component workbench plus visual regression testing, so a token change can't silently break a view. |
| **Lenis** or **GSAP ScrollTrigger** | If you want the ESDS-style scroll-linked scene choreography as a scrolling page rather than the click-driven drill-down used here. |

### Not recommended

A component library (MUI, Chakra, shadcn). The existing app is deliberately framework-free CSS
custom properties, and every one of these directions depends on bespoke motion that a component
library would fight rather than help.

---

## Open questions for the review

1. **Which direction?** Or a hybrid — e.g. Command Center's instrumentation inside Aurora Glass's
   surfaces is a viable fifth option.
2. **Dark or light?** Three directions are dark, one is light. If this needs to print or survive a
   bad projector, direction 03 is the safe answer.
3. **Colour.** Every palette here is provisional and easy to swap — the four automation-level
   colours and the per-hyperscaler tints are the only ones carrying meaning.
4. **Where does this live?** A new route inside the existing app, or a separate standalone
   sales microsite? That decision changes how much of the current shell it inherits.
