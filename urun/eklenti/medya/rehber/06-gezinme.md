<!-- SARMAL:ELLE-KORUNAN:BAS -->
# Navigation and impact

Every node has an id. With it you can jump to any definition and see what a change would touch.
<!-- SARMAL:ELLE-KORUNAN:SON -->

<!-- SARMAL:URETILEN:REHBER-GEZINME-EN:BAS -->
<!-- SARMAL:DIATAXIS How-To -->
<!-- SARMAL:GOREV:TAM -->
## Task: go to the definition of an id and see its impact

1. Choose the id you are looking for.
2. Find its definition and its references with `sarmal gezin ID .`.
3. Read what it affects with `sarmal etki ID .`.
4. After a change, run `sarmal denetle .` and see that no reference is broken.

Navigation rests on the graph of resolved ids, not on file names. The backbone of the plan is Phase → Block → Layer → Sublayer → Step; a delivery goes Step → produces → Fruit → file.
<!-- SARMAL:URETILEN:REHBER-GEZINME-EN:SON -->
