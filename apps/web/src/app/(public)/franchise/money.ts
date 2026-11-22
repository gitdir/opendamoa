export const formatNumber = new Intl.NumberFormat('ko-KR');

export function won(value: string | null): string | null {
  return value !== null && /^\d+$/.test(value)
    ? `${formatNumber.format(BigInt(value) * BigInt(1000))}원` : null;
}

