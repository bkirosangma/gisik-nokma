/** The day number (days since 1970-01-01) of a `YYYY-MM-DD` literal; the server may not import app-core. */
export const dayNumber = (ymd: string): number => {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};
