export const formatNumber = new Intl.NumberFormat('ko-KR');

export function won(value: string | null): string | null {
  return value !== null && /^\d+$/.test(value)
    ? `${formatNumber.format(BigInt(value) * BigInt(1000))}원` : null;
}

export function monthlyWon(annualThousandWon: string | null): string | null {
  if (!annualThousandWon || !/^\d+$/.test(annualThousandWon)) return null;
  const annualWon = BigInt(annualThousandWon) * BigInt(1000);
  if (annualWon === BigInt(0)) return null;
  // 연간 매출을 원 단위로 환산한 뒤 월평균을 원 단위에서 반올림한다.
  return `${formatNumber.format((annualWon + BigInt(6)) / BigInt(12))}원`;
}

