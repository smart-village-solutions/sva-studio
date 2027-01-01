// FK and TW in Vol.-% from Wasserkarte 3466971, data/soil-table.json.
type Row = Record<string, number>;
export const soil: Record<string, { FK: Row; TW: Row }> = {
  Ss: { FK: { 'h0-1': 13, h2: 16, h3: 18, h4: 23 }, TW: { 'h0-1': 2, h2: 3, h3: 4, h4: 6 } },
  Sl2: { FK: { 'h0-1': 21, h2: 23, h3: 26, h4: 30 }, TW: { 'h0-1': 6, h2: 7, h3: 8, h4: 9 } },
  Sl3: { FK: { 'h0-1': 25, h2: 27, h3: 29, h4: 34 }, TW: { 'h0-1': 9, h2: 10, h3: 10, h4: 12 } },
  Ls4: { FK: { 'h0-1': 28, h2: 30, h3: 32, h4: 36 }, TW: { 'h0-1': 13, h2: 14, h3: 14, h4: 15 } },
  Uu: {
    FK: { 'h0-1': 27, h2: 28, h3: 31, h4: 34, h5: 41 },
    TW: { 'h0-1': 9, h2: 10, h3: 13, h4: 16, h5: 23 },
  },
  Ut2: {
    FK: { 'h0-1': 36, h2: 39, h3: 42, h4: 46, h5: 52 },
    TW: { 'h0-1': 11, h2: 14, h3: 17, h4: 21, h5: 27 },
  },
  Ut3: {
    FK: { 'h0-1': 37, h2: 40, h3: 43, h4: 48, h5: 54 },
    TW: { 'h0-1': 13, h2: 16, h3: 19, h4: 24, h5: 30 },
  },
  Ut4: {
    FK: { 'h0-1': 37, h2: 41, h3: 44, h4: 48, h5: 53 },
    TW: { 'h0-1': 16, h2: 20, h3: 23, h4: 27, h5: 32 },
  },
  Tu2: {
    FK: { 'h0-1': 41, h2: 44, h3: 47, h4: 50, h5: 56 },
    TW: { 'h0-1': 29, h2: 32, h3: 35, h4: 38, h5: 44 },
  },
  Tu3: {
    FK: { 'h0-1': 39, h2: 42, h3: 43, h4: 48, h5: 54 },
    TW: { 'h0-1': 25, h2: 28, h3: 29, h4: 34, h5: 40 },
  },
  Tu4: {
    FK: { 'h0-1': 38, h2: 41, h3: 43, h4: 47, h5: 54 },
    TW: { 'h0-1': 20, h2: 23, h3: 25, h4: 29, h5: 36 },
  },
  Tt: {
    FK: { 'h0-1': 42, h2: 46, h3: 48, h4: 51, h5: 57 },
    TW: { 'h0-1': 32, h2: 36, h3: 38, h4: 41, h5: 47 },
  },
};
export function capacity(value: number, code?: string, humus?: string) {
  if (
    !code ||
    !humus ||
    !Object.keys(soil).includes(code) ||
    !Number.isFinite(value) ||
    value < -10 ||
    value > 100
  )
    return null;
  const row = soil[code];
  if (!row) return null;
  let key = ['h0', 'h1'].includes(humus) ? 'h0-1' : humus;
  if (key === 'h5' && (row.FK[key] == null || row.TW[key] == null)) key = 'h4';
  const fk = row.FK[key],
    tw = row.TW[key];
  if (typeof fk !== 'number' || typeof tw !== 'number' || fk === tw) return null;
  const raw = ((value - tw) / (fk - tw)) * 100;
  return (Math.sign(raw) * Math.round(Math.abs(raw) * 100)) / 100;
}
