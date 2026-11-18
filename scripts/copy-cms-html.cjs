const { cpSync, existsSync, mkdirSync, readdirSync } = require('node:fs');
const { join, resolve } = require('node:path');

const app = process.argv[2];
if (app !== 'web' && app !== 'api') throw new Error('Expected web or api');

const source = resolve(__dirname, '../pages');
const appRoot = resolve(__dirname, `../apps/${app}`);
const output = app === 'web' ? join(appRoot, '.next/cms-pages') : join(appRoot, 'dist/cms-pages');
if (!existsSync(source)) throw new Error('CMS HTML source directory is missing');

function copyHtml(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (entry.isDirectory()) copyHtml(join(from, entry.name), join(to, entry.name));
    else if (entry.isFile() && /^[A-Za-z0-9_-]+\.html$/.test(entry.name)) cpSync(join(from, entry.name), join(to, entry.name));
  }
}

copyHtml(source, output);
if (app === 'web' && existsSync(join(appRoot, '.next/standalone'))) {
  copyHtml(source, join(appRoot, '.next/standalone/cms-pages'));
}
