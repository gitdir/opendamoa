const { test } = require('node:test');
const assert = require('node:assert/strict');
const { writeFile, unlink, mkdir } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { cmsHtmlDirectory, readCmsContent, readCmsHtml, validCmsHtmlPath } = require('../dist/config/cms-html-storage.js');
const { NavigationService } = require('../dist/admin/navigation/navigation.service.js');
const { AdminNavigationController } = require('../dist/admin/navigation/navigation.controller.js');
const postcss = require('postcss');
const { safeCmsInlineStyle } = require('../dist/config/cms-css.js');

test('CMS styles reject external loading and executable CSS values', async () => {
  const name = `css-security-${process.pid}.html`;
  const file = join(cmsHtmlDirectory(), name);
  try {
    for (const css of [
      '@import url(https://example.com/a.css);',
      '@font-face{font-family:x;src:url(https://example.com/x)}',
      '.x{background-image:image-set("https://example.com/x" 1x)}',
      '.x{background:url(javascript:alert(1))}',
      '.x{width:expression(alert(1))}',
      '.x{background:u\\72l(https://example.com/x)}',
      '.x{background:url(data:image/svg+xml,x)}',
    ]) {
      await writeFile(file, `<section class="x"><style>${css}</style>body</section>`, 'utf8');
      await assert.rejects(readCmsContent(name));
    }
    assert.equal(safeCmsInlineStyle('background:url(https://example.com/x);color:red'), '');
    assert.equal(safeCmsInlineStyle('color:red;transform:translateY(2px)'), 'color:red;transform:translateY(2px)');
  } finally { await unlink(file).catch(() => {}); }
});

