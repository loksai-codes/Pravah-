import { redirect } from 'next/navigation';
import { checkout } from '../actions';
import { catalog, formatPrice } from '../../lib/catalog';
import { getUser } from '../../lib/session';

export default async function CheckoutPage({ searchParams }: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (!(await getUser())) redirect('/signup');
  const { error } = await searchParams;

  return (
    <>
      <h1>Checkout</h1>
      <p>Use a fictional delivery address.</p>
      {error === 'invalid' && <p role="alert">Check the shipping and order details.</p>}
      <form action={checkout}>
        <label>Tea
          <select name="tea">
            {Object.entries(catalog).map(([id, tea]) => (
              <option key={id} value={id}>{tea.name} · {formatPrice(tea.pricePaise)}</option>
            ))}
          </select>
        </label>
        <label>Quantity<input name="quantity" type="number" defaultValue={1} min={1} max={10} required /></label>
        <label>Street address<input name="line1" required maxLength={200} /></label>
        <label>City<input name="city" required maxLength={100} /></label>
        <label>Postal code<input name="postalCode" inputMode="numeric" pattern="[0-9]{6}" required /></label>
        <button type="submit">Place order</button>
      </form>
    </>
  );
}