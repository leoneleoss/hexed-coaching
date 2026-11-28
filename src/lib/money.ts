/** Los montos se manejan siempre como enteros en la unidad mínima (centavos). */
export function formatMoney(curAmountMinor: number, strCurrency: string, strLocale: string): string {
  return new Intl.NumberFormat(strLocale === 'es' ? 'es-MX' : 'en-US', {
    style: 'currency',
    currency: strCurrency,
    minimumFractionDigits: curAmountMinor % 100 === 0 ? 0 : 2,
  }).format(curAmountMinor / 100);
}

export function toMajorUnits(curAmountMinor: number): number {
  return Math.round(curAmountMinor) / 100;
}

export function toMinorUnits(fAmountMajor: number): number {
  return Math.round(fAmountMajor * 100);
}
