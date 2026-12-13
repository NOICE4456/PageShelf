'use strict';

const PAGE_SIZE = 5;
const DEEPSEEK_ENDPOINT = 'https://api.deepseek.com/chat/completions';
const DEFAULT_DEEPSEEK_MODEL = 'deepseek-chat';
const REPORT_TIMEOUT_MS = 120000;

const els = {
  tabMine: document.getElementById('tabMine'),
  tabCollect: document.getElementById('tabCollect'),
  tabReport: document.getElementById('tabReport'),
  mineCount: document.getElementById('mineCount'),
  viewMine: document.getElementById('viewMine'),
  viewCollect: document.getElementById('viewCollect'),
  viewReport: document.getElementById('viewReport'),
  mineScroll: document.getElementById('mineScroll'),
  historyEmpty: document.getElementById('historyEmpty'),
  entryList: document.getElementById('entryList'),
  goCollectBtn: document.getElementById('goCollectBtn'),
  pager: document.getElementById('pager'),
  totalCount: document.getElementById('totalCount'),
  prevPage: document.getElementById('prevPage'),
  pageInfo: document.getElementById('pageInfo'),
  nextPage: document.getElementById('nextPage'),
  targetCard: document.getElementById('targetCard'),
  targetImg: document.getElementById('targetImg'),
  targetLetter: document.getElementById('targetLetter'),
  targetTitle: document.getElementById('targetTitle'),
  targetHost: document.getElementById('targetHost'),
  targetPill: document.getElementById('targetPill'),
  folderName: document.getElementById('folderName'),
  folderPill: document.getElementById('folderPill'),
  folderBtn: document.getElementById('folderBtn'),
  collectBtn: document.getElementById('collectBtn'),
  collectLabel: document.getElementById('collectLabel'),
  summarizeBtn: document.getElementById('summarizeBtn'),
  summarizeLabel: document.getElementById('summarizeLabel'),
  status: document.getElementById('status'),
  statusTitle: document.getElementById('statusTitle'),
  statusDetail: document.getElementById('statusDetail'),
  statusAction: document.getElementById('statusAction'),
  summaryPlaceholder: document.getElementById('summaryPlaceholder'),
  summaryPlaceholderTitle: document.getElementById('summaryPlaceholderTitle'),
  summaryPlaceholderSub: document.getElementById('summaryPlaceholderSub'),
  summaryLoading: document.getElementById('summaryLoading'),
  summaryError: document.getElementById('summaryError'),
  summaryResult: document.getElementById('summaryResult'),
  summaryBadge: document.getElementById('summaryBadge'),
  summaryBody: document.getElementById('summaryBody'),
  copyBtn: document.getElementById('copyBtn'),
  deleteModal: document.getElementById('deleteModal'),
  deleteFile: document.getElementById('deleteFile'),
  cancelDelete: document.getElementById('cancelDelete'),
  confirmDelete: document.getElementById('confirmDelete'),
  toast: document.getElementById('toast'),
  reportCount: document.getElementById('reportCount'),
  reportHosts: document.getElementById('reportHosts'),
  reportRange: document.getElementById('reportRange'),
  openSettingsBtn: document.getElementById('openSettingsBtn'),
  generateBtn: document.getElementById('generateBtn'),
  generateLabel: document.getElementById('generateLabel'),
  reportPlaceholder: document.getElementById('reportPlaceholder'),
  reportPlaceholderTitle: document.getElementById('reportPlaceholderTitle'),
  reportPlaceholderSub: document.getElementById('reportPlaceholderSub'),
  reportEmptyCta: document.getElementById('reportEmptyCta'),
  reportLoading: document.getElementById('reportLoading'),
  reportLoadingText: document.getElementById('reportLoadingText'),
  reportError: document.getElementById('reportError'),
  reportResult: document.getElementById('reportResult'),
  reportBody: document.getElementById('reportBody'),
  reportFoot: document.getElementById('reportFoot'),
  copyReportBtn: document.getElementById('copyReportBtn'),
  settingsModal: document.getElementById('settingsModal'),
  apiKeyInput: document.getElementById('apiKeyInput'),
  modelInput: document.getElementById('modelInput'),
  cancelSettings: document.getElementById('cancelSettings'),
  saveSettings: document.getElementById('saveSettings'),
};

const OPEN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M9 7h8v8"/></svg>';
const DELETE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7h15"/><path d="M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7"/><path d="m6.5 7 .8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12"/><path d="M10 10.5v6"/><path d="M14 10.5v6"/></svg>';

const state = {
  view: 'mine',
  targetTab: null,
  folderHandle: null,
  folderPermission: 'prompt',
  busy: null,
  history: [],
  page: 0,
  summary: null,
  aiKey: '',
  aiModel: '',
  report: null,
};

let pendingDelete = null;
let lastDeleteFocus = null;
let lastSettingsFocus = null;
let toastTimer = null;

class FriendlyError extends Error {
  constructor(message, detail) {
    super(message);
    this.name = 'FriendlyError';
    this.detail = detail || '';
  }
}

const folderChannel = new BroadcastChannel('suixinji');

init().catch((err) => {
  console.error('[拾阅] 初始化失败', err);
});

async function init() {
  bindEvents();
  await Promise.allSettled([loadFolder(), resolveTarget(), loadHistory(), loadAiSettings(), loadReport()]);
  renderFolder();
  renderTarget();
  renderMine();
  renderSummaryIdle();
  refreshReportStats();
  if (state.report) {
    showReportResult(state.report);
  } else {
    showReportPlaceholder();
  }
  syncActionState();
}

