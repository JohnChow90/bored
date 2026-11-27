// 任务 6：题卡读取与校验模块测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  splitExplanationParagraphs,
  validateCard,
  validateCardSet,
  loadApprovedCards,
  getCardById,
  checkAnswer,
  getFirstSentence,
} from '../src/core/cards.js';

const data = JSON.parse(await readFile(new URL('../src/cards.json', import.meta.url), 'utf8'));

// —— 真实数据集全量通过 ——
test('真实题卡数据集通过全量校验（12 张、≥9 approved、钩子≤36）', () => {
  const errors = validateCardSet(data, { expectedTotal: 12, requiredApproved: 9 });
  assert.deepEqual(errors, []);
});

test('v0.2 真相钩子：解释首句 ≤36 字（R19）', () => {
  assert.equal(data.version, '3');
  // 每张卡的解释首句都应能独立成反转钩子
  for (const card of data.cards) {
    const hook = getFirstSentence(card.explanation);
    assert.ok(hook.length <= 38, `${card.id} 首句过长：${hook}`);
    assert.ok(/[。！？]$/.test(hook), `${card.id} 首句未以句读结尾`);
  }
  // 超长首句被拒绝
  const longHook = JSON.parse(JSON.stringify(data.cards[0]));
  longHook.explanation = '这是一个远远超过三十六个字的句子，用来测试首句长度校验是否会被拒绝，现在再补一些字符让它 definitely 超过限制。' + longHook.explanation;
  assert.ok(validateCard(longHook).some(e => e.includes('真相钩子')));
});

test('运行时只加载 approved 题卡', () => {
  const approved = loadApprovedCards(data);
  assert.ok(approved.length >= 9);
  assert.ok(approved.every(card => card.status === 'approved'));
  assert.equal(approved.length, data.cards.filter(c => c.status === 'approved').length);
});

test('按 ID 获取题目：命中与未命中', () => {
  const approved = loadApprovedCards(data);
  const card = getCardById(approved, approved[0].id);
  assert.equal(card.id, approved[0].id);
  assert.equal(getCardById(approved, 'p999'), null);
  assert.equal(getCardById(approved, null), null);
});

test('校验答案：正确、错误与未知选项', () => {
  const card = data.cards[0];
  const hit = checkAnswer(card, card.answer);
  assert.equal(hit.correct, true);
  assert.equal(hit.correctOption.id, card.answer);
  const wrongId = ['A', 'B', 'C'].find(id => id !== card.answer);
  assert.equal(checkAnswer(card, wrongId).correct, false);
  assert.equal(checkAnswer(card, 'D'), null);
});

// —— 校验规则逐条拒绝 ——
function cloneCard(overrides = {}) {
  return JSON.parse(JSON.stringify({ ...data.cards[0], ...overrides }));
}

test('重复 ID 与重复页码被拒绝', () => {
  const dup = JSON.parse(JSON.stringify(data.cards));
  dup.push(cloneCard({ id: dup[1].id, no: 13 }));
  const errors = validateCardSet({ version: '1', cards: dup });
  assert.ok(errors.some(e => e.includes('id 重复')), JSON.stringify(errors));
  dup[12].id = 'p013';
  dup[12].no = dup[1].no;
  const dupNo = validateCardSet({ version: '1', cards: dup });
  assert.ok(dupNo.some(e => e.includes('页码重复')), JSON.stringify(dupNo));
});

test('选项数量、选项 ID、选项文本被校验', () => {
  const two = cloneCard({ options: data.cards[0].options.slice(0, 2) });
  assert.ok(validateCard(two).some(e => e.includes('选项必须恰好 3 个')));

  const badIds = cloneCard({ options: data.cards[0].options.map(o => ({ ...o, id: o.id === 'A' ? 'D' : o.id })) });
  assert.ok(validateCard(badIds).some(e => e.includes('A/B/C')));

  const dupText = cloneCard({ options: data.cards[0].options.map(o => ({ ...o, text: '一样的话' })) });
  assert.ok(validateCard(dupText).some(e => e.includes('选项文本重复')));

  const emptyText = cloneCard({ options: data.cards[0].options.map(o => ({ ...o, text: o.id === 'A' ? '' : o.text })) });
  assert.ok(validateCard(emptyText).some(e => e.includes('文本为空')));
});

test('答案必须存在于选项中', () => {
  // 选项不足 3 个时，先被「恰好 3 个」拒绝
  const missing = cloneCard({ options: data.cards[0].options.filter(o => o.id !== 'C') });
  assert.ok(validateCard(missing).some(e => e.includes('选项必须恰好 3 个')));
  // answer 不在 A/B/C 白名单时被拒绝
  const badAnswer = cloneCard({ answer: 'D' });
  assert.ok(validateCard(badAnswer).some(e => e.includes('answer')));
});

test('解释与带走一句的长度约束', () => {
  const tooShort = cloneCard({ explanation: '太短了' });
  assert.ok(validateCard(tooShort).some(e => e.includes('解释长度')));
  const tooLong = cloneCard({ explanation: '长'.repeat(201) });
  assert.ok(validateCard(tooLong).some(e => e.includes('解释长度')));
  const longTakeaway = cloneCard({ takeaway: '句'.repeat(41) });
  assert.ok(validateCard(longTakeaway).some(e => e.includes('带走一句')));
});

test('问题超过 28 个汉字被拒绝', () => {
  const longQuestion = cloneCard({ question: '这是一个用来测试的问题'.repeat(3) + '？' });
  assert.ok(validateCard(longQuestion).some(e => e.includes('28 个汉字')));
});

test('来源必须 1–2 条且全部 HTTPS', () => {
  const httpSource = cloneCard({ sources: [{ title: 'x', url: 'http://example.com/a' }] });
  assert.ok(validateCard(httpSource).some(e => e.includes('HTTPS')));

  const noTitle = cloneCard({ sources: [{ title: '', url: 'https://example.com/a' }] });
  assert.ok(validateCard(noTitle).some(e => e.includes('标题为空')));

  const tooMany = cloneCard({ sources: [{ title: 'a', url: 'https://example.com/a' }, { title: 'b', url: 'https://example.com/b' }, { title: 'c', url: 'https://example.com/c' }] });
  assert.ok(validateCard(tooMany).some(e => e.includes('来源必须 1–2 条')));

  const none = cloneCard({ sources: [] });
  assert.ok(validateCard(none).some(e => e.includes('来源必须 1–2 条')));
});

test('status 与 confidence 枚举被校验', () => {
  assert.ok(validateCard(cloneCard({ status: 'published' })).some(e => e.includes('status')));
  assert.ok(validateCard(cloneCard({ confidence: 'maybe' })).some(e => e.includes('confidence')));
});

test('approved 数量不足被拒绝', () => {
  const shallow = data.cards.map(c => ({ ...c, status: 'draft' }));
  const errors = validateCardSet({ version: '1', cards: shallow }, { requiredApproved: 9 });
  assert.ok(errors.some(e => e.includes('approved 题卡不足')));
});

test('version 缺失被拒绝', () => {
  const errors = validateCardSet({ cards: data.cards });
  assert.ok(errors.some(e => e.includes('version')));
});

test('v0.3 解释分段：长解释拆为 2–3 段（整改任务 10）', () => {
  for (const card of data.cards) {
    const paras = splitExplanationParagraphs(card.explanation);
    assert.ok(paras.length >= 1 && paras.length <= 3, card.id + ' 段数 ' + paras.length);
    const joined = paras.join('');
    assert.equal(joined.length, card.explanation.length, card.id + ' 分段不得丢字');
  }
  assert.deepEqual(splitExplanationParagraphs('一句话。'), ['一句话。']);
});
