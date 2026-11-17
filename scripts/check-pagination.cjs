const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../apps/web/src');
const shared = path.join(root, 'components/Pagination.tsx');
const problems = [];

function inspect(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) { inspect(file); continue; }
    if (!entry.name.endsWith('.tsx') || file === shared) continue;
    const source = fs.readFileSync(file, 'utf8');
    if (/admin-business-pagination|\{\s*page\s*\}\s*\/\s*\{\s*(?:totalPages|Math\.max\()/m.test(source)) problems.push(`${path.relative(root, file)}: 텍스트형 페이지네이션`);
    if (/function\s+paginationItems\s*\(|(?:function|const)\s+\w*Pagination\s*[=(]/m.test(source)) problems.push(`${path.relative(root, file)}: 별도 페이지네이션 구현`);
  }
}

inspect(path.join(root, 'app'));
inspect(path.join(root, 'components'));
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }
else console.log('공유 페이지네이션 검사 통과');
