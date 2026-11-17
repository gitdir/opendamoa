const test=require('node:test');
const assert=require('node:assert/strict');
const {sanitizeStoryHtml}=require('../dist/boards/story-html.js');

test('safe Story formatting and image size survive sanitizing',()=>{
  const result=sanitizeStoryHtml('<h2>제목</h2><p style="text-align:center;color:#123456">내용</p><figure style="text-align:center"><img src="/boards/inline/7" style="width:320px;height:180px" alt="사진"></figure>');
  assert.deepEqual(result.imageIds,[7]);
  assert.match(result.html,/width:320px/);
  assert.match(result.html,/height:180px/);
  assert.match(result.html,/text-align:center/);
  assert.match(result.html,/<h2>제목<\/h2>/);
});

test('scripts, handlers, unsafe links and CSS imports are removed',()=>{
  const result=sanitizeStoryHtml('<p style="background:url(https://evil.test/x);color:#123456" onclick="steal()">안전<a href="javascript:alert(1)">링크</a><script>alert(1)</script></p><style>@import url(https://evil.test/x)</style>');
  assert.doesNotMatch(result.html,/script|onclick|javascript:|@import|evil\.test/);
});

test('external and base64 images cannot be stored',()=>{
  for(const src of ['https://evil.test/x.png','data:image/png;base64,AAAA','/admin/private']) assert.throws(()=>sanitizeStoryHtml(`<p><img src="${src}"></p>`));
});

test('SunEditor image component keeps pixel and percentage sizes and alignment',()=>{
  for (const width of ['300px','450px','50%']) {
    const input=`<div class="se-component se-image-container __se__float-right se-component-selected" style="width:${width};min-width:100%;background-image:url(https://evil.test/a)"><figure style="width:${width};padding-bottom:50%"><img src="/boards/inline/7" style="width:${width};height:100%" onerror="alert(1)"></figure></div>`;
    const result=sanitizeStoryHtml(input);
    assert.match(result.html,new RegExp(`width:${width.replace('%','%')}`));
    assert.match(result.html,/__se__float-right/);
    assert.doesNotMatch(result.html,/evil\.test|onerror|background-image|se-component-selected/);
  }
});

test('SunEditor fractional image container width survives without unsafe attributes',()=>{
  const input='<div class="se-component se-image-container __se__float-none" style="width: 58.56%; background:url(https://evil.test/x)" onclick="x()"><figure style="width:100%" class=""><img src="/boards/inline/37" style="width:100%" data-se-index="0" data-se-file-name="37" data-se-file-size="0" width="58.56%" height="auto" data-se-size="58.56%,auto"></figure></div>';
  const result=sanitizeStoryHtml(input);
  assert.match(result.html,/<div[^>]*style="width:58\.56%"[^>]*>/);
  assert.match(result.html,/<figure style="width:100%">/);
  assert.match(result.html,/<img[^>]*style="width:100%"/);
  assert.deepEqual(result.imageIds,[37]);
  assert.doesNotMatch(result.html,/onclick|evil\.test|data-se-|width="58\.56%"/);
  for (const width of ['30%','75%','25%','50%','100%','300px']) assert.match(sanitizeStoryHtml(input.replace('58.56%',width)).html,new RegExp(`width:${width}`));
  for (const unsafe of ['expression(alert(1))','101%','calc(100% - 1px)','url(https://evil.test/x)']) assert.doesNotMatch(sanitizeStoryHtml(input.replace('58.56%',unsafe)).html,/style="width:(?:expression|101%|calc|url)/);
});
