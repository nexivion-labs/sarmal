<!-- SARMAL:ELLE-KORUNAN:BAS -->
# Sarmal

🇬🇧 English · 🇹🇷 [**Türkçe oku**](README.tr.md)

[![checks](https://github.com/nexivion-labs/sarmal/actions/workflows/kapi.yml/badge.svg)](https://github.com/nexivion-labs/sarmal/actions/workflows/kapi.yml)

## THE HUMAN IS THE ENGINEER, AI IS THE HIGH-SPEED TRAIN, SARMAL IS THE RAIL THAT KEEPS IT ON ITS WAY

Sarmal is an open-source spec language that keeps the plan, the rules and the decisions of a software project in `.sar` files. People can read these files and a machine can check them: the engine compares the plan with the disk, the VS Code extension shows the result while you write, and the MCP server gives the same information to AI agents. Sarmal does not generate code. It makes sure that the why and the order of the code are never lost.

You can write `.sar` files in English or in Turkish. Both spellings build the same tree, the engine answers in both languages, and this page uses the English one. The VS Code extension can also show the files of a project in your language while Git keeps them in theirs; it asks first, and [its README](urun/eklenti/README.en.md#english-and-turkish) tells what changes and how to stop.

The extension is on the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=nexivion-labs.sarmal); `code --install-extension nexivion-labs.sarmal` installs it. The command line and the MCP server come with a clone of this repository.

## The problem it solves

When AI agents do most of the work, the plan stays in a chat, a decision stays in the context of yesterday's session, and the code runs ahead of both. Three weeks later nobody can say why something was built. Every session starts from zero, a person explains everything again, and the explanation is a little different each time. The agent is clever enough; what is missing is a memory that a machine can read.

Sarmal puts that memory in one place. Every step of work names its task, its acceptance criteria, its limits, the decision it rests on and the file it produces. Then the engine checks these statements against reality. Does the file exist? Does a step that is marked as done have evidence? Is the decision written down anywhere? Did somebody create a folder that nobody declared?

## Try it

You need Git and Node.js 23.6 or newer. There is nothing else to install.

```sh
git clone https://github.com/nexivion-labs/sarmal.git
cd sarmal/urun/cekirdek
npm link                                      # makes the command `sarmal` available
export SARMAL_KOK="$(cd ../.. && pwd)"        # tells agents and hooks where Sarmal lives

cd ~
sarmal new booking --kind project --lang en   # creates a project in the new folder booking
sarmal check booking                          # compares the plan with the disk: zero errors
```

Put the `export` line with the full path into your shell profile as well. The new project already contains a root file, a first plan, a page for handing over between sessions, instructions for AI agents and the settings for the MCP server. Every file tells you how to fill it in. Its one open step is a conversation: which technologies, which team, which folders.

`sarmal --help --lang en` lists every command. To read all answers in English, whatever the project, set `export SARMAL_DIL=en`.

## A real example

The project from above has decided on its technology and its team. Now it opens its second phase and writes the first real work into `work/plan/phase/2_booking.sar`:

```sar
Phase( id: PHS-BOOKING, name: "Booking" ) {
  -->|
    ## Purpose
    Customers book an appointment without a phone call.
    ## Scope
    Covers the endpoint that creates a booking. Does not cover payment.
    ## Outcome
    A valid request creates a booking, and a test proves it.
  |<--
  Block( id: BLK-BOOKING-API, name: "Booking API", what: "Create a booking" ) {
    Layer( id: LYR-BOOKING-BACKEND, name: "Backend", team: TEAM-BACKEND ) {
      Sublayer( id: SUB-BOOKING-API, name: "Endpoint", department: coding ) {

        Step( id: STP-BOOKING-01, what: "The booking endpoint", status: done,
          task: "Write the endpoint POST /bookings",
          acceptance: [ "a valid request returns 201" ],
          produces: [ Fruit( id: FRT-BOOKING-API, kind: Code, file: "src/bookings.ts" ) ] )

        Step( id: STP-BOOKING-02, what: "The test of the endpoint", status: in-progress,
          dependsOn: [ STP-BOOKING-01 ], references: [ DEC-BOOKING-03 ],
          task: "Write a test that creates a booking",
          acceptance: [ "the test passes" ] )
      }
    }
  }
}
```

The first step says that it is done, but there is no file `src/bookings.ts`. The second step refers to a decision that nobody has written. `sarmal check .` finds both (real output, only the two errors, lines wrapped):

```text
✖ work/plan/phase/2_booking.sar:20:56 [broken-reference] 'references: DEC-BOOKING-03' was not found:
  no .sar file defines this ID.
✖ work/plan/phase/2_booking.sar:17:23 [missing-fruit-file] Fruit "FRT-BOOKING-API" (kind: Code) stands
  for a file, but its file does not exist ("src/bookings.ts").
```

You write the file and you write down the decision. Now the engine notices something else: the folder `src/` is on the disk, but the root file of the project does not know it.

```text
✖ src/ [undeclared-structure] The folder 'src/' exists but is not declared in booking_main.sar.
   ↳ Add `Library( id: LIB-…, path: "src/", what: "…" )` to booking_main.sar, or remove the folder.
```

One line in the root file, and the project has zero errors and zero warnings again. The plan cannot claim what is not there, the disk cannot grow behind the back of the plan, and nobody has to watch for it.

The editor shows the same findings while you write. The Roadmap, the Mini Graph and the Signals tab read the same source.

![The example in Visual Studio Code: the Roadmap and the Mini Graph on the left, the plan on the right with both errors marked in their lines](urun/eklenti/medya/ekran/editor-en.png)

`sarmal check .` in the terminal of the same window. The picture shows the complete run:

![The complete output of sarmal check for the example: two errors, the scorecard and the list of open steps](urun/eklenti/medya/ekran/check-en.png)

## In the editor

The extension draws the plan next to the code. Its panel has five tabs. **Rail** holds the Roadmap, with the phases, blocks and steps and their status, and the Mini Graph, which draws how they depend on each other. **Train** shows the AI agents and the steps in progress. **Driver** collects what waits for you: approvals, reminders and ideas. **Signals** lists the findings in three bands, Stop, Caution and Info, and a click on a finding opens its line. **Settings** holds the settings of the panel. The [README of the extension](urun/eklenti/README.en.md) describes the rest.

![The Signals tab and the Signals view: two errors with their kind, file and line, and the editor on the line of the selected one](urun/eklenti/medya/ekran/signals-en.png)

## A company under one roof

Several projects can live in one workspace, and a workspace can be built as a company:

```sh
sarmal new harbor --kind company --name "Harbor Works" --offices booking,billing --ground platform,shared --office-folder offices --numbered --lang en
```

The command creates a building. The top floor is management: the law of the company, its work and its audit. The floor below holds the offices, and every project lives inside an office, in its own folder and with its own root file. The ground floor carries what every office stands on. The Roadmap shows the floors in that order and counts the projects and the open work of each office.

![A company building in the Roadmap: the management floor with its three powers on top, two offices with their projects below, and the shared ground floor](urun/eklenti/medya/ekran/building-en.png)

## How a plan is built

A plan is a tree. Sarmal uses the picture on purpose: the trunk carries, the branches divide, and the leaves bear fruit.

| Word | What it is |
|---|---|
| `Phase` | A period of time. Every phase has its own numbered file, and the phases run one after another. |
| `Block` | One piece of work from end to end: frontend, backend and security together. It lives in the body of its phase. |
| `Layer` | One technology in that work. It names its `team`, or a single technology with `uses`. |
| `Sublayer` | One kind of work in that layer, its `department`: planning, coding, testing, review or security. You can add your own. |
| `Step` | The smallest piece of work, one session of an agent. |
| `Fruit` | What a step delivers, usually a file on the disk. |
| `Decision` · `Rule` | What was decided and why, and what must always hold. |
| `Library` · `Shelf` | Folders: a library branches, a shelf holds files. |

The fields of a step say what to do (`task`), how to tell that it is finished (`acceptance`), what it must not touch (`boundary`), which steps come first (`dependsOn`), which decisions and contracts it follows (`references`) and what it delivers (`produces`). Its `status` goes from `pending` to `in-progress` to `done`; it can also be `blocked`, or `unverified` when the evidence is missing.

Findings have three levels. An `error` has to be repaired, a `warning` should be, and an `info` only tells you something.

There are three ideas behind this:

1. Structure comes first. Every folder is declared in the root file, and a folder that nobody declared is reported.
2. Every node has one unique id, and nodes are connected only by their fields. A connection is written in one place, so it can be followed in both directions.
3. A project owns its plan. Several projects can live in one workspace, and each keeps its own root file and its own repository.

## What a new project looks like

```
booking/
├── booking_main.sar                the root file: technologies, teams, libraries and shelves
├── work/
│   ├── plan/phase/1_foundation.sar the first phase; every later phase gets its own file here
│   └── status/handover.sar         where we left off, rewritten at the end of every session
├── learning/notes/                 lessons and feedback, the memory of the project
├── core/taxonomy/pointer.json      tells the editor where the types of the language are
├── AGENTS.md · CLAUDE.md           instructions for AI agents, two identical files
├── .mcp.json                       connects agents to the Sarmal MCP server
├── .claude/                        a gate that runs the check after every change to a .sar file
└── .gitignore                      makes sure that .sar files are never ignored
```

`sarmal new` writes all of these files. For several apps under one roof use `--kind workspace`: it creates the workspace and the first project inside it.

## What changes for agents

An agent does not have to search your files. The MCP server gives it eighteen tools that read the plan; three of them can also write. The names of the tools are Turkish and stay the same in both languages; titles, descriptions and answers are English.

- `sef` builds the briefing of a step: task, limits, acceptance criteria, team, and the text of every decision it refers to. On the command line this is `sarmal brief STP-BOOKING-02`.
- `gezin` shows where an id is defined and every place that refers to it (`sarmal find`).
- `etki` shows what a change would affect (`sarmal impact`).
- `denetle-proje` checks the whole project (`sarmal check`).
- `durum-guncelle` writes the status of a step and refuses changes that are not allowed.

The context lives in the files and not in the chat, so it is still there in the next session.

## Is it for you?

**Probably not, if you build something small.** For a few weeks of work with one technology, Sarmal is heavy: it brings more than a hundred and sixty rules, almost two hundred diagnostics and a plan with six levels. A good README and Git are enough there.

**Yes, if your project lives long and agents do much of the work.** Sarmal pays off when several technologies meet in one product, when decisions must still hold in a year, and when you want to know in week three why something was built. It was made so that one person can keep a large project in order.

**Not as a replacement for what you already have.** Git keeps the history of the lines, Sarmal keeps the meaning of the plan. An issue tracker keeps a list of tasks, Sarmal measures whether the work matches the plan. And in a repository with five hundred people, with mature tools of its own, it would only be a second source of truth.

## Finding your way in this repository

Sarmal is managed with Sarmal. Its own plan, rules and folder names are Turkish, and they are published as they are. You need none of it to use the language, but this table helps when you look around:

| Folder | In English | What is in it |
|---|---|---|
| `urun/cekirdek/` | product / core | The engine, the command line and the MCP server |
| `urun/eklenti/` | product / extension | The VS Code extension |
| `yasa/` | law | The canon: the rules of the language |
| `oz/` | core identity | The types, the registers and the dictionary of both languages |
| `ogreti/` | teaching | Templates, examples, skills and the ideas behind them |
| `is/` | work | Sarmal's own plan, status and reminders |
| `kanca/` | hooks | Git hooks that run the same checks as the build server |
| `sinama/` | tests | The tests, inside each package |

`Faz` is Phase, `Blok` is Block, `Katman` is Layer, `AltKatman` is Sublayer, `Adım` is Step and `Meyve` is Fruit. `sarmal translate <folder> --lang en` writes the `.sar` files of any project with the English words; the sentences stay as their author wrote them.

The sections below are generated from the source; the text above is written by hand.
<!-- SARMAL:ELLE-KORUNAN:SON -->

<!-- SARMAL:URETILEN:KOK-README-EN:BAS -->
<!-- SARMAL:DIATAXIS README -->
## Installation

**Command line.** Sarmal runs on Node.js 23.6 or newer. `npm link` in the folder `urun/cekirdek` makes the command `sarmal` available; nothing else is installed.

**VS Code extension.** Install it from the Visual Studio Marketplace, or run `code --install-extension nexivion-labs.sarmal`. To work on the extension itself, build it in `urun/eklenti` with `npm install && npm run build` and press F5 to run it in a development window. It follows the language of VS Code. What it shows is described in [its README](urun/eklenti/README.en.md).

**MCP server.** `claude mcp add sarmal -- node <repo>/urun/cekirdek/src/mcp.ts` connects Claude Code; every other client that starts a local server works as well. The next section shows it step by step.

## MCP server: setup and access

This section lets a reviewer set the server up from nothing and reach every tool. The server runs locally over stdio, asks for no account, key or sign-in, and makes no network calls. The only requirements are Node.js 23.6 or newer and Git: Node runs the server's TypeScript source directly, and because the server imports only Node's built-in modules there is no `npm install` step.

1. Get the code and check the Node version; `node --version` must print v23.6.0 or newer.

```sh
git clone https://github.com/nexivion-labs/sarmal.git
cd sarmal
node --version
```

2. Ask the server for its tools without any client. `SARMAL_DIL=en` sets the language to English. Without it the server follows the language you chose in Sarmal or VS Code, then the language of the project, and otherwise speaks Turkish.

```sh
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' \
  | SARMAL_DIL=en node urun/cekirdek/src/mcp.ts 2>/dev/null \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const t of JSON.parse(s).result.tools)console.log(t.name.padEnd(15),(t.annotations.readOnlyHint?"read-only":"writes").padEnd(10),t.title)})'
```

The expected output has 18 lines, one per tool: 15 tools only read and 3 tools write to disk.

```text
sef             read-only  Build a step briefing
ogret           read-only  Teach Sarmal
kavram          read-only  Look up a concept
karne           read-only  Read the agent scorecard
basla           read-only  Get the project guide and a template
dogus           writes     Create a project or a workspace
graf            read-only  Read the project graph
gezin           read-only  Go to definition and references
denetle         read-only  Check a single .sar source
kurallar        read-only  Read the canon rules
siniflama       read-only  Read the type canon
denetle-proje   read-only  Check the whole project
iskelet         writes     Create the declared structure
etki            read-only  See what a change affects
bul             read-only  Search the text of the nodes
bicimle         read-only  Format the source
prizma          read-only  Show the source in another format
durum-guncelle  writes     Write a step's status
```

3. Connect a client. For Claude Code, run the two commands below in the folder you want to work in, with the absolute path of your clone. The server name must come before `-e`, because `-e` takes every word after it as an environment variable. Nothing needs to be added inside the clone itself, because its `.mcp.json` already registers the server and `claude` asks once for approval on first start.

```sh
claude mcp add sarmal -e SARMAL_DIL=en -- node /absolute/path/to/sarmal/urun/cekirdek/src/mcp.ts
claude mcp list
```

The expected line is `sarmal: node /absolute/path/to/sarmal/urun/cekirdek/src/mcp.ts - ✔ Connected`.

4. Create a sample project and call a tool on it. MCP Inspector calls any tool from the command line; run the two commands below inside the clone. The first creates a project with the tool `dogus` and lists its files; the second checks that project with `denetle-proje` and reports no errors. `lang=en` chooses the language of the answer and, for a new project, of its files.

```sh
npx -y @modelcontextprotocol/inspector --cli node urun/cekirdek/src/mcp.ts --method tools/call --tool-name dogus --tool-arg hedef="$HOME/sarmal-demo" --tool-arg ad=Demo --tool-arg tur=project --tool-arg lang=en
npx -y @modelcontextprotocol/inspector --cli node urun/cekirdek/src/mcp.ts --method tools/call --tool-name denetle-proje --tool-arg dizin="$HOME/sarmal-demo" --tool-arg lang=en
```

## Privacy Policy

Sarmal's local parts collect no data: the engine runs on your machine, your plan never leaves it, the extension connects to no server, and the local MCP server collects no personal information, file contents or usage statistics. The internet-facing, read-only remote MCP server runs on Cloudflare Workers; it creates no accounts and requires no sign-in in its open mode. That server uses your IP address (for IPv6, the address's /64 prefix) only as the key of its rate limit; the counter is kept in the server's memory and in Cloudflare's rate-limiting infrastructure, Sarmal's code neither writes the address to its own files nor sends it anywhere else, and in its default configuration the server calls neither GitHub nor any other outside service while running. As the host, Cloudflare carries every request, and because observability is enabled in the server's configuration it keeps request logs and the server's log output on its side; according to Cloudflare's Workers Logs documentation (read 2026-12-12), these logs hold the request URL, method and headers, may retain the client's IP address in headers such as `cf-connecting-ip`, do not hold the request body and are kept for at most 7 days; this was read from the documentation and not measured on the live server. The full policy, how its claims were measured and the contact address are in [PRIVACY.md](https://github.com/nexivion-labs/sarmal/blob/main/PRIVACY.md).

## Commands you will use most

| Command | What it does |
|---|---|
| `sarmal new <folder> --kind project --lang en` | Creates a project; `--kind workspace` creates a workspace with a first project in it; `--kind company --offices <a,b>` creates a company building with a management floor and offices |
| `sarmal check <folder>` | Checks the whole project and gives advice for every finding |
| `sarmal next <folder>` | Lists the steps that can be done now |
| `sarmal brief <STEP-ID> <folder>` | Prints everything an agent needs for one step |
| `sarmal find <ID> <folder>` | Shows where an id is defined and who refers to it |
| `sarmal impact <ID> <folder>` | Shows what a change would affect |
| `sarmal start step` | Prints a template; `sarmal start` lists all of them |
| `sarmal teach` | Prints the welcome card: the language on one page |

`sarmal --help --lang en` lists the rest. The Turkish names of the commands work as well.

## Learn more

- `sarmal teach` is the shortest way into the language, and every example on it can be run.
- [oz/siniflama/kayit.md](oz/siniflama/kayit.md) is the reference of all types and fields. [yasa/kanon/](yasa/kanon/) holds the canon: 165 articles, 38 decisions and 127 rules. Both are written in Turkish; the MCP tool `siniflama` explains every type in English.
- [What is Sarmal?](NEDIR.en.md) explains the idea, [Concepts](KAVRAMLAR.en.md) is the index of the terms and the [Role map](ROL-HARITASI.en.md) says what is open and what is not. The Turkish pages have the same names without `.en`.
- You can write agents of your own. `Agent` says who works and with which access, `Skill` holds what it knows, `Trigger` says when that knowledge applies, and the tool `sef` brings them together for a step.

## Contributing and license

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to contribute, [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) how we treat each other, and [SECURITY.md](SECURITY.md) how to report a security problem. Sarmal is open source under [Apache-2.0](LICENSE.md); the notices for third parties are in [NOTICE.md](NOTICE.md).

## Two languages, measured

Sarmal has 198 diagnostics and 18 MCP tools, and every one of them speaks English and Turkish. The numbers in the generated sections are counted in the source, not typed by hand.
<!-- SARMAL:URETILEN:KOK-README-EN:SON -->
