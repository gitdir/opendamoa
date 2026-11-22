const koreanBusinessYear = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', year: 'numeric' });

export function franchiseReportingYear(now = new Date()) {
  return koreanBusinessYear.format(now);
}
