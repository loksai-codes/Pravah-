import { prisma } from '../../../../lib/db';
import { getUser } from '../../../../lib/session';

export async function GET(request: Request) {
  const user = await getUser(request);
  if (!user) return new Response(null, { status: 401 });
  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true, dateOfBirth: true, consentAt: true, purpose: true },
  });
  const addresses = await prisma.address.findMany({ where: { userId: user.id } });
  return Response.json({ account, addresses });
}
