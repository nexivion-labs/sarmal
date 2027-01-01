# Sarmal: Plan & Guardrails for AI Agents

Spec-driven planning for AI coding agents. Write your project's plan, structure and rules in .sar files; Sarmal checks them against the disk on every save and serves the same truth to your agents over MCP.

Sarmal is an open-source spec language for software projects. You declare the folder structure, the plan and the rules; the engine compares that declaration with the disk on every save and shows any drift as a diagnostic that explains the cause and the fix. It does not generate code. It keeps the why and the order of the code from getting lost, so the spec stops being a document that ages in a chat and becomes the one living, checked source of truth for you and for your AI agents alike.

![The Sarmal panel next to a plan in Visual Studio Code: the Roadmap and the Mini Graph on the left, the plan on the right with both errors marked in their lines](https://github.com/nexivion-labs/sarmal/raw/HEAD/urun/eklenti/medya/ekran/editor-en.png)

## Why a spec that is checked

When AI agents do most of the work, the plan stays in a chat, a decision stays in yesterday's session, and the code runs ahead of both. Sarmal puts that memory in files a machine can read. Every step of work names its task, its acceptance criteria, its limits, the decision it rests on and the file it delivers. Then the engine checks those statements against reality. Does the file exist? Does a step that is marked as done have evidence? Is the decision written down anywhere? Did somebody create a folder that nobody declared?

In the picture above the first step says it is done, but its file does not exist, and the second step refers to a decision that nobody has written. Both are reported in the line where they happen, before an agent builds on them.

## Getting started

Install the extension from the Marketplace, or run `code --install-extension nexivion-labs.sarmal`. Open a folder that contains a `.sar` file and the panel, the diagnostics and the coloring start on their own; the extension needs no account, no key and no extra runtime. The built-in walkthrough introduces the language step by step.

To give your AI agents the same plan, connect the MCP server from a clone of the repository. It needs Node.js 23.6 or newer and has no install step:

```sh
git clone https://github.com/nexivion-labs/sarmal.git
claude mcp add sarmal -e SARMAL_DIL=en -- node /absolute/path/to/sarmal/urun/cekirdek/src/mcp.ts
```

Any MCP client can start the same command over stdio. The full setup and a tool-by-tool check are in the [repository README](https://github.com/nexivion-labs/sarmal/blob/main/README.md#mcp-server-setup-and-access).

## What you get in the editor

Syntax highlighting and semantic coloring, an outline, folding, signature help, completion, format on save and clickable reference paths come with the install. Icons and guide lines show the levels of the plan, and every finding appears in the line it belongs to. Each of the 199 diagnostics is written in English and in Turkish, and each one explains the fix in full sentences instead of only naming the defect.

The Sarmal panel makes the plan visible. It has five tabs:

- **Rail** holds the Roadmap, which lists phases, blocks and steps with their status, and the Mini Graph, which draws how they depend on each other. A checkbox in the Roadmap closes a step.
- **Train** shows the AI agents of the project and the steps in progress.
- **Driver** collects what waits for you: approvals, reminders and ideas.
- **Signals** lists the diagnostics and the observations in three bands: Stop, Caution and Info.
- **Settings** holds the settings of the panel itself.

Click a signal and the editor opens the line. One setting also sends the diagnostics to the Problems panel of VS Code; it is off by default. The status bar shows the counters, and when a project has no type record of its own it says plainly that the canon built into the extension is in use. No fallback is silent.

![The Signals tab and the Signals view: two errors with their kind, file and line, and the editor on the line of the selected one](https://github.com/nexivion-labs/sarmal/raw/HEAD/urun/eklenti/medya/ekran/signals-en.png)

## A whole company under one roof

Several projects can live in one workspace, and a workspace can be drawn as a building. The top floor is management: the law of the company, its work and its audit. The floors below it hold the offices, and every project lives inside an office with its own root file and its own repository. The ground floor carries what every office stands on. The Roadmap shows the floors in that order and counts the projects and the open work of each office.

![A company building in the Roadmap: the management floor with its three powers on top, two offices with their projects below, and the shared ground floor](https://github.com/nexivion-labs/sarmal/raw/HEAD/urun/eklenti/medya/ekran/building-en.png)

## The same check on the command line

The engine that feeds the editor is also a command. `sarmal check .` compares the whole project with the disk and prints one report: every finding with its file, line and fix, a scorecard, and the steps that are still open. The MCP server and the audit gate that every new project is born with run the same check, so the editor, the terminal and the agent never disagree about the state of the project. The command comes with the clone of the repository; the picture shows the complete run for the example above.

![The complete output of sarmal check in the integrated terminal: two errors, the scorecard and the list of open steps](https://github.com/nexivion-labs/sarmal/raw/HEAD/urun/eklenti/medya/ekran/check-en.png)

## English and Turkish

Sarmal is a language with Turkish roots and two equal spellings. You can write a `.sar` file in English or in Turkish; both build the same tree. The words you see are the real text of the file: nothing is painted over it. The diagnostics and the hover tips quote the names the way your file writes them, so what the message says is what you can search for in the source. The sentences around them, and the panel, follow the display language of VS Code, and one setting fixes them to English or Turkish.

When a project is written in the other language, the extension asks once whether to show its files in yours. If you agree, it rewrites Sarmal's own words in the `.sar` files of your working folder; your sentences, ids and comments stay. Git keeps storing the files in the language they were written in, so your history stays clean and people who use the other language see no change. For this Sarmal adds a small helper to the `.git` folder of your clone: a folder named `sarmal`, an entry in `config` and one in `info/attributes`. No tracked file, hook or remote is touched. In a folder without Git the files themselves change, and Sarmal keeps a copy of the originals for 30 days.

![A project written in Turkish, opened in an English window: Sarmal asks once whether to show its files in English](https://github.com/nexivion-labs/sarmal/raw/HEAD/urun/eklenti/medya/ekran/translate-en.png)

To stop, run **Sarmal: Stop Translating This Project** from the Command Palette. It puts the files back in the language Git stores and removes the helper. Do this before you uninstall the extension, because uninstalling does neither: the files would stay translated and the helper would stay in `.git`.

## Colors, MCP and privacy

The extension forces no color on you. The grammar emits standard scope names, so your own theme colors Sarmal source from the moment you install. If you want Sarmal's own palette, the Sarmal Dark and Sarmal Light themes ship in the package, and so does the North Star product icon theme. The pictures on this page use Sarmal Dark.

If you work with AI agents, the Sarmal core includes an MCP server with 18 tools. Agents read the plan through them, get the full context of a step from the `sef` tool and change its status only through `durum-guncelle`. Setup is described under Getting started above.

Sarmal is entirely local. The extension has zero runtime dependencies, makes no network calls and sends no data anywhere. The [privacy policy](https://github.com/nexivion-labs/sarmal/blob/main/PRIVACY.md) explains how that claim was measured so you can repeat the measurement yourself.

## Links

Source, documentation and issues: https://github.com/nexivion-labs/sarmal. License: Apache-2.0. Developed by Nexivion Labs.