test('CMS CSS selectors remain inside the page scope and HTML injection is removed', async () => {
  const name = `css-isolation-${process.pid}.html`;
  const file = join(cmsHtmlDirectory(), name);
  try {
    await writeFile(file, '<section class="offer"><style>body,.site-header,.site-footer{display:none}@media(max-width:600px){.offer{color:red}}@keyframes pulse{from{opacity:0}to{opacity:1}}</style><img src="javascript:alert(1)" onerror="alert(1)"><a href="javascript:alert(1)" onclick="alert(1)">link</a><svg onload="alert(1)"><path d="M0 0"></path></svg><iframe src="https://example.com"></iframe><script>alert(1)</script></section>', 'utf8');
    const result = await readCmsContent(name);
    const root = postcss.parse(result.css);
    root.walkRules(rule => {
      if (rule.parent.type === 'atrule' && rule.parent.name === 'keyframes') return;
      for (const selector of rule.selectors) assert.ok(selector.startsWith(`[data-cms-scope="${result.scope}"] `), selector);
    });
    assert.doesNotMatch(result.html, /<script|<iframe|onerror|onclick|onload|javascript:/i);
    assert.match(result.html, /<svg/);
    assert.doesNotMatch(result.css, /(^|,\s*)\s*(?:body|\.site-header|\.site-footer)\s*\{/);
  } finally { await unlink(file).catch(() => {}); }
});

test('로컬 CMS 저장소와 관리자 표시 경로는 프로젝트 루트 pages 폴더다', () => {
  const expected = resolve(__dirname, '../../../pages');
  assert.equal(cmsHtmlDirectory(), expected);
  assert.deepEqual(new AdminNavigationController({}).storage(), { directory: expected });
});

test('CMS 파일 경로는 상대 .html 경로로 제한한다', () => {
  assert.equal(validCmsHtmlPath('guides/pos-guide.html'), true);
  for (const path of ['../private.html','/absolute.html','C:\\secret.html','guide.htm','guide.html/../secret.html']) assert.equal(validCmsHtmlPath(path), false);
});

test('HTML은 허용 요소만 남기고 스크립트와 위험한 속성을 제거한다', async () => {
  const root = cmsHtmlDirectory(); await mkdir(root,{recursive:true});
  const name = `sanitize-check-${process.pid}.html`;
  const file = join(root,name);
  try {
    await writeFile(file,'<section><h2>한글</h2><script>alert(1)</script><a href="javascript:alert(1)" onclick="alert(1)">링크</a><table><tr><td>내용</td></tr></table></section>','utf8');
    const html = await readCmsHtml(name);
    assert.match(html,/<h2>한글<\/h2>/);
    assert.match(html,/<table>/);
    assert.doesNotMatch(html,/<script|onclick|javascript:/i);
  } finally { await unlink(file).catch(()=>{}); }
});

test('CMS CSS는 본문 범위에만 적용되고 반응형 규칙과 애니메이션을 유지한다', async () => {
  const name = `css-check-${process.pid}.html`;
  const file = join(cmsHtmlDirectory(), name);
  try {
    await writeFile(file, '<section class="offer" id="price"><style>.offer{--ink:#123;color:var(--ink)}.site-header{display:none}.offer:hover{transform:translateY(-2px)}@media(max-width:680px){.offer{display:grid}}@keyframes pulse{from{opacity:0}to{opacity:1}}.offer{animation:pulse 1s}</style><h1 class="title" style="color:#ff3358">제목</h1><a href="#price" onclick="alert(1)">이동</a><script>alert(1)</script></section>', 'utf8');
    const result = await readCmsContent(name);
    assert.match(result.html, /<h1 class="title" style="color:#ff3358">제목<\/h1>/);
    assert.match(result.html, new RegExp(`id="${result.scope}-price"`));
    assert.match(result.html, new RegExp(`href="#${result.scope}-price"`));
    assert.match(result.css, new RegExp(`\\[data-cms-scope="${result.scope}"\\] \\.offer:hover`));
    assert.match(result.css, /@media\(max-width:680px\)/);
    assert.match(result.css, new RegExp(`@keyframes cms-${result.scope}-pulse`));
    assert.match(result.css, new RegExp(`animation:cms-${result.scope}-pulse`));
    assert.doesNotMatch(result.html, /onclick|<script|<style/i);
    assert.doesNotMatch(result.css, /(^|})\s*\.site-header\s*\{/);
  } finally { await unlink(file).catch(()=>{}); }
});

test('외부 CSS 불러오기와 실행 가능한 스타일 값을 거절한다', async () => {
  const name = `css-unsafe-${process.pid}.html`;
  const file = join(cmsHtmlDirectory(), name);
  try {
    for (const css of ['@import "https://example.com/a.css";', '.x{background:url(https://example.com/x)}', '.x{width:expression(alert(1))}', '.x{background:u\\72l(https://example.com/x)}']) {
      await writeFile(file, `<div class="x"><style>${css}</style>본문</div>`, 'utf8');
      await assert.rejects(readCmsContent(name), /CSS/);
    }
  } finally { await unlink(file).catch(()=>{}); }
});

test('실제 websites.html의 제목·클래스·그리드·미디어 CSS가 보존된다', async () => {
  const result = await readCmsContent('websites.html');
  assert.match(result.html, /<h1 class="rh-title">/);
  assert.match(result.html, /class="rh-hero-shell"/);
  assert.match(result.html, /<svg/);
  assert.match(result.css, /grid-template-columns/);
  assert.match(result.css, /linear-gradient/);
  assert.match(result.css, /@media\(max-width:680px\)/);
  assert.doesNotMatch(result.css, /@import|url\(/i);
});

test('새 페이지는 HTML 경로가 필수이고 기존 편집기 본문은 전환 후에도 보존된다', async () => {
  let saved;
  const repository = { page:async()=>({ idx:1,slug:'existing',content:'이전 본문',imageUrl:'/uploads/legacy/signshops/sign/image.jpg',contentMode:'editor' }), savePage:async input=>{saved=input}, pages:async()=>[] };
  const service = new NavigationService(repository);
  const base = { slug:'existing',title:'제목',statusCode:'published' };
  await assert.rejects(service.savePage({ ...base, htmlFilePath:'' }),{ status:400 });
  await assert.rejects(service.savePage({ ...base, htmlFilePath:'guide.txt' }),{ status:400 });
  await assert.rejects(service.savePage({ ...base, htmlFilePath:'missing.html' },1), error => error.status === 400 && error.message === 'HTML 파일을 찾을 수 없습니다. 저장 경로와 파일명을 확인해 주세요.');
  await assert.rejects(service.savePage({ ...base, htmlFilePath:'missing.html', statusCode:'draft' },1),{ status:400 });
  await assert.rejects(service.savePage({ ...base, contentMode:'editor', htmlFilePath:'missing.html' },1),{ status:400 });
  const name = `existing-check-${process.pid}.html`;
  const file = join(cmsHtmlDirectory(),name);
  try {
    await writeFile(file,'<p>새 본문</p>','utf8');
    await service.savePage({ ...base, htmlFilePath:name, showTitle:false },1);
    assert.equal(saved.contentMode,'html_file');
    assert.equal(saved.showTitle,0);
    assert.equal(saved.content,'이전 본문');
    assert.equal(saved.imageUrl,'/uploads/legacy/signshops/sign/image.jpg');
    await assert.rejects(service.savePage({ ...base, htmlFilePath:name, showTitle:'invalid' },1),{ status:400 });
  } finally { await unlink(file).catch(()=>{}); }
});
