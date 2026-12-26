import assert from 'node:assert/strict';
import { feedHtml } from '../src/lib/feed.mjs';

for (const prefix of ['', '/en']) {
  const origin = 'https://notes.example.org';
  const article = origin + prefix + '/compute/demo/';
  const check = (input, expected) => assert.equal(feedHtml(input, article), expected);
  check('<a href="/about/">About</a>', '<a href="' + origin + '/about/">About</a>');
  check("<img src='../pic.png'>", '<img src="' + origin + prefix + '/compute/pic.png">');
  check('<a href="#intro">Intro</a>', '<a href="' + article + '#intro">Intro</a>');
  check('<video poster="//cdn.example.org/p"></video>', '<video poster="https://cdn.example.org/p"></video>');
  for (const literal of [
    '<code>href="/demo/"</code>',
    '<a href="mailto:a@example.org">Mail</a>',
    '<img data-src="/placeholder">',
    '<a href="https://docs.example.org/?x=1&amp;y=2">Docs</a>',
  ])
    check(literal, literal);
}
console.log('RSS fragment checks passed');
