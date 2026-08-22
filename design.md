# Design — WatchTrack

A locked visual system for the WatchTrack application. This redesign keeps the
existing information architecture and functionality while replacing the visual
layer with an editorial, cinema-led workbench.

## Genre

Editorial modern-minimal: a personal film ledger rather than a generic SaaS
dashboard.

## Macrostructure family

- App pages: Index-first workbench with a fixed numbered navigation rail.
- Collection pages: Poster catalogue with flat rows, rules and compact metadata.
- Detail pages: Cinematic masthead followed by ledger-like progress sections.

## Theme

- Paper: warm near-black in dark mode, warm ivory in light mode.
- Ink: soft ivory in dark mode, charcoal in light mode.
- Accent: signal orange, reserved for active navigation and primary actions.
- Rules: low-contrast hairlines; panels do not float inside rounded cards.

## Typography

- Display and body: Archivo, variable weights 400–800, upright only.
- Utility and metadata: IBM Plex Mono, weights 400–600.
- Display tracking: tight; utility labels are small and widely tracked.

## Spacing

Four-point scale with deliberate vertical breaks. Page headers and collection
sections use rules to create rhythm instead of repeated floating containers.

## Motion

- Short, direct transitions only.
- No bounce, glow, uniform scaling or decorative entrance animation.
- Reduced-motion mode removes movement.

## Component voice

- Buttons: rectangular with a 2 px corner, compact and single-line.
- Cards: image-led, square-edged, no shadow; metadata sits below the poster.
- Inputs: flat surfaces with visible rules and strong focus rings.
- Success: quiet colour change and toast; no celebration animation.

## What every page shares

- Numbered left navigation and the WatchTrack wordmark.
- The Archivo / IBM Plex Mono pairing.
- Signal-orange accent occupying less than five percent of a viewport.
- Flat surfaces, thin rules and a consistent square-edged interaction language.

## Responsive behavior

- The rail becomes an off-canvas menu below 820 px.
- Poster grids use `minmax(0, 1fr)` tracks.
- All action labels remain on one line.
- The interface is safe at 320, 375, 414 and 768 px widths.

## Hallmark provenance

Inspired by the public MIT-licensed Hallmark design system principles from
`nutlope/hallmark`: structural specificity, restrained decoration, locked
tokens, clear hierarchy and anti-template component rhythm. No Hallmark example
page or source component is copied.
