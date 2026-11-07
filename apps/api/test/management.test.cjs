const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NotFoundException, ConflictException, UnauthorizedException, BadRequestException } = require('@nestjs/common');
const { ManagementService } = require('../dist/management/management.service.js');
const { PortfolioService, parsePortfolio } = require('../dist/management/portfolio.service.js');
const { AccountService } = require('../dist/account/account.service.js');

test('applications remain pending until admin review; repeated review is rejected', async () => {
  let created;
  const service = new ManagementService({ categoryActive: async () => true, createApplication: async (userIdx, input) => { created = { userIdx, input }; return 4; }, reviewApplication: async () => 'reviewed' });
  assert.deepEqual(await service.apply(7, { categoryIdx: 3, businessName: '신청 업체' }), { idx: 4, statusCode: 'pending' });
  assert.equal(created.userIdx, 7);
  assert.equal(created.input.businessName, '신청 업체');
  await assert.rejects(service.review(4, 'AbC123Def456', 'approved'), ConflictException);
});

test('only linked accounts edit businesses; manager changes are admin service operations', async () => {
  let writes = 0;
  const service = new ManagementService({ managedBusinessIdx: async () => null, updateManagedBusiness: async () => { writes++; }, businessExists: async () => true, userByCode: async () => ({ idx: 8, statusCode: 'active', memberType: 'business', approvedApplication: 1 }), linkManager: async () => { writes++; } });
  await assert.rejects(service.editManaged(9, 'AbC123Def456', { name: '업체' }), NotFoundException);
  assert.equal(writes, 0);
  await service.linkManager(1, 'AbC123Def456');
  assert.equal(writes, 1);
});

test('portfolio writes check the portfolio business association', async () => {
  let writes = 0;
  const repository = { businessIdx: async () => 11, update: async () => { writes++; }, setVisibility: async () => { writes++; }, remove: async () => { writes++; } };
  const denied = new PortfolioService(repository, { managesIdx: async () => false });
  await assert.rejects(denied.update(5, { title: '사례', images: [] }, 2), NotFoundException);
  await assert.rejects(denied.visibility(5, 'published', 2), NotFoundException);
  await assert.rejects(denied.remove(5, 2), NotFoundException);
  assert.equal(writes, 0);
  const allowed = new PortfolioService(repository, { managesIdx: async (userIdx, businessIdx) => userIdx === 2 && businessIdx === 11 });
  await allowed.update(5, { title: '사례', images: [] }, 2);
  await allowed.visibility(5, 'published', 2);
  await allowed.remove(5, 2);
  await allowed.visibility(5, 'hidden');
  assert.equal(writes, 4);
  assert.throws(() => parsePortfolio({ title: '', images: [] }), BadRequestException);
});

test('general session rejects administrators and unauthenticated requests', async () => {
  const account = new AccountService({ findSession: async () => ({ idx: 4, roleCode: 'admin', statusCode: 'active' }) });
  await assert.rejects(account.current(undefined), UnauthorizedException);
  await assert.rejects(account.current('A'.repeat(43)), UnauthorizedException);
  const valid = new AccountService({ findSession: async () => ({ idx: 4, userCode: 'AbC123Def456', roleCode: 'partner', statusCode: 'active' }) });
  assert.equal((await valid.current('A'.repeat(43))).userIdx, 4);
});
