// BORED v0.2 插件弹窗逻辑（任务 9–11）。
// 鉴定所口径：CASE 档案编号 + 反转钩子先行的揭晓 + 拱火分享文案。
// 只依赖共享核心模块与本地 cards.json；无网络请求。所有文本 textContent 写入。

import { loadApprovedCards, checkAnswer, getFirstSentence, splitExplanationParagraphs, isHttpsUrl } from './core/cards.js';
import { buildChallengeUrl, buildShareText } from './core/challenge.js';
import { pickNext } from './core/random.js';
import { detectStorage, loadState, saveState } from './core/state.js';

const storage = detectStorage();

const els = {
  caseTag: document.getElementById('case-tag'),
  question: document.getElementById('view-question'),
  qText: document.getElementById('q-text'),
  qCat: document.getElementById('q-cat'),
  qOptions: document.getElementById('q-options'),
  revealed: document.getElementById('view-revealed'),
  verdict: document.getElementById('r-verdict'),
  rChar: document.getElementById('r-char'),
  hook: document.getElementById('r-hook'),
  rChoices: document.getElementById('r-choices'),
  rExplanation: document.getElementById('r-explanation'),
  rTakeaway: document.getElementById('r-takeaway'),
  rSources: document.getElementById('r-sources'),
  share: document.getElementById('view-share'),
  sText: document.getElementById('s-text'),
  sLink: document.getElementById('s-link'),
  sFeedback: document.getElementById('s-feedback'),
  error: document.getElementById('view-error'),
  eTitle: document.getElementById('e-title'),
  eText: document.getElementById('e-text'),
};

const buttons = {
  next: document.getElementById('btn-next'),
  share: document.getElementById('btn-share'),
  copy: document.getElementById('btn-copy'),
  back: document.getElementById('btn-back'),
  retry: document.getElementById('btn-retry'),
};

let cards = [];
let version = null;
let appState = null;
let currentCard = null;
let currentChoice = null;
let currentCorrect = false;

function show(view, { animate = false } = {}) {
  for (const section of [els.question, els.revealed, els.share, els.error]) {
    section.hidden = section !== view;
    section.classList.toggle('entering', section === view && animate);
  }
}

function setCaseTag(card) {
  els.caseTag.textContent = card ? `CASE ${String(card.no).padStart(3, '0')}` : 'CASE ---';
}

// —— 问题态 ——
function renderQuestion(card) {
  currentCard = card;
  currentChoice = null;
  currentCorrect = false;
  setCaseTag(card);
  els.qCat.textContent = card.category;
  els.qText.textContent = card.question;
  els.qOptions.replaceChildren();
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
    els.qOptions.append(button);
  }
  show(els.question, { animate: true });
}

// —— 作答与鉴定揭晓 ——
function choose(optionId) {
  const result = checkAnswer(currentCard, optionId);
  if (!result) return showError('档案异常，请重试。');
  currentChoice = optionId;
  currentCorrect = result.correct;
  const seen = new Set(appState.seenIds);
  seen.add(currentCard.id);
  appState = {
    ...appState,
    seenIds: [...seen],
    lastId: currentCard.id,
    usageCount: (appState.usageCount || 0) + 1,
  };
  saveState(storage, appState);
  renderRevealed(result);
}

function renderRevealed(result) {
  const { correct, chosen, correctOption } = result;
  els.verdict.textContent = correct ? '鉴定结果：你居然猜对了' : '鉴定结果：你被骗了';
  els.verdict.className = `chip ${correct ? 'win' : 'fail'}`;
  els.rChar.src = correct ? 'pixel/char-win.png' : 'pixel/char-fail.png';
  els.rChar.alt = correct ? '鉴定官得意' : '鉴定官翻车';

  // R19：真相钩子（解释首句 ≤36 字）先打脸，再上证据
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
  const rows = [
    ['你的鉴定', chosen, 'me'],
    ['真相', correctOption, 'truth'],
  ];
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

// —— 分享态（R20：拱火文案，结果感知）——
function openShare() {
  const url = buildChallengeUrl({
    cardId: currentCard.id,
    choice: currentChoice,
    version,
    cards,
  });
  if (!url) return showError('生成挑战链接失败，请重试。');
  const text = buildShareText({
    question: currentCard.question,
    link: url,
    outcome: currentCorrect ? 'correct' : 'wrong',
  });
  els.sText.textContent = text;
  els.sLink.textContent = url;
  els.sFeedback.textContent = '';
  els.sFeedback.className = 'feedback';
  show(els.share, { animate: true });
  els.sLink.focus();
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
  const payload = els.sText.textContent;
  let ok = false;
  try {
    await navigator.clipboard.writeText(payload);
    ok = true;
  } catch {
    ok = legacyCopy(payload);
  }
  if (ok) {
    els.sFeedback.textContent = '已装进口袋，去丢给朋友吧。';
    els.sFeedback.className = 'feedback ok';
  } else {
    els.sFeedback.textContent = '复制失败了，长按选中下面的链接手动复制。';
    els.sFeedback.className = 'feedback fail';
    els.sLink.focus();
  }
}

// —— 错误态 ——
function showError(message) {
  els.eText.textContent = message || '档案加载失败，请稍后再试。';
  show(els.error);
  els.eTitle.focus();
}

// —— 下一案 ——
function nextCard() {
  const { card, state } = pickNext(cards, appState);
  appState = { ...state, lastOpenedAt: Date.now() };
  saveState(storage, appState);
  if (!card) return showError('档案加载失败，请稍后再试。');
  renderQuestion(card);
}

// —— 启动 ——
async function init() {
  try {
    const response = await fetch('./cards.json');
    const data = await response.json();
    version = data.version;
    cards = loadApprovedCards(data);
  } catch {
    return showError('档案加载失败，请稍后再试。');
  }
  if (!cards.length) return showError('档案柜是空的，请更新题卡数据。');
  appState = await loadState(storage);
  nextCard();
}

buttons.next.addEventListener('click', nextCard);
buttons.share.addEventListener('click', openShare);
buttons.copy.addEventListener('click', copyShare);
buttons.back.addEventListener('click', () => {
  if (currentCard && currentChoice) {
    const result = checkAnswer(currentCard, currentChoice);
    if (result) return renderRevealed(result);
  }
  nextCard();
});
buttons.retry.addEventListener('click', init);

init();
