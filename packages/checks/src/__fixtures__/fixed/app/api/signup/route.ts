import pino from 'pino';
import { prisma } from '../../../lib/db';
import { analytics } from '../../../lib/analytics';

const logger = pino({ redact: ['email', 'address'] });

export async function POST(request: Request) {
  const { email, dateOfBirth, address, consent } = await request.json();
  if (!consent) return new Response(null, { status: 422 });
  const birthDate = new Date(dateOfBirth);
  const adultCutoff = new Date();
  adultCutoff.setUTCFullYear(adultCutoff.getUTCFullYear() - 18);
  const isMinor = birthDate > adultCutoff;
  const guardianConsent = isMinor
    ? await prisma.guardianConsent.findUnique({ where: { childEmail: email } })
    : null;
  if (isMinor && !guardianConsent) return new Response(null, { status: 422 });

  const user = await prisma.user.create({
    data: { email, dateOfBirth: birthDate, consentAt: new Date(), purpose: 'account setup' },
  });
  await prisma.address.create({ data: { userId: user.id, address, purpose: 'delivery' } });
  logger.info({ email, address });
  analytics.track('signup', { created: true });
  return new Response(null, { status: 201 });
}
