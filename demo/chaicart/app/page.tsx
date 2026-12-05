import Link from 'next/link';
import { catalog, formatPrice } from '../lib/catalog';

export default function Store() {
  return (
    <>
      <h1>Freshly brewed chai</h1>
      <p>Pick a blend from the ChaiCart demo menu.</p>
      <ul className="catalog">
        {Object.values(catalog).map((tea) => (
          <li key={tea.name}><strong>{tea.name}</strong><span>{formatPrice(tea.pricePaise)}</span></li>
        ))}
      </ul>
      <Link className="button" href="/checkout">Go to checkout</Link>
    </>
  );
}