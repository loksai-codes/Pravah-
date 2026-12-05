# ADR 0004 — Use ts-morph for MVP extraction

- **Status** — Accepted
- **Date** — 2026-12-05
- **Deciders** — Project maintainer

## Context

The MVP extracts personal-data facts from TypeScript Next.js and Express repositories with Prisma. It needs to recognize import aliases, local bindings, and straightforward data movement while running on Windows and the Linux worker.

## Decision

Use ts-morph and the TypeScript compiler API for structural extraction and symbol resolution. Use Prisma's DMMF parser for model and relation metadata. Run the scanner as a Node.js package with a Commander CLI and validate its inventory with Zod.

The scanner builds an in-memory project from repository files and reads TypeScript path aliases as data. Repository code, build scripts, compiler plugins, and Prisma generators are never executed.

## Alternatives

Tree-sitter and Semgrep offer fast syntax and rule matching across several languages. The MVP is TypeScript-only and benefits from symbol resolution in one runtime. ts-morph keeps the TypeScript extractor in Node and removes native grammar and Semgrep installation from the workflow.

## Consequences

- Local Windows scans and Linux worker scans use the same code and fixture suite.
- The output records static facts and source locations. Dynamic paths, computed field names, and unresolved code can leave incomplete observations.
- Import and assignment tracing is bounded to common static patterns. The graph, classifier, and checks consume facts in later milestones.
- Prisma's DMMF API is internal. The scanner pins the parser version and tests it against a real schema.
