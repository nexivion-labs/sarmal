# Changelog: Sarmal

The notable changes of this extension. The complete history since the first version is kept in Turkish in [CHANGELOG.tr.md](https://github.com/nexivion-labs/sarmal/blob/main/urun/eklenti/CHANGELOG.tr.md).

## 0.9.219 (2027-01-01): done needs proof

- **Closing by hand runs the tests.** When a step is set to done in the panel, with the quick fix in the editor or with the `durum-guncelle` tool, the test files that the plan links to the step in its `produces:` field run on this computer (`node --test`, at most 180 seconds for each file). If all pass, the status and the `lastRun:` record are written together: the exit code, the number of tests that passed and the files. If one fails, nothing is written and the failing test is named.
- **Closing without tests needs a written reason.** A step without tests, or one whose tests are skipped on purpose, closes with a reason only; the panel asks for it in an input box, and the `durum-guncelle` tool takes it in the new `gerekce` parameter. The reason is written into the record, together with the names of the skipped tests. An empty reason is refused.
- **The check shows a closing without proof.** The new finding `closed-without-proof` is a note and never runs a test: it shows a step that was closed with a reason together with that reason, and folds finished steps without any record into one line per file. Steps finished in the past give no error and no warning, and no evidence is written for them afterwards.
- **Only the tests of your own project, inside the folder you opened, are run.** A test that lives in another project, and a file outside the folder that was given to the tool or opened in the editor, are not run; the step then says why and asks for a reason. Sarmal knows the test runner of Node only; in a project with another runner a step is closed with a reason.
- **The old seal of a reopened step is not carried over.** When a step is closed again, the old seal in its record is removed as a field and stays in the text of the record as history; closing by hand writes no new seal.

## 0.9.218 (2027-01-01): a folder shows what it holds

- **A group opens file by file.** On the management floor, a group such as Decisions that is spread over several files now shows one row for each file, with the number of nodes it holds; the decisions stand under their own file. A click on the file row opens the file, and a click on a decision opens its definition. A group that lives in one file, and a group with one node in each file, look as before.
- **The graph knows what a shelf holds.** The nodes written in the files of a shelf or a library belong to that folder in the graph, without any list written by hand. Asking the `graf` tool for a shelf returns its contents file by file, with the id, the type and the name of each node, and the summary lists the folders with the number of their files and nodes. A written `contains:` list is read as well.
- **The management floor carries no plan.** No phase, block or step is drawn on the management floor any more: the Executive heading shows the status records, the cards, the task orders and the templates only, and the root of a building no longer counts steps of a management project. A new company building is born without a plan on its management floor. If a management project still holds a phase, the check warns on the root file of the building and says where the plan lives; move it into the project that does the work, or seal its folder as an archive.
- **A task brings the ruling from another project.** When a step refers to a decision or a contract in another project (`PRJ-X::ID`), the `sef` tool now resolves the reference from the building root and from the project root, and the text of the decision is part of the task. Before, the task said the reference was unresolved.
- **A name written in two languages shows one of them.** When a text starts each language with its flag, the name in the panel is taken from the first language only; before, both languages ran together in one name.

## 0.9.217 (2026-12-31): the store page shows the product

- **New pictures on the store page.** The page now shows the Sarmal panel next to a plan, the Signals tab, a company building in the Roadmap, the complete output of `sarmal check` and the question that offers to show a project in your language. Every picture is a real window with the English interface.
- **The description says what the panel has today.** It names the five tabs of the panel and the building view, and it no longer describes panels that were merged into them.
- **Easier to find.** The short description and the keywords now cover searches for spec-driven development.

## 0.9.216 (2026-12-31): the index stays whole

- **Two refreshes at the same moment no longer lose files from the git index.** When the language of a project changed, the extension refreshed the index in a copy; two refreshes in one window shared that copy, and the index could end up holding only the files of one of them. A commit made at that moment would have recorded the other files as deleted. Refreshes of one index now run one after another, and every refresh has a copy of its own.
- **The repository keeps LF line endings on every operating system.** On Windows, generated files no longer look modified after they are written again.

## 0.9.215 (2026-12-31): the management is on the top floor

- **The top floor is the management floor.** A building now reads like a real one: the highest floor that is declared holds the management, the floors below it hold the offices, and the ground floor is at the bottom. In a building with two floors the management is on floor 2 and the offices are on floor 1.
- **Existing buildings need one change.** In the root file, give the management library the highest floor number and the offices the number below it. A new company building is created this way.

## 0.9.214 (2026-12-31): the floors read like a building

- **The highest floor is on top.** The bands now come in falling order: the offices, then the management floor, then the ground floor; the row outside the building stays last.
- **A new icon for the ground floor.** A library of the shared backbone carries a connection node instead of stacked layers.
- **The root of a building counts the work of its management floor.** It no longer says there is no work while a Step waits on the management floor.

## 0.9.213 (2026-12-31): the ground floor stands at the bottom

- **The ground floor is below the building.** The band "Ground · Shared Backbone" now comes after the management floor and the offices, and before the row outside the building.

## 0.9.212 (2026-12-31): an icon for offices

- **An office looks like an office.** The row of an office in the building tree carries an office building instead of a briefcase.

## 0.9.211 (2026-12-30): ground floor and three powers

- **A building has a ground floor.** A library with `floor: 0` stands in the band "Ground · Shared Backbone", before the management floor. It is the place of what every office stands on, such as a shared account or a shared engine.
- **The management floor shows three powers.** Legislature holds the four law groups as before. Executive shows the plan of the management project, its status records and its cards. Judiciary shows verdicts, security findings and the card of the auditor.
- **Verdicts have a type of their own.** `Verdict` holds the result (`accepted`, `rejected` or `conditional`) and the reason of an independent review. It lives inside a shelf, and it no longer mixes with the decisions of the law.

## 0.9.210 (2026-12-30): the company building

- **An English building looks like a Turkish one.** The workspace's own `core/` library no longer appears in the row "Outside the building", and a library without a name is shown with a short name instead of its whole description.
- **Offices can live in one folder.** A library without a floor may gather the offices: every office inside declares its own floor and stands in its floor band. The wrapping library is not named outside the building when it has nothing else to show there.
- **A folder that holds the clone of another repository checks clean.** Declare it as the `footprint` of a technology. The check then reports neither an undeclared folder when the clone is there nor a missing one when it is not.

## 0.9.209 (2026-12-28): two languages

- **Sarmal speaks English and Turkish as equals.** Every word of the language has two spellings: `Step` and `Adım`, `boundary` and `sınır`. Both build the same tree. Diagnostics, hover tips, completion, panels, commands and the walkthrough come in both languages.
- **The extension follows VS Code.** With VS Code in Turkish it speaks Turkish, otherwise English. The setting `sarmal.language` fixes one of the two.
- **Your files can follow too.** When a project is written in the other language, Sarmal asks once whether to show its `.sar` files in yours. Only Sarmal's own words change; your sentences, ids and comments stay. Git keeps storing the files in the language they were written in. "Sarmal: Stop Translating This Project" puts everything back; run it before you uninstall the extension.
- **The settings have English names.** VS Code builds the title of a setting from its name, so `sarmal.dil` became `sarmal.language`, and so on for every setting. A value in your user settings moves to the new name by itself, and the old names are still read.
- **Plans look right from the first moment.** Colours, icons and lines no longer wait for the check of the whole project, lines go through empty rows and stay in place while you type, and text is readable in every light theme.
- **The changelog is in English.** The Turkish one stays in the repository.

## 0.9.208 (2026-12-26): the panel in an editor tab

- **The panel also opens in an editor tab.** The command "Open Panel in a Tab" opens the whole Sarmal panel (Rail, Mini Graph, Train, Driver, Signals and Settings) in an editor tab. The Agents window of VS Code does not show the side panels of extensions, so this is the way to use the panel there; in that window the Sarmal icon at the right end of the tab bar runs the same command. While the tab is open the command brings it to the front instead of opening another one, and the tab comes back when the window is reloaded.

## 0.9.207 (2026-12-20): easier to read Signals

- **The message at the end of a line stops at sixty characters.** Three dots show that it was cut. The full text appears when you point at the line, and in Signals.
- **Copy all signals with one click.** A copy button in the title of Signals puts every Stop, Caution and Info record on the clipboard: severity, diagnostic, file and line, message, suggestion and the article of the canon. The command palette has the same action.
- **The counter shows the signals.** Point at the Stop and Caution counter in the status bar to read the first ten signals in full, and how many more there are.

## 0.9.206 (2026-12-19): project states, and sections in the bottom panel

- **States at the bottom of the Driver tab.** A fourth group shows the status record of every project in one row: the name of the project, the date of the record and the next job. The newest record comes first, and a click opens it in its file.
- **Signals and Driver open in the bottom panel too.** The view is the same as on the left, but long rows wrap instead of being cut and the row buttons are always visible.

## 0.9.205 (2026-11-05): the floor of laws, folders outside the building, a Mini Graph that stays in view

- **The management floor shows laws, not projects.** The constitution with its rules, the policies, the decisions and the design language stand directly under the title of the first floor. The title counts them, and a click on any row goes to the definition.
- **Folders outside the building.** A library without a project can be opened and tells how many folders it holds; sealed folders are counted separately.
- **The Mini Graph stays at the bottom of a narrow panel.** The roadmap scrolls by itself, so the title of the Mini Graph remains visible however long the tree becomes.

## 0.9.204 (2026-11-04): the top of the building and the customers

- **The company appears once.** One header holds the logo, the name of the workspace, the number of projects and the total of Stop and Caution signals.
- **Customers are listed as person, project, phase.** Every customer has a row, with the projects below it and the phases below each project.

## 0.9.203 (2026-11-04): the tree of the building

- **Floors, offices and projects.** In a workspace that declares floors the roadmap draws a tree of the building: floors under the root, offices on the upper floors and projects under the offices. The names and their order are read from the root files.
- **One icon per kind.** The root shows its logo, laws show scales, offices a briefcase, projects a rocket and customers a person.

## 0.9.202 (2026-11-04): floors and a logo for the workspace

- **The building view.** A library can declare a floor and a workspace can declare a logo. The roadmap then groups the projects by floor, and the company chart in the Train tab is divided the same way. Workspaces without floors look as before.
- **Two new warnings** report a floor number that is not valid and a logo that is missing, is not an SVG, lies outside the root or contains a script.

## 0.9.201 (2026-11-04): package refresh

- **The folder seal reaches the installed extension.** The number 0.9.200 had been installed before with an older build, so the editor did not refresh it.

## 0.9.200 (2026-11-03): the folder seal

- **A seal can also stand in the name of a folder.** The seals for archived, training and later work now cover everything inside the folder, so there is no need to rename file after file.
- **An archived copy does not clash with the live project.** Sarmal does not enter an archived folder; its files stay out of the graph, the report and the list of open work.
- **A seal is never silent.** Every check lists the sealed folders by kind and name, and a name that only looks like a seal gets a warning.

## 0.9.199 (2026-10-28): the company chart, true numbers and a fast panel

- **The Train tab shows the company chart of the agents.** Agents stand in lanes by department, each lane starts with its manager, and a click opens the profile of the agent.
- **The numbers tell the truth.** The approval counter counts only decisions that can be made today, and every number says what it counts.
- **Stop and Caution marks in the Rail tab.** A row with a diagnostic carries a mark; a click shows that diagnostic in Signals.
- **Signals are grouped by type.** Hundreds of records of one type take one row, with their number, meaning and common suggestion.
- **The Problems panel is optional.** Sarmal shows its diagnostics in Signals and in the editor; a setting also sends them to the Problems panel.
- **The panel no longer freezes.** Changing the file no longer starts a full check, and opening a branch does not wait for the extension.

## 0.9.198 (2026-10-28): the Signals tab, tabs you can drag, and a violet tint

- **Signals became the fourth tab.** Diagnostics stand in three bands: Stop for violations that close the gate, Caution for risks to repair before full green, Info for marks that block nothing.
- **Tabs can be dragged.** Move them with the mouse, or with Alt and the arrow keys. The panel opens on the first tab, and a command restores the original order.
- **A violet tint is the default for indentation.** It deepens slightly with every level; the rainbow bands are a setting.

Older versions are described in [CHANGELOG.tr.md](https://github.com/nexivion-labs/sarmal/blob/main/urun/eklenti/CHANGELOG.tr.md), in Turkish.
