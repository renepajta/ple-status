---
name: PLE Status Fieldbook
description: A graph-paper reference for research decisions and recorded evidence.
colors:
  ink: "#242135"
  subdued-ink: "#625e6d"
  folio: "#fbf9f5"
  paper: "#fffefa"
  binding: "#ece7e4"
  ruling: "#eee9e8"
  border: "#e3dcdf"
  chart-ink: "#262331"
  popover-ink: "#ddd7e5"
  violet: "#6634ba"
  violet-ink: "#522a98"
  lilac: "#eee5fa"
  evidence-green: "#265746"
  evidence-green-paper: "#e0f1e8"
  waiting-ochre: "#704b16"
  waiting-ochre-paper: "#f9e9c5"
  noted-blue: "#20526a"
  noted-blue-paper: "#dcedf5"
  exception-red: "#833645"
  exception-red-paper: "#f8e6e9"
  unverified-ink: "#51495c"
  unverified-paper: "#f1edf2"
  dark-rule: "#494352"
typography:
  cover:
    fontFamily: '"Figtree Variable", "Segoe UI", system-ui, sans-serif'
    fontSize: "2.85rem"
    fontWeight: 760
  chapter:
    fontSize: "2.65rem"
    fontWeight: 760
  chapter-narrow:
    fontSize: "2.15rem"
  result:
    fontSize: "1.85rem"
    fontWeight: 760
  goal-and-compact-result:
    fontSize: "1.45rem"
  section:
    fontSize: "1.42rem"
    fontWeight: 740
  standing:
    fontSize: "1.2rem"
  body:
    fontFamily: '"Figtree Variable", "Segoe UI", system-ui, sans-serif'
    fontSize: "1rem"
    lineHeight: 1.5
  annotation:
    fontSize: ".86rem"
  index-reference:
    fontFamily: "ui-monospace, Consolas, monospace"
    fontSize: ".775rem"
rounded:
  binding: "1.65rem"
  binding-narrow: "1rem"
  paper: ".95rem"
  control: ".65rem"
  skip-target: ".5rem"
  masthead: "4rem"
  pill: "9rem"
components:
  paper-panel:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.paper}"
  chart-goal:
    backgroundColor: "{colors.chart-ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.paper}"
  active-chapter:
    backgroundColor: "{colors.violet}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
---

# Design System: PLE Status Fieldbook

## Overview

**Creative North Star: "The graph-paper fieldbook"**

Use the visual grammar of an engineering notebook: a quiet bound surface, warm ruled paper, and direct reading paths. The plan reads as a map on wide screens and a stack of foldable chapters on narrow ones. Evidence and operational decisions remain distinct in both layouts.

## Colors

Folio, paper and ruling form the document. Charcoal is reserved for the shared goal and the next decision. Purple marks chosen navigation and links; pastel green, amber, blue, and gray distinguish evidence states with text as well as color.

**The Evidence Rule.** A color reinforces the stated evidence category. It never substitutes for the category or asserts a missing decision.

## Typography

Figtree ships with the page. Headings are semibold to bold with a short line-height; body and notes keep a normal reading rhythm. Use tabular numbers for scores and monospace only for identifiers.

## Layout

Content stays on a `76rem` reading measure. The Brief uses a two-by-three editorial spread; the plan may use `91rem` to fit three loop cards and a separate readiness card. Orthogonal dashed routes disappear before they would become ambiguous at narrower sizes. The mobile stack retains the chapter names and all prerequisite links.

## Elevation & Depth

Quiet paper shadows place sheets above the grid. The goal and decision use contrast first, with slightly deeper shadow. Draw structural lines instead of using elevation to express dependencies.

## Shapes

Use rounded sheets, not detached stat tiles. Pills indicate selection or status; connector labels stay compact and sit directly on the route.

## Components

The masthead has four persistent links. Chapter cards alternate between a dashed closed border and a solid open panel. Runs use foldable evidence cards; the development matrix has inline disclosure and labeled narrow-screen fields.

## Do's and Don'ts

- **Do** show numbers with the evidence scope that gives them meaning.
- **Do** preserve evidence and prerequisites when the map collapses to a list.
- **Don't** mark a workflow running based on a score or a package check.
