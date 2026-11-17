import { Injectable } from '@nestjs/common';
import { VisitService, seoulDate } from '../../visits/visit.service';
import { DashboardRepository } from './dashboard.repository';
import { LandingRepository } from '../landing/landing.repository';

@Injectable()
export class DashboardService {
  constructor(private readonly repository: DashboardRepository, private readonly visits: VisitService, private readonly landing: LandingRepository) {}

  async get(now = new Date()) {
    const date = seoulDate(now);
    const midnight = Date.parse(`${date}T00:00:00Z`);
    const utc = (value: number) => new Date(value - 9 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
    const todayStart = utc(midnight);
    const tomorrowStart = utc(midnight + 86400000);
    const yesterdayStart = utc(midnight - 86400000);
    // 한 구역의 조회 실패가 다른 운영 지표까지 숨기지 않도록 독립적으로 수집한다.
    const [visitors, pending, activity, businesses, recent, landing] = await Promise.allSettled([
      this.visits.dashboardVisits(now), this.repository.pending(), this.repository.activity(todayStart, tomorrowStart, yesterdayStart), this.repository.businesses(), this.repository.recent(), this.landing.summary(date,new Date(midnight+30*86400000).toISOString().slice(0,10)),
    ]);
    const value = <T>(result: PromiseSettledResult<T>) => result.status === 'fulfilled' ? result.value : null;
    return { date, visitors: value(visitors), pending: value(pending), activity: value(activity), businesses: value(businesses), recent: value(recent), landing: value(landing) };
  }
}
