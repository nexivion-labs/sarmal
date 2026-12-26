<!-- SARMAL:ELLE-KORUNAN:BAS -->
# The formatter

One command gives every file the same layout, so you never have to align anything by hand.
<!-- SARMAL:ELLE-KORUNAN:SON -->

<!-- SARMAL:URETILEN:REHBER-BICIM-EN:BAS -->
<!-- SARMAL:DIATAXIS How-To -->
<!-- SARMAL:GOREV:TAM -->
## Task: bring a source into the canonical format

1. Save the `.sar` file you want to format.
2. Run “Format Document” in the editor; an agent with tools reaches the same formatter through the MCP tool `bicimle`.
3. Check the syntax of a single file with `sarmal file.sar`.
4. Run `sarmal denetle .` from the root and see that formatting did not change the meaning of the graph.

The formatter decides nothing about content; it only applies the shape defined in DIL-2. Strict plans keep the order Phase → Block → Layer → Sublayer → Step.
<!-- SARMAL:URETILEN:REHBER-BICIM-EN:SON -->
