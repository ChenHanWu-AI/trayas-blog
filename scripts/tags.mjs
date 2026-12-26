import { readFileSync } from 'node:fs';

const pairs = JSON.parse(readFileSync('src/data/tag-pairs.json', 'utf8'));
const query = process.argv.slice(2).join(' ').trim().toLowerCase();
const matches = pairs.filter((pair) => pair.some((tag) => tag.toLowerCase().includes(query)));
if (!matches.length) {
  console.error('No match / 未找到，请检查 src/data/tag-pairs.json');
  process.exitCode = 1;
}
for (const [zh, en] of matches) console.log(zh + ' → ' + en);
