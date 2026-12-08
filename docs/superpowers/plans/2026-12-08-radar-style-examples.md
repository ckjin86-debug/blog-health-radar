# Radar Style Examples Implementation Plan
> Execute sequentially. Verify locally before changing the live database or publishing the page.
**Goal:** Shared before/after writing examples with critical application comments by the four writers.
**Architecture:** Private Radar tables and membership-checked RPCs; self-contained authenticated meeting panel.
**Tech Stack:** PostgreSQL/Supabase, vanilla JavaScript, node test and PGlite.
**Spec:** docs/superpowers/specs/2026-12-08-radar-style-examples-design.md

- [ ] Add a failing contract test for anonymous/disabled/outsider reads, operator edits, writer role permissions, Gemini mapping, comments, and safe text.
- [ ] Add isolated schema, list, save and reply RPCs. Reply permission is independent of who authored the original.
- [ ] Add a lazy meeting panel, mobile layout, visible permissions and reply status. Verify rendering and escaped stored text.
- [ ] Apply/verify release then validate published page and DB role behavior without creating live dummy examples.
