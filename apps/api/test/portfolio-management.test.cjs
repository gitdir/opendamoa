const test=require('node:test');
const assert=require('node:assert/strict');
const {parsePortfolio}=require('../dist/management/portfolio.service.js');
function payload(overrides={}) { return {payload:JSON.stringify({title:'간판 시공',customerName:'고객 업체',customerIndustry:'음식점',quoteAmount:100000,postcode:'12345',customerAddress:'서울시 중구',customerAddressDetail:'1층',description:'시공 설명',styleTags:['모던'],images:[{newIndex:0,representative:true}],...overrides})}; }
test('시공 정보와 대표 이미지를 파싱한다',()=>{const row=parsePortfolio(payload());assert.equal(row.quoteAmount,100000);assert.equal(row.images[0].representative,true);});
test('시공 느낌은 5개까지만 허용한다',()=>{assert.throws(()=>parsePortfolio(payload({styleTags:['모던','심플','고급','럭셔리','감성','미니멀']})));});
test('이미지는 5장까지만 허용한다',()=>{assert.throws(()=>parsePortfolio(payload({images:Array.from({length:6},(_,i)=>({newIndex:i,representative:i===0}))})));});
test('위험한 기존 이미지 URL은 거부한다',()=>{assert.throws(()=>parsePortfolio(payload({images:[{url:'javascript:alert(1)',representative:true}]})));});
test('이미지가 없는 기존 포트폴리오는 수정할 수 있다',()=>{assert.deepEqual(parsePortfolio(payload({images:[]})).images,[]);});
test('수동 제목이 우선하고 비워두면 대상 업체명으로 제목을 저장한다',()=>{
  assert.equal(parsePortfolio(payload({title:'  직접 입력한 제목  ',customerName:''})).title,'직접 입력한 제목');
  const generated=parsePortfolio(payload({title:' ',customerName:'  대상 업체  '}));
  assert.equal(generated.title,'대상 업체');
  assert.equal(generated.images[0].altText,'대상 업체');
  assert.equal(parsePortfolio(payload({title:'  수동 제목  ',customerName:'대상 업체'})).title,'수동 제목');
  assert.throws(()=>parsePortfolio(payload({title:'  ',customerName:' '})),/포트폴리오 제목 또는 포트폴리오 대상 업체명/);
});
