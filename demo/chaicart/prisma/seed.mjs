import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const email = 'fixture@chaicart.example';

try {
  await prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email },
      update: {},
      create: {
        name: 'ChaiCart Test Customer',
        email,
        phone: '0000000000',
        dateOfBirth: new Date('2000-01-01T00:00:00Z'),
      },
    });

    await tx.order.upsert({
      where: { id: 'fixture-order' },
      update: {},
      create: {
        id: 'fixture-order',
        user: { connect: { id: user.id } },
        address: {
          create: {
            user: { connect: { id: user.id } },
            line1: '0 Fictional Tea Lane',
            city: 'Example City',
            postalCode: '000000',
          },
        },
        tea: 'Masala Chai',
        quantity: 2,
        totalPaise: 24000,
      },
    });
  });
} finally {
  await prisma.$disconnect();
}