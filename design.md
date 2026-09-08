# Design — WatchTrack

A shared visual system for WatchTrack. The interface keeps its warm black-and-orange
identity, with softer surfaces and a personal, cinema-led home. Existing library,
history, discovery, and progress workflows remain accessible through the same routes.

## Genre

Editorial modern-minimal: a personal film ledger rather than a generic SaaS
dashboard.

## Macrostructure family

- Home: personal cinematic spotlight, seven-day rhythm, continue queue, and watchlist picks.
- App pages: fixed navigation rail with global command search; no decorative numbering.
- Collection pages: Poster catalogue with flat rows, rules and compact metadata.
- Detail pages: Cinematic masthead followed by ledger-like progress sections.

## Theme

- Paper: warm near-black in dark mode, warm ivory in light mode.
- Ink: soft ivory in dark mode, charcoal in light mode.
- Accent: signal orange, reserved for active navigation and primary actions.
- Rules: low-contrast hairlines; larger functional groups use gently rounded surfaces.

## Typography

- Display and body: Archivo, variable weights 400–800, upright only.
- Navigation and readable card copy: DM Sans; poster titles: Sora.
- IBM Plex Mono remains an accent for legacy editorial labels, not status text.
- Display tracking is tight; home metadata is normally 12–14 px, with 16 px card titles.

## Spacing

Four-point scale with deliberate vertical breaks. Page headers and collection
sections use rules to create rhythm instead of repeated floating containers.

## Motion

- Short, direct transitions only.
- The spotlight advances every ten seconds, pausing for hover, keyboard focus,
  hidden tabs, pending actions, or the user's pause control.
- Images use a short fade; avoid bounce, zoom loops, and layout-shifting motion.
- Reduced-motion mode removes movement.

## Component voice

- Buttons: 9–12 px corners, compact labels, visible keyboard focus.
- Cards: image-led, softly rounded; metadata sits below the poster.
- Spotlight: feathered dark overlays keep artwork behind readable text; 22–26 px corners.
- Inputs: flat surfaces with visible rules and strong focus rings.
- Success: quiet colour change and toast; no celebration animation.

## What every page shares

- Left navigation, quick search, and the WatchTrack wordmark.
- Archivo headings and readable sans-serif interface copy.
- Signal-orange accent occupying less than five percent of a viewport.
- Warm surfaces, thin rules, and a consistent rounded interaction language.

## Responsive behavior

- The rail becomes an off-canvas menu below 820 px.
- The rail scrolls independently on short screens so language and theme controls remain reachable.
- Poster grids use `minmax(0, 1fr)` tracks.
- All action labels remain on one line.
- Home panels stack on narrow screens, with two-column poster cards on phones.
- Quick search traps focus, restores it on close, and supports arrow keys, Enter, and Escape.
- The interface is safe at 320, 375, 414 and 768 px widths.

## Hallmark provenance

Inspired by the public MIT-licensed Hallmark design system principles from
`nutlope/hallmark`: structural specificity, restrained decoration, locked
tokens, clear hierarchy and anti-template component rhythm. No Hallmark example
page or source component is copied.
