// Breaks a small plan in every way plan.mjs should catch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { coverage, parse, problems, ready, specItems } from './plan.mjs';

const task = (id, over = {}) => {
  const row = { Story: 'As a tester, I want this', Spec: 'Lint', Needs: 'none', Owns: `\`orbo/${id}.mjs\``, Edits: 'none', Size: 'S', Proof: 'stand-in', Status: 'todo', ...over };
  return `## ${id} A task\n\n| | |\n| --- | --- |\n${Object.entries(row).map(([k, v]) => `| ${k} | ${v} |`).join('\n')}\n\n### Build\n\n1. Do it.\n\n### Tests\n\n- One.\n\n### Done when\n\n- [ ] It works\n\n### Watch out for\n\n- Nothing.\n`;
};
const SPEC = ['Lint', 'Lint > orbo lint'];
const COVER = (v = 'T1, T2') => new Map([['Lint', v], ['Lint > orbo lint', 'T1']]);
const THERE = ['orbo/old.mjs'];
const check = (text, items = SPEC, cover = COVER()) => problems(parse(`# Step\n\n${text}`, 'step-x.md'), items, cover, (p) => THERE.includes(p));
const two = (a, b) => task('T1', a) + task('T2', b);

test('a sound plan has no problems', () => assert.deepEqual(check(two({}, { Needs: 'T1', Edits: '`orbo/T1.mjs` (adds a call to `lint()`)' })), []));

test('a file that exists can be edited, and a file name in brackets is no path', () => assert.deepEqual(check(two({}, { Edits: '`orbo/old.mjs` (adds `new.json`, and a call to `lint()` in `other.mjs`)' })), []));

const broken = {
  'a missing field': [two({ Story: '' }, {}), /T1: has no Story/],
  'a value that is not allowed': [two({ Size: 'huge' }, {}), /Size is "huge"/],
  'a missing part': [two({}, {}).replace('### Tests', '### Test'), /has no "Tests" part/],
  'nothing to tick': [two({}, {}).replace('- [ ] It works', 'It works'), /no boxes to tick/],
  'a number used twice': [two({}, {}) + task('T1', { Owns: '`other.mjs`' }), /used twice/],
  'a need that does not exist': [two({}, { Needs: 'T9' }), /needs T9/],
  'a circle': [two({ Needs: 'T2' }, { Needs: 'T1' }), /goes round in a circle/],
  'a section the spec does not have': [two({ Spec: 'Lint; Lost' }, {}), /no section "Lost"/],
  'one file with two owners': [two({}, { Owns: '`orbo/T1.mjs`', Needs: 'T1' }), /both own orbo\/T1.mjs/],
  'a file inside a folder someone owns': [two({ Owns: '`orbo/rules/`' }, { Owns: '`orbo/rules/a.mjs`' }), /both own orbo\/rules\/a.mjs/],
  'an edit in a file that nobody made yet': [two({}, { Edits: '`orbo/lost.mjs` (one line)' }), /T2: edits orbo\/lost.mjs, which no task before it makes/],
  'an edit in a file whose maker is not waited for': [two({}, { Edits: '`orbo/T1.mjs` (one line)' }), /T2: edits orbo\/T1.mjs, which no task before it makes/],
  'two tasks that would change one file at once': [two({}, { Edits: '`orbo/T1.mjs` (one line)' }), /could run together/],
};
for (const [name, [text, expected]] of Object.entries(broken)) test(`catches ${name}`, () => assert.match(check(text).join('\n'), expected));

test('catches gaps between the plan and the spec', () => {
  const plan = two({}, {});
  assert.match(check(plan, [...SPEC, 'Lint > orbo gate']).join('\n'), /no line for "Lint > orbo gate"/);
  assert.match(check(plan, ['Lint']).join('\n'), /not in the spec/);
  assert.match(check(plan, SPEC, COVER('T1, T2, T7')).join('\n'), /names T7/);
  assert.match(check(plan, SPEC, COVER('T1')).join('\n'), /T2 builds nothing/);
});

test('lists only tasks whose needs are done', () => {
  const ids = (text) => ready(parse(text, 'step-x.md')).map((t) => t.id);
  assert.deepEqual(ids(two({}, { Needs: 'T1' })), ['T1']);
  assert.deepEqual(ids(two({ Status: 'done' }, { Needs: 'T1' })), ['T2']);
});

test('reads headings, table rows and numbered items from the spec', () => {
  const spec = '# Top\n## One\n| A | B |\n| --- | --- |\n| `orbo x\\|y` | text |\n\n1. First\n```\n## not a heading\n```\n### Two\n';
  assert.deepEqual(specItems(spec), ['One', 'One > orbo x|y', 'One > 1', 'Two']);
  assert.deepEqual([...coverage('| Part of the spec | Built by |\n| --- | --- |\n| One > orbo x\\|y | T1 |\n')], [['One > orbo x|y', 'T1']]);
});
