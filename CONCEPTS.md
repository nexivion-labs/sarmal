<!-- SARMAL:ELLE-KORUNAN:BAS -->
# Concepts

🇬🇧 English · 🇹🇷 [**Türkçe oku**](KAVRAMLAR.md)

This page says where each kind of knowledge lives in Sarmal: one source for every concept, and the face you read it on. The index below is generated from the live sources.
<!-- SARMAL:ELLE-KORUNAN:SON -->

<!-- SARMAL:URETILEN:KOK-KAVRAMLAR-EN:BAS -->
<!-- SARMAL:DIATAXIS indeks -->
## Source index

| What you look for | Single source | Reading face |
|---|---|---|
| Canonical provision | the eight files in `yasa/kanon/` | `165` articles; the text is not repeated here |
| Type, field, enum and wrapping | `oz/siniflama/kayit.json` | [the full reference table](oz/siniflama/kayit.md), in Turkish |
| Diagnostic id and level | `urun/cekirdek/src/tani-sicili.ts` | 50 errors · 28 warnings · 21 infos |
| Tool text | `urun/cekirdek/src/mcp-metinleri.ts` | 18 MCP tools in two languages |
| Welcome card | `urun/cekirdek/src/ogret.ts` | `sarmal teach` |
| Output language for agents | `urun/cekirdek/src/dil-baglami.ts` | Turkish / English |

## Production backbone

In strict mode the chain is `Workspace → Auth → Project[*] → Phase → Block → Layer → Sublayer → Step → produces → Fruit → file`. A Phase carries time, a Block work, a Layer technology, a Sublayer the department and a Step the flow. The flexible mode is only an exception with a written reason.

## Type families

| Family | What it holds |
|---|---|
| agent | an agent with its identity, abilities, memory and triggers |
| backend | the server side (service · endpoint · table · queue), the counterpart of the interface |
| behavior | the bridge between interface and logic (animation · state), described without a technology |
| foundation | the root and the skeleton of the tree (workspace → project → app) |
| knowledge | knowledge and experience (decision · formula · glossary · idea · experiment) |
| law | the rules, which do not change on the way |
| meta | records about the project itself (taxonomy · status · reminder) |
| orchestration | how the work is run (template · policy · workflow · hook) |
| plan | the backbone of the plan: every level contains the next one |
| process | the trace of the work (task · run · trace · git): records made at run time |
| product | the software that is produced (fruit 🍎 — code and other deliverables, without tests) |
| quality | verification and observation (test · metric · log · security) |
| surface | the tree of the user interface: what the user sees |
| technology | what the work rests on (technology · team · MCP · tool · model · environment) |

The fields are not copied into this index; they are in the reference face generated from `kayit.json`, and the MCP tool `siniflama` explains every type in English.

## Sarmal's own concepts

The concepts below belong to Sarmal's own architecture and can be looked up with the
`kavram` tool. The definition itself does not live here but in the single source of the
dictionary; this section is generated from that source and shows the canonical basis of
every concept.

| Concept | Where it lives | Canonical basis |
|---|---|---|
| meeting point · `kavuşum` | the body of a Block and its Layers | MIM-1.3 in yasa/kanon/mim.sar; the findings `slice-without-meeting-point`, `silo-block`, `parallel-without-meeting-point` and `screen-without-meeting-point` |
| cone · `koni` | the fields of a Step | the finding `step-without-context` and the rules in yasa/kanon/ork.sar; `siniflama` with the type `Step` lists all fields |
<!-- SARMAL:URETILEN:KOK-KAVRAMLAR-EN:SON -->
