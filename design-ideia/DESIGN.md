# Design System Strategy: The Obsidian Forest

## 1. Overview & Creative North Star
This design system is built upon the **"The Obsidian Forest"** Creative North Star. It is a visual philosophy that treats the digital interface as a curated, high-end editorial experience. Instead of traditional grids and flat containers, we utilize depth, tonal layering, and "breathing" white space to guide the user's focus. 

The aesthetic is rooted in a high-contrast dark mode—mixing obsidian blacks with deep, organic forest greens—punctuated by high-energy teal accents. We break the "template" look through intentional asymmetry, overlapping card elements that break container boundaries, and a typography scale that favors dramatic displays over functional monotony.

## 2. Colors
Our palette is designed to evoke a sense of premium exclusivity. It relies on subtle transitions between dark hues to create structure without the need for intrusive lines.

### Color Strategy
*   **The "No-Line" Rule:** Designers are strictly prohibited from using 1px solid borders for sectioning or containment. Boundaries must be defined through tonal shifts. For example, a `surface-container-low` card should sit directly on a `surface` background. The change in hex value is the boundary.
*   **Surface Hierarchy & Nesting:** Treat the UI as a physical stack of semi-transparent materials. Use `surface-container-lowest` (#000000) for the deepest background layers and `surface-container-highest` (#212727) for floating elements that require the most immediate attention.
*   **The "Glass & Gradient" Rule:** To achieve a "signature" feel, floating navigation or top-level cards must use Glassmorphism. Apply `surface-variant` at 60% opacity with a `backdrop-filter: blur(20px)`. 
*   **Signature Textures:** Main Call-to-Actions (CTAs) should not be flat. Use a linear gradient from `primary` (#58e7fb) to `primary-container` (#1cc2d6) at a 135-degree angle to provide a "lit from within" glow.

## 3. Typography
We use **Inter** as our typographic backbone. The hierarchy is designed to be editorial, using dramatic size differences to create an information scent.

*   **Display & Headline:** Used for high-impact titles (e.g., "Resumo do Livro"). These should be set with tight letter-spacing (-0.02em) to feel authoritative and modern.
*   **Title & Body:** `title-lg` and `body-lg` are the primary vessels for information. Ensure a high contrast between `on-surface` (white/off-white) and the background to maintain legibility within the dark theme.
*   **Portuguese Context:** Given the longer average word length in Portuguese, avoid justified text. Use left-aligned (ragged right) alignment to maintain consistent tracking and readability in the high-fidelity mobile context.

## 4. Elevation & Depth
In this design system, depth is a functional tool, not just a decorative one. We move away from Material-style shadows in favor of **Tonal Layering**.

*   **The Layering Principle:** Stacking order is everything. 
    *   *Base:* `surface` (#0b0f0f)
    *   *Secondary Section:* `surface-container-low` (#101414)
    *   *Interactive Card:* `surface-container-high` (#1b2120)
*   **Ambient Shadows:** If a card must "float" (e.g., a music player controller), use a shadow with a blur radius of 40px, 0px offset, and a color derived from `surface-container-lowest` at 40% opacity. This creates a natural "glow-in-reverse" rather than a harsh drop shadow.
*   **The "Ghost Border" Fallback:** For accessibility in input fields, use a "Ghost Border." Apply `outline-variant` (#454948) at 15% opacity. It should be felt, not seen.
*   **Glassmorphism & Depth:** Use semi-transparent layers for elements like the bottom navigation bar or "playing now" overlays. The background color bleeding through ensures the UI feels like a single, cohesive ecosystem.

## 5. Components

### Buttons
*   **Primary:** Gradient of `primary` to `primary-container`. Corner radius: `full`. Text: `label-md` in `on-primary-container`.
*   **Secondary:** Ghost style. No background, `Ghost Border` (15% opacity), text in `primary`.

### Progress Bars (e.g., Áudio/Leitura)
*   **Track:** `surface-variant` (#212727).
*   **Indicator:** `primary` (#58e7fb).
*   **Thumb:** Use a glowing effect—a 4px `primary` circle with an 8px outer glow of the same color at 30% opacity.

### Input Fields (Entrada de Texto)
*   **Background:** `surface-container-low`.
*   **Border:** None (use "Ghost Border" only on focus).
*   **Corner Radius:** `lg` (1rem).
*   **Label:** `label-sm` positioned above the field in `on-surface-variant`.

### Cards & Lists
*   **The Divider Prohibition:** Never use a line to separate list items. Use 16px to 24px of vertical white space or a subtle background toggle between `surface-container-low` and `surface-container-lowest`.
*   **Featured Card:** Should utilize the `xl` corner radius (1.5rem) to stand out against the more rigid `md` (0.75rem) secondary elements.

### Interactive "Pill" Chips
*   Used for categories (e.g., "5 min de resumo"). 
*   **Style:** `secondary-container` background with `on-secondary-container` text. These should be small, high-contrast, and use `full` roundedness.

## 6. Do's and Don'ts

### Do
*   **Do** use extreme rounded corners (`xl` or `full`) for interactive elements to contrast the obsidian background.
*   **Do** allow images and covers (like book art) to have a subtle `primary` inner glow to tie them into the forest green theme.
*   **Do** prioritize "Portuguese" readability by ensuring `body-md` never drops below 14px.

### Don'ts
*   **Don't** use pure white (#FFFFFF) for text. Use `on-background` (#fafdfc) to reduce eye strain against the obsidian surfaces.
*   **Don't** use standard Material icons. Use thin-stroke (1.5pt) custom icons to match the premium "Inter" typography weight.
*   **Don't** use 100% opaque borders. It breaks the "Obsidian Forest" illusion of depth and fluid space.