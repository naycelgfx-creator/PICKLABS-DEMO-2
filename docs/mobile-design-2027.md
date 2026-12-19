# PickLabs Mobile 2027

User-approved Outlier-inspired mobile reference direction, with original PickLabs branding. Preserve existing features and routes; consolidate actual duplicates only after inventory. Desktop design remains separate.

## Visual system
- Graphite background, layered dark cards, restrained lime accent, subtle team-color header gradients, consistent 12–16px radii, 8px spacing grid, tabular numbers.
- Mobile-first layout, safe-area insets, minimum 44px touch targets, no horizontal page overflow, accessible contrast, reduced-motion support.
- Compact persistent bottom navigation: Trends, Games, Research, Saved, More. Existing secondary routes accessible through More; do not delete features.
- Horizontally scrolling sport chips and date strip; sticky section controls where useful.

## Screens
- Games: compact team rows, status, date, expandable details.
- Matchup: segmented tabs, injuries, head-to-head, last 5/10/20 and season data.
- Research: compact statistical charts, clear sample sizes and missing-data states.
- Market data: existing comparison interface, timestamps and source labels; no invented values.
- Filters: full-screen sheet, searchable leagues and teams, reset/apply, saved templates.
- AI: existing research entry point, local assistant, explicit uncertainty.
- Saved: existing records and history.

## Acceptance
Test 320, 375, 390, 430, 768px widths, iOS Safari and Android Chrome. Verify safe areas, keyboard, scrolling, navigation, contrast and no duplicate actions. Use CSS depth rather than heavy 3D rendering. This document is a design specification, not an implemented UI.
