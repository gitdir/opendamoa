const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { UnauthorizedException } = require('@nestjs/common');
const { VisitService, seoulDate, visitDays } = require('../dist/visits/visit.service.js');
const { AdminGuard } = require('../dist/admin/auth/admin.guard.js');
const { AuthService } = require('../dist/admin/auth/auth.service.js');

test('Seoul calendar boundaries include yesterday and today', () => {
  assert.deepEqual(visitDays(new Date('2026-11-01T14:59:59Z')), { yesterday: '2026-10-31', today: '2026-11-01' });
  assert.deepEqual(visitDays(new Date('2026-11-01T15:00:00Z')), { yesterday: '2026-11-01', today: '2026-11-02' });
  assert.equal(seoulDate(new Date('2026-01-01T00:00:00Z')), '2026-01-01');
});

test('same visitor increases PV but not UV; new visitor increases UV', async () => {
  const rows = new Map();
  const repository = {
    recentCount: async () => 0,
    record: async (date, hash, navigationId, path) => rows.set(`${hash}:${navigationId}`, { date, hash, path }),
    totals: async dates => dates.map(date => {
      const visits = [...rows.values()].filter(row => row.date === date);
      return { visitDate: date, uv: new Set(visits.map(row => row.hash)).size, pv: visits.length };
    }),
  };
  const service = new VisitService(repository);
  const at = new Date('2026-11-01T15:01:00Z');
  const first = await service.record('/', randomUUID(), 'Mozilla/5.0', undefined, at);
  const cookie = first.visitorId;
  const navigation = randomUUID();
  await service.record('/match', navigation, 'Mozilla/5.0', cookie, at);
  await service.record('/match', navigation, 'Mozilla/5.0', cookie, at);
  await service.record('/match', randomUUID(), 'Mozilla/5.0', cookie, at);
  await service.record('/', randomUUID(), 'Mozilla/5.0', undefined, at);
  assert.deepEqual((await service.summary(at)).today, { uv: 2, pv: 4 });
  assert.deepEqual((await service.summary(at)).yesterday, { uv: 0, pv: 0 });
  assert.notEqual(createHash('sha256').update(cookie).digest('hex'), cookie);
});

test('admin paths, assets, API paths and bots are not recorded', async () => {
  let writes = 0;
  const service = new VisitService({ recentCount: async () => 0, record: async () => { writes++; } });
  for (const path of ['/odadmin', '/admin', '/health', '/_next/static/app.js', '/visits']) await assert.rejects(service.record(path, randomUUID(), 'Mozilla/5.0'));
  assert.equal((await service.record('/', randomUUID(), 'Googlebot')).ignored, true);
  assert.equal(writes, 0);
});

test('new public list and detail paths are counted', async () => {
  const paths = [];
  const service = new VisitService({ recentCount: async () => 0, record: async (_date, _hash, _navigationId, path) => { paths.push(path); } });
  await service.record('/signs', randomUUID(), 'Mozilla/5.0');
  await service.record('/business/AbCdEf123456', randomUUID(), 'Mozilla/5.0');
  assert.deepEqual(paths, ['/signs', '/business/AbCdEf123456']);
});

test('admin guard denies missing and non-admin sessions, accepts active admin', async () => {
  const context = { switchToHttp: () => ({ getRequest: () => ({ method: 'GET', headers: {} }) }) };
  await assert.rejects(new AdminGuard({ current: async () => { throw new UnauthorizedException(); } }).canActivate(context), UnauthorizedException);
  await assert.rejects(new AdminGuard({ current: async () => { throw new UnauthorizedException(); } }).canActivate(context), UnauthorizedException);
  assert.equal(await new AdminGuard({ current: async () => ({ loginId: 'admin' }) }).canActivate(context), true);
});

test('statistics authorization rejects non-admin accounts and accepts active admins', async () => {
  const token = 'A'.repeat(43);
  const userAuth = new AuthService({ findSession: async () => ({ roleCode: 'user', statusCode: 'active' }) });
  const adminAuth = new AuthService({ findSession: async () => ({ roleCode: 'admin', statusCode: 'active', loginId: 'admin' }) });
  await assert.rejects(userAuth.current(token), UnauthorizedException);
  assert.equal((await adminAuth.current(token)).loginId, 'admin');
});
