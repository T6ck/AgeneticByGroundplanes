# Agenetic visual hardening — 19 December 2026

Companion to the Groundplanes design-only pass. Existing Agenetic angular mark, custom palettes, graph engine, Map / Volume / History data, spatial motion, canvas and Reading Room paper rendering are preserved.

Source review findings:
- The History scrubber used fixed left and right insets while the graph was narrowed by the record inspector; this could leave almost no space for the slider. Container-aware sizing now follows the rendered graph stage.
- Graph toolbar and area labels had different sizes and weak selected edges. Consistent target heights, quiet palette edges and tabular values.
- The side inspector consumed a fixed 360px even on compact windows; its width now scales with available width, with matching stage inset.
- Reading and Notes use a selected edge, consistent record rows, the existing Source Serif face for document titles, and visible keyboard focus.
- Research steps stacked glass/shadows. The original flow now uses continuous, separated opaque execution stages with the existing state and Start action; no model behavior changed.
- Model rows, appearance panels and diagnostic output get restrained framing, legibility and stable scroll regions.
- Both desktop/static HTML and web workspace entrypoints load the same stylesheet.

## Browser qualification

The web workspace was exercised locally with the repository’s built-in example research vault (848 graph records and 3,276 saved links) and guest session fixture in Chromium. Both Night and Mineral rendered Reading comparison, Map, Volume and History with the existing WebGL renderer and no uncaught page errors. The History slider remained usable at 1024×768 with the inspector open. The check revealed a clipped comparison selector and slight panel/timeline collision; the follow-up widens the selector and reserves space for the timeline. When the graph stage gets extremely narrow, area and weekly side panels are suppressed to keep the canvas and timeline operable; widening the stage restores them.

This is a source-audited and browser-smoke-tested presentation change, not a native desktop release. Full packaged build and visual test of real local vaults in Night, Mineral and custom palettes is required before publishing. No privacy, model, file, research, graph, or backend behavior is altered.
