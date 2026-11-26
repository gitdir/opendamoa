const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, mkdir, readFile, readdir, rm, writeFile } = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const run = promisify(execFile);
const logger = require.resolve('../dist/cron/cron-file-logger.js');
const clock = '2026-11-25T15:00:00Z';
const execute = (root, script) => run(process.execPath, ['-e', script], {
  env: { ...process.env, CRON_LOG_DIR: root, GEMINI_API_KEY: 'test-gemini-secret-value' },
});
const init = (task) => `const { openCronLog, cronErrorReason } = require(${JSON.stringify(logger)});
  const log = openCronLog(${JSON.stringify(task)}, () => new Date(${JSON.stringify(clock)}));`;

test('서울 날짜, 한국어 UTF-8, 성공과 실패 종료, 비밀값 가림과 보관 범위', async t => {
  const root = await mkdtemp(join(tmpdir(),'od-cron-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  const folder = join(root,'story-ai');
  await mkdir(folder);
  await mkdir(join(folder,'2026-11-19.log'));
  for (const file of ['2026-11-21.log','2026-11-22.log','2026-11-26.log','2026-02-30.log','notes.log']) {
    await writeFile(join(folder,file),'이전 기록\n');
  }
  const execution = await execute(root, init('story-ai') + `
    log.write('발행 간격 미도래 · 마지막 발행일 2026-11-25');
    log.write('Bearer test-gemini-secret-value password=other-value');
    log.finish('건너뜀 · 발행 0건');`);
  await execute(root, init('story-ai') + "log.finish('성공 · 발행 1건');");
  const failed = await execute(root, init('franchise-detail') + `
    log.finish('실패 · ' + cronErrorReason(new Error('private connection password')));
    process.exitCode=1;`).catch(error=>error);
  assert.equal(failed.code,1);
  const current = await readFile(join(folder,'2026-11-26.log'),'utf8');
  assert.match(current,/이전 기록/);
  assert.match(current,/\[2026-11-26 00:00:00 KST\]/);
  assert.match(current,/발행 간격 미도래/);
  assert.match(current,/성공 · 발행 1건/);
  for (const output of [execution.stdout,current,failed.stdout]) {
    assert.doesNotMatch(output,/test-gemini-secret-value|other-value|private connection password/);
  }
  assert.match(await readFile(join(root,'franchise-detail','2026-11-26.log'),'utf8'),/실패 · 실행 오류/);
  assert.deepEqual((await readdir(folder)).sort(),['2026-02-30.log','2026-11-19.log','2026-11-22.log','2026-11-26.log','notes.log']);
});

test('동시에 실행해도 같은 날짜 로그 줄이 모두 유지된다', async t => {
  const root = await mkdtemp(join(tmpdir(),'od-cron-'));
  t.after(() => rm(root,{recursive:true,force:true}));
  await Promise.all(Array.from({length:8},(_,index)=>execute(root, init('franchise-daily')
    + `log.write('동시 실행 ${index}'); log.finish('완료');`)));
  const text = await readFile(join(root,'franchise-daily','2026-11-26.log'),'utf8');
  assert.equal(text.trimEnd().split('\n').length,24);
  for (let index=0; index<8; index++) assert.match(text,new RegExp(`동시 실행 ${index}\\n`));
});
