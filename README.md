<!-- SARMAL:ELLE-KORUNAN:BAS -->
# Sarmal

🇬🇧 English · 🇹🇷 [**Türkçe oku**](README.tr.md)

[![kapı](https://github.com/nexivion-labs/sarmal/actions/workflows/kapi.yml/badge.svg)](https://github.com/nexivion-labs/sarmal/actions/workflows/kapi.yml)

## THE HUMAN IS THE ENGINEER, AI IS THE HIGH-SPEED TRAIN, SARMAL IS THE RAIL THAT CARRIES IT TO THE TARGET WITHOUT DRIFTING

Sarmal is an open-source language that keeps a software project's plan, rules and decisions in `.sar` files. Those files are readable by people and checkable by machines: the engine compares the plan with the disk on every save, the VS Code extension shows the result in panels, and the MCP server hands the same information to AI agents. Sarmal does not generate code; it makes the why and the order of the code impossible to lose.

## Why Sarmal

Every programming language is born from a handful of decisions and rules, that is, from a specification. Flutter is the most striking example: Google's engineers had to do the same work for many platforms at once, so they bound the dependencies between platforms to rules, automated those rules, and a specification emerged that writes to many platforms from a single codebase. Sarmal came the same way, but for one person: not for hundreds of engineers in an organization, but so that a single developer can organize their own decisions and rules in their own language.

Every plan of work has a tree. The seed is intent; it takes root, the trunk grows, branches open, leaves appear and the work bears fruit. In Sarmal, Blocks are the trunk, Layers the branches, Sublayers the twigs, Steps the leaves, and Fruits are the products that emerge at the end of the work. Just as Flutter put the interface in order with its widget tree, Sarmal puts the tree of work in order: what Flutter does for the interface, Sarmal does for the project itself.

For a long time we wrote rules in plain Markdown files and saw that AI agents did not follow them, because nobody checked the rules. The machine is the best at that check: it is deterministic, it gives the same answer to the same question every time, and it never tires, forgets or looks away.

The sentence that describes Sarmal best is this: AI is the high-speed train, the human is the engineer, Sarmal is the rail. However fast the train goes, it must not leave the rail; the engineer sets the direction, and the rail keeps the train and the people inside it safe. When the rail meets Git, every decision and every step leaves a trace.

## The problem it solves

In a project driven by AI agents the plan stays in the chat, the decision stays in the previous session's context, the code runs ahead of the plan, and three weeks later nobody can say which task was done for what reason. Every session starts from zero, the human re-explains the context, and the explanation drifts a little each time. The agent's intelligence is not the problem; the problem is that the project's memory lives where no machine can read it.

Sarmal pulls that memory into a single source. A plan is written on four axes: time (Faz), work (Blok), technology (Katman) and flow (Adım). Every Adım declares its task, its acceptance criteria, its boundary, the decision it rests on and the file it produces. Decisions are recorded with their rationale, rules live in one canon, and the engine checks all of these declarations against reality: does the declared file exist, does a task marked done carry evidence, is the referenced decision actually defined, is a newly created folder declared.

## How it works: a real example

Suppose a small project born from the starter kit has opened its second Faz in a file of its own and written the work's Blok inside that Faz's body (`is/plan/faz/2_randevu.sar`):

```sar
Faz( kod: FAZ-RANDEVU-UC, ad: "Randevu Ucu Mevsimi" ) {
  Blok( kod: BLK-RANDEVU-API, ad: "Randevu Ucu",
    ne: "Randevu oluşturma ucunun yazımı" ) {
    Katman( kod: KAT-RANDEVU-ARKAYUZ, ad: "Arka Yüz", takım: TAKIM-ARKAYUZ ) {
      AltKatman( kod: ALT-RANDEVU-UC, ad: "Uç", departman: kodlama ) {
        Adım( kod: ADM-RANDEVU-01, ad: "Randevu ucu", durum: tamamlandı,
          görev: "POST /randevu ucunu yaz",
          kabul: [ "uç 201 döner" ],
          üretir: [ Meyve( kod: MYV-RANDEVU-UC, tür: Kod, dosya: "src/randevu.ts" ) ] )
        Adım( kod: ADM-RANDEVU-02, ad: "Randevu sınaması", durum: geliştirmede,
          bağımlı: [ ADM-RANDEVU-01 ], referans: [ KRR-RANDEVU-03 ],
          görev: "Ucun sınamasını yaz",
          kabul: [ "sınama yeşil" ] )
      }
    }
  }
}
```

The first Adım claims to be done, but `src/randevu.ts` does not exist on disk; the second Adım references a decision nobody wrote. `sarmal denetle .` reports it like this (real output, lines wrapped; messages are in Turkish today):

```
✖ is/plan/faz/2_randevu.sar:11:52 [kırık-referans] 'referans: KRR-RANDEVU-03' hedefi çözülmüyor —
  bu KOD hiçbir .sar'da tanımlı değil.
✖ is/plan/faz/2_randevu.sar:9:21 [meyve-dosyası-eksik] Meyve "MYV-RANDEVU-UC" (tür: Kod) dosya-zorunlu
  bir teslim ama beyan edilen yol diskte çözülmüyor ("src/randevu.ts").
```

The block above shows only the two errors; the full run carries the warning and info lines too.

Once the file is written and the reference fixed, the engine notices something else: the `src/` folder exists on disk but was never declared in the project's entry file.

```
✖ [beyansız-yapı] 'src/' diskte var ama randevu_anadizin.sar'da ilan edilmemiş — açılan her
  klasör giriş dosyasında bildirilmelidir; ilansız yapı zamanla plandan kopar.
   ↳ randevu_anadizin.sar'a ekle: Kitaplık( kod: KTP-…, yol: "src/", ne: "…" ) — ya da klasörü kaldır.
```

Declare the folder and the scorecard is clean: twenty-one nodes, three Adım, zero errors. The plan cannot lie and neither can the disk; when they diverge, no human has to notice.

The same plan also lives in the editor: the Roadmap tree, the Mini Graph and the Problems panel read the same source, and a diagnostic lands the moment the file is saved.

![Sarmal inside Visual Studio Code: the Roadmap and Mini Graph on the left, the highlighted plan file in the middle, the Problems panel at the bottom](urun/eklenti/medya/ekran/editor.png)

## The working tree

Everything in Sarmal is a tree and its root is the project's entry file. A project born from the starter kit looks like this on disk:

```
randevu/
├── randevu_anadizin.sar        entry: Proje → Kitaplık → Raf, plus Technology and Team
├── is/                         the library of work
│   ├── plan/faz/               every Faz in its own prefix-numbered file: Faz → Blok → Katman → AltKatman → Adım
│   │   ├── 1_dogus.sar
│   │   └── 2_randevu.sar
│   └── durum/durum_devir.sar   where we left off: the end-of-session handover record
├── ogreti/ogrenme/             lessons and feedback; memory graduates into skills here
├── oz/siniflama/isaretci.json  type-canon pointer; the extension resolves its canon from this shelf
├── CLAUDE.md · AGENTS.md       agent instructions (the two are byte-identical twins)
├── .mcp.json                   registration of the Sarmal MCP server; agents bind to the tools here
├── .claude/                    settings.json and kanca/: the audit gate and the birth lock
├── .gitignore                  a "!*.sar" exception; a global ignore cannot swallow the plan's memory
└── src/                        code; every folder opened on disk must be declared in the entry file
```

In the drawing `2_randevu.sar` and `src/` belong to the work itself; the remaining thirteen files
are all written by the `dogus` tool and none of them is created by hand. Choose the
workspace kind and the same kit is born twice: once for the roof, once for the first project under it.

The logic is four sentences. First, structure is declared before it exists: the entry file declares every branching folder as a Kitaplık and every leaf folder inside it as a Raf, and an undeclared folder is drift to the engine. The Kitaplık level cannot be skipped; bare shelves under the root turn the entry file into an unreadable list as the tree grows. Second, the plan descends from time to work, from work to technology, from technology to flow: a Faz is a season, a Blok is a body of work with a single identity wrapped in the body of the Faz it lives in, a Katman binds to a Team or Technology, an AltKatman is a topic inside it, an Adım is the smallest unit of execution and the Meyve it produces resolves to a file on disk. Third, every node has a unique code and nodes connect only through edges: `bağımlı` carries order, `üretir` delivery, `referans` rationale, `uygular` rules; a bond is written in exactly one place. Fourth, a workspace may contain several projects and each derives its identity from its own root; this repository lives exactly that way: the plan under `is/` is Sarmal's own tree.

## What changes for agents

The MCP server exposes the same files to an agent through eighteen tools. `sef` assembles an Adım's cone, that is its task, acceptance criteria, boundary, rationale and last run summary, into a single prompt; `gezin` returns a code's definition and every reference to it; `etki` tells which Adım are affected when a node is touched; `denetle-proje` returns the verdict for the whole project. The agent queries the graph instead of scanning files, and context survives a new session because it lives in the source, not in the chat. Producer and reviewer are separate roles; closing an Adım requires evidence, and the engine surfaces closings that have none.

## IF YOU ARE BUILDING A SMALL PROJECT WITH ONE TECHNOLOGY AND ONE AGENT, SARMAL IS NOT RECOMMENDED FOR YOU

Let us be honest: for a single-language, single-technology job of a few weeks, Sarmal is heavy. A canon of one hundred nineteen articles, one hundred seventy-five diagnostics and a six-level plan tree is a ceremony a three-screen app cannot carry; a good README and Git are enough there. Sarmal's value shows in the third week, when you look for the rationale of a decision or when the code drifts from the plan; before that you only pay its price.

## IF YOU ARE BRINGING ABOUT TEN TECHNOLOGIES TOGETHER WITH SEVERAL AI AGENTS, OR BUILDING A SECTORAL OR PERSONAL OPERATING SYSTEM, SARMAL WAS MADE FOR THIS

Where several agents work on the same plan, where about ten technologies from backend to mobile, from database to infrastructure meet in one product, where decisions must stay valid for months and agents do most of the work, Sarmal is exactly in place. Agents query the same graph instead of scanning files, each technology binds to its own team in its own Katman, decisions keep their rationale, and when the plan and the disk diverge the engine carries it to a human. For anyone building an operating system that runs a company's or a person's whole work with a staff of agents, Sarmal is that staff's shared language and auditor; this repository itself is the first instance of that arrangement.

It is still not for a five-hundred-person monorepo; mature tools exist there and Sarmal would become a second source of truth. It does not compete with Git: Git keeps the history of lines, Sarmal keeps the plan-level meaning of the same change. It does not compete with an issue tracker either: it keeps no task list, it measures whether the work matches reality.

## Reading Sarmal's Turkish names

The language surface is Turkish by design: keywords, diagnostics, the canon, folder names and most code identifiers are written in Turkish, while the extension, the MCP tool texts and the main documents are bilingual. English aliases for keywords are a planned second-version decision. Until then, the two tables below are enough to read a `.sar` file and to find your way around the repository; the Turkish introduction carries the same tables.

| Turkish | English | Meaning |
|---|---|---|
| `Faz` | Phase | Time axis: a growth season; sibling phases run in order |
| `Blok` | Block | Work axis: one vertical slice of work that keeps its identity across phases |
| `Katman` | Layer | Technology axis: binds to a team or a technology |
| `AltKatman` | Sublayer | Discipline axis: planning, coding, testing, review or security |
| `Adım` | Step | Flow: the smallest unit of work, one agent session |
| `Meyve` | Fruit | The deliverable a Step produces, resolved to a file on disk |
| `Kitaplık` · `Raf` | Library · Shelf | A branching folder and a leaf folder, declared before they exist |
| `Karar` · `Kural` · `Kapı` | Decision · Rule · Gate | A recorded decision, a rule node and an acceptance gate |
| `Etmen` · `Beceri` · `Tetikleyici` | Agent · Skill · Trigger | Who works, what it knows and when that knowledge applies |
| `görev` · `kabul` · `sınır` | task · acceptance · boundary | What to do, how it is checked and what stays out of scope |
| `bağımlı` · `referans` · `üretir` | depends on · reference · produces | The edges that carry order, rationale and delivery |
| `durum` | status | `beklemede` waiting → `geliştirmede` in progress → `tamamlandı` done; also `bloklu` blocked |
| `hata` · `uyarı` · `bilgi` | error · warning · info | The three levels of a diagnostic |

| Folder | English | What lives there |
|---|---|---|
| `yasa/` | law | The canon and the governance rules |
| `oz/` | core identity | The type system, registers and translations |
| `ogreti/` | teaching | Templates, examples, skills and philosophy |
| `is/` | work | Sarmal's own plan, status record and reminders |
| `urun/cekirdek/` | product / core | The engine, the CLI and the MCP server |
| `urun/eklenti/` | product / extension | The VS Code extension |
| `kanca/` | hooks | The local Git hooks that run the same checks as CI |
| `sinama/` | tests | Test suites inside each package |

This repository is managed with Sarmal itself: the plan, status record and reminders under `is/` are the proof that the language runs on its own work, and they are published as they are.

The sections below are generated from canonical sources; only this introduction is written by hand.
<!-- SARMAL:ELLE-KORUNAN:SON -->

<!-- SARMAL:URETILEN:KOK-README-EN:BAS -->
<!-- SARMAL:DIATAXIS README -->
## Installation

The core requires Node 23.6 or newer: `cd urun/cekirdek && npm link` binds the `sarmal` command to your shell; the version requirement lives in `urun/cekirdek/package.json`. The extension installs from the marketplace once published; until then it is built inside `urun/eklenti` with `npm install && npm run build` and run with F5 in a development window ([urun/eklenti/README.md](urun/eklenti/README.md)). The MCP server starts over stdio with `node urun/cekirdek/src/mcp.ts`; for Claude Code, `claude mcp add sarmal -- node <repo>/urun/cekirdek/src/mcp.ts` is enough.

## MCP server: setup and access

This section lets a reviewer set the server up from nothing and reach every tool. The server runs locally over stdio, asks for no account, key or sign-in, and makes no network calls. The only requirements are Node.js 23.6 or newer and Git: Node runs the server's TypeScript source directly, and because the server imports only Node's built-in modules there is no `npm install` step.

1. Get the code and check the Node version; `node --version` must print v23.6.0 or newer.

```sh
git clone https://github.com/nexivion-labs/sarmal.git
cd sarmal
node --version
```

2. Ask the server for its tools without any client. `SARMAL_DIL=en` switches tool titles and descriptions to English; without it they are Turkish.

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
karne           read-only  Read the agent report card
basla           read-only  Request the birth guide and a template
dogus           writes     Write the birth package to disk
graf            read-only  Read the project graph
gezin           read-only  Go to definition and references
denetle         read-only  Check a single .sar source
kurallar        read-only  Read the canon rules
siniflama       read-only  Read the type canon
denetle-proje   read-only  Check the whole project
iskelet         writes     Generate the declared skeleton
etki            read-only  Read the impact analysis
bul             read-only  Search node text
bicimle         read-only  Format the source
prizma          read-only  Project the source to another surface
durum-guncelle  writes     Write a step's status
```

3. Connect a client. For Claude Code, run the two commands below in the folder you want to work in, with the absolute path of your clone. The server name must come before `-e`, because `-e` takes every word after it as an environment variable. Nothing needs to be added inside the clone itself, because its `.mcp.json` already registers the server with Turkish texts and `claude` asks once for approval on first start.

```sh
claude mcp add sarmal -e SARMAL_DIL=en -- node /absolute/path/to/sarmal/urun/cekirdek/src/mcp.ts
claude mcp list
```

The expected line is `sarmal: node /absolute/path/to/sarmal/urun/cekirdek/src/mcp.ts - ✔ Connected`.

4. Create a sample project and call a tool on it. MCP Inspector calls any tool from the command line; run the two commands below inside the clone. The first writes a project with the `dogus` tool and lists the files it created; the second checks that project with `denetle-proje`, and its summary line reports zero errors as `0 hata`. The text that the tools return is Turkish.

```sh
npx -y @modelcontextprotocol/inspector --cli node urun/cekirdek/src/mcp.ts --method tools/call --tool-name dogus --tool-arg hedef="$HOME/sarmal-demo" --tool-arg ad=Demo --tool-arg tur=proje
npx -y @modelcontextprotocol/inspector --cli node urun/cekirdek/src/mcp.ts --method tools/call --tool-name denetle-proje --tool-arg dizin="$HOME/sarmal-demo"
```

## Privacy Policy

Sarmal's local parts collect no data: the engine runs on your machine, your plan never leaves it, the extension connects to no server, and the local MCP server collects no personal information, file contents or usage statistics. The internet-facing, read-only remote MCP server runs on Cloudflare Workers; it creates no accounts and requires no sign-in in its open mode. That server uses your IP address (for IPv6, the address's /64 prefix) only as the key of its rate limit; the counter is kept in the server's memory and in Cloudflare's rate-limiting infrastructure, Sarmal's code neither writes the address to its own files nor sends it anywhere else, and in its default configuration the server calls neither GitHub nor any other outside service while running. As the host, Cloudflare carries every request, and because observability is enabled in the server's configuration it keeps request logs and the server's log output on its side; according to Cloudflare's Workers Logs documentation (read 2026-12-12), these logs hold the request URL, method and headers, may retain the client's IP address in headers such as `cf-connecting-ip`, do not hold the request body and are kept for at most 7 days; this was read from the documentation and not measured on the live server. The full policy, how its claims were measured and the contact address are in [PRIVACY.md](https://github.com/nexivion-labs/sarmal/blob/main/PRIVACY.md).

## First five minutes

1. `sarmal doğuş <folder> --tur proje --ad <Name>` creates the entry file, the first plan, the status record and the agent instructions in an empty folder.
2. `sarmal denetle <folder>` gives the first verdict; a newborn project starts with zero errors and its only open Adım is the founding dialogue.
3. The founding Adım writes no code: it declares the technology and the team in the entry file and replaces the starter kit's instruction texts with your own sentences.
4. `sarmal sef <ADIM-CODE> <folder>` prints an Adım's cone as the prompt to hand to an agent; `sarmal sonraki <folder>` lists the Adım that can run now.
5. `sarmal ogret` shows the welcome card, `sarmal başla` the template library, and `sarmal gezin <CODE> <folder>` a code's definition with every reference to it.

## Shelf map

[`yasa/kanon/`](yasa/kanon/) is the only address of the canon: eight section files hold 163 unique articles, 38 Decisions and 125 Rules. [`oz/siniflama/`](oz/siniflama/) is the type system; [`ogreti/`](ogreti/) carries templates, examples and teaching surfaces; [`is/`](is/) is Sarmal's own plan, status record and reminders; [`urun/cekirdek/`](urun/cekirdek/) is the engine, CLI and MCP server, [`urun/eklenti/`](urun/eklenti/) the VS Code extension. Documents are derived reading surfaces, not a second canon.

## Learn

[NEDIR.md](NEDIR.md) is the conceptual explanation (Turkish), [KAVRAMLAR.md](KAVRAMLAR.md) the reference index, [ROL-HARITASI.md](ROL-HARITASI.md) the open/closed role boundary, [urun/eklenti/README.md](urun/eklenti/README.md) the how-to for the extension and [oz/siniflama/kayit.md](oz/siniflama/kayit.md) the full type and field reference. Writing your own agent is part of the open capability: **Etmen · Beceri · Tetikleyici + sef**. `Etmen` declares identity and authority, `Beceri` holds applicable knowledge, `Tetikleyici` states when it applies, and `sef` assembles that context around an Adım.

## Contributing and license

Contribution flow is in [CONTRIBUTING.md](CONTRIBUTING.md), conduct in [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), security reporting in [SECURITY.md](SECURITY.md). Sarmal is open under [Apache-2.0](LICENSE.md); third-party attributions live in [NOTICE.md](NOTICE.md). A separate closed product is managed with Sarmal; this document does not describe its contents.

## Measured surfaces

The new diagnostic set contains 50 errors, 27 warnings, and 21 informational diagnostics. The fixed registry routing matrix sends 158 items to Problems, 3 to Reminders, and 38 to Notifications (Observations). 198 diagnostic messages, the descriptions of 18 MCP tools, the manifest, the welcome card and these document surfaces are bilingual; the numbers are measured from source, never typed by hand.
<!-- SARMAL:URETILEN:KOK-README-EN:SON -->
