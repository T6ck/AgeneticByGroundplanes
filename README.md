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
2. Open a file in Fieldwork or import your own. Choose **Read alongside** to compare two files. **Add linked note** saves a finding with links to both sources. The workspace reopens those files when you return.
3. Open **Models** if you want to run a local model. The installer includes the llama.cpp CPU runner. Choose a GGUF file you already have or download one from Hugging Face.

Open **Navigate → Releases → Check for updates** to see your installed version. Signed betas download updates in the background and apply them when you close Agenetic. If you have an older unsigned preview, install a signed beta once to switch channels.

## Reading the graph

Graph has four views, picked from one switch.

- **Map** is the default. Linked records settle into named areas, and records with no links wait on a ground line underneath. Hover a record to light its links. Click an area's name to zoom to that area.
- **Matrix** lists every record as a row and a column. A filled cell is a saved link from the row to the column, coloured by its kind. Rows are grouped by type with the most linked first, and the margin counts each record's links out and in. Point at a cell to read it, and select a name to open the record.
- **Flow** lays out sources, agents, models and tasks in columns, so saved links read across the work sequence.
- **Freeform** keeps records where you put them.

**Changes** compares the workspace with a saved checkpoint: new, renamed and removed records, and new and removed links. Checkpoints hold names and links only, and stay on your device.

[See the graph layouts and the research screens](docs/screenshots/README.md) · [Work through a research project](docs/research-desk.md)

## Community

Browse posts from the Community tab. To publish, sign in with the code sent to your email and return to Agenetic when your browser asks. [Community API](docs/community-api.md).

## Data and licensing

Workspaces and local model runs stay on your device. Updates, model downloads, community posts, team services, and remote tools use the network. Use a vault backup to keep a copy of your files and research history.

Agenetic is free for personal use. Using it at work needs an Agenetic Commercial licence: $24.99 a month for the first user and $11 for each user after that, or $249.90 and $110 a year. [Get a licence](https://groundplanes.com/team) or [email Groundplanes](mailto:hello@groundplanes.com).

[Build and test](CONTRIBUTING.md) · [Report a bug](https://github.com/T6ck/AgeneticByGroundplanes/issues/new/choose) · [Report a security issue privately](SECURITY.md)
