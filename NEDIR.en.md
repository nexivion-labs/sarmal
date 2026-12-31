<!-- SARMAL:ELLE-KORUNAN:BAS -->
# What is Sarmal?

🇬🇧 English · 🇹🇷 [**Türkçe oku**](NEDIR.md)

This page says which problem Sarmal solves, how it approaches it and where its limits are. For installation and a first project read [README.md](README.md); the index of the concepts is [KAVRAMLAR.en.md](KAVRAMLAR.en.md). The explanation below is generated from the canonical backbone.
<!-- SARMAL:ELLE-KORUNAN:SON -->

<!-- SARMAL:URETILEN:KOK-NEDIR-EN:BAS -->
<!-- SARMAL:DIATAXIS Explanation -->
## The problem

In a project that runs on AI agents, knowledge is scattered across three places: the plan is in the chat history, the decision is in the context of the previous session, and the truth is on the disk. The three move on without knowing of each other. The code runs ahead of the plan, work that is called done carries no evidence, the reason for a decision is forgotten, and the agent starts every session from zero. This flaw has nothing to do with the ability of the agent; the memory of the project is kept in forms that a machine cannot read. Markdown documents do not solve it either, because nothing measures whether a document contradicts reality; a document is right on the day it is written and goes stale in silence.

## The approach

Sarmal puts intent in front of the code, not in its place. Plan, rule, decision and status are written in one source format, in `.sar` files; these files are sentences of a language, not free text. The engine reads the source, builds a graph and compares the graph with reality on every save: does the declared file exist on the disk, does work that looks closed carry evidence, is the id that is referred to defined, is the folder that was created declared, did a step start before the step it depends on was finished. A difference appears as a diagnostic, and the weight of the diagnostic is written in the canon. The editor extension shows these diagnostics in its panel, the command line gives the same verdict, and the MCP server opens the same graph to the agent. All three faces are derived from the same source, so no second truth comes into being.

Sarmal is not a programming language that replaces source code, and it generates no code. It does not compete with version control: Git keeps the history of the line, Sarmal keeps the meaning of the same change at the level of the plan. It does not compete with an issue tracker: it keeps no list of tasks, it measures whether the work agrees with what was declared.

## Four axes

A plan is written on four axes, and the strict production backbone is the chain `Workspace → Project → Phase → Block → Layer → Sublayer → Step → produces → Fruit → file`. A Phase is time and names a season or a ring. A Block is work; a Block carries a single identity and is wrapped in the body of the Phase it lives in, because every Phase lives in its own numbered file in the phase folder. A Layer is technology and is tied to a Team or a Technology; a Sublayer is the subject module inside that technology. A Step is flow and the smallest unit of execution: it declares its task, its acceptance criteria, its boundary, the decision it rests on and the Fruit it produces; its dependency is written only with the `dependsOn` edge and only from Step to Step. A Fruit is a delivery and, for the kinds that require a file, carries a path that resolves on the disk. Everything outside this chain (decisions, rules, contracts, agents, reminders, status records) is a node in the same graph, and Steps are tied to them by edges. The flexible mode is a deliberate exception; its reason is written down.

## The gate

Sarmal's own discipline comes from two separations. The first is that the producer and the auditor are separate: the hand that does a Step cannot accept it, the acceptance criteria are measured independently, and a numerical claim is not accepted before it is measured. The second is the demand for evidence: when a Step closes it needs a run record and a delivery edge; a closing without evidence appears as a diagnostic. The canon has 165 articles and lives only in the eight sections under `yasa/kanon/`; every article has an enforcement paragraph, and that paragraph says which diagnostic makes the machine enforce the article. The diagnostic register carries 50 errors, 27 warnings and 21 infos: an error blocks, a warning passes locally but is red in continuous integration, an info only shows. An article that the canon claims and the engine does not enforce is a debt, and that debt too lives in the plan as a Step.

On the side of the agent the gate is the mechanism called ŞEF, the conductor. It gathers the briefing of a Step, hands it to the agent, holds the returned output against the contract and sets the seal; the agent does not change the plan directly, it only moves the status of the Step forward through the single writing gate. So the work of an agent always stays tied to a Step, that Step to a Block and the Block to a season.

## The limits

With a canon of 165 articles Sarmal is a heavy language and does not hide it; its value is felt in the third week, when you look for the reason of a decision or when drift is caught. Its sweet spot is projects that live long, are run by few people, are dense with decisions and have most of the work done by agents; the monorepos of large teams have mature tools, and there Sarmal would be a second source of truth. The language has two spellings: a `.sar` file can be written in Turkish or in English, both spellings build the same tree, and every file keeps its own language. The language of the canon and of the Sarmal repository itself is Turkish.

Sarmal is open under Apache-2.0. There is a separate closed product that is managed with Sarmal; the documents of the open language do not carry the content of that product. This separation does not keep the open language from covering the ability to write your own agent: Agent, Skill, Trigger and `sef` are the open tool chain.
<!-- SARMAL:URETILEN:KOK-NEDIR-EN:SON -->