function bindEvents() {
  els.tabMine.addEventListener('click', () => switchView('mine'));
  els.tabCollect.addEventListener('click', () => switchView('collect'));
  els.tabReport.addEventListener('click', () => switchView('report'));
  els.goCollectBtn.addEventListener('click', () => switchView('collect'));
  els.reportEmptyCta.addEventListener('click', () => switchView('collect'));
  els.folderBtn.addEventListener('click', openFolderWindow);
  els.collectBtn.addEventListener('click', collectPage);
  els.summarizeBtn.addEventListener('click', summarizePage);
  els.copyBtn.addEventListener('click', copySummary);
  els.generateBtn.addEventListener('click', generateReport);
  els.copyReportBtn.addEventListener('click', copyReport);
  els.openSettingsBtn.addEventListener('click', openSettings);
  els.cancelSettings.addEventListener('click', closeSettings);
  els.saveSettings.addEventListener('click', saveSettings);
  els.settingsModal.addEventListener('click', (event) => {
    if (event.target === els.settingsModal) closeSettings();
  });
  els.settingsModal.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      saveSettings();
    }
  });
  els.statusAction.addEventListener('click', () => switchView('mine'));
  els.prevPage.addEventListener('click', () => changePage(-1));
  els.nextPage.addEventListener('click', () => changePage(1));
  els.entryList.addEventListener('click', onEntryListClick);
  els.cancelDelete.addEventListener('click', closeDeleteDialog);
  els.confirmDelete.addEventListener('click', confirmDelete);
  els.deleteModal.addEventListener('click', (event) => {
    if (event.target === els.deleteModal) closeDeleteDialog();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!els.settingsModal.hidden) {
      closeSettings();
      return;
    }
    if (!els.deleteModal.hidden) closeDeleteDialog();
  });
  els.targetImg.addEventListener('error', () => {
    els.targetImg.hidden = true;
  });
  folderChannel.addEventListener('message', async (event) => {
    if (event.data && event.data.type === 'folder-changed') {
      await loadFolder();
      renderFolder();
    }
  });
}

/* ---------- 视图切换 ---------- */

function switchView(view) {
  state.view = view;
  for (const tab of document.querySelectorAll('.tab')) {
    const active = tab.dataset.view === view;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
  }
  els.viewMine.hidden = view !== 'mine';
  els.viewCollect.hidden = view !== 'collect';
  els.viewReport.hidden = view !== 'report';
  if (view === 'mine') renderMine();
  if (view === 'report') refreshReportStats();
}

/* ---------- 目标网页 ---------- */

async function resolveTarget() {
  let tab = null;
  try {
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (active && isBindableTab(active)) tab = active;
  } catch (err) {
    console.warn('[拾阅] 查询当前标签页失败', err);
  }
  if (!tab) {
    try {
      const tabs = await chrome.tabs.query({});
      const recent = tabs
        .filter(isBindableTab)
        .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
      tab = recent[0] || null;
    } catch (err) {
      console.warn('[拾阅] 查询标签页列表失败', err);
    }
  }
  state.targetTab = tab;
}

async function safeGetTab(id) {
  try {
    return await chrome.tabs.get(id);
  } catch {
    return null;
  }
}

function isBindableTab(tab) {
  if (!tab || typeof tab.id !== 'number') return false;
  return /^(https?|file):/i.test(tab.url || '');
}

function isProtectedUrl(url) {
  return /^https?:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)\//i.test(url || '');
}

