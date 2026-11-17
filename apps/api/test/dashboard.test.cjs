const { test } = require('node:test');
const assert = require('node:assert/strict');
const { VisitService } = require('../dist/visits/visit.service.js');
const { DashboardService } = require('../dist/admin/dashboard/dashboard.service.js');

test('seven-day UV is period distinct, while daily gaps are zero filled', async () => {
  let range;
  const visits = new VisitService({
    totals: async dates => [{ visitDate:dates[0], uv:1, pv:2 },{ visitDate:dates[6], uv:1, pv:3 }],
    uniqueVisitors: async (start,end) => { range={start,end}; return 1; },
  });
  const result=await visits.dashboardVisits(new Date('2026-11-15T03:00:00Z'));
  assert.deepEqual(range,{start:'2026-11-09',end:'2026-11-16'});
  assert.equal(result.last7Days.uv,1);
  assert.equal(result.last7Days.pv,5);
  assert.equal(result.daily.length,7);
  assert.equal(result.daily[1].pv,0);
});

test('dashboard keeps other sections when one query fails', async () => {
  const service=new DashboardService({ pending:async()=>({businessApplications:2}), activity:async()=>{throw Error('temporary');}, businesses:async()=>({total:3}), recent:async()=>[] },{ dashboardVisits:async()=>({today:{uv:1,pv:2}}) });
  const data=await service.get(new Date('2026-11-15T03:00:00Z'));
  assert.equal(data.pending.businessApplications,2);
  assert.equal(data.visitors.today.uv,1);
  assert.equal(data.activity,null);
  assert.equal(data.businesses.total,3);
});
