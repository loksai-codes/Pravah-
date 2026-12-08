# ADR 0011 — Prisma client engine on Amplify

- **Status** — Accepted
- **Date** — 2026-12-08

After the preview execution-role change, production runtime logs for the preview
deployment showed Prisma 6.19.3 failing to load its query-engine library from the
packaged Next.js server. Database-backed requests returned HTTP 503.

Amplify Gen 3 runs server code on Node.js 24 and Linux ARM64, as documented in its
SSR guide and the AWS Amplify skill's runtime troubleshooting reference. For
Lambda's Node.js 24 runtime on Amazon Linux 2023, the matching Prisma library target
is `linux-arm64-openssl-3.0.x` (glibc and OpenSSL 3). [Amplify SSR runtime](https://docs.aws.amazon.com/amplify/latest/userguide/ssr-supported-features.html#runtime-compute) · [Lambda Node.js operating system](https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html) · [Prisma binary targets](https://docs.prisma.io/docs/orm/v6/reference/prisma-schema-reference#binarytargets-options)

Generate the dashboard's Prisma client with `engineType = "client"` and use
`@prisma/adapter-pg`. Prisma 6.19.3 supports this configuration and uses a
WebAssembly query compiler. Hosted connections already use the PostgreSQL
adapter with Amplify's managed credentials and pool settings. Local clients and
the seed script use the same adapter with `DATABASE_URL`. Keep the existing
generator and client imports. The Prisma CLI still handles migrations.
[Prisma 6 engine configuration](https://docs.prisma.io/docs/orm/v6/prisma-client/setup-and-configuration/no-rust-engine)

Generating and tracing a Linux ARM64 native library would couple each build to
the Lambda ABI. The client engine uses a portable compiler. Prisma reads its
`query_compiler_bg.wasm` file at query time, so the Next.js configuration adds
that file to the standalone trace. CI packages the app with the deployed
adapter version and runs the packaged database health check against disposable
PostgreSQL.
