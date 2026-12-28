# Changelog

## Unreleased

- Every page now shares one flat header, one set of button shapes and one serif for reading text. The header fits from the smallest window size up, headings in Files read as headings, and Model Lab follows the chosen palette. Graph settings and Export stay in the header in windows under 1000 pixels, where they used to vanish.
- When a local model could not fit all of the chosen source text, the app says how much it read, and Run history keeps that figure. Before, the text was shortened without a word.
- A damaged list of local models or MCP servers is kept beside the original as `.unreadable`. Before, the next save wrote over it.

- Folder vaults behave more like Obsidian. Links to PDFs, text files and images in the vault work instead of reading as broken. New notes, templates and daily notes follow the vault's own Obsidian settings (new note folder, template folder, daily note folder, template and date format). Renaming a note also repairs links written with their folder and Markdown links. A note moved or renamed in another editor keeps its history instead of appearing twice. A save is refused when another editor changed the text, even on drives whose clocks are too coarse to show it.

- Review identical notes without deleting them. Repeated backlinks are grouped and folder refresh checks for intervening edits. Large generated canvases now fit the viewport and zoom into a selected card.

- Returning users can answer the licence question in one compact dialog. Setup now uses readable choice rows, arrow-key selection and a smaller brand panel.

- A workspace that cannot be opened no longer ends at an error. A recovery screen offers the automatic snapshots on this computer, an encrypted backup, or a fresh start that keeps every damaged record aside. A saved profile list that names a profile which is gone opens the next one that is there.
- A full disk is said plainly: the change that did not fit is not saved, and everything saved before it is intact. A snapshot that cannot be finished leaves no partial file behind, and a damaged snapshot is refused with a sentence.
- Large graphs draw faster: membership is checked with a set instead of a list, and above 1,500 records labels are placed once a frame, at most 400 of them, the most important first. Measured in Chromium on a 2-vCPU machine: 10,000 notes from about 28 s to 18–23 s (the rest is the browser’s own drawing, linear in the number of records).
- Model failures are tested: out of memory, an unsupported model, a crash with nothing said and an empty answer each come back as a sentence, and the next run works.
- New releases are copied to groundplanes.com by the release itself, so the website never offers an older version than GitHub.
- Automatic local snapshots. Once a day, and before an update installs, the desktop app keeps a copy of the whole workspace on this computer (the newest three, in the app's own data folder). Backup & restore lists them, and restoring one keeps a snapshot of the workspace it replaces first. Snapshots are written to a temporary file, flushed to disk and renamed, so a power cut leaves the previous one intact. They are as private as the live workspace and are never uploaded.
- Agenetic opens on the graph, and Graph is the first tab.
- One flat header on every page: plain tabs with the current one filled, no capsule inside a capsule.
- The graph's background is the theme's own, so it no longer ends in a darker block under the header.
- New app icon and installer art in the Groundplanes palette: the Agenetic mark in steel on graphite. The window icon, the installer and its side panel now match the app.
- Notes: the title bar has room again. It was being squeezed to a fixed 49 pixels by the app header's own rule, so the title sat against the top edge.
- The Ask field no longer draws a second outline inside the assistant panel.
- Away from the graph, the Ask launcher keeps the bottom right corner of the window instead of sitting beside the back button. The Local models button now says MCP library.
- MCP library. Servers are added in the app (the assistant, Local models and Installed additions all open it) instead of on the companion's command line, which the desktop app never used, so MCP tools were unreachable there. GitHub and Obsidian are preloaded with their endpoints and setup steps, and any Streamable HTTP server can be added. A server's token is kept in the operating system's credential store and sent only to that server; it is never written to a workspace, a backup or an export. Each tool call still waits for review.
- Model providers. With your own Anthropic or OpenAI API key saved in the library, the provider's current models are listed and can be added to a workspace, and agents and research can run on them. The first run on a provider in a session asks before sending, because the task and the selected excerpts leave the device. Run history marks those runs. Local models are unchanged.
- The library includes the steps for giving Claude Desktop access to your vault folder, and says plainly what ChatGPT can and cannot reach.
- The assistant is the same glass Ask control as the website: one launcher, a command field (type to filter actions and notes, Enter runs the first), `/` or Ctrl/Cmd K to open, Esc to close. Follow-ups sit underneath.
- Export: Review full workflow no longer stalls on a large vault. It read the original files one after another; it now reads them together and shows that it is working.
- The two house palettes are the website's: Graphite is obsidian with steel blue, Groundplane is warm off-white with steel blue. The teal is gone. A new profile opens in Graphite; a profile that already chose a palette keeps its choice.
- One graph. The workspace is drawn one way, in depth, in the same renderer and the same silver as the website. Map, History, Flow, Freeform, Matrix and the classic drawing are no longer offered. Area names are small capitals, and "Colour by area" is off until pressed.
- Model downloads from Hugging Face work again on Windows. The companion passed a progress option that the bundled huggingface_hub (1.0.1) does not take, so every download stopped before it began. Progress is now read from the partial file while it downloads, and the test runs against that version's exact arguments.
- Inspecting a repository by name scrolls to its files, the same as choosing View files.
- Local models: a model whose file was moved or deleted is now marked as missing, with the folder it was expected in, instead of being listed as available. Running a task with it names the file and how to choose it again.
- Model downloads that fail now say why (the error type and message), and the companion keeps a short log in `logs/companion.log` beside the model folder. The Windows build now bundles Hugging Face's transfer module and package metadata.
- Opening a repository's files scrolls to them.
- History places a record on the earliest day it is known to have existed: its creation time, its first saved version, its vault file's date or the first daily checkpoint. Records created from this version on carry their creation time.
- Map opens framed on the records rather than the whole layout, so small vaults fill the view.
- The update notice names the version that will install, and the version label no longer repeats the channel.
- The local companion checks the installed `mcp` package before an MCP call. With mcp 2.x, which renamed the client API, it says to install the tested version (`mcp==1.29.0`) instead of failing partway through. The Windows installer already bundles 1.29.0.
- Map and Volume centre the drawing in the space the Areas panel leaves free, and labels no longer sit underneath a panel.

- Graph is drawn again in WebGL. **Map** groups records into named areas, coloured by area. **Volume** places them in depth with Front, Side and Top cameras. **History** replays the vault day by day and lists what was first seen each week. Selecting a record opens it in the record panel. **Classic view** switches back to the earlier drawing and is remembered. 3D is now Volume.
- A new example workspace, **Research vault**: 835 notes, sources, passages and claims in nine areas, with five agents and eight tasks. It opens first in a new profile and replaces the network investigation example; the demo's own Fieldwork / Research workspace is unchanged. Its records stay out of the agent feed in your own workspace, and no model runs in it.
- Evidence links run from the passage or note to the claim they support, and claims, sources and passages are named as such in the record panel.

- Reading room: highlighted passages no longer run into the words around them when the room opens before its fonts have finished loading. Text measured with the stand-in font is measured again with the real one.
- One line on Research takes an agent from set-up to work: 1 Agent (name, role, standing instructions, local model), 2 Sources (notes you choose, or an area that keeps growing), 3 Question, 4 Rules, then Start. A short feed underneath says what the agent did.
- Agent files. An agent can live in a note with `type: agent` in its properties: its text is the agent's standing instructions, read fresh before every pass, and its role and model fill the agent. Write one in Notes opens a ready-made one.
- A constant feed: an agent set to watch an area reads the notes there that are new or changed since the last check, four at a time, newest first, at the interval you set and within the daily limit. It stops and waits while five drafts are waiting for review.
- Review where it matters: with the rule on, a claim the model writes with an exact quote that appears once in the named source is kept as evidence by itself, labelled as checked automatically. Everything else waits for you, and Supported is only ever your decision. Follow-up questions a memo ends with run only when you turn that rule on.
- The reading room follows the app's palette: a day desk with white paper in the light palettes, the night desk in the dark ones.
- The reading room is drawn again, on a canvas at your screen's own pixel density, redrawn on every frame it changes: text and edges stay sharp at any zoom, threads draw themselves in, cards settle onto the desk, and the camera eases when you fly to a page. Scroll to zoom, select a claim or a card to read it up close.
- Quote check in the reading room: a claim with a missing quote shows how many were found and where, and offers Keep the found quotes, Keep for review or Drop claim. The instruments count quotes found once, in several places and not at all.
- Library in the reading room: notes in stacks by area under a lamp; up to four notes under the lamp are what the agent reads. The characters that would be sent are measured with the task's own passage selection. An empty workspace opens on an empty desk that takes dropped files.
- The look is back: frosted glass, pill buttons and capsule view switches, the warm mineral and signal teal palette with its graphite night, Instrument Sans, and Playfair Display for titles, the same heading face as the site.
- Every workspace page shows the same five tabs in one order (Notes, Files, Graph, Canvas, Research), the workspace you are in, and Navigate, Appearance, Profiles and your profile at the right. On a narrow window the tools fold to icons.
- The record panel on Graph and Canvas is a column at the right edge. Opening it makes the drawing narrower instead of covering it.
- Notes opened in Files or the graph have an Open in Notes button, and Write a note opens a new note in Notes.
- With a long file list, Write a note at the bottom of Files could sit below the window. The list now scrolls inside its column.
- Notes. A Markdown editor of its own, separate from the graph: write and read side by side, or one at a time. Wiki links with a picker as you type, tags, tasks you can tick in the reading view, tables, code, callouts and math. Properties between `---` lines are read and edited without rewriting the rest of the note. The side panel shows the outline, properties, notes that link here, plain mentions you can turn into links with one click, links to notes that do not exist yet, and saved versions you can compare or restore. Renaming a note updates every link to it.
- Search reads note text. The search in Notes ranks titles first and understands `tag:`, quoted phrases and `-word`. The quick search now matches note text as well as names.
- Folder vaults on the desktop. Open an Obsidian vault or any folder of Markdown files and the notes stay plain files: saving writes the file, Read changes picks up edits made elsewhere, and a file changed in another editor is never overwritten. Agenetic reads and writes only inside the folder chosen in the system dialog, writes through a temporary file, refuses paths outside the folder and skips hidden folders. Export Markdown writes every note to a new folder and never replaces a file that is already there.
- The reading room. Open a research task as a desk: the sources lie on the table with each claim's quoted passage marked, threads run from claims to their passages, and the run along the bottom can be dragged to replay what each pass read and wrote. Every figure in it is measured; nothing is estimated.
- Templates and daily notes. A note with `template: true` is a template; `{{title}}`, `{{date}}` and `{{time}}` are filled in when you use it. Today opens a note for the date.
- Links to a name that two notes share were silently dropped from the graph. Notes now lists them with the other link problems.
- Downloading a note no longer adds a second extension, so Brief.md stays Brief.md.
- The app page in the source folder now matches the one the desktop app loads, and a test keeps them the same.

- New graph view: Matrix. Every record is a row and a column, and each filled cell is one saved link from the row to the column, coloured by its kind: saved link, wiki link, context, model or assignment. Rows are grouped by record type with the most linked first. The margin counts each record's links out and in, and the line above gives the total, the density and how many records have no links. Point at a cell and the line below names both records and the kind of link, and says when the link also runs the other way. Select a name to open the record. An open investigation outlines the links on its route. On a phone the names give way to row numbers so the grid still fits.
- Orbit is retired. A workspace saved in Orbit opens in Map, and its saved settings are left in place, unused. 3D stays.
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
