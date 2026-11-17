const { test } = require('node:test');
const assert = require('node:assert/strict');
const { BadRequestException } = require('@nestjs/common');
const { AdminBusinessService, parseBusinessInput } = require('../dist/admin/businesses/admin-business.service.js');

const input = { name:'테스트 업체', approvalStatus:'pending', publicationStatus:'hidden', categoryIds:[1], services:[], images:[] };

test('admin business JSON limits images to five', () => {
  assert.equal(parseBusinessInput({ ...input, images:Array(5).fill(0).map((_, displayOrder) => ({ url:`/business-images/${'a'.repeat(64)}.jpg`, altText:'이미지', role:displayOrder ? 'gallery' : 'representative', displayOrder })) }).images.length, 5);
  assert.throws(() => parseBusinessInput({ ...input, images:Array(6).fill({ url:'https://example.com/a.jpg', altText:'이미지', role:'gallery', displayOrder:0 }) }), BadRequestException);
});

test('gallery endpoint rejects a sixth image before writing files or database rows', async () => {
  let writes = 0;
  const service = new AdminBusinessService({ find:async () => ({ name:'테스트 업체' }), replaceImageGallery:async () => { writes++; return []; } });
  await assert.rejects(service.saveImages(1, { existing:JSON.stringify(Array(5).fill('/business-images/a.jpg')), representative:'/business-images/a.jpg' }, [{ size:1 }]), BadRequestException);
  assert.equal(writes, 0);
});
