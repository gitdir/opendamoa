const { test } = require('node:test');
const assert = require('node:assert/strict');
const { BadRequestException, ForbiddenException, UnauthorizedException } = require('@nestjs/common');
const { hashPassword, verifyPassword, isValidNewPassword } = require('../dist/admin/auth/password.js');
const { AuthService } = require('../dist/admin/auth/auth.service.js');
const { normalizeLoginId } = require('../dist/admin/auth/login-id.js');
const { AdminGuard } = require('../dist/admin/auth/admin.guard.js');
const { AdminCategoryService } = require('../dist/admin/categories/admin-category.service.js');
const { parseBusinessInput, AdminBusinessService } = require('../dist/admin/businesses/admin-business.service.js');

test('password hashing and admin session login', async () => {
  const hash = await hashPassword('configured-secret-123');
  assert.equal(await verifyPassword('configured-secret-123', hash), true);
  assert.equal(await verifyPassword('wrong-password', hash), false);
  let savedHash;
  const repository = {
    findByLoginId: async () => ({ idx: 1, userCode: 'AbC123Def456', loginId: 'admin_local', email: 'admin@example.test', displayName: '관리자', passwordHash: hash, roleCode: 'admin', statusCode: 'active' }),
    createSession: async (_idx, tokenHash) => { savedHash = tokenHash; },
    findSession: async tokenHash => tokenHash === savedHash ? { userCode: 'AbC123Def456', loginId: 'admin_local', email: 'admin@example.test', displayName: '관리자', roleCode: 'admin', statusCode: 'active' } : null,
  };
  const auth = new AuthService(repository);
  const login = await auth.login('Admin_Local', 'configured-secret-123');
  assert.equal(login.admin.loginId, 'admin_local');
  assert.match(login.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await auth.current(login.token).then(value => value.userCode), 'AbC123Def456');
  assert.equal(savedHash.length, 64);
  assert.notEqual(savedHash, login.token);
});

test('new password length is 8–20 characters without restricting legacy login', async () => {
  assert.equal(isValidNewPassword('a'.repeat(7)), false);
  assert.equal(isValidNewPassword('a'.repeat(8)), true);
  assert.equal(isValidNewPassword('a'.repeat(20)), true);
  assert.equal(isValidNewPassword('a'.repeat(21)), false);
  const legacyPassword = 'a'.repeat(21);
  const legacyHash = await hashPassword(legacyPassword);
  assert.equal(await verifyPassword(legacyPassword, legacyHash), true);
});

test('non-admin and unauthenticated access are denied', async () => {
  const hash = await hashPassword('configured-secret-123');
  const auth = new AuthService({ findByLoginId: async () => ({ passwordHash: hash, roleCode: 'user', statusCode: 'active' }) });
  await assert.rejects(auth.login('user_local', 'configured-secret-123'), UnauthorizedException);
  await assert.rejects(auth.login('user@example.test', 'configured-secret-123'), UnauthorizedException);
  await assert.rejects(auth.current(undefined), UnauthorizedException);
  const guard = new AdminGuard({ current: async () => { throw new UnauthorizedException(); } });
  const context = { switchToHttp: () => ({ getRequest: () => ({ method: 'POST', headers: { origin: 'http://localhost:81' } }) }) };
  await assert.rejects(guard.canActivate(context), UnauthorizedException);
  const wrongOrigin = { switchToHttp: () => ({ getRequest: () => ({ method: 'POST', headers: { origin: 'http://elsewhere.test' } }) }) };
  await assert.rejects(guard.canActivate(wrongOrigin), ForbiddenException);
});

test('login ID is a separate normalized username', () => {
  assert.equal(normalizeLoginId(' Admin_01 '), 'admin_01');
  assert.equal(normalizeLoginId('person@example.test'), null);
  assert.equal(normalizeLoginId('ab'), null);
  assert.equal(normalizeLoginId('1admin'), null);
});

test('category parent cycles are rejected', async () => {
  const rows = new Map([[1, { idx: 1, parentIdx: null }], [2, { idx: 2, parentIdx: 1 }]]);
  const service = new AdminCategoryService({ find: async idx => rows.get(idx) ?? null });
  await assert.rejects(service.update(1, { code: 'parent', name: '상위', parentIdx: 2, displayOrder: 0, statusCode: 'active' }), BadRequestException);
  await assert.rejects(service.create({ code: 'child', name: '하위', parentIdx: 999, displayOrder: 0, statusCode: 'active' }), BadRequestException);
});

test('category creation and editing preserve hierarchy, order and status', async () => {
  const rows = new Map([[1, { idx: 1, parentIdx: null, code: 'root', name: '상위', displayOrder: 0, statusCode: 'active' }]]);
  let next = 2;
  const repository = {
    find: async idx => rows.get(idx) ?? null,
    create: async input => { const idx = next++; rows.set(idx, { idx, ...input }); return idx; },
    update: async (idx, input) => { rows.set(idx, { idx, ...input }); },
  };
  const service = new AdminCategoryService(repository);
  const created = await service.create({ code: 'child', name: '하위', parentIdx: 1, displayOrder: 3, statusCode: 'active' });
  assert.equal(created.parentIdx, 1);
  const edited = await service.update(created.idx, { code: 'child', name: '하위 수정', parentIdx: 1, displayOrder: 5, statusCode: 'inactive' });
  assert.equal(edited.displayOrder, 5);
  assert.equal(edited.statusCode, 'inactive');
});

test('business editing preserves server-owned public code and validates publication', async () => {
  const row = { idx: 1, businessCode: 'AbC123Def456' };
  let saved;
  const service = new AdminBusinessService({ find: async () => row, existingActiveCategories: async () => 1, update: async (_idx, input) => { saved = input; }, detail: async () => ({ ...row, ...saved }) });
  await assert.rejects(service.update(1, { name: '업체', categoryIds: [1], services: [], images: [], approvalStatus: 'pending', publicationStatus: 'published' }), BadRequestException);
  const edited = await service.update(1, { name: '업체', categoryIds: [1], services: [], images: [], approvalStatus: 'approved', publicationStatus: 'published', businessCode: 'CLIENTCODE12' });
  assert.equal(edited.businessCode, row.businessCode);
  assert.equal(edited.publicationStatus, 'published');
});

test('business validation prevents invalid publication and relationships', () => {
  const base = { name: '실제 업체', categoryIds: [1], services: [], images: [] };
  assert.throws(() => parseBusinessInput({ ...base, approvalStatus: 'pending', publicationStatus: 'published' }), BadRequestException);
  assert.throws(() => parseBusinessInput({ ...base, categoryIds: [1, 1] }), BadRequestException);
  assert.throws(() => parseBusinessInput({ ...base, latitude: 37 }), BadRequestException);
  assert.throws(() => parseBusinessInput({ ...base, images: [{ url: 'javascript:bad', altText: '설명', role: 'gallery' }] }), BadRequestException);
  assert.equal(parseBusinessInput({ ...base, approvalStatus: 'approved', publicationStatus: 'published' }).publicationStatus, 'published');
});

test('business creation uses server generated public code', async () => {
  let generated;
  const service = new AdminBusinessService({
    existingActiveCategories: async () => 1,
    create: async code => { generated = code; return 1; },
    detail: async () => ({ idx: 1, businessCode: generated }),
  });
  const created = await service.create({ name: '실제 업체', categoryIds: [1], services: [], images: [], businessCode: 'CLIENTCODE12' });
  assert.match(created.businessCode, /^[A-Za-z0-9]{12}$/);
  assert.notEqual(created.businessCode, 'CLIENTCODE12');
});
