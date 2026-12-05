'use server';

import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { analytics } from '../lib/analytics';
import { catalog } from '../lib/catalog';
import { prisma } from '../lib/db';
import { logger } from '../lib/logger';
import { getUser, hashSession, sessionCookie } from '../lib/session';

const signupInput = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email().transform((email) => email.toLowerCase()),
  phone: z.string().regex(/^\+?[0-9]{10,15}$/),
  dateOfBirth: z.iso.date().refine((date) => date <= new Date().toISOString().slice(0, 10)),
  panNumber: z.union([z.literal(''), z.string().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/)]),
});

const checkoutInput = z.object({
  tea: z.enum(['masala', 'ginger', 'cardamom']),
  quantity: z.coerce.number().int().min(1).max(10),
  line1: z.string().trim().min(1).max(200),
  city: z.string().trim().min(1).max(100),
  postalCode: z.string().regex(/^[0-9]{6}$/),
});

export async function signup(formData: FormData) {
  const result = signupInput.safeParse(Object.fromEntries(formData));
  if (!result.success) redirect('/signup?error=invalid');

  const token = randomBytes(32).toString('hex');
  const { name, email, phone, dateOfBirth, panNumber } = result.data;
  try {
    await prisma.user.create({
      data: {
        name,
        email,
        phone,
        dateOfBirth: new Date(dateOfBirth),
        panNumber: panNumber || null,
        sessionHash: hashSession(token),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      redirect('/signup?error=duplicate');
    }
    throw error;
  }

  (await cookies()).set(sessionCookie, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  });
  redirect('/checkout');
}

export async function checkout(formData: FormData) {
  const sessionUser = await getUser();
  if (!sessionUser) redirect('/signup');

  const result = checkoutInput.safeParse(Object.fromEntries(formData));
  if (!result.success) redirect('/checkout?error=invalid');

  const { tea, quantity, line1, city, postalCode } = result.data;
  const address = { line1, city, postalCode };
  const product = catalog[tea];
  const user = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: { id: true, email: true, phone: true },
  });
  if (!user) redirect('/signup');

  const order = await prisma.order.create({
    data: {
      user: { connect: { id: user.id } },
      address: { create: { ...address, user: { connect: { id: user.id } } } },
      tea: product.name,
      quantity,
      totalPaise: product.pricePaise * quantity,
    },
  });

  logger.info('Checkout completed', { orderId: order.id, phone: user.phone, address });
  analytics.track('checkout', { email: user.email, phone: user.phone });
  redirect('/orders');
}