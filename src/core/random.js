// 随机选题策略（开发计划 §八）：
//   1. 优先从本轮未看过的题中选择；
//   2. 不连续重复当前题；
//   3. 全部看完后重新洗牌（清空已看，重新开始）。
// rng 可注入，单元测试可构造确定序列。

export function pickNext(cards, state = {}, rng = Math.random) {
  if (!Array.isArray(cards) || cards.length === 0) {
    return { card: null, reset: false, state: { seenIds: [], lastId: null, ...state } };
  }

  const ids = cards.map(card => card.id);
  const seen = new Set(Array.isArray(state.seenIds) ? state.seenIds.filter(id => ids.includes(id)) : []);
  const lastId = typeof state.lastId === 'string' ? state.lastId : null;

  let unseen = ids.filter(id => !seen.has(id));
  let reset = false;

  if (unseen.length === 0) {
    // 全部看完：重新洗牌，清空已看
    seen.clear();
    unseen = [...ids];
    reset = true;
  }

  let pool = unseen;
  if (pool.length > 1 && lastId && pool.includes(lastId)) {
    pool = pool.filter(id => id !== lastId);
  }

  const index = Math.floor(rng() * pool.length);
  const safeIndex = Number.isFinite(index) ? Math.min(Math.max(index, 0), pool.length - 1) : 0;
  const pickedId = pool[safeIndex];

  seen.add(pickedId);

  return {
    card: cards.find(card => card.id === pickedId),
    reset,
    state: { ...state, seenIds: [...seen], lastId: pickedId },
  };
}
