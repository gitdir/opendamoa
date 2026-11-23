const seoulClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
});

export function franchiseScheduleDate(now: Date): string | null {
  const parts = Object.fromEntries(seoulClock.formatToParts(now).map(part => [part.type, part.value]));
  return Number(parts.hour) >= 4 ? `${parts.year}-${parts.month}-${parts.day}` : null;
}

export function franchiseDetailCycle(now: Date) {
  const date = franchiseScheduleDate(now);
  if (!date) return null;
  const day = Number(date.slice(8));
  if (day < 5 || day > 14) return null;
  // DB의 확인 시각은 UTC이며 수집 월은 서울 달력으로 구분한다.
  const sinceUtc = new Date(`${date.slice(0, 7)}-01T00:00:00+09:00`).toISOString().slice(0, 19).replace('T', ' ');
  return { year: date.slice(0, 4), sinceUtc };
}
