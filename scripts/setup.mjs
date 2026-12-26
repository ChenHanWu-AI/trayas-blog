import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';

if (process.argv.includes('--help')) {
  console.log(
    'npm run setup [-- --en]\n首次配置站点，确认后保存。\nConfigure a new site. Confirm to save, or press Enter at the final prompt to cancel.',
  );
  process.exit(0);
}
const file = 'site.config.mjs';
const source = readFileSync(file, 'utf8');
const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
const lines = input[Symbol.asyncIterator]();
async function ask(label) {
  process.stdout.write(label + ' > ');
  const { value, done } = await lines.next();
  if (done) throw new Error('Input closed / 输入中断');
  return value.trim();
}

async function setup() {
  // Only the shipped template is safe to replace without a manual merge.
  const defaults = {
    url: 'https://example.com',
    name: 'Trayas AI',
    author: 'Trayas',
    logo: '/brand/logo-lockup.webp',
    zh: '从算力到模型，从上下文到 Harness —— 一个工程师视角的 AI 分层笔记。',
    en: 'From compute to models, from context to harness — an engineer’s notes on building AI agents.',
  };
  const lines = source.split(/\r?\n/);
  if (
    !Object.entries(defaults).every(([key, value]) =>
      lines.some((line) => line.replace(/\s+\/\/.*$/, '').trimEnd() === '  ' + key + ": '" + value + "',"),
    )
  ) {
    throw new Error(
      'Already configured. Edit site.config.mjs directly. / 已配置，请直接编辑 site.config.mjs',
    );
  }
  const en = process.argv.includes('--en');
  const fields = en
    ? {
        url: 'Site origin (https://notes.example.org)',
        name: 'Site name',
        author: 'Author',
        zh: 'Chinese description',
        en: 'English description',
      }
    : {
        url: '站点域名（含协议，例如 https://notes.example.org）',
        name: '站名',
        author: '署名',
        zh: '中文简介',
        en: '英文简介',
      };
  const values = {};
  for (const [key, label] of Object.entries(fields)) {
    const value = await ask(label);
    if (!value) throw new Error('Required / 必填项 ' + label);
    if (key === 'url') {
      if (!/^https?:\/\/[^\\/?#\s@]+\/?$/i.test(value))
        throw new Error('Expected an origin such as https://notes.example.org / 域名不能包含路径或凭据');
      const u = new URL(value);
      if (
        !['https:', 'http:'].includes(u.protocol) ||
        u.username ||
        u.password ||
        u.pathname !== '/' ||
        u.href !== u.origin + '/' ||
        u.hostname === 'example.com'
      )
        throw new Error('Use your own HTTP(S) origin only / 请使用自己的域名，不含路径或参数');
      values.url = u.origin;
    } else values[key] = value;
  }
  values.logo = '';
  let next = source;
  for (const [key, value] of Object.entries(values)) {
    const pattern = new RegExp('^  ' + key + ": '(?:[^'\\\\\\r\\n]|\\\\.)*',", 'gm');
    if (next.match(pattern)?.length !== 1) throw new Error('Custom config / 请手动配置 ' + key);
    next = next.replace(pattern, () => '  ' + key + ': ' + JSON.stringify(value) + ',');
  }
  console.table(values);
  const confirm = await ask(en ? 'Use text logo and save? [y/N]' : '使用文字标志并保存？[y/N]');
  if (!/^y(es)?$/i.test(confirm)) return console.log('Cancelled / 已取消');
  if (readFileSync(file, 'utf8') !== source) throw new Error('Config changed / 配置已变化');
  const temp = file + '.' + process.pid + '.tmp';
  writeFileSync(temp, next, { flag: 'wx' });
  try {
    renameSync(temp, file);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
  console.log('Saved / 已保存 → npm run dev');
}

try {
  await setup();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  input.close();
}