function isPdfUrl(url) {
  return /\.pdf([?#]|$)/i.test(url || '');
}

function unsupportedReason(tab) {
  if (!tab) return 'no-target';
  if (isProtectedUrl(tab.url)) return 'protected';
  if (isPdfUrl(tab.url)) return 'pdf';
  return null;
}

function renderTarget() {
  const tab = state.targetTab;

  if (!tab) {
    els.targetCard.dataset.state = 'empty';
    setPill('未定位', 'idle');
    els.targetTitle.textContent = '未定位到网页';
    els.targetTitle.title = '';
    els.targetHost.textContent = '打开普通网页后，再点扩展图标';
    els.targetHost.title = '';
    els.targetLetter.textContent = '网';
    hideTargetImg();
    renderSummaryIdle();
    syncActionState();
    return;
  }

  const reason = unsupportedReason(tab);
  els.targetCard.dataset.state = reason ? 'blocked' : 'ready';

  const title = (tab.title || '').trim() || hostOf(tab.url) || '未命名网页';
  els.targetTitle.textContent = title;
  els.targetTitle.title = title;
  els.targetHost.textContent = hostOf(tab.url) || tab.url || '';
  els.targetHost.title = tab.url || '';
  els.targetLetter.textContent = Array.from(title)[0] || '网';
  applyFavicon(tab);

  if (reason === 'protected') {
    setPill('受保护', 'warn');
  } else if (reason === 'pdf') {
    setPill('不支持', 'warn');
  } else {
    setPill('已就绪', 'ok');
  }

  renderSummaryIdle();
  syncActionState();
}

function applyFavicon(tab) {
  const icon = tab.favIconUrl || '';
  if (/^(https?:|data:)/i.test(icon)) {
    els.targetImg.hidden = false;
    els.targetImg.src = icon;
  } else {
    hideTargetImg();
  }
}

function hideTargetImg() {
  els.targetImg.hidden = true;
  els.targetImg.removeAttribute('src');
}

function setPill(text, stateName) {
  els.targetPill.textContent = text;
  els.targetPill.dataset.state = stateName;
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/* ---------- 文件夹 ---------- */

async function loadFolder() {
  let handle = null;
  try {
    handle = await SuiDB.getFolderHandle();
  } catch (err) {
    console.warn('[拾阅] 读取文件夹记录失败', err);
  }
  if (!handle || typeof handle.queryPermission !== 'function') {
    state.folderHandle = null;
    state.folderPermission = 'prompt';
    return;
  }
  state.folderHandle = handle;
  try {
    state.folderPermission = await handle.queryPermission({ mode: 'readwrite' });
  } catch {
    state.folderPermission = 'prompt';
  }
}

function renderFolder() {
  const hasFolder = !!state.folderHandle;
  els.folderName.textContent = hasFolder ? state.folderHandle.name : '尚未指定文件夹';
  els.folderName.title = hasFolder ? state.folderHandle.name : '';
  els.folderName.classList.toggle('is-empty', !hasFolder);
  els.folderBtn.textContent = hasFolder ? '更换' : '设置';
  els.folderPill.hidden = !(hasFolder && state.folderPermission !== 'granted');
}

function openFolderWindow() {
  try {
    chrome.windows.create({
      url: chrome.runtime.getURL('folder.html'),
      type: 'popup',
      width: 460,
      height: 400,
      focused: true,
    });
  } catch (err) {
    console.error('[拾阅] 无法打开文件夹设置窗', err);
  }
}

/* ---------- 收集 ---------- */

async function collectPage() {
  if (state.busy) return;

  const tab = state.targetTab;
  if (!tab) {
    setStatus('warn', '还没有定位到网页', '打开普通网页后再点扩展图标。');
    return;
  }
  const reason = unsupportedReason(tab);
  if (reason === 'protected') {
    setStatus('warn', '这类页面不能收集', '应用商店、浏览器内置页等页面受保护。');
    return;
  }
  if (reason === 'pdf') {
    setStatus('warn', 'PDF 页面暂不支持收集', '可以先用浏览器自带的下载保存。');
    return;
  }

  if (!state.folderHandle) {
    setStatus('warn', '请先设置保存文件夹', '点上面的「设置」选择一个文件夹后再收集。');
    pulse(els.folderBtn);
    return;
  }
  if (state.folderPermission !== 'granted') {
    setStatus('warn', '需要先允许写入文件夹', '在弹出的窗口里完成授权，然后重新打开本窗收集。');
    openFolderWindow();
    return;
  }

  setBusy('collect');
  setStatus('info', '正在收集本页…', '连同图片和样式打包成离线网页。');

  try {
    const fresh = await safeGetTab(tab.id);
    if (!fresh) throw new FriendlyError('目标网页已关闭', '重新打开网页后再试一次。');
    state.targetTab = fresh;

    const freshReason = unsupportedReason(fresh);
    if (freshReason === 'protected') {
      throw new FriendlyError('这类页面不能收集', '应用商店、浏览器内置页等页面受保护。');
    }
    if (freshReason === 'pdf') {
      throw new FriendlyError('PDF 页面暂不支持收集', '可以先用浏览器自带的下载保存。');
    }
    if (fresh.status === 'loading') {
      setStatus('warn', '网页还没加载完', '等加载完成后再点一次收集。');
      return;
    }

    const captured = await captureTab(fresh);
    const fileName = buildFileName(fresh, captured.kind);
    const content = await extractContent(fresh.id, 4000).catch((err) => {
      console.warn('[拾阅] 提取简介失败', err);
      return null;
    });
    await writeBlob(fileName, captured.blob);

    const attachedSummary = state.summary && state.summary.url === fresh.url ? state.summary.text : '';
    const entry = {
      title: (fresh.title || '').trim() || hostOf(fresh.url) || '未命名网页',
      url: fresh.url || '',
      host: hostOf(fresh.url),
      savedAt: Date.now(),
      fileName,
      fileSize: captured.blob.size,
      kind: captured.kind,
      intro: buildIntro(content, attachedSummary),
    };

    try {
      await SuiDB.addHistory(entry);
      state.history = await SuiDB.listHistory();
      state.page = 0;
      renderMine();
    } catch (err) {
      console.warn('[拾阅] 收藏记录保存失败', err);
    }

    refreshReportStats();
    state.folderPermission = 'granted';
    setStatus('success', '已保存到「' + state.folderHandle.name + '」', fileName + ' · ' + formatSize(captured.blob.size));
  } catch (err) {
    console.error('[拾阅] 收集失败', err);
    if (err instanceof FriendlyError) {
      setStatus('error', err.message, err.detail);
    } else {
      setStatus('error', '收集失败', friendlyMessage(err));
    }
  } finally {
    setBusy(null);
  }
}

async function captureTab(tab) {
  let mhtmlError = '';

  try {
    const blob = await chrome.pageCapture.saveAsMHTML({ tabId: tab.id });
    if (blob && blob.size > 0) return { blob, kind: 'mhtml' };
    mhtmlError = '页面返回了空内容';
  } catch (err) {
    mhtmlError = (err && err.message) || String(err);
  }

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: pageSnapshot,
    });
    const html = results && results[0] && results[0].result;
    if (typeof html === 'string' && html.length > 0) {
      const note =
        '<!-- 拾阅 · 网页快照\n' +
        '来源：' + tab.url + '\n' +
        '时间：' + new Date().toLocaleString('zh-CN') + '\n' +
        '说明：此文件为纯 HTML 快照，部分图片或样式可能依赖网络。 -->\n';
      const blob = new Blob([note, '<!DOCTYPE html>\n', html], { type: 'text/html;charset=utf-8' });
      return { blob, kind: 'html' };
    }
  } catch (err) {
    console.warn('[拾阅] HTML 快照失败', err);
  }

  const fileHint = /^file:/i.test(tab.url || '')
    ? '；如果是本地文件，请先在扩展详情里开启「允许访问文件网址」'
    : '';
  const tech = mhtmlError ? '（技术信息：' + truncate(mhtmlError, 70) + '）' : '';
  throw new FriendlyError('这个网页的内容读取失败', '刷新网页后再试一次' + fileHint + '。' + tech);
}

function pageSnapshot() {
  return document.documentElement ? document.documentElement.outerHTML : '';
}

async function writeBlob(fileName, blob) {
  let fileHandle;
  try {
    fileHandle = await state.folderHandle.getFileHandle(fileName, { create: true });
  } catch (err) {
    throw new FriendlyError(
      '无法在「' + state.folderHandle.name + '」中创建文件',
      '文件夹可能已被移动、重命名或删除，请点「更换」重新指定。（' + friendlyMessage(err) + '）'
    );
  }

  let writable;
  try {
    writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
  } catch (err) {
    try {
      if (writable && typeof writable.abort === 'function') await writable.abort();
    } catch {
      /* 忽略清理时的错误 */
    }
    throw new FriendlyError('文件写入失败', friendlyMessage(err));
  }
}

function buildFileName(tab, kind) {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const stamp =
    now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) +
    '_' + pad(now.getHours()) + '-' + pad(now.getMinutes()) + '-' + pad(now.getSeconds());

  let base = (tab.title || '')
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  base = base.replace(/^[. ]+|[. ]+$/g, '');
  if (!base) base = hostOf(tab.url) || '网页';
  base = Array.from(base).slice(0, 60).join('').trim().replace(/[. ]+$/g, '') || '网页';

  return base + '_' + stamp + '.' + (kind === 'mhtml' ? 'mhtml' : 'html');
}

/* ---------- 总结 ---------- */

async function summarizePage() {
  if (state.busy) return;

  const tab = state.targetTab;
  if (!tab) {
    renderSummaryIdle();
    return;
  }
  if (unsupportedReason(tab)) {
    renderSummaryIdle();
    return;
  }

  setBusy('summarize');
  hideStatus();
  showSummaryLoading();

  try {
    const fresh = await safeGetTab(tab.id);
    if (!fresh) throw new FriendlyError('目标网页已关闭', '重新打开网页后再试一次。');
    state.targetTab = fresh;

    const content = await extractContent(fresh.id, 14000);
    if (!content) throw new FriendlyError('读取不到页面正文', '刷新网页后再试一次。');

    const text = normalize(content.text);
    const meta = normalize(content.metaDescription);
    if (meta.length < 20 && text.length < 80) {
      throw new FriendlyError('这个页面的可读正文太少', '暂时无法生成有意义的总结。');
    }

    const summary = buildLocalSummary(content);
    state.summary = { url: fresh.url, text: summary, at: Date.now() };
    showSummaryResult(summary);
  } catch (err) {
    console.error('[拾阅] 总结失败', err);
    showSummaryError(err instanceof FriendlyError ? joinMessage(err) : '总结失败：' + friendlyMessage(err));
  } finally {
    setBusy(null);
  }
}

function joinMessage(err) {
  return err.detail ? err.message + '：' + err.detail : err.message;
}

async function extractContent(tabId, budget) {
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: pageContentExtractor,
    args: [budget],
  });
  return results && results[0] ? results[0].result : null;
}

function pageContentExtractor(budget) {
  const clean = (text) => String(text || '').replace(/\s+/g, ' ').trim();
  const title = clean(document.title);

  let metaDescription = '';
  for (const selector of [
    'meta[name="description"]',
    'meta[property="og:description"]',
    'meta[name="twitter:description"]',
  ]) {
    const el = document.querySelector(selector);
    if (el && el.getAttribute('content')) {
      metaDescription = clean(el.getAttribute('content'));
      if (metaDescription) break;
    }
  }

  const skipTags = /^(SCRIPT|STYLE|NOSCRIPT|NAV|HEADER|FOOTER|ASIDE|FORM|BUTTON|SVG|CANVAS|IFRAME|VIDEO|AUDIO|TEXTAREA|SELECT|LABEL)$/;
  const blockTags = /^(P|LI|BLOCKQUOTE|PRE|TD|TH|DD|DT|H1|H2|H3|H4|FIGCAPTION)$/;
  const root = document.querySelector('article, main, [role="main"]') || document.body;
  const blocks = [];
  let used = 0;

  if (root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
      acceptNode(node) {
        const tag = node.tagName;
        if (skipTags.test(tag)) return NodeFilter.FILTER_REJECT;
        if (blockTags.test(tag)) return NodeFilter.FILTER_ACCEPT;
        return NodeFilter.FILTER_SKIP;
      },
    });
    while (walker.nextNode()) {
      const el = walker.currentNode;
      const text = clean(el.innerText);
      if (text.length < 12) continue;
      if (blocks.length && blocks[blocks.length - 1] === text) continue;
      blocks.push(text);
      used += text.length;
      if (used >= budget || blocks.length >= 120) break;
    }
  }

  let text = blocks.join('\n');
  if (!text) {
    text = clean(document.body ? document.body.innerText : '');
  }
  if (text.length > budget) text = text.slice(0, budget);

  return { title, metaDescription, text };
}

function normalize(text) {
  return String(text || '').replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').trim();
}

function splitSentences(text) {
  const normalized = normalize(text).replace(/\n+/g, '。');
  const seen = new Set();
  const sentences = [];
  for (const part of normalized.split(/(?<=[。！？!?；;])\s*/)) {
    const sentence = part.trim();
    if (sentence.length < 16 || sentence.length > 240) continue;
    if (seen.has(sentence)) continue;
    seen.add(sentence);
    sentences.push(sentence);
    if (sentences.length >= 160) break;
  }
  return sentences;
}

function bigrams(text) {
  const clean = String(text || '').toLowerCase().replace(/[^\p{Script=Han}a-z0-9]+/gu, '');
  const grams = [];
  for (let i = 0; i < clean.length - 1; i++) {
    grams.push(clean.slice(i, i + 2));
  }
  const words = String(text || '').toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  return grams.concat(words);
}

