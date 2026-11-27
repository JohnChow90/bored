// 挑战链接契约（开发计划 §六）：
//   https://pingyeai.cn/bored?p=<cardId>&a=<senderChoice>&v=<contentVersion>
// 纯逻辑模块：无 DOM / 网络。任一参数无效时返回降级信号（ok:false），绝不抛未捕获异常。

export const SHARE_BASE_URL = 'https://pingyeai.cn/bored/';
export const VALID_CHOICES = ['A', 'B', 'C'];

export function isValidCardId(id) {
  return typeof id === 'string' && /^p\d{3}$/.test(id);
}

// 生成挑战链接。输入不合法返回 null。
// cards 为运行时 approved 题卡列表（必传）：题目 ID 必须在白名单内。
export function buildChallengeUrl({ cardId, choice, version, baseUrl = SHARE_BASE_URL, cards } = {}) {
  if (!isValidCardId(cardId)) return null;
  if (!VALID_CHOICES.includes(choice)) return null;
  if (typeof version !== 'string' || version.length === 0) return null;
  if (!Array.isArray(cards) || !cards.some(card => card && card.id === cardId)) return null;
  // 保留调用方给的路径形式（含尾斜杠）：网页端依赖目录形式解析相对资源
  const base = String(baseUrl).split(/[?#]/)[0];
  return `${base}?p=${encodeURIComponent(cardId)}&a=${encodeURIComponent(choice)}&v=${encodeURIComponent(version)}`;
}

// 解析 query 字符串（网页端使用）。输入异常时返回空对象，不抛异常。
export function parseSearchParams(search) {
  const params = {};
  if (typeof search !== 'string' || search.length === 0) return params;
  const query = search.startsWith('?') ? search.slice(1) : search;
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const eq = pair.indexOf('=');
    const rawKey = eq === -1 ? pair : pair.slice(0, eq);
    const rawVal = eq === -1 ? '' : pair.slice(eq + 1);
    try {
      params[decodeURIComponent(rawKey)] = decodeURIComponent(rawVal);
    } catch {
      params[rawKey] = rawVal; // 编码非法：保留原值，交给白名单校验拒绝
    }
  }
  return params;
}

// 校验挑战参数。cards 必须是运行时 approved 题卡列表，version 为当前内容版本。
// 任何无效情形都返回 { ok: false, reason }，由调用方降级为随机题。
export function parseChallenge(params, cards, version) {
  if (!params || typeof params !== 'object') return { ok: false, reason: 'missing' };
  const { p, a, v } = params;
  if (typeof p !== 'string' || typeof a !== 'string' || typeof v !== 'string') {
    return { ok: false, reason: 'missing' };
  }
  if (p === '' || a === '' || v === '') return { ok: false, reason: 'missing' };
  if (v !== version) return { ok: false, reason: 'version' };
  const card = getCardSafe(cards, p);
  if (!card) return { ok: false, reason: 'card' };
  if (!VALID_CHOICES.includes(a)) return { ok: false, reason: 'choice' };
  return { ok: true, card, senderChoice: a };
}

function getCardSafe(cards, id) {
  if (!Array.isArray(cards)) return null;
  return cards.find(card => card && card.id === id) || null;
}

// 分享文案模板（v0.2 口径表冻结版，R20：拱火，不像广告）。
// 按发送者作答结果切换开场白；均不含正确答案、解释或发送者选择（选择只进链接参数 a）。
export const SHARE_OPENERS = {
  wrong: '我刚在这题上翻车了。你一眼能看出来吗？',
  correct: '这题我居然猜对了。你未必。',
};

export function buildShareText({ question, link, outcome = 'wrong' } = {}) {
  const opener = SHARE_OPENERS[outcome] || SHARE_OPENERS.wrong;
  return [
    opener,
    '',
    question,
    '',
    `→ ${link}`,
  ].join('\n');
}
