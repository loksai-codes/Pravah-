export const catalog = {
  masala: { name: 'Masala Chai', pricePaise: 12000 },
  ginger: { name: 'Ginger Chai', pricePaise: 14000 },
  cardamom: { name: 'Cardamom Chai', pricePaise: 16000 },
};

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
});

export function formatPrice(paise: number) {
  return currency.format(paise / 100);
}