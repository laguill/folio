# Tasks

Every task names the command that proves it. Run commands from the repository root.

## 1. Measurement protocol (F1.1)

- [x] 1.1 Write the protocol in `docs/perf.md`: reference conditions, filmed scenario, contact-to-ink frame counting, both budgets, invalidity rules, empty results table.
  - Verify: `grep -q "3840x2160" docs/perf.md && grep -q "XP-Pen" docs/perf.md && grep -q "p95" docs/perf.md`
- [x] 1.2 Record the owner decision in `docs/adr/0003-latency-budgets.md` and amend `docs/constitution.md`: pointer-to-paint means perceived, product budget p95 at or under 40 ms, internal draw budget p95 strictly under 30 ms, both mandatory.
  - Verify: `grep -q "Status: accepted" docs/adr/0003-latency-budgets.md && grep -q "at or under 40 ms" docs/constitution.md && grep -q "strictly under 30 ms" docs/constitution.md`
- [x] 1.3 Make the protocol explicit in the spec delta and `design.md`: perceived is filmed with the tablet, draw is the internal budget read from the page's frame log, no measurement tooling ships before the ink page.
  - Verify: `grep -q "Both budgets are mandatory" openspec/changes/shell-latency-spike/specs/latency-measurement/spec.md && grep -q "filmed" openspec/changes/shell-latency-spike/design.md`
- [x] 1.4 Write `docs/adr/0002-shell-tauri.md`: accepted, Tauri 2, the WebKitGTK 4K risk, the fallback plan and the reopening condition on the F1.2 result.
  - Verify: `grep -q "Status: accepted" docs/adr/0002-shell-tauri.md && grep -q "Reopening condition" docs/adr/0002-shell-tauri.md`
- [x] 1.5 Stop presenting the shell as undecided in `docs/adr/0001-stack.md` and `README.md`.
  - Verify: `grep -q "ADR 0002" docs/adr/0001-stack.md && grep -q "Tauri 2" README.md`

## 2. Tauri 2 spike (F1.2, not implemented in this change)

- [ ] 2.1 Create the Tauri 2 app with a minimal ink page (one canvas page, no document model), built for Linux and Windows.
  - Verify: `cargo build -p folio-app --release` once the app crate exists, then `pnpm build`
- [ ] 2.2 Instrument the ink page to log the frame submission timestamp of each drawn sample, which is what the draw budget measures. Depends on 2.1: no tooling is built before the page exists.
  - Verify: `cargo nextest run --workspace`
- [ ] 2.3 Run the filmed protocol on the reference X1 at 3840x2160 with the XP-Pen, and fill the results table with the conditions, the perceived percentiles and the draw percentiles.
  - Verify: `grep -q "tauri-webkitgtk" docs/perf.md`
- [ ] 2.4 Check the same page on Windows with WebView2 at 3840x2160 and record the second row.
  - Verify: `grep -q "webview2" docs/perf.md`

## 3. Shell decision (F1.3)

- [ ] 3.1 Confirm or reopen the decision once F1.2 has filmed numbers.
  - Verify: `grep -qi "| pass |" docs/perf.md`, or a new ADR

## 4. Gates

- [x] 4.1 Rust gates: `cargo fmt --all --check`, `cargo clippy --workspace --all-targets -- -D warnings`, `cargo nextest run --workspace`, `cargo deny check`.
  - Verify: the four commands above, in that order
- [x] 4.2 Web gates: `pnpm lint`, `pnpm test`, `pnpm build`.
  - Verify: the three commands above
- [ ] 4.3 OpenSpec validation: `openspec validate shell-latency-spike --strict`
  - Verify: `openspec validate shell-latency-spike --strict`