function pickKeySentences(sentences, title, max) {
  if (!sentences.length || max <= 0) return [];
  const freq = new Map();
  for (const sentence of sentences) {
    for (const gram of bigrams(sentence)) {
      freq.set(gram, (freq.get(gram) || 0) + 1);
    }
  }
  const titleGrams = new Set(bigrams(title || ''));
  const scored = sentences.map((sentence, index) => {
    const grams = bigrams(sentence);
    let score = 0;
    for (const gram of grams) {
      score += freq.get(gram) || 0;
      if (titleGrams.has(gram)) score += 2;
    }
    score /= Math.sqrt(Math.max(grams.length, 1));
    if (index === 0) score *= 1.15;
    return { sentence, index, score };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .sort((a, b) => a.index - b.index)
    .map((item) => item.sentence);
}

function clipSentence(text, max) {
  const clean = normalize(text).replace(/^[·\-–—\s]+/, '');
  const chars = Array.from(clean);
  if (chars.length <= max) return clean;
  return chars.slice(0, max).join('').replace(/[，、,;；\s]+$/, '') + '…';
}

function buildLocalSummary(content) {
  const title = normalize(content && content.title);
  const meta = normalize(content && content.metaDescription);
  const text = normalize(content && content.text);
  const lead = meta.length >= 20 && meta.length <= 400 ? clipSentence(meta, 140) : '';
  const sentences = splitSentences(text).filter(
    (sentence) => !lead || (!lead.includes(sentence) && !sentence.includes(lead))
  );
  const keys = pickKeySentences(sentences, title, lead ? 2 : 3);

  const lines = [];
  if (lead) lines.push(lead);
  for (const sentence of keys) {
    lines.push('· ' + clipSentence(sentence, 110));
  }

  if (!lines.length) {
    if (text) return clipSentence(text, 140);
    if (title) return '「' + clipSentence(title, 40) + '」暂时没有可提取的正文。';
    return '这个页面暂时没有可提取的正文。';
  }
  return lines.join('\n');
}

function buildIntro(content, fallbackSummary) {
  const meta = normalize(content && content.metaDescription);
  if (meta) return clipSentence(meta, 120);

  const text = normalize(content && content.text);
  const sentences = splitSentences(text);
  if (sentences.length) {
    const keys = pickKeySentences(sentences, content && content.title, 1);
    return clipSentence(keys[0] || sentences[0], 120);
  }

  if (fallbackSummary) return clipSentence(fallbackSummary.replace(/\n/g, ' '), 120);
  return '';
}

/* ---------- 总结面板 ---------- */

function renderSummaryIdle() {
  if (state.summary) return;

  els.summaryPlaceholder.hidden = false;
  els.summaryLoading.hidden = true;
  els.summaryError.hidden = true;
  els.summaryResult.hidden = true;

  const tab = state.targetTab;
  if (!tab) {
    setSummaryPlaceholder('打开普通网页后再试', '点扩展图标打开小窗时，会自动定位当前网页');
    return;
  }
  if (isProtectedUrl(tab.url)) {
    setSummaryPlaceholder('这类页面无法读取正文', '应用商店和浏览器内置页面受保护');
    return;
  }
  if (isPdfUrl(tab.url)) {
    setSummaryPlaceholder('PDF 页面暂不支持总结', '可以先下载后用其他工具处理');
    return;
  }
  setSummaryPlaceholder('点「总结本页」生成简略摘要', '完全离线处理，不会上传网页内容');
}

function setSummaryPlaceholder(title, sub) {
  els.summaryPlaceholderTitle.textContent = title;
  els.summaryPlaceholderSub.textContent = sub;
}

function showSummaryLoading() {
  els.summaryPlaceholder.hidden = true;
  els.summaryLoading.hidden = false;
  els.summaryError.hidden = true;
  els.summaryResult.hidden = true;
}

function showSummaryError(message) {
  els.summaryPlaceholder.hidden = true;
  els.summaryLoading.hidden = true;
  els.summaryResult.hidden = true;
  els.summaryError.hidden = false;
  els.summaryError.textContent = message;
}

function showSummaryResult(text) {
  els.summaryPlaceholder.hidden = true;
  els.summaryLoading.hidden = true;
  els.summaryError.hidden = true;
  els.summaryResult.hidden = false;
  els.summaryBadge.textContent = '本地摘要';
  els.summaryBody.textContent = text;
  els.copyBtn.textContent = '复制';
}

async function copySummary() {
  if (!state.summary || !state.summary.text) return;
  const copied = await copyToClipboard(state.summary.text);
  flashCopyButton(els.copyBtn, copied);
}

async function copyReport() {
  if (!state.report || !state.report.text) return;
  const copied = await copyToClipboard(state.report.text);
  flashCopyButton(els.copyReportBtn, copied);
}

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      return true;
    } catch {
      return false;
    }
  }
}

function flashCopyButton(button, ok) {
  button.textContent = ok ? '已复制' : '复制失败';
  setTimeout(() => {
    button.textContent = '复制';
  }, 1400);
}

/* ---------- 汇总报告 ---------- */

async function loadAiSettings() {
  try {
    const key = await SuiDB.getSetting('deepseekKey');
    const model = await SuiDB.getSetting('deepseekModel');
    state.aiKey = typeof key === 'string' ? key : '';
    state.aiModel = typeof model === 'string' ? model : '';
  } catch (err) {
    console.warn('[拾阅] 读取 API 设置失败', err);
  }
}

async function loadReport() {
  try {
    const report = await SuiDB.getSetting('lastReport');
    if (report && typeof report.text === 'string' && report.text.trim()) {
      state.report = report;
    }
  } catch (err) {
    console.warn('[拾阅] 读取历史报告失败', err);
  }
}

function activeApiKey() {
  return (state.aiKey || '').trim();
}

function activeModel() {
  return (state.aiModel || DEFAULT_DEEPSEEK_MODEL).trim();
}

function openSettings() {
  lastSettingsFocus = document.activeElement;
  els.apiKeyInput.value = state.aiKey || '';
  els.modelInput.value = state.aiModel || '';
  els.settingsModal.hidden = false;
  els.apiKeyInput.focus();
}

function closeSettings() {
  if (els.settingsModal.hidden) return;
  els.settingsModal.hidden = true;
  if (lastSettingsFocus && lastSettingsFocus.isConnected) lastSettingsFocus.focus();
  lastSettingsFocus = null;
}

async function saveSettings() {
  const key = els.apiKeyInput.value.trim();
  const model = els.modelInput.value.trim();
  try {
    await SuiDB.setSetting('deepseekKey', key);
    await SuiDB.setSetting('deepseekModel', model);
    state.aiKey = key;
    state.aiModel = model;
    closeSettings();
    showToast('API 设置已保存');
  } catch (err) {
    console.error('[拾阅] 保存 API 设置失败', err);
    showToast('设置保存失败：' + friendlyMessage(err));
  }
}

