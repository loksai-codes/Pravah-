import { prisma } from '../../../../lib/db';
import { getUser } from '../../../../lib/session';

export async function DELETE(request: Request) {
  const user = await getUser(request);
  if (!user) return new Response(null, { status: 401 });
  await prisma.address.deleteMany({ where: { userId: user.id } });
  await prisma.user.delete({ where: { id: user.id } });
  return new Response(null, { status: 204 });
}
