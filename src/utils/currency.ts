export const convertPrice = (price: number, productCurrency: string, targetCurrency: string, sypRate: number, tryRate: number) => {
  const fromMap: Record<string, string> = { '$': '$', 'SYP': 'SYR', 'TRY': 'TRY', 'ل.س': 'SYR', 'ل.ت': 'TRY', 'SYR': 'SYR' };
  const toMap: Record<string, string> = { '$': '$', 'SYP': 'SYR', 'TRY': 'TRY', 'ل.س': 'SYR', 'ل.ت': 'TRY', 'SYR': 'SYR' };
  
  const from = fromMap[productCurrency] || productCurrency;
  const to = toMap[targetCurrency] || targetCurrency;

  if (from === to) return price;
  
  let priceInUsd = price;
  if (from === 'SYR') priceInUsd = price / sypRate;
  else if (from === 'TRY') priceInUsd = price / tryRate;
  
  if (to === 'SYR') return priceInUsd * sypRate;
  if (to === 'TRY') return priceInUsd * tryRate;
  return priceInUsd;
};
