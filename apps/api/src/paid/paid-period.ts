const SEOUL_OFFSET_MS=9*60*60*1000;
const DAY_MS=24*60*60*1000;
const ymd=(date:Date)=>date.toISOString().slice(0,10);
const utcDay=(value:string)=>new Date(`${value}T00:00:00.000Z`);
const plusDays=(value:string,days:number)=>ymd(new Date(utcDay(value).getTime()+days*DAY_MS));

export function seoulDate(date:Date):string { return ymd(new Date(date.getTime()+SEOUL_OFFSET_MS)); }

// paid_until은 혜택이 끝나는 배타적 UTC 시각이다. 기존 중간 시각 만료값도 해당 한국 날짜의 끝까지 보존한다.
export function paidEndDate(paidUntil:string|null):string|null {
  if(!paidUntil)return null;
  const date=new Date(paidUntil);
  if(Number.isNaN(date.getTime()))return null;
  const kst=new Date(date.getTime()+SEOUL_OFFSET_MS);
  const day=ymd(kst);
  return kst.getUTCHours()===0&&kst.getUTCMinutes()===0&&kst.getUTCSeconds()===0&&kst.getUTCMilliseconds()===0?plusDays(day,-1):day;
}

function lastDay(year:number,monthIndex:number) { return new Date(Date.UTC(year,monthIndex+1,0)).getUTCDate(); }

export function periodEndDate(startDate:string,months:number):string {
  const start=utcDay(startDate),year=start.getUTCFullYear(),month=start.getUTCMonth(),day=start.getUTCDate();
  const target=new Date(Date.UTC(year,month+months,1));
  const targetLast=lastDay(target.getUTCFullYear(),target.getUTCMonth());
  if(day===lastDay(year,month)||day>targetLast)return ymd(new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth(),targetLast)));
  const anniversary=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth(),Math.min(day,targetLast)));
  return ymd(new Date(anniversary.getTime()-DAY_MS));
}

export function servicePeriod(approvedAt:Date,paidUntil:string|null,months:number) {
  if(![3,6,12].includes(months))throw new Error('Unsupported paid period');
  const oldEnd=paidEndDate(paidUntil);
  const active=paidUntil!==null&&new Date(paidUntil).getTime()>approvedAt.getTime();
  const startDate=active&&oldEnd?plusDays(oldEnd,1):seoulDate(approvedAt);
  const endDate=periodEndDate(startDate,months);
  const exclusiveUntil=new Date(utcDay(plusDays(endDate,1)).getTime()-SEOUL_OFFSET_MS);
  return {startDate,endDate,exclusiveUntil,requestType:paidUntil?'renewal':'initial'};
}
