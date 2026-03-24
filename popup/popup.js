// popup.js — Click-Line Settings Controller
document.addEventListener('DOMContentLoaded', init);

async function init() {
  // ── Elements ──
  const toggle = document.getElementById('toggleEnabled');
  const wordChars = document.getElementById('wordChars');
  const colorPicker = document.getElementById('colorPicker');
  const colorLabel = document.getElementById('colorLabel');
  const separator = document.getElementById('separator');
  const altDragEnabled = document.getElementById('altDragEnabled');
  const multiSelectEnabled = document.getElementById('multiSelectEnabled');
  const chordNavEnabled = document.getElementById('chordNavEnabled');

  const enterEnabled = document.getElementById('enterEnabled');
  const enterMode = document.getElementById('enterMode');
  const siteRule = document.getElementById('siteRule');
  const pageRule = document.getElementById('pageRule');
  const currentDomainEl = document.getElementById('currentDomain');
  const currentPageEl = document.getElementById('currentPage');

  const popupBody = document.querySelector('.popup-body');
  const saveToast = document.getElementById('saveToast');

  // ── Current tab info ──
  let domain = '—', pageKey = '—';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const u = new URL(tab?.url || '');
    domain = u.hostname;
    pageKey = u.origin + u.pathname + u.search;
  } catch {}
  currentDomainEl.textContent = domain;
  currentPageEl.textContent = pageKey;

  // ── Load saved settings ──
  let res = await chrome.storage.local.get([
    'enabled', 'wordChars', 'highlightColor', 'separator',
    'altDragEnabled', 'multiSelectEnabled', 'chordNavEnabled',
    'enterOverrideEnabled', 'enterOverrideMode', 'enterDomainRules', 'enterPageRules'
  ]);

  // Apply loaded values
  toggle.checked = (res.enabled !== undefined) ? res.enabled : true;
  wordChars.value = res.wordChars || '\\\\w\\\\-';
  colorPicker.value = res.highlightColor || '#ffeb3b';
  updateColorLabel();
  separator.value = res.separator || '\\\\n';
  altDragEnabled.checked = (res.altDragEnabled !== undefined) ? res.altDragEnabled : true;
  multiSelectEnabled.checked = (res.multiSelectEnabled !== undefined) ? res.multiSelectEnabled : true;
  chordNavEnabled.checked = (res.chordNavEnabled !== undefined) ? res.chordNavEnabled : true;

  enterMode.value = (res.enterOverrideMode === 'force') ? 'force' : 'auto';
  const domainRules = res.enterDomainRules || {};
  const pageRules = res.enterPageRules || {};
  siteRule.value = domainRules[domain] || 'follow';
  pageRule.value = pageRules[pageKey] || 'follow';

  enterEnabled.checked = computeEffectiveEnter(res, domain, pageKey);

  // Set initial disabled state
  updateDisabledState();

  // ── Helpers ──
  function computeEffectiveEnter(state, d, pKey) {
    const pr = (state.enterPageRules || {})[pKey];
    if (pr === 'on') return true;
    if (pr === 'off') return false;
    const sr = (state.enterDomainRules || {})[d];
    if (sr === 'on') return true;
    if (sr === 'off') return false;
    return !!state.enterOverrideEnabled;
  }

  function recomputeEnterCheckbox() {
    chrome.storage.local.get([
      'enterOverrideEnabled', 'enterDomainRules', 'enterPageRules', 'enterOverrideMode'
    ], (s) => {
      const state = Object.assign({}, res, s);
      enterEnabled.checked = computeEffectiveEnter(state, domain, pageKey);
      enterMode.value = (state.enterOverrideMode === 'force') ? 'force' : 'auto';
      siteRule.value = (state.enterDomainRules || {})[domain] || 'follow';
      pageRule.value = (state.enterPageRules || {})[pageKey] || 'follow';
      res = Object.assign(res, s);
    });
  }

  function updateColorLabel() {
    if (colorLabel) colorLabel.textContent = colorPicker.value;
  }

  function updateDisabledState() {
    if (popupBody) {
      if (toggle.checked) {
        popupBody.classList.remove('disabled');
      } else {
        popupBody.classList.add('disabled');
      }
    }
  }

  function broadcast(settings) {
    chrome.storage.local.set(settings, async () => {
      const tabs = await chrome.tabs.query({});
      for (const t of tabs) {
        try {
          if (t.id) chrome.tabs.sendMessage(t.id, { type: 'updateConfig', ...settings }, () => chrome.runtime.lastError);
        } catch {}
      }
    });
  }

  // ── Toast ──
  let toastTimer = null;
  function showSaveToast() {
    if (!saveToast) return;
    clearTimeout(toastTimer);
    saveToast.classList.add('show');
    toastTimer = setTimeout(() => {
      saveToast.classList.remove('show');
    }, 1400);
  }

  // ── Save general settings ──
  async function saveGeneral() {
    const cur = await chrome.storage.local.get(['enterDomainRules', 'enterPageRules', 'enterOverrideEnabled']);
    const enterDomainRules = { ...(cur.enterDomainRules || {}) };
    const enterPageRules = { ...(cur.enterPageRules || {}) };

    if (domain && domain !== '—') {
      if (siteRule.value === 'follow') delete enterDomainRules[domain];
      else enterDomainRules[domain] = siteRule.value;
    }
    if (pageKey && pageKey !== '—') {
      if (pageRule.value === 'follow') delete enterPageRules[pageKey];
      else enterPageRules[pageKey] = pageRule.value;
    }

    const settings = {
      enabled: toggle.checked,
      wordChars: wordChars.value || '\\\\w\\\\-',
      highlightColor: colorPicker.value || '#ffeb3b',
      separator: separator.value || '\\\\n',
      altDragEnabled: altDragEnabled.checked,
      multiSelectEnabled: multiSelectEnabled.checked,
      chordNavEnabled: chordNavEnabled.checked,

      enterOverrideEnabled: cur.enterOverrideEnabled,
      enterOverrideMode: enterMode.value,
      enterDomainRules,
      enterPageRules
    };

    broadcast(settings);
    updateDisabledState();
    showSaveToast();
    recomputeEnterCheckbox();
  }

  // ── Enter toggle handler ──
  async function handleEnterToggle() {
    const state = await chrome.storage.local.get(['enterOverrideEnabled', 'enterDomainRules', 'enterPageRules', 'enterOverrideMode']);
    const wantEffective = enterEnabled.checked;
    const enterPageRules = { ...(state.enterPageRules || {}) };

    if (wantEffective) {
      const newState = {
        enterOverrideEnabled: true,
        enterOverrideMode: state.enterOverrideMode || 'auto',
        enterPageRules
      };
      if (enterPageRules[pageKey] === 'off') delete enterPageRules[pageKey];
      newState.enterPageRules = enterPageRules;
      broadcast(newState);
    } else {
      const newState = {
        enterOverrideEnabled: !!state.enterOverrideEnabled,
        enterOverrideMode: state.enterOverrideMode || 'auto',
        enterPageRules
      };
      if (state.enterOverrideEnabled) {
        enterPageRules[pageKey] = 'off';
      }
      newState.enterPageRules = enterPageRules;
      broadcast(newState);
    }
    showSaveToast();
    recomputeEnterCheckbox();
  }

  // ── Bind change listeners (auto-save on every change) ──
  toggle.addEventListener('change', saveGeneral);
  wordChars.addEventListener('change', saveGeneral);
  colorPicker.addEventListener('input', () => { updateColorLabel(); });
  colorPicker.addEventListener('change', saveGeneral);
  separator.addEventListener('change', saveGeneral);
  altDragEnabled.addEventListener('change', saveGeneral);
  multiSelectEnabled.addEventListener('change', saveGeneral);
  chordNavEnabled.addEventListener('change', saveGeneral);
  enterMode.addEventListener('change', saveGeneral);
  siteRule.addEventListener('change', saveGeneral);
  pageRule.addEventListener('change', saveGeneral);

  // Special enter toggle
  enterEnabled.addEventListener('change', handleEnterToggle);
}