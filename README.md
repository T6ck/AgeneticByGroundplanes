# Agenetic by Groundplanes

<p>
<a href="https://github.com/T6ck/AgeneticByGroundplanes/releases"><img alt="Latest beta" src="https://img.shields.io/github/v/release/T6ck/AgeneticByGroundplanes?include_prereleases&label=beta&color=4a6fa5"></a>
<a href="https://github.com/T6ck/AgeneticByGroundplanes/releases"><img alt="Downloads" src="https://img.shields.io/github/downloads/T6ck/AgeneticByGroundplanes/total?color=4a6fa5"></a>
<img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-2b2f36?logo=windows&logoColor=white">
<img alt="Runs locally" src="https://img.shields.io/badge/inference-local-2b2f36">
<img alt="Free for personal use" src="https://img.shields.io/badge/personal_use-free-3c7a5a">
<a href="https://github.com/T6ck/AgeneticByGroundplanes/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/T6ck/AgeneticByGroundplanes?style=flat&color=b08d3c"></a>
<a href="https://github.com/T6ck/AgeneticByGroundplanes/commits/main"><img alt="Last commit" src="https://img.shields.io/github/last-commit/T6ck/AgeneticByGroundplanes?color=2b2f36"></a>
<a href="https://groundplanes.com"><img alt="Website" src="https://img.shields.io/badge/groundplanes.com-site-2b2f36"></a>
</p>

Agenetic is a local Windows workspace for connected project files. Trace a research claim to its source, read timed captions beside an edit brief, inspect a scene manifest, or connect a model evaluation to its dataset and run notes. Use **Workspaces → New workspace** to start a network investigation, video edit, 3D production, or model evaluation.

