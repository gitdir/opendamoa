const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { BadRequestException } = require('@nestjs/common');
const { BusinessEventService } = require('../dist/businesses/business-event.service.js');

test('business events validate public codes, types and navigation IDs', async () => {
  const service = new BusinessEventService({ record: async () => true });
  await assert.rejects(service.record('123', 'detail_view', randomUUID(), 'Mozilla/5.0'), BadRequestException);
  await assert.rejects(service.record('AbCdEf123456', 'minihome_view', randomUUID(), 'Mozilla/5.0'), BadRequestException);
  await assert.rejects(service.record('AbCdEf123456', 'detail_view', 'bad', 'Mozilla/5.0'), BadRequestException);
});

test('detail and phone events are independent and bots are ignored', async () => {
  const events = [];
  const service = new BusinessEventService({ record: async (...args) => { events.push(args); return true; } });
  const code = 'AbCdEf123456';
  await service.record(code, 'detail_view', randomUUID(), 'Mozilla/5.0');
  await service.record(code, 'phone_click', randomUUID(), 'Mozilla/5.0');
  assert.deepEqual(events.map(event => event[1]), ['detail_view', 'phone_click']);
  assert.deepEqual(await service.record(code, 'detail_view', randomUUID(), 'Googlebot'), { recorded: false });
  assert.equal(events.length, 2);
});
