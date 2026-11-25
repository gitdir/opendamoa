const { test } = require('node:test');
const assert = require('node:assert/strict');
const { NavigationService } = require('../dist/admin/navigation/navigation.service.js');
const { NavigationRepository } = require('../dist/admin/navigation/navigation.repository.js');

test('확인된 하위 메뉴만 상위 메뉴와 함께 삭제하며 목록이 바뀌면 쓰지 않는다', async () => {
  const queries = [];
  const trx = {
    getExecutor: () => ({
      transformQuery: query => query,
      compileQuery: query => query,
      executeQuery: async query => {
        queries.push(query.sqlFragments.join('?'));
        return { rows: queries.length === 1 ? [{ idx: 1 }] : [{ idx: 2 }] };
      },
    }),
  };
  const repository = new NavigationRepository({ db: { transaction: () => ({ execute: callback => callback(trx) }) } });
  await assert.rejects(repository.deleteMenuTree(1, []), { status: 409 });
  assert.equal(queries.length, 2);
  queries.length = 0;
  await repository.deleteMenuTree(1, [2]);
  assert.deepEqual(queries.slice(2), ['DELETE FROM menu_items WHERE parent_idx=?', 'DELETE FROM menu_items WHERE idx=?']);
});

const row = (idx, parentIdx, groupCode, label, displayOrder, extra = {}) => ({ idx, parentIdx, groupCode, label, displayOrder, targetType:'internal', targetUrl:`/${label}`, categoryIdx:null, pageIdx:null, categoryCode:null, pageSlug:null, pageStatus:null, isVisible:1, ...extra });

test('공개 메뉴는 업체 우선, 숨긴 상위 메뉴의 자식 제외, 동순위 idx 정렬', async () => {
  const rows = [row(4,null,'custom','story',1), row(3,null,'business','hidden',0,{ isVisible:0 }), row(7,3,'business','child',1), row(2,null,'business','pos',1), row(1,null,'business','signs',1), row(5,1,'business','portfolio',2)];
  const service = new NavigationService({ menus:async()=>rows });
  const result = await service.publicList();
  assert.deepEqual(result.map(item=>item.label),['signs','pos','story']);
  assert.deepEqual(result[0].children.map(item=>item.label),['portfolio']);
  assert.equal(result.some(item=>item.label==='hidden'),false);
});

test('3단계 메뉴와 위험한 외부 주소는 서버에서 거부', async () => {
  const parent = row(1,null,'custom','parent',1);
  const child = row(2,1,'custom','child',1);
  const service = new NavigationService({ menus:async()=>[parent,child], menu:async idx=>[parent,child].find(item=>item.idx===idx) });
  const input = { groupCode:'custom', label:'new', targetType:'internal', targetUrl:'/safe', displayOrder:1, isVisible:true };
  await assert.rejects(service.saveMenu({ ...input, parentIdx:2 }),{ status:400 });
  await assert.rejects(service.saveMenu({ ...input, parentIdx:null, targetType:'external', targetUrl:'javascript:alert(1)' }),{ status:400 });
});

test('페이지 슬러그는 안전하고 게시 후에도 변경되지 않는다', async () => {
  const service = new NavigationService({ page:async()=>({ idx:1,slug:'stable-page' }), savePage:async()=>{} });
  const page = { slug:'stable-page', title:'제목', content:'<script>alert(1)</script>', statusCode:'published' };
  await assert.rejects(service.savePage({ ...page, slug:'../unsafe' }),{ status:400 });
  await assert.rejects(service.savePage({ ...page, slug:'changed-page' },1),{ status:400 });
});

test('비공개 페이지 메뉴는 공개되지 않고 하위 메뉴 이동은 부모까지만 허용', async () => {
  const parent = row(1,null,'custom','parent',1);
  const draft = row(2,null,'custom','draft',2,{ targetType:'page',pageSlug:'draft',pageStatus:'draft' });
  let saved;
  const repository = { menus:async()=>[parent,draft], menu:async idx=>idx===1 ? parent : null, saveMenu:async input=>{ saved=input; } };
  const service = new NavigationService(repository);
  assert.deepEqual((await service.publicList()).map(item=>item.label),['parent']);
  await service.saveMenu({ parentIdx:1,groupCode:'custom',label:'child',targetType:'internal',targetUrl:'/stories',displayOrder:3,isVisible:true });
  assert.equal(saved.parentIdx,1);
  assert.equal(saved.displayOrder,3);
});
