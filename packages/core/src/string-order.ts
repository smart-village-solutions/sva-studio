/** Preserves the default string ordering of Array.prototype.sort by UTF-16 code units. */
export const compareUtf16CodeUnits = (left: string, right: string): number => {
  if (left === right) return 0;
  return left < right ? -1 : 1;
};
