// BORED v0.2 挑战网页逻辑（任务 12–14）。
// 接收情景：「有人给你塞了一张 BORED 卡」；揭晓先反转钩子，再证据；二次分享拱火文案。
// 依赖共享核心模块；无网络请求（cards.json 为本地静态文件）。

import { loadApprovedCards, checkAnswer, getFirstSentence, splitExplanationParagraphs, isHttpsUrl } from './core/cards.js';
import { parseSearchParams, parseChallenge, buildChallengeUrl, buildShareText } from './core/challenge.js';
import { pickNext } from './core/random.js';
import { detectStorage, loadState, saveState } from './core/state.js';

const storage = detectStorage();

const els = {
  caseTag: document.getElementById('case-tag'),
  catChip: document.getElementById('q-cat'),
  challenge: document.getElementById('view-challenge'),
  kicker: document.getElementById('c-kicker'),
  question: document.getElementById('c-question'),
  options: document.getElementById('c-options'),
  revealed: document.getElementById('view-revealed'),
  verdict: document.getElementById('r-verdict'),
  rChar: document.getElementById('r-char'),
  hook: document.getElementById('r-hook'),
  rChoices: document.getElementById('r-choices'),
  rExplanation: document.getElementById('r-explanation'),
  rTakeaway: document.getElementById('r-takeaway'),
  rSources: document.getElementById('r-sources'),
  ownShare: document.getElementById('view-own-share'),
  oText: document.getElementById('o-text'),
  oLink: document.getElementById('o-link'),
  oFeedback: document.getElementById('o-feedback'),
  oTitle: document.getElementById('o-title'),
};

const buttons = {
  reshare: document.getElementById('btn-reshare'),
  back: document.getElementById('btn-back'),
  copy: document.getElementById('btn-copy'),
};

let currentCard = null;
let senderChoice = null; // 作答前只保存在内存，不渲染
let myChoice = null;
let myCorrect = false;
let isFallback = false;
let version = null;
let cards = [];

function show(view, { animate = false } = {}) {
  for (const section of [els.challenge, els.revealed, els.ownShare]) {
    section.hidden = section !== view;
    section.classList.toggle('entering', section === view && animate);
  }
}

function setCaseTag(card) {
  els.caseTag.textContent = card ? `CASE ${String(card.no).padStart(3, '0')}` : 'CASE ---';
}

// —— 挑战态 ——
function renderChallenge(card, { fallback = false } = {}) {
  currentCard = card;
  myChoice = null;
  myCorrect = false;
  isFallback = fallback;
  setCaseTag(card);
  els.catChip.textContent = card.category;
  els.kicker.textContent = fallback
    ? '这张卡没带完整档案，随机给你开一案。'
    : '有人给你塞了一张 BORED 卡，先猜，不告诉你 TA 选了啥。';
  els.question.textContent = card.question;
  els.options.replaceChildren();
  for (const option of card.options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'option';
    const letter = document.createElement('span');
    letter.className = 'letter';
    letter.textContent = option.id;
    const text = document.createElement('span');
    text.textContent = option.text;
    button.append(letter, text);
    button.addEventListener('click', () => choose(option.id));
    els.options.append(button);
  }
  show(els.challenge, { animate: true });
  els.question.focus();
}

// —— 作答与鉴定揭晓 ——
function choose(optionId) {
  const result = checkAnswer(currentCard, optionId);
  if (!result) return renderChallenge(currentCard, { fallback: isFallback });
  myChoice = optionId;
  myCorrect = result.correct;
  recordUsage();
  renderRevealed(result);
}

function recordUsage() {
  loadState(storage).then(state => {
    const seen = new Set(state.seenIds);
    seen.add(currentCard.id);
    return saveState(storage, {
      ...state,
      seenIds: [...seen],
      lastId: currentCard.id,
      usageCount: (state.usageCount || 0) + 1,
    });
  });
}