[Download the Windows x64 beta](https://github.com/T6ck/AgeneticByGroundplanes/releases) · [Release notes](CHANGELOG.md) · [Groundplanes](https://groundplanes.com)

![An evening handoff beside interface counters in the source workspace](docs/screenshots/gallery/source-workspace.webp)

## Getting started

1. Download the Windows x64 setup EXE from the release assets and run it.
2. The first workspace is **Fieldwork / Research**, an example vault of notes, sources, passages and claims about how field teams trace a decision to its source. Its contents are illustrative and it runs no model. Open a file or import your own. Choose **Read alongside** to compare two files. **Add linked note** saves a finding with links to both sources. The workspace reopens those files when you return.
3. Open **Models** if you want to run a local model. The installer includes the llama.cpp CPU runner. Choose a GGUF file you already have or download one from Hugging Face.

Open **Navigate → Releases → Check for updates** to see your installed version. Signed betas download updates in the background and apply them when you close Agenetic. If you have an older unsigned preview, install a signed beta once to switch channels.

## Writing notes

**Notes** is a Markdown editor that never needs the graph. Write in one pane and read the result beside it, or switch to Write or Read on their own. Link with `[[Note name]]`, pick from the list that opens as you type, and tag with `#topic`. Properties go between `---` lines at the top of a note, and the panel on the right edits them for you. The same panel shows the note's outline, the notes that link to it, places that mention its title without a link, links to notes that do not exist yet, and saved versions you can compare or restore. Renaming a note updates every link to it.

Search covers note text as well as titles. Use `tag:name`, `"exact words"` and `-word` to narrow it. A note with `template: true` in its properties is a template, and **Today** opens a note for the date.

On the desktop, **Open a folder** reads an Obsidian vault or any folder of Markdown files. The notes stay plain files: saving in Agenetic writes the file, and **Read changes** picks up edits made in another editor. A file changed elsewhere is never overwritten; your text is kept as a separate conflict note. Agenetic only reads and writes inside the folder you picked, and skips hidden folders such as `.obsidian`. **Export Markdown** writes every note in the workspace to a new folder.

![A field note written in Markdown beside its reading view, with properties, links and history](docs/screenshots/gallery/notes.webp)

## Agents, from set-up to work

Research opens on one line of four steps and a Start button.

1. **Agent.** A name, a role, standing instructions and the local model it runs on. The agent can live in a note: give a note `type: agent` in its properties and its text becomes the standing instructions, read fresh before every pass, so you edit the agent in Notes like any other file. **Write one in Notes** opens a ready-made one.
2. **Sources.** One to four notes you choose, or an area that keeps growing. An area is the first tag in each note, or the part of its name before " · ". At each check the agent reads the notes there that are new or changed since the last check, four at a time, newest first.
3. **Question.** What it keeps answering each time new material arrives, and who the result is for.
4. **Rules.** How often it checks, how many runs a day at most, whether exact quotes may be kept as evidence by themselves, and whether follow-up questions run.

With the evidence rule on, a claim whose exact quote appears once in the named source is kept as evidence and labelled as checked automatically. Anything else waits for your review, and Supported is only ever your decision. The agent stops and waits while five drafts are waiting for review. Nothing reaches the web, runs tools or is published without you. A short feed under the line says what the agent did.

## The reading room

Open **Reading room** on a research task to see the run as a desk. The sources the model read lie on the table with the passages each claim quotes marked on the page, and a thread runs from every claim to its passage. The strip along the bottom is the run itself: drag through it to replay which sources each pass read and what it wrote. Context size, characters written and time are measured at the request boundary; nothing is estimated.

The desk is drawn at your screen's own pixel density on every frame it changes, so a passage stays sharp however far you zoom in. Drag the desk, or use the arrow keys, to tilt and turn it; scroll to zoom; select a claim or a card to fly to its page; Escape flies back out. When a quote is no longer in a source, the claim shows how many of its quotes were found and offers three answers: keep only the found quotes, keep the claim for review, or drop it.

**Library** is the same desk before a task runs: your notes in stacks by area (the first tag in each note), and a lamp. The agent reads only what lies under the lamp, up to four notes. Drag a note in or out, or select it, write the question, and the panel shows exactly how many characters Agenetic will send, measured with the same passage selection the task uses. A workspace with no notes opens on an empty desk you can drop files onto.

![Three interview sources on the desk with each claim threaded to its quoted passage](docs/screenshots/gallery/reading-room.webp)

## Reading the graph

Graph has six views, picked from one switch.

- **Map** is the default. Records settle into named areas, coloured by area. An area is the folder or area a record belongs to; when most records have none, areas are the groups of linked records. Scroll to zoom, drag to move, and select a record to read it in the panel at the right with everything it links to.
- **Volume** places the same areas in depth. Drag to turn it, or use **Front**, **Side** and **Top** to set the camera.
- **History** replays the vault. Drag the timeline or press play: each record appears on the day it was first seen, and the panel lists what arrived that week. Dates come from each note's own time or the first daily checkpoint that held it.
- **Flow** lays out sources, agents, models and tasks in columns, so saved links read across the work sequence.
- **Freeform** keeps records where you put them.
- **Matrix** lists every record as a row and a column. A filled cell is a saved link from the row to the column, coloured by its kind. Point at a cell to read it, and select a name to open the record.

Map, Volume and History are drawn with WebGL. **Classic view** switches to the earlier drawing, and Agenetic remembers the choice.

![Records grouped into named areas, with a claim selected and the finding it supports in the record panel](docs/screenshots/gallery/map.webp)

**Changes** compares the workspace with a saved checkpoint: new, renamed and removed records, and new and removed links. Checkpoints hold names and links only, and stay on your device.

[See the graph layouts and the research screens](docs/screenshots/README.md) · [Work through a research project](docs/research-desk.md)

## Community

Browse posts from the Community tab. To publish, sign in with the code sent to your email and return to Agenetic when your browser asks. [Community API](docs/community-api.md).

## Data and licensing

Workspaces and local model runs stay on your device. Updates, model downloads, community posts, team services, and remote tools use the network. Use a vault backup to keep a copy of your files and research history.

Agenetic is free for personal use. Using it at work needs an Agenetic Commercial licence: $24.99 a month for the first user and $11 for each user after that, or $249.90 and $110 a year. [Get a licence](https://groundplanes.com/team) or [email Groundplanes](mailto:hello@groundplanes.com).

[Build and test](CONTRIBUTING.md) · [Report a bug](https://github.com/T6ck/AgeneticByGroundplanes/issues/new/choose) · [Report a security issue privately](SECURITY.md)
