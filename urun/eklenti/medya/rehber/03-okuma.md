<!-- SARMAL:ELLE-KORUNAN:BAS -->
# Reading a plan

A plan can be read like a book. This page turns a source file into a page anyone can read.
<!-- SARMAL:ELLE-KORUNAN:SON -->

<!-- SARMAL:URETILEN:REHBER-OKUMA-EN:BAS -->
<!-- SARMAL:DIATAXIS How-To -->
<!-- SARMAL:GOREV:TAM -->
## Task: turn a source file into a page for people

1. Choose a valid `.sar` source file.
2. Run `sarmal document source.sar --write output.md`.
3. Read the output: it carries the nodes and the document blocks of the source.
4. Run the command again without changing the source and see that the output stays the same.

The Markdown page is derived; it never decides anything. The rules of Sarmal itself live only in `yasa/kanon/`, and the generator reads the `.sar` file you choose.
<!-- SARMAL:URETILEN:REHBER-OKUMA-EN:SON -->