function renderRevealed(result) {
  const { correct, chosen, correctOption } = result;
  els.verdict.textContent = correct ? '鉴定完毕：你答对了' : '鉴定完毕：你没答对';
  els.verdict.className = `chip ${correct ? 'win' : 'fail'}`;
  els.rChar.src = correct ? 'pixel/char-win.png' : 'pixel/char-fail.png';
  els.rChar.alt = correct ? '鉴定官得意' : '鉴定官翻车';

  const hook = getFirstSentence(currentCard.explanation);
  els.hook.textContent = hook;
  els.hook.className = `hook ${correct ? 'good' : ''}`;
  els.rExplanation.replaceChildren();
  for (const para of splitExplanationParagraphs(currentCard.explanation.slice(hook.length))) {
    const p = document.createElement('p');
    p.className = 'explanation';
    p.textContent = para;
    els.rExplanation.append(p);
  }

  els.rChoices.replaceChildren();
  const rows = [];
  if (senderChoice && !isFallback) {
    const senderOption = currentCard.options.find(option => option.id === senderChoice) || null;
    if (senderOption) {
      rows.push(['朋友的鉴定', senderOption, 'them']);
    }
  }
  rows.push(['你的鉴定', chosen, 'me']);
  rows.push(['真相', correctOption, 'truth']);
  for (const [who, option, tone] of rows) {
    const row = document.createElement('div');
    row.className = 'row';
    const badge = document.createElement('span');
    badge.className = `who ${tone}`;
    badge.textContent = who;
    const text = document.createElement('span');
    text.textContent = `${option.id} · ${option.text}`;
    row.append(badge, text);
    els.rChoices.append(row);
  }

  els.rTakeaway.textContent = currentCard.takeaway;
  els.rSources.replaceChildren();
  for (const source of currentCard.sources) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    if (isHttpsUrl(source.url)) {
      a.href = source.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    a.textContent = source.title;
    li.append(a);
    els.rSources.append(li);
  }
  show(els.revealed, { animate: true });
  els.verdict.focus();
}

// —— 二次分享（R10 + R20）——
function openOwnShare() {
  const url = buildChallengeUrl({
    cardId: currentCard.id,
    choice: myChoice,
    version,
    cards,
  });
  if (!url) return; // 理论不可达：题卡与选择均来自白名单
  els.oText.textContent = buildShareText({
    question: currentCard.question,
    link: url,
    outcome: myCorrect ? 'correct' : 'wrong',
  });
  els.oLink.textContent = url;
  els.oFeedback.textContent = '';
  els.oFeedback.className = 'feedback';
  show(els.ownShare, { animate: true });
  els.oTitle.focus();
}

function legacyCopy(text) {
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

async function copyShare() {
  const payload = els.oText.textContent;
  let ok = false;
  try {
    await navigator.clipboard.writeText(payload);
    ok = true;
  } catch {
    ok = legacyCopy(payload);
  }
  if (ok) {
    els.oFeedback.textContent = '已装进口袋，去丢给朋友吧。';
    els.oFeedback.className = 'feedback ok';
  } else {
    els.oFeedback.textContent = '复制失败了，长按选中下面的链接手动复制。';
    els.oFeedback.className = 'feedback fail';
    els.oLink.focus();
  }
}

// —— 启动 ——
async function init() {
  try {
    const response = await fetch('./cards.json');
    const data = await response.json();
    version = data.version;
    cards = loadApprovedCards(data);
  } catch {
    els.kicker.textContent = '档案柜暂时打不开，请稍后再来。';
    return;
  }
  if (!cards.length || version === null) {
    els.kicker.textContent = '档案柜暂时打不开，请稍后再来。';
    return;
  }

  const params = parseSearchParams(window.location.search);
  const challenge = parseChallenge(params, cards, version);

  if (challenge.ok) {
    senderChoice = challenge.senderChoice;
    renderChallenge(challenge.card);
  } else {
    // 任务 19（v0.1）/R23：题目不存在、版本不匹配、选择值非法 → 随机新案降级
    senderChoice = null;
    const state = await loadState(storage);
    const { card, state: next } = pickNext(cards, state);
    await saveState(storage, { ...next, lastOpenedAt: Date.now() });
    renderChallenge(card, { fallback: true });
  }
}

buttons.reshare.addEventListener('click', openOwnShare);
buttons.back.addEventListener('click', () => {
  const result = checkAnswer(currentCard, myChoice);
  if (result) return renderRevealed(result);
});
buttons.copy.addEventListener('click', copyShare);

init();
