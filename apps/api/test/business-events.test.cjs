const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { BadRequestException } = require('@nestjs/common');
const { BusinessEventService } = require('../dist/businesses/business-event.service.js');

test('business events validate codes, event sources and navigation IDs', async () => {
  const service = new BusinessEventService({ record: async () => true });
  await assert.rejects(service.record('123', 'detail_view', randomUUID(), 'business_detail', 'Mozilla/5.0'), BadRequestException);
  await assert.rejects(service.record('AbCdEf123456', 'phone_click', randomUUID(), 'other', 'Mozilla/5.0'), BadRequestException);
  await assert.rejects(service.record('AbCdEf123456', 'detail_view', 'bad', 'business_detail', 'Mozilla/5.0'), BadRequestException);
});

test('detail, minihome and phone events are independent; rapid clicks, admin views and bots are ignored', async () => {
  const events = [];
  const service = new BusinessEventService({ record: async (...args) => { events.push(args); return true; }, isAdminSession: async () => true });
  const code = 'AbCdEf123456';
  await service.record(code, 'detail_view', randomUUID(), 'business_detail', 'Mozilla/5.0', '127.0.0.1');
  await service.record(code, 'minihome_view', randomUUID(), 'minihome', 'Mozilla/5.0', '127.0.0.1');
  await service.record(code, 'phone_click', randomUUID(), 'business_list', 'Mozilla/5.0', '127.0.0.1');
  assert.deepEqual(await service.record(code, 'phone_click', randomUUID(), 'business_list', 'Mozilla/5.0', '127.0.0.1'), { recorded:false });
  assert.deepEqual(events.map(event => event[1]), ['detail_view', 'minihome_view', 'phone_click']);
  assert.deepEqual(await service.record(code, 'detail_view', randomUUID(), 'business_detail', 'Googlebot'), { recorded:false });
  assert.deepEqual(await service.record(code, 'detail_view', randomUUID(), 'business_detail', 'Mozilla/5.0', '127.0.0.1', 'A'.repeat(43)), { recorded:false });
  assert.equal(events.length, 3);
});

test('admin phone activation records once while admin page views remain excluded', async () => {
  const events = [];
  const service = new BusinessEventService({ record: async (...args) => { events.push(args); return true; }, isAdminSession: async () => true });
  const code = 'CdEfGh123456';
  const session = 'A'.repeat(43);
  assert.deepEqual(await service.record(code, 'detail_view', randomUUID(), 'business_detail', 'Mozilla/5.0', '127.0.0.2', session), { recorded: false });
  assert.deepEqual(await service.record(code, 'phone_click', randomUUID(), 'business_list', 'Mozilla/5.0', '127.0.0.2', session), { recorded: true });
  assert.deepEqual(await service.record(code, 'phone_click', randomUUID(), 'business_list', 'Mozilla/5.0', '127.0.0.2', session), { recorded: false });
  assert.equal(events.length, 1);
});
