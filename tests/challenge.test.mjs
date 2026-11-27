// 任务 7：挑战链接编码与解析测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  SHARE_BASE_URL,
  buildChallengeUrl,
  parseSearchParams,
  parseChallenge,
  buildShareText,
} from '../src/core/challenge.js';
import { loadApprovedCards } from '../src/core/cards.js';

const data = JSON.parse(await readFile(new URL('../src/cards.json', import.meta.url), 'utf8'));
const cards = loadApprovedCards(data);
const VERSION = data.version;

// —— 编码 ——
test('合法输入生成契约格式的挑战链接', () => {
  const url = buildChallengeUrl({ cardId: 'p006', choice: 'B', version: VERSION, cards });
  assert.equal(url, `${SHARE_BASE_URL}?p=p006&a=B&v=${VERSION}`);
});

test('白名单外的输入返回 null：题号、选择、版本、题卡列表', () => {
  assert.equal(buildChallengeUrl({ cardId: 'p999', choice: 'B', version: VERSION, cards }), null);
  assert.equal(buildChallengeUrl({ cardId: 'p006', choice: 'D', version: VERSION, cards }), null);
  assert.equal(buildChallengeUrl({ cardId: 'p006', choice: 'b', version: VERSION, cards }), null);
  assert.equal(buildChallengeUrl({ cardId: 'p006', choice: 'B', version: '', cards }), null);
  assert.equal(buildChallengeUrl({ cardId: 'p006', choice: 'B', version: 1, cards }), null);
  assert.equal(buildChallengeUrl({ cardId: 'p006', choice: 'B', version: VERSION }), null);
  assert.equal(buildChallengeUrl({}), null);
});

test('baseUrl 覆盖时不携带原查询串', () => {
  const url = buildChallengeUrl({ cardId: 'p001', choice: 'A', version: VERSION, baseUrl: 'http://localhost:8080/?x=1', cards });
  assert.equal(url, `http://localhost:8080?p=p001&a=A&v=${VERSION}`);
});

// —— 解析 ——
test('query 字符串解析还原三个参数', () => {
  assert.deepEqual(parseSearchParams('?p=p006&a=B&v=1'), { p: 'p006', a: 'B', v: '1' });
  assert.deepEqual(parseSearchParams('p=p001&a=A&v=1'), { p: 'p001', a: 'A', v: '1' });
  assert.deepEqual(parseSearchParams(''), {});
});

test('合法链接可还原题号和选择', () => {
  const url = buildChallengeUrl({ cardId: 'p002', choice: 'C', version: VERSION, cards });
  const search = url.slice(url.indexOf('?'));
  const params = parseSearchParams(search);
  const result = parseChallenge(params, cards, VERSION);
  assert.equal(result.ok, true);
  assert.equal(result.card.id, 'p002');
  assert.equal(result.senderChoice, 'C');
});

test('任一参数错误都降级且不抛异常', () => {
  const cases = [
    {},
    { p: 'p006' },
    { p: 'p006', a: 'B' },
    { a: 'B', v: VERSION },
    { p: 'p999', a: 'B', v: VERSION },   // 伪造题号
    { p: 'p006', a: 'D', v: VERSION },   // 非法选项
    { p: 'p006', a: 'B', v: '99' },      // 版本不匹配
    { p: '../etc/passwd', a: 'B', v: VERSION },
    { p: '<script>', a: 'B', v: VERSION },
  ];
  for (const params of cases) {
    const result = parseChallenge(params, cards, VERSION);
    assert.equal(result.ok, false, JSON.stringify(params));
    assert.ok(typeof result.reason === 'string');
  }
});

test('解析器对垃圾输入不抛未捕获异常', () => {
  assert.equal(parseChallenge(null, cards, VERSION).ok, false);
  assert.equal(parseChallenge('garbage', cards, VERSION).ok, false);
  assert.equal(parseChallenge({ p: 'p006', a: 'B', v: VERSION }, null, VERSION).ok, false);
  assert.equal(parseChallenge({ p: 'p006', a: 'B', v: VERSION }, cards, null).ok, false);
  assert.deepEqual(parseSearchParams('%%%=%zz'), { '%%%': '%zz' });
  assert.deepEqual(parseSearchParams(null), {});
});

// —— 分享文案 ——
test('v0.2 分享文案：拱火开场白 + 题目 + 链接，不含答案（R20）', () => {
  const card = cards.find(c => c.id === 'p006');
  const link = buildChallengeUrl({ cardId: card.id, choice: 'A', version: VERSION, cards });

  const wrongText = buildShareText({ question: card.question, link, outcome: 'wrong' });
  assert.ok(wrongText.includes('我刚在这题上翻车了'));
  assert.ok(wrongText.includes(card.question));
  assert.ok(wrongText.includes(link));

  const correctText = buildShareText({ question: card.question, link, outcome: 'correct' });
  assert.ok(correctText.includes('这题我居然猜对了'));

  for (const text of [wrongText, correctText]) {
    // 不泄露答案与解释
    assert.ok(!text.includes(card.explanation));
    const correctOption = card.options.find(o => o.id === card.answer);
    assert.ok(!text.includes(correctOption.text));
    // 发送者选择不进文案（只允许出现在链接参数里）
    const bodyWithoutLink = text.replace(link, '');
    assert.ok(!bodyWithoutLink.includes('a=A'));
    // 无广告口吻
    assert.ok(!text.includes('快来') && !text.includes('下载') && !text.includes('安装'));
  }
});
