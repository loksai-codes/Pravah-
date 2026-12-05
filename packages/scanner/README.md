# Pravah scanner

Build the package from the workspace root, then scan a local repository:

```sh
pnpm --filter @pravah/scanner build
node packages/scanner/dist/cli.js scan demo/chaicart --out inventory.json
```

The package exposes the `pravah` executable. Once it is on your PATH, use `pravah scan <repoPath> --out inventory.json`. Programmatic callers can use `scanRepo(repoPath)` and `inventorySchema` from `@pravah/scanner`.

The inventory contains:

- Prisma models, field types, optionality, lists and relations.
- Next.js App Router handlers, server actions, Pages API handlers, and Express route registrations. Static request keys include nested body properties and named FormData reads. Server action paths come from statically linked App Router form actions when available.
- Prisma writes and delete observations per model, including statically visible nested writes.
- Logger, SDK and outbound HTTP calls with the identifiers and property names passed to them. SDK module and method patterns live in [sinks.yaml](sinks.yaml).
- Log retention and incident runbook observations. Each positive observation has source evidence.
- The scanner version, the enclosing Git commit SHA when available, and Prisma parse diagnostics.

Evidence uses repository-relative paths and one-based lines. Snippets describe the observation and omit raw source text and argument values. A nullable path describes a handler whose URL could not be resolved statically. An empty list or false signal means the scan found no matching evidence.

The scanner reads local files and uses a TypeScript project in memory. The scanned repository needs no dependency install. Computed names, application-specific wrappers and data flow across calls can limit what the scanner resolves.
