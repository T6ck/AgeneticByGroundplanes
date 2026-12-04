# Changelog

## Unreleased

- New graph view: Matrix. Every record is a row and a column, and each filled cell is one saved link from the row to the column, coloured by its kind: saved link, wiki link, context, model or assignment. Rows are grouped by record type with the most linked first. The margin counts each record's links out and in, and the line above gives the total, the density and how many records have no links. Point at a cell and the line below names both records and the kind of link, and says when the link also runs the other way. Select a name to open the record. An open investigation outlines the links on its route. On a phone the names give way to row numbers so the grid still fits.
- Orbit and 3D are retired. A workspace saved in either opens in Map, and its saved settings are left in place, unused.
- The two house palettes match the current Groundplanes site and dashboards: neutral grey with steel blue, and neutral graphite with steel blue, where they were warm mineral and graphite with signal teal.
- Type is IBM Plex Sans for the interface and Source Serif 4 for titles, the same as the site. Both ship with the app under the SIL Open Font License.
- Surfaces are plain: the top bar runs flush across the window with one line under it, view switches are tabs with an underline, controls have square corners, and panels are solid instead of frosted. The coloured haze behind the graph is gone; the dot grid is still there if you turn it on in Appearance.
- The screenshots in the gallery are retaken with the new look.

- Muted text and the green status colour now meet the 4.5:1 contrast minimum: a touch lighter in the dark themes and a touch darker for the light Groundplane theme, the same values as the website and dashboard.
- Graph labels no longer sit on top of each other. On Freeform a record's name was never placed, only the small kind line above it, so names piled up; the name and its kind now move together. Every layout now checks where each label was actually drawn and moves any that still land on another. On the example workspace that takes Map from 6 hidden labels to 1, and Freeform from about 25 overlapping to none.
- Zooming keeps labels beside their own marks: each label's scale is read from the label itself, because some layouts keep labels the same size as you zoom and some do not.
- A chosen record is shown by a teal ring, its links in teal, and everything else stepping back. The endless pulse and glow on the chosen record are gone.
- Every palette now draws the graph as a survey sheet, including Blueprint, Slate, Paper, Tide and your own. Context links take the palette's own second colour.
- Glass is the same everywhere: the dock, inspector, navigation and menus are the palette's own panel colour at three quarters, blurred, never saturated, with one edge and one highlight.
- Labels are in sentence case: Explorer, Example workspace, and the kind names on the graph. The second line under a label only shows when there is room for it.

- In the Groundplane and Graphite palettes the graph is drawn as a survey sheet. The stage is a plain ruled sheet where it was a coloured haze. An area is a contour line where it was a soft cloud. A reference link is a hairline, a context link is a dashed ochre line and an assignment is a dotted teal line, so the kind of a link is read from how it is drawn. Other palettes are unchanged.
- The screenshots in the gallery are retaken with the new look.

- The two house palettes match the Groundplanes site and dashboards. Groundplane is warm mineral with signal teal. Graphite is graphite with signal teal, where it was charcoal and copper. Your own custom palette and the other built-in palettes are unchanged.
- Graph has a Reading. It is closed until you open it from the top right of the graph. It counts what the graph on screen holds: records, links, records with no links, the most linked record, and links by kind. A ruled plot shows the links on each record, most linked first, with a numbered scale. Point at a bar and that record is named and marked on the graph.
- The Reading is built from the drawing itself. It does not read or store anything else, and it hides on a narrow window so it never sits over the graph there.

- At the smallest window size the explorer no longer opens on top of the graph. It starts closed, opens from its button, and closes again when you open a record from it or press Esc. Your saved layout for wider windows is not changed by this.
- On a phone-sized window, the explorer sheet now opens even if you had collapsed the explorer on a wide window, and searching opens it.

- Workspace history. Agenetic now keeps checkpoints of each workspace: which records it holds, what they are called, and which links join them. One is saved automatically the first time you open a workspace each day, and you can save your own with a name such as "Before the interviews". Open Changes on the graph to compare now with any checkpoint: new, renamed and removed records, and new and removed links. Show on the map rings the new records, outlines the ones that gained links and draws the new links in the accent colour while everything else steps back.
- Checkpoints hold names and links only, never note text or files. They stay on this device and are not included when you share or export a workspace. The last 24 are kept, named ones longest.
- Research has the same header as Files and Graph, so Files, Graph and Research sit in one switch on every screen.

- Switching graph views now moves each record from where it was to where the new view puts it, so you can follow it. Links and shaded areas fade back in once everything lands. Focusing a record and showing everything again move the same way.
- On Map, click an area's name (or press Enter on it) to zoom to just that area. Center glides back instead of jumping.
- Files and Graph cross-fade when you switch between them.
- All of this is off when your system asks for reduced motion.

- Map is the new default graph view. Linked records settle into named areas, records with no links wait on a ground line underneath, and names no longer overlap. Hover a record to light its links. Trace map, Relief map and Clusters now open as Map.
- Pick a view from one switch: Map, Flow, Orbit, 3D or Freeform. In 3D, turn and tilt with small buttons instead of a dropdown.
- Files and Graph share one header, with Files and Graph side by side in the same switch.
- Fixed an error that appeared every time Freeform opened, a duplicate Center button, a full stop that could wrap onto its own line after a link, and boxy row edges in Navigate.

- Projects reopen at their files. Read two sources side by side, save a linked finding, or open Map to inspect connections.

- Signal field groups connected records in the map. Rotate the strands, pull linked records, or open a source directly from the graph.

- Atlas draws a contour map from connected records. Graph and screen changes respect reduced motion.
- Added Video edit, 3D production, and Model evaluation workspaces with linked notes and tasks. Import captions, edit lists, OBJ meshes, glTF manifests, notebooks, and JSONL datasets.
- Added Plotter and Blueprint palettes and a palette editor. Export your colors and display settings from Appearance.

- Browse community channels in the desktop app. Sign in through Groundplanes to publish, report posts, or share packages.

- Removed a missing test script from the standalone workspace page and retired two unused copies of the old model runner.
- Shortened the profile, package-sharing, and licensing screens. The README now links to a screenshot gallery and a guide to running a research project.

## 0.2.17-beta.40

- Added Spatial, a 3D view of the workspace. Atlas and Spatial support full rotation, including tilt and roll.
- Drag a record in either view to pull its neighbors. The links stay attached as the graph moves.

## 0.2.17-beta.39

- Added Clusters and Orbit. Orbit shows link distance from a record you choose.
- Added saved graph investigations. Trace a path, find the claims affected by a source edit, or compare a reviewed quotation with its current source.

## Earlier releases

The 0.2.17 betas introduced signed Windows updates, a research queue that resumes from saved passes, passage selection, and claim review. Version 0.2.16 added the installed version and channel to the update check. Version 0.2.15 added the Releases panel and preserved pending edits when opening Graph search.

[Installers, checksums, and notes for each build](https://github.com/T6ck/AgeneticByGroundplanes/releases)
