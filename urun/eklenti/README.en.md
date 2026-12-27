# Sarmal: Plan & Guardrails for AI Agents

Write your project's plan, structure and rules in `.sar` files. Sarmal checks the plan against the disk on every save and serves the same truth to your AI agents over MCP.

Sarmal is an open-source language for declaring a software project's folder structure, plan and rules. It does not generate code; it keeps the why and the order of the code from getting lost. You declare the architecture and the work. The engine compares the declaration with the disk on every save and shows any drift as a diagnostic that explains the cause and the fix. The plan stops being a slide deck and becomes the one living, checked source of truth for the project, for you and for your AI agents alike.

![A plan in Visual Studio Code: icons and lines show the levels, and both errors are marked in their lines](https://github.com/nexivion-labs/sarmal/raw/HEAD/urun/eklenti/medya/ekran/editor-en.png)

## Getting started

Install the extension from the Marketplace, or run `code --install-extension nexivion-labs.sarmal`. Open a folder that contains a `.sar` file and the panels, diagnostics and coloring start on their own; the extension needs no account, no key and no extra runtime. The built-in walkthrough introduces the language step by step.

To give your AI agents the same plan, connect the MCP server from a clone of the repository. It needs Node.js 23.6 or newer and has no install step:

```sh
git clone https://github.com/nexivion-labs/sarmal.git
claude mcp add sarmal -e SARMAL_DIL=en -- node /absolute/path/to/sarmal/urun/cekirdek/src/mcp.ts
```

Any MCP client can start the same command over stdio. The full setup and a tool-by-tool check are in the [repository README](https://github.com/nexivion-labs/sarmal/blob/main/README.md#mcp-server-setup-and-access).

## What you get in the editor

Syntax highlighting and semantic coloring, an outline, folding, signature help, completion, format on save and clickable reference paths come with the install. Findings appear as underlines in the editor and in the Signals tab of the Sarmal panel; one setting also sends them to the Problems panel. Each of the 198 diagnostics is written in English and in Turkish, and each one explains the fix in full sentences instead of only naming the defect.

The Sarmal panel makes the plan visible. The Rail tab holds the Roadmap, which lists phases, blocks and steps with their status, and the Mini Graph, which draws the dependencies between them. The Train tab shows the AI agents and the steps in progress. The Driver tab collects what waits for you: approvals, reminders and ideas. The Signals tab lists the diagnostics and the observations. The status bar shows the counters, and when a project has no type record of its own it says plainly that the canon built into the extension is in use. No fallback is silent.

## English and Turkish

Sarmal is a language with Turkish roots and two equal spellings. You can write a `.sar` file in English or in Turkish; both build the same tree. The words you see are the real text of the file: nothing is painted over it. The diagnostics and the hover tips quote the names the way your file writes them, so what the message says is what you can search for in the source. The sentences around them, and the panels, follow the display language of VS Code, and one setting fixes them to English or Turkish.

When a project is written in the other language, the extension asks once whether to show its files in yours. If you agree, it rewrites Sarmal's own words in the `.sar` files of your working folder; your sentences, ids and comments stay. Git keeps storing the files in the language they were written in, so your history stays clean and people who use the other language see no change. For this Sarmal adds a small helper to the `.git` folder of your clone: a folder named `sarmal`, an entry in `config` and one in `info/attributes`. No tracked file, hook or remote is touched. In a folder without Git the files themselves change, and Sarmal keeps a copy of the originals for 30 days.

To stop, run **Sarmal: Stop Translating This Project** from the Command Palette. It puts the files back in the language Git stores and removes the helper. Do this before you uninstall the extension, because uninstalling does neither: the files would stay translated and the helper would stay in `.git`.

## Colors, MCP and privacy

The extension forces no color on you. The grammar emits standard scope names, so your own theme colors Sarmal source from the moment you install. If you want Sarmal's own palette, the Sarmal Dark and Sarmal Light themes ship in the package, and so does the North Star product icon theme.

If you work with AI agents, the Sarmal core includes an MCP server with 18 tools. Agents read the plan through them, get the full context of a step from the `sef` tool and change its status only through `durum-guncelle`. Setup is described under Getting started above.

Sarmal is entirely local. The extension has zero runtime dependencies, makes no network calls and sends no data anywhere. The [privacy policy](https://github.com/nexivion-labs/sarmal/blob/main/PRIVACY.md) explains how that claim was measured so you can repeat the measurement yourself.

## Links

Source, documentation and issues: https://github.com/nexivion-labs/sarmal. License: Apache-2.0. Developed by Nexivion Labs.
