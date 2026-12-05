# ADR 0001: Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Project maintainer

## Context and problem statement

Pravah is built solo in 30 days with heavy use of Codex agents. Decisions made in prompts or in chat get lost, and agents need a written record to follow. The Codex challenge also rewards visible planning and lifecycle evidence.

How do we record significant decisions so that humans and agents can find and follow them?

## Decision drivers

- Agents read the repo, not chat history
- The rule "no new AWS service without an ADR" (see [AGENTS.md](../../AGENTS.md)) needs a format
- Plan-stage evidence for the Evidence Pack

## Considered options

1. Markdown Architectural Decision Records (MADR) in `docs/adr/`
2. Decisions recorded only in PR descriptions
3. No formal record

## Decision outcome

Chosen option: **option 1, MADR in `docs/adr/`**. It is version-controlled, easy for agents to read, and links cleanly from the Evidence Pack.

### Consequences

- Good: every AWS service and major design choice has a written rationale.
- Good: agents can be told "check `docs/adr/` before adding infrastructure".
- Bad: a small writing overhead per decision.

## Conventions

- File name: `NNNN-kebab-case-title.md`, numbered in sequence.
- Status: Proposed → Accepted → (Deprecated | Superseded by ADR-NNNN).
- Never edit an accepted ADR's decision. Supersede it with a new one.
