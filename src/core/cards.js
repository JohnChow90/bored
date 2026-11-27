// 题卡数据契约：读取、校验与答案判定（开发计划 §五 + docs/cards-schema.md）。
// 纯逻辑模块：不使用 DOM、网络或浏览器专属 API，插件 / 网页 / Node 测试三端共用。

export const OPTION_IDS = ['A', 'B', 'C'];
export const STATUSES = ['draft', 'approved'];
export const CONFIDENCE_LEVELS = ['confirmed', 'multi_factor', 'contested'];

export function nonEmptyString(value) {
  return typeof value === 'string' && value.length > 0;
}

// 汉字计数（问题 ≤28 个汉字）
export function cjkCount(text) {
  const matches = String(text).match(/[\u3400-\u9fff\uf900-\ufaff]/g);
  return matches ? matches.length : 0;
}

// 去空白后的字符数（解释 120–200、带走一句 ≤40、真相钩子 ≤36）
export function visibleLength(text) {
  return String(text).replace(/\s/g, '').length;
}

// v0.2 真相钩子：解释的第一句（到第一个句号/叹号/问号为止），≤36 字（R19）
export function getFirstSentence(text) {
  const match = String(text).match(/^[^。！？]*[。！？]/);
  return match ? match[0] : String(text);
}

// v0.3 整改任务 10：长解释按句切分为 2–3 个短段，避免文字墙（纯函数，双端共用）
export function splitExplanationParagraphs(text) {
  const sentences = String(text).match(/[^。！？]+[。！？]/g) || [String(text)];
  if (sentences.length === 1) return [sentences[0]];
  const perGroup = Math.ceil(sentences.length / 3);
  const paragraphs = [];
  for (let i = 0; i < sentences.length; i += perGroup) {
    paragraphs.push(sentences.slice(i, i + perGroup).join(''));
  }
  return paragraphs;
}

export function isHttpsUrl(url) {
  return typeof url === 'string' && /^https:\/\/[^\s]+$/i.test(url);
}

export function validateCard(card) {
  if (!card || typeof card !== 'object' || Array.isArray(card)) return ['题卡不是对象'];
  const errors = [];

  if (!/^p\d{3}$/.test(card.id || '')) errors.push(`id 非法：${card.id}`);
  if (!Number.isInteger(card.no) || card.no < 1) errors.push('no 必须为正整数');
  if (!nonEmptyString(card.category)) errors.push('category 为空');

  if (!nonEmptyString(card.question)) {
    errors.push('question 为空');
  } else if (cjkCount(card.question) > 28) {
    errors.push(`问题超过 28 个汉字（当前 ${cjkCount(card.question)}）`);
  }

  if (!Array.isArray(card.options) || card.options.length !== 3) {
    errors.push('选项必须恰好 3 个');
  } else {
    const ids = card.options.map(o => o.id);
    if ([...ids].sort().join('') !== 'ABC') errors.push('选项 id 必须是 A/B/C');
    if (new Set(card.options.map(o => o.text)).size !== 3) errors.push('选项文本重复');
    card.options.forEach(o => {
      if (!nonEmptyString(o.text)) errors.push(`选项 ${o.id} 文本为空`);
    });
    if (!OPTION_IDS.includes(card.answer)) errors.push('answer 必须是 A/B/C');
    else if (!card.options.some(o => o.id === card.answer)) errors.push('answer 不在选项中');
  }

  const explanationLen = visibleLength(card.explanation || '');
  if (explanationLen < 120 || explanationLen > 200) {
    errors.push(`解释长度 ${explanationLen}，要求 120–200`);
  }
  const hookLen = visibleLength(getFirstSentence(card.explanation || ''));
  if (hookLen > 36) {
    errors.push(`真相钩子（解释首句）长度 ${hookLen}，要求 ≤36（R19）`);
  }
  const takeawayLen = visibleLength(card.takeaway || '');
  if (takeawayLen < 1 || takeawayLen > 40) {
    errors.push(`带走一句长度 ${takeawayLen}，要求 1–40`);
  }

  if (!CONFIDENCE_LEVELS.includes(card.confidence)) errors.push('confidence 非法');
  if (!STATUSES.includes(card.status)) errors.push('status 必须是 draft 或 approved');

  if (!Array.isArray(card.sources) || card.sources.length < 1 || card.sources.length > 2) {
    errors.push('来源必须 1–2 条');
  } else {
    card.sources.forEach((source, i) => {
      if (!nonEmptyString(source.title)) errors.push(`来源 ${i + 1} 标题为空`);
      if (!isHttpsUrl(source.url)) errors.push(`来源 ${i + 1} 不是 HTTPS URL`);
    });
  }

  return errors;
}

// 构建期全量校验。expectedTotal / requiredApproved 由调用方传入
// （发布数据集为 12 张、至少 9 张 approved；测试夹具可放宽）。
export function validateCardSet(data, { expectedTotal = null, requiredApproved = 0 } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return ['数据不是对象'];
  const errors = [];

  if (!nonEmptyString(data.version)) errors.push('version 必须为非空字符串');
  if (!Array.isArray(data.cards) || data.cards.length === 0) {
    errors.push('cards 必须为非空数组');
    return errors;
  }
  if (expectedTotal !== null && data.cards.length !== expectedTotal) {
    errors.push(`题卡数量应为 ${expectedTotal}，实际 ${data.cards.length}`);
  }

  const seenIds = new Set();
  const seenNos = new Set();
  let approvedCount = 0;

  for (const card of data.cards) {
    const tag = card && typeof card === 'object' ? card.id || '(无id)' : '(非法项)';
    for (const err of validateCard(card)) errors.push(`${tag}: ${err}`);
    if (card && typeof card === 'object') {
      if (seenIds.has(card.id)) errors.push(`id 重复：${card.id}`);
      if (seenNos.has(card.no)) errors.push(`页码重复：${card.no}`);
      seenIds.add(card.id);
      seenNos.add(card.no);
      if (card.status === 'approved') approvedCount += 1;
    }
  }

  if (approvedCount < requiredApproved) {
    errors.push(`approved 题卡不足：需要 ${requiredApproved}，实际 ${approvedCount}`);
  }

  return errors;
}

// 运行时入口：只加载 approved 题卡，draft 永不进入运行时
export function loadApprovedCards(data) {
  if (!data || !Array.isArray(data.cards)) return [];
  return data.cards.filter(card => card && card.status === 'approved');
}

export function getCardById(cards, id) {
  if (!Array.isArray(cards) || typeof id !== 'string') return null;
  return cards.find(card => card.id === id) || null;
}

// 判定答案。返回 null 表示输入不合法；否则给出双方选项对象与对错。
export function checkAnswer(card, optionId) {
  if (!card || !Array.isArray(card.options) || typeof optionId !== 'string') return null;
  const chosen = card.options.find(option => option.id === optionId) || null;
  const correct = card.options.find(option => option.id === card.answer) || null;
  if (!chosen || !correct) return null;
  return { correct: chosen.id === card.answer, chosen, correctOption: correct };
}
