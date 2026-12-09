export const coverageScope = {
  scope: 'Static heuristics for supported TypeScript, Next.js and Express patterns and Prisma schemas.',
  limitations: [
    'Processor SDKs are recognized from a fixed list (analytics, Resend, Segment, Mixpanel, Sentry, Stripe). Other processors and payloads built outside the call site or a directly returned helper may be missed.',
    'Runtime behavior, external systems, legal basis and unrecognized code paths are outside this scan.',
    'No finding observed and not applicable both reflect the scanner’s evidence. They do not establish that a risk is absent.',
  ],
  certificate: 'Not a compliance certificate.',
};