function refreshReportStats() {
  const total = state.history.length;
  const hosts = new Set(
    state.history.map((entry) => entry.host || hostOf(entry.url)).filter(Boolean)
  ).size;
  els.reportCount.textContent = String(total);
  els.reportHosts.textContent = String(hosts);
  els.reportRange.textContent = total ? describeRange(state.history) : '把收藏整理成一份个人阅读报告';
  updateReportPlaceholderCopy();
  syncReportButton();
}

function describeRange(history) {
  const times = history.map((entry) => entry.savedAt).filter(Boolean).sort((a, b) => a - b);
  if (!times.length) return '把收藏整理成一份个人阅读报告';
  const first = formatShortDate(times[0]);
  const last = formatShortDate(times[times.length - 1]);
  return first === last ? '收藏于 ' + last : first + ' — ' + last;
}

function formatShortDate(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const year = date.getFullYear() === now.getFullYear() ? '' : date.getFullYear() + '年';
  return year + (date.getMonth() + 1) + '月' + date.getDate() + '日';
}

function formatDateTime(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const year = date.getFullYear() === now.getFullYear() ? '' : date.getFullYear() + '年';
  return year + (date.getMonth() + 1) + '月' + date.getDate() + '日 ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}

function updateReportPlaceholderCopy() {
  const total = state.history.length;
  els.reportEmptyCta.hidden = total > 0;
  if (total === 0) {
    els.reportPlaceholderTitle.textContent = '还没有收藏内容';
    els.reportPlaceholderSub.textContent = '先去收集几篇网页，再回来生成个人报告';
  } else {
    els.reportPlaceholderTitle.textContent = '生成一份属于你的阅读报告';
    els.reportPlaceholderSub.textContent = '分析收藏内容，总结偏好与关注建议';
  }
}

function syncReportButton() {
  els.generateBtn.disabled = !!state.busy || state.history.length === 0;
  els.generateBtn.classList.toggle('is-busy', state.busy === 'report');
  els.generateLabel.textContent = state.busy === 'report'
    ? '正在生成…'
    : state.report
      ? '重新生成报告'
      : '生成个人报告';
}

function showReportPlaceholder() {
  els.reportPlaceholder.hidden = false;
  els.reportLoading.hidden = true;
  els.reportError.hidden = true;
  els.reportResult.hidden = true;
  updateReportPlaceholderCopy();
}

function showReportLoading() {
  els.reportPlaceholder.hidden = true;
  els.reportLoading.hidden = false;
  els.reportError.hidden = true;
  els.reportResult.hidden = true;
  els.reportLoadingText.textContent = '正在分析 ' + state.history.length + ' 条收藏，请保持小窗打开…';
}

function showReportError(message) {
  els.reportPlaceholder.hidden = true;
  els.reportLoading.hidden = true;
  els.reportResult.hidden = true;
  els.reportError.hidden = false;
  els.reportError.textContent = message;
}

function showReportResult(report) {
  els.reportPlaceholder.hidden = true;
  els.reportLoading.hidden = true;
  els.reportError.hidden = true;
  els.reportResult.hidden = false;
  els.reportBody.textContent = report.text;
  els.reportFoot.textContent = '基于 ' + (report.entryCount || 0) + ' 条收藏 · ' + formatDateTime(report.generatedAt) + ' 生成';
}

async function generateReport() {
  if (state.busy) return;
  if (!state.history.length) {
    showReportPlaceholder();
    return;
  }

  setBusy('report');
  showReportLoading();

  try {
    const text = cleanReportText(await requestDeepSeek(buildReportMessages(state.history)));
    const report = { text, generatedAt: Date.now(), entryCount: state.history.length };
    state.report = report;
    try {
      await SuiDB.setSetting('lastReport', report);
    } catch (err) {
      console.warn('[拾阅] 报告保存失败', err);
    }
    showReportResult(report);
    showToast('个人阅读报告已生成');
  } catch (err) {
    console.error('[拾阅] 生成报告失败', err);
    showReportError(
      err instanceof FriendlyError ? joinMessage(err) : '生成失败：' + friendlyMessage(err)
    );
  } finally {
    setBusy(null);
    refreshReportStats();
  }
}

function cleanReportText(text) {
  const lines = String(text || '').split('\n');
  while (lines.length && !lines[0].trim()) lines.shift();
  if (lines.length && /^(?:#+\s*)?(?:个人)?阅读报告\s*$/.test(lines[0].trim())) {
    lines.shift();
  }
  while (lines.length && !lines[0].trim()) lines.shift();
  return lines.join('\n').trim();
}

function buildReportMessages(history) {  const entries = history.slice(0, 120);
  const lines = [];
  let used = 0;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const intro = truncate(normalize(entry.intro || ''), 90);
    const line =
      (i + 1) + '. [' + formatShortDate(entry.savedAt) + '] ' +
      (entry.title || '未命名网页') + '（' + (entry.host || '未知来源') + '）' +
      (intro ? '：' + intro : '');
    if (used + line.length > 10000) break;
    lines.push(line);
    used += line.length;
  }

  const hosts = [...new Set(entries.map((entry) => entry.host).filter(Boolean))].slice(0, 20);
  const system =
    '你是一位擅长内容分析和阅读画像的中文助手，会基于用户收藏的网页清单写出具体、可信、可行动的阅读报告。不要编造清单之外的信息。';
  const user = [
    '以下是我的网页收藏清单（按收藏时间从新到旧排列，共 ' + history.length + ' 条，本次分析 ' + lines.length + ' 条；主要来源：' + (hosts.join('、') || '未知') + '）：',
    lines.join('\n'),
    '',
    '请生成一份中文个人阅读报告，依次包含：',
    '1. 阅读画像：收藏数量、主要来源与主题分布；',
    '2. 我喜欢的内容板块：归纳 3-5 个主题，并结合上面的收藏标题举例；',
    '3. 内容偏好与规律：我偏好什么类型的内容、可能存在哪些信息盲区；',
    '4. 建议关注的方向：给出 3-5 条具体、可执行的关注或学习建议；',
    '5. 一句话总结。',
    '要求：只依据清单内容分析，不编造收藏和事实；使用纯文本，小标题单独一行，列表用「·」开头；不要使用 Markdown 标记（如 #、*、**）；全文约 500-700 字，语气友好、务实。',
  ].join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

async function requestDeepSeek(messages) {
  const key = activeApiKey();
  if (!key) {
    throw new FriendlyError('还没有配置 API Key', '打开「API 设置」填写 DeepSeek Key。');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REPORT_TIMEOUT_MS);
  let response;
  try {
    response = await fetch(DEEPSEEK_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + key,
      },
      body: JSON.stringify({
        model: activeModel(),
        messages,
        temperature: 0.6,
        max_tokens: 1800,
        stream: false,
      }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw new FriendlyError('生成超时了', '网络较慢或服务繁忙，请稍后再试。');
    }
    throw new FriendlyError('网络请求失败', '请检查网络连接后再试。');
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let apiMessage = '';
    try {
      const body = await response.json();
      apiMessage = body && body.error && body.error.message ? String(body.error.message) : '';
    } catch {
      apiMessage = '';
    }

    if (response.status === 401) {
      throw new FriendlyError('API Key 无效或已过期', '请在「API 设置」里更新 Key。');
    }
    if (response.status === 402) {
      throw new FriendlyError('DeepSeek 账户余额不足', '请先充值后再生成报告。');
    }
    if (response.status === 429) {
      throw new FriendlyError('请求太频繁', '稍等一会儿再试。');
    }
    if (response.status >= 500) {
      throw new FriendlyError('DeepSeek 服务暂时不可用', '稍后再试一次。');
    }
    throw new FriendlyError(
      'DeepSeek 请求失败（HTTP ' + response.status + '）',
      apiMessage || '请稍后再试。'
    );
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  const content =
    data && data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : '';
  if (!content || !String(content).trim()) {
    throw new FriendlyError('AI 没有返回内容', '换个时间再试一次。');
  }
  return String(content).trim();
}

/* ---------- 我的列表 ---------- */

async function loadHistory() {
  try {
    state.history = await SuiDB.listHistory();
  } catch (err) {
    console.warn('[拾阅] 读取收藏记录失败', err);
    state.history = [];
  }
}

function renderMine() {
  const total = state.history.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (state.page > pages - 1) state.page = pages - 1;
  if (state.page < 0) state.page = 0;

  els.historyEmpty.hidden = total > 0;
  els.entryList.hidden = total === 0;
  els.pager.hidden = total === 0;
  els.mineCount.hidden = total === 0;
  els.mineCount.textContent = total > 99 ? '99+' : String(total);
  els.totalCount.textContent = '共 ' + total + ' 条';
  els.pageInfo.textContent = state.page + 1 + ' / ' + pages;
  els.prevPage.disabled = state.page <= 0;
  els.nextPage.disabled = state.page >= pages - 1;

  while (els.entryList.firstChild) els.entryList.removeChild(els.entryList.firstChild);
  if (!total) return;

  const start = state.page * PAGE_SIZE;
  const fragment = document.createDocumentFragment();
  for (const entry of state.history.slice(start, start + PAGE_SIZE)) {
    fragment.appendChild(buildEntryRow(entry));
  }
  els.entryList.appendChild(fragment);
}

function buildEntryRow(entry) {
  const row = document.createElement('div');
  row.className = 'entry';
  row.dataset.id = entry.id != null ? String(entry.id) : '';
  row.dataset.url = entry.url || '';
  row.title = entry.url || '';

  const main = document.createElement('div');
  main.className = 'entry-main';

  const title = document.createElement('p');
  title.className = 'entry-title';
  title.textContent = entry.title || '未命名网页';
  title.title = title.textContent;

  const intro = document.createElement('p');
  intro.className = 'entry-intro' + (entry.intro ? '' : ' is-empty');
  intro.textContent = entry.intro || '暂无简介';

  const meta = document.createElement('p');
  meta.className = 'entry-meta';

  const host = document.createElement('span');
  host.className = 'entry-host';
  host.textContent = entry.host || hostOf(entry.url) || '本地文件';
  host.title = host.textContent;

  const time = document.createElement('span');
  time.textContent = formatRelative(entry.savedAt);

  const size = document.createElement('span');
  size.textContent = formatSize(entry.fileSize || 0);

  meta.append(host, makeDot(), time, makeDot(), size);

  main.append(title, intro, meta);

  const actions = document.createElement('div');
  actions.className = 'entry-actions';
  actions.append(
    makeIconButton('entry-open', '打开原网页', OPEN_ICON),
    makeIconButton('entry-delete', '删除这条收藏', DELETE_ICON)
  );

  row.append(main, actions);
  return row;
}

function makeIconButton(className, label, svgMarkup) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-btn ' + className;
  button.setAttribute('aria-label', label);
  button.title = label;
  button.innerHTML = svgMarkup;
  return button;
}

function makeDot() {
  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.textContent = '·';
  return dot;
}

function onEntryListClick(event) {
  const deleteButton = event.target.closest('.entry-delete');
  if (deleteButton) {
    const row = deleteButton.closest('.entry');
    const entry = state.history.find((item) => String(item.id) === row.dataset.id);
    if (entry) openDeleteDialog(entry);
    return;
  }
  const row = event.target.closest('.entry');
  if (row && row.dataset.url) openEntry(row.dataset.url);
}

async function openEntry(url) {
  try {
    await chrome.tabs.create({ url });
    window.close();
  } catch (err) {
    console.warn('[拾阅] 打开原网页失败', err);
  }
}

function openDeleteDialog(entry) {
  pendingDelete = entry;
  lastDeleteFocus = document.activeElement;
  els.deleteFile.textContent = entry.fileName || '（没有记录文件名）';
  els.deleteFile.title = entry.fileName || '';
  els.deleteModal.hidden = false;
  els.cancelDelete.focus();
}

function closeDeleteDialog() {
  if (els.deleteModal.hidden) return;
  els.deleteModal.hidden = true;
  pendingDelete = null;
  els.confirmDelete.disabled = false;
  if (lastDeleteFocus && lastDeleteFocus.isConnected) lastDeleteFocus.focus();
  lastDeleteFocus = null;
}

async function confirmDelete() {
  if (!pendingDelete) return;
  const entry = pendingDelete;
  els.confirmDelete.disabled = true;

  try {
    const fileResult = await removeSavedFile(entry);
    await SuiDB.deleteHistory(entry.id);
    state.history = state.history.filter((item) => item.id !== entry.id);

    const pages = Math.max(1, Math.ceil(state.history.length / PAGE_SIZE));
    if (state.page > pages - 1) state.page = pages - 1;

    closeDeleteDialog();
    renderMine();
    refreshReportStats();
    showToast(deleteToastText(fileResult));
  } catch (err) {
    console.error('[拾阅] 删除收藏失败', err);
    closeDeleteDialog();
    showToast('删除失败：' + friendlyMessage(err));
  } finally {
    els.confirmDelete.disabled = false;
  }
}

async function removeSavedFile(entry) {
  if (!entry.fileName) return { status: 'no-file' };
  if (!state.folderHandle) return { status: 'no-folder' };

  let permission = state.folderPermission;
  if (permission !== 'granted') {
    try {
      permission = await state.folderHandle.queryPermission({ mode: 'readwrite' });
    } catch {
      permission = 'denied';
    }
    state.folderPermission = permission;
    renderFolder();
  }
  if (permission !== 'granted') return { status: 'no-permission' };

  try {
    await state.folderHandle.removeEntry(entry.fileName);
    return { status: 'deleted' };
  } catch (err) {
    if (err && err.name === 'NotFoundError') return { status: 'missing' };
    console.warn('[拾阅] 删除本地文件失败', err);
    return { status: 'failed' };
  }
}

function deleteToastText(result) {
  switch (result && result.status) {
    case 'deleted':
      return '已删除收藏和本地文件';
    case 'missing':
      return '已删除收藏，文件夹里没有找到该文件';
    case 'no-folder':
      return '已删除收藏，但文件夹记录不存在，文件未处理';
    case 'no-permission':
      return '已删除收藏，但缺少文件夹权限，文件可能仍在';
    case 'no-file':
      return '已删除收藏（这条记录没有文件名）';
    default:
      return '已删除收藏，但文件删除失败';
  }
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2600);
}

function changePage(delta) {
  const pages = Math.max(1, Math.ceil(state.history.length / PAGE_SIZE));
  const next = state.page + delta;
  if (next < 0 || next >= pages) return;
  state.page = next;
  renderMine();
  els.mineScroll.scrollTop = 0;
}

/* ---------- 通用状态 ---------- */

function syncActionState() {
  const reason = state.targetTab ? unsupportedReason(state.targetTab) : 'no-target';
  const blocked = !!reason;
  const busy = !!state.busy;
  els.collectBtn.disabled = blocked || busy;
  els.summarizeBtn.disabled = blocked || busy;
  els.folderBtn.disabled = busy;
}

function setBusy(kind) {
  state.busy = kind;
  const collecting = kind === 'collect';
  const summarizing = kind === 'summarize';
  els.collectBtn.classList.toggle('is-busy', collecting);
  els.summarizeBtn.classList.toggle('is-busy', summarizing);
  els.collectLabel.textContent = collecting ? '收集中…' : '收集本页';
  els.summarizeLabel.textContent = summarizing ? '总结中…' : '总结本页';
  syncActionState();
  syncReportButton();
}

function setStatus(type, title, detail) {
  els.status.hidden = false;
  els.status.dataset.type = type;
  els.statusTitle.textContent = title;
  els.statusDetail.hidden = !detail;
  els.statusDetail.textContent = detail || '';
  els.statusDetail.title = detail || '';
  els.statusAction.hidden = type !== 'success';
}

function hideStatus() {
  els.status.hidden = true;
}

function pulse(el) {
  el.classList.remove('pulse');
  void el.offsetWidth;
  el.classList.add('pulse');
}

function formatSize(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return bytes + ' B';
  const kb = bytes / 1024;
  if (kb < 1024) return kb.toFixed(kb < 10 ? 1 : 0) + ' KB';
  return (kb / 1024).toFixed(1) + ' MB';
}

function formatRelative(timestamp) {
  if (!timestamp) return '';
  const diff = Date.now() - timestamp;
  if (diff < 60 * 1000) return '刚刚';
  if (diff < 60 * 60 * 1000) return Math.floor(diff / (60 * 1000)) + ' 分钟前';
  if (diff < 24 * 60 * 60 * 1000) return Math.floor(diff / (60 * 60 * 1000)) + ' 小时前';
  if (diff < 48 * 60 * 60 * 1000) return '昨天';
  const date = new Date(timestamp);
  const now = new Date();
  if (date.getFullYear() === now.getFullYear()) {
    return date.getMonth() + 1 + '月' + date.getDate() + '日';
  }
  return date.getFullYear() + '/' + (date.getMonth() + 1) + '/' + date.getDate();
}

function truncate(text, max) {
  const chars = Array.from(String(text));
  return chars.length > max ? chars.slice(0, max).join('') + '…' : String(text);
}

function friendlyMessage(err) {
  if (!err) return '未知错误。';
  if (err.name === 'NotAllowedError' || err.name === 'SecurityError') {
    return '浏览器拒绝了操作，请重试并允许访问。';
  }
  if (err.name === 'NotFoundError') {
    return '找不到目标文件或文件夹，可能已被删除。';
  }
  if (err.name === 'QuotaExceededError') {
    return '磁盘空间不足，无法写入文件。';
  }
  return (err.message || String(err)).trim();
}
