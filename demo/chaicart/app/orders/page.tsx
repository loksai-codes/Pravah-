import Link from 'next/link';
import { redirect } from 'next/navigation';
import { formatPrice } from '../../lib/catalog';
import { prisma } from '../../lib/db';
import { getUser } from '../../lib/session';

export default async function OrdersPage() {
  const user = await getUser();
  if (!user) redirect('/signup');

  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    select: { id: true, tea: true, quantity: true, totalPaise: true, createdAt: true },
  });

  return (
    <>
      <h1>Order history</h1>
      {orders.length === 0 ? (
        <p>You have no orders yet. <Link href="/checkout">Visit checkout</Link>.</p>
      ) : (
        <ul className="catalog">
          {orders.map((order) => (
            <li key={order.id}>
              <strong>{order.quantity} × {order.tea}</strong>
              <span>{formatPrice(order.totalPaise)}</span>
              <time dateTime={order.createdAt.toISOString()}>
                {order.createdAt.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
              </time>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}