// 任务 8：随机选题测试
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pickNext } from '../src/core/random.js';
import { loadApprovedCards } from '../src/core/cards.js';

const data = JSON.parse(await readFile(new URL('../src/cards.json', import.meta.url), 'utf8'));
const cards = loadApprovedCards(data);

test('构造已看列表后连续调用 100 次不出现相邻重复', () => {
  let state = { seenIds: [], lastId: null };
  let previousId = null;
  for (let i = 0; i < 100; i += 1) {
    const { card, state: next } = pickNext(cards, state);
    assert.ok(card, `第 ${i + 1} 次应返回题卡`);
    assert.notEqual(card.id, previousId, '不连续重复当前题');
    previousId = card.id;
    state = next;
  }
});

test('优先从未看过的题中选择', () => {
  const allIds = cards.map(c => c.id);
  const seenIds = allIds.filter(id => id !== 'p003');
  // 用恒返 0 的退化 rng：若池是全部题目会拿到第一张；只有未看池正确时才会拿到 p003
  const { card, reset } = pickNext(cards, { seenIds, lastId: 'p012' }, () => 0);
  assert.equal(reset, false);
  assert.equal(card.id, 'p003');
});

test('不连续重复：退化 rng 下也不与上一题相同', () => {
  let state = { seenIds: [], lastId: null };
  let previousId = null;
  for (let i = 0; i < 50; i += 1) {
    const { card, state: next } = pickNext(cards, state, () => 0);
    assert.notEqual(card.id, previousId);
    previousId = card.id;
    state = next;
  }
});

test('全部看完后重新洗牌：reset 为真且不重复上一题', () => {
  const allIds = cards.map(c => c.id);
  const { card, reset, state } = pickNext(cards, { seenIds: allIds, lastId: 'p001' });
  assert.equal(reset, true);
  assert.notEqual(card.id, 'p001');
  assert.deepEqual(state.seenIds, [card.id]);
  assert.equal(state.lastId, card.id);
});

test('状态更新：seenIds 收录所选题目', () => {
  const { card, state } = pickNext(cards, { seenIds: [], lastId: null });
  assert.ok(state.seenIds.includes(card.id));
  assert.equal(state.lastId, card.id);
});

test('空题卡列表返回空结果且不抛异常', () => {
  const { card } = pickNext([], {});
  assert.equal(card, null);
});
