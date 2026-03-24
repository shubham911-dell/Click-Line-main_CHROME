// content.js

/* ==================== MOUSE BUTTON CHORD NAVIGATION (FINAL) ==================== */
(function () {
  if (window.WSS_CHORD_NAV) return;
  window.WSS_CHORD_NAV = true;

  /* ═══════════════════════════════════════════
   * CONFIG
   * ═══════════════════════════════════════════ */
  var BACK_RADIUS  = 15;
  var CTX_RADIUS   = 5;
  var DBL_CLICK_MS = 400;
  var DEBOUNCE_MS  = 300;
  var CLICK_GUARD  = 500;

  var ZOOM_STEP = 0.05;
  var MIN_ZOOM  = 0.25;
  var MAX_ZOOM  = 5.0;

  /* ═══════════════════════════════════════════
   * STATE
   * ═══════════════════════════════════════════ */
  var rightHeld = false;
  var rightDownPos = null;
  var backwardReady = false;
  var backDone = false;

  var leftHeld = false;
  var forwardDone = false;

  var currentZoom = 1.0;

  var suppressCtx = false;
  var allowCtx = false;

  var waitingDbl = false;
  var dblTimer = null;
  var lastRightUpPos = null;
  var lastRightUpTime = 0;

  var lastNavTime = 0;
  var suppressClicksUntil = 0;
  var initialCheck = true;

  /* ZOOM SYSTEM */
  var isZooming = false;
  var prevHtmlOverflow = '';
  var prevBodyOverflow = '';

  var zoomHUD = null;
  var zoomTimer = null;

  /* ═══════════════════════════════════════════
   * HELPERS
   * ═══════════════════════════════════════════ */
  function isEnabled() {
    try { return config && config.enabled && config.chordNavEnabled; }
    catch (e) { return true; }
  }

  function dist(a, b) {
    if (!a || !b) return Infinity;
    var dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function applyZoom() {
    document.body.style.zoom = currentZoom;
    updateZoomHUD();
  }

  function resetAll() {
    rightHeld = false;
    rightDownPos = null;
    backwardReady = false;
    backDone = false;
    leftHeld = false;
    forwardDone = false;
    suppressCtx = false;
    allowCtx = false;
    waitingDbl = false;

    if (dblTimer) clearTimeout(dblTimer);
    dblTimer = null;

    lastRightUpPos = null;
    lastRightUpTime = 0;
    initialCheck = true;

    stopZoomMode();
  }

  /* ═══════════════════════════════════════════
   * ZOOM LOCK SYSTEM
   * ═══════════════════════════════════════════ */

  function startZoomMode() {
    if (isZooming) return;

    isZooming = true;

    prevHtmlOverflow = document.documentElement.style.overflow;
    prevBodyOverflow = document.body.style.overflow;

    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
  }

  function stopZoomMode() {
    if (!isZooming) return;

    isZooming = false;

    document.documentElement.style.overflow = prevHtmlOverflow;
    document.body.style.overflow = prevBodyOverflow;

    hideZoomHUD();
  }

  /* ═══════════════════════════════════════════
   * ZOOM HUD (TOP CENTER)
   * ═══════════════════════════════════════════ */

  function createHUD() {
    if (zoomHUD) return;

    zoomHUD = document.createElement('div');
    zoomHUD.style.position = 'fixed';
    zoomHUD.style.top = '20px';
    zoomHUD.style.left = '50%';
    zoomHUD.style.transform = 'translateX(-50%)';
    zoomHUD.style.padding = '6px 12px';
    zoomHUD.style.background = 'rgba(0,0,0,0.75)';
    zoomHUD.style.color = '#fff';
    zoomHUD.style.fontSize = '14px';
    zoomHUD.style.borderRadius = '8px';
    zoomHUD.style.zIndex = '999999';
    zoomHUD.style.pointerEvents = 'none';
    zoomHUD.style.opacity = '0';
    zoomHUD.style.transition = 'opacity 0.2s ease';

    document.documentElement.appendChild(zoomHUD);
  }

  function showZoomHUD() {
    createHUD();
    zoomHUD.style.opacity = '1';
  }

  function hideZoomHUD() {
    if (!zoomHUD) return;
    zoomHUD.style.opacity = '0';
  }

  function updateZoomHUD() {
    createHUD();
    zoomHUD.textContent = Math.round(currentZoom * 100) + '%';
    showZoomHUD();

    if (zoomTimer) clearTimeout(zoomTimer);
    zoomTimer = setTimeout(function () {
      hideZoomHUD();
    }, 1000);
  }

  /* ═══════════════════════════════════════════
   * INIT
   * ═══════════════════════════════════════════ */

  resetAll();
  window.addEventListener('pageshow', resetAll);
  window.addEventListener('blur', resetAll);

  function doInitialCheck(e) {
    if (!initialCheck) return;
    initialCheck = false;
    if ((e.buttons & 2) || (e.button === 2)) {
      suppressCtx = true;
    }
  }

  /* ═══════════════════════════════════════════
   * WHEEL (ZOOM)
   * ═══════════════════════════════════════════ */

  document.addEventListener('wheel', function (e) {
    if (!isEnabled()) return;

    if (!rightHeld || !(e.buttons & 2)) return;

    backwardReady = false;

    startZoomMode();

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    if (e.deltaY < 0) {
      currentZoom = Math.min(MAX_ZOOM, currentZoom + ZOOM_STEP);
    } else {
      currentZoom = Math.max(MIN_ZOOM, currentZoom - ZOOM_STEP);
    }

    applyZoom();
  }, { passive: false, capture: true });

  /* ═══════════════════════════════════════════
   * MOUSEDOWN
   * ═══════════════════════════════════════════ */

  document.addEventListener('mousedown', function (e) {
    if (!isEnabled()) return;
    doInitialCheck(e);

    var now = Date.now();
    var pos = { x: e.clientX, y: e.clientY };

    if (e.button === 2) {

      if (leftHeld && (e.buttons & 1)) {
        e.preventDefault();
        suppressCtx = true;

        if (!forwardDone && now - lastNavTime > DEBOUNCE_MS) {
          forwardDone = true;
          lastNavTime = now;
          suppressClicksUntil = now + CLICK_GUARD;
          history.forward();
        }
        return;
      }

      if (waitingDbl && lastRightUpPos &&
          dist(pos, lastRightUpPos) <= CTX_RADIUS &&
          now - lastRightUpTime <= DBL_CLICK_MS) {

        allowCtx = true;
        suppressCtx = false;
        waitingDbl = false;
        rightHeld = false;
        backwardReady = false;

        if (dblTimer) clearTimeout(dblTimer);
        dblTimer = null;

        return;
      }

      waitingDbl = false;
      if (dblTimer) clearTimeout(dblTimer);

      rightHeld = true;
      rightDownPos = pos;
      backwardReady = true;
      backDone = false;

      suppressCtx = true;
      allowCtx = false;
      return;
    }

    if (e.button === 0) {
      leftHeld = true;
      forwardDone = false;

      if (backwardReady && rightHeld && !backDone && (e.buttons & 2)) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        if (now - lastNavTime > DEBOUNCE_MS) {
          backDone = true;
          lastNavTime = now;
          suppressClicksUntil = now + CLICK_GUARD;
          history.back();
        }
      }
    }

  }, true);

  /* ═══════════════════════════════════════════
   * MOUSEUP
   * ═══════════════════════════════════════════ */

  document.addEventListener('mouseup', function (e) {
    if (!isEnabled()) return;
    doInitialCheck(e);

    if (e.button === 2) {
      rightHeld = false;
      backwardReady = false;

      stopZoomMode();

      lastRightUpTime = Date.now();
      lastRightUpPos = { x: e.clientX, y: e.clientY };
      waitingDbl = true;

      if (dblTimer) clearTimeout(dblTimer);
      dblTimer = setTimeout(function () {
        waitingDbl = false;
        dblTimer = null;
        backDone = false;
      }, DBL_CLICK_MS);
    }

    if (e.button === 0) {
      leftHeld = false;
      forwardDone = false;
    }

  }, true);

  /* ═══════════════════════════════════════════
   * MOUSEMOVE
   * ═══════════════════════════════════════════ */

  document.addEventListener('mousemove', function (e) {
    if (!isEnabled()) return;
    doInitialCheck(e);

    if (backwardReady && rightHeld && rightDownPos) {
      if (dist({ x: e.clientX, y: e.clientY }, rightDownPos) > BACK_RADIUS) {
        backwardReady = false;
      }
    }

    if (rightHeld && !(e.buttons & 2)) {
      rightHeld = false;
      backwardReady = false;
      stopZoomMode();
    }

    if (leftHeld && !(e.buttons & 1)) {
      leftHeld = false;
      forwardDone = false;
    }

  }, true);

  /* ═══════════════════════════════════════════
   * CONTEXT MENU
   * ═══════════════════════════════════════════ */

  document.addEventListener('contextmenu', function (e) {
    if (!isEnabled()) return;
    doInitialCheck(e);

    if (allowCtx) {
      allowCtx = false;
      return;
    }

    if (suppressCtx) {
      e.preventDefault();
      suppressCtx = false;
    }

  }, true);

})();

// Prevent double-injection
if (window.__WSS_INJECTED__) {
  // Already injected; allow updateConfig messages to continue
} else {
  window.__WSS_INJECTED__ = true;

  // --- Global State ---
  let isMouseDown = false;
  let isDragging = false;

  let ctrlPressed = false;
  let shiftPressed = false;
  let altPressed = false;

  let startNode = null;
  let startOffset = 0;

  let multiSelections = []; // Array<Range>
  let undoStack = [];
  let redoStack = [];
  let lockMode = false;

  let rafPending = false; // for overlay fallback
  const HIGHLIGHT_NAME = 'wss-multi';
  const STYLE_ID = 'wss-highlight-style';
  const OVERLAY_ID = 'multiSelectionHighlightContainer';

  let wordCharRegex = /[\w\-]/;

  const supportsCustomHighlights = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';

  // Domains
  const CHATGPT_DOMAINS = ['chatgpt.com', 'chat.openai.com'];

  function domainMatches(list) {
    const h = location.hostname.toLowerCase();
    return list.some(d => h === d || h.endsWith('.' + d));
  }
  function isChatGPTDomain() {
    return domainMatches(CHATGPT_DOMAINS);
  }

  // Config
  let config = {
    enabled: true,
    wordChars: '\\w\\-',
    highlightColor: '#ffeb3b',
    highlightAlpha: 0.28,
    separator: '\\n',
    altDragEnabled: true,
    multiSelectEnabled: true,
    chordNavEnabled: true,

    // Chat Enter Behavior
    enterOverrideEnabled: false, // OFF by default
    enterOverrideMode: 'auto' // 'auto' | 'force'
  };

  window.config = config;
  window.__WSS_RUNTIME_CONFIG__ = config;

  let enterDomainRules = {}; // { domain: 'on'|'off' }
  let enterPageRules = {}; // { pageKey: 'on'|'off' }

  function getPageKey() {
    try {
      const u = new URL(location.href);
      return u.origin + u.pathname + u.search;
    } catch { return location.href.split('#')[0]; }
  }

  // --- Utils ---
  function isEditable(el) {
    if (!el) return false;
    return el.isContentEditable || (['TEXTAREA', 'INPUT'].includes(el.tagName) && !el.readOnly && !el.disabled);
  }
  function getEditingHost(el) {
    if (!el) return null;
    if (el.isContentEditable) return el.closest('[contenteditable="true"]');
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return el;
    return el.closest('[contenteditable="true"], textarea, input');
  }
  function isCodeEditor(host) {
    if (!host) return false;
    const s = (host.className || '') + ' ' + (host.id || '');
    return /monaco|CodeMirror|ace_editor/i.test(s);
  }
  function getSeparator() {
    let sep = config.separator || '\\n';
    return sep.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r');
  }
  
  // Smart join that prevents double/triple newlines when combining multi-selections
  function smartJoinSelections(ranges) {
    if (ranges.length === 0) return '';
    const texts = ranges.map(r => r.toString()).filter(t => t);
    if (texts.length === 0) return '';
    if (texts.length === 1) return texts[0];
    
    // Join without adding extra separators - just concatenate the raw text
    // This preserves the original whitespace/newlines exactly as selected
    let result = '';
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      if (i === 0) {
        result = text;
      } else {
        // Check if previous ends with newline or current starts with newline
        const prevEndsWithNewline = /\n\s*$/.test(result);
        const currStartsWithNewline = /^\s*\n/.test(text);
        
        if (prevEndsWithNewline || currStartsWithNewline) {
          // Already has separation, just append
          result += text;
        } else {
          // Need to add separator
          result += getSeparator() + text;
        }
      }
    }
    return result;
  }
  
  function hexToRgba(hex, alpha = 0.28) {
    if (!hex) return `rgba(67,97,238,${alpha})`;
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  function compileWordRegex() {
    try { wordCharRegex = new RegExp(`[${config.wordChars}]`); }
    catch { wordCharRegex = /[\w\-]/; }
  }
  function isWordChar(ch) {
    if (!ch) return false;
    return wordCharRegex.test(ch);
  }

  // --- Storage Load (startup) ---
  chrome.storage.local.get(
    [
      'enabled','wordChars','highlightColor','separator',
      'altDragEnabled','multiSelectEnabled','chordNavEnabled',
      'enterOverrideEnabled','enterOverrideMode','enterDomainRules','enterPageRules'
    ],
    (res) => {
      Object.assign(config, {
        enabled: res.enabled ?? config.enabled,
        wordChars: res.wordChars ?? config.wordChars,
        highlightColor: res.highlightColor ?? config.highlightColor,
        separator: res.separator ?? config.separator,
        altDragEnabled: res.altDragEnabled ?? config.altDragEnabled,
        multiSelectEnabled: res.multiSelectEnabled ?? config.multiSelectEnabled,
        chordNavEnabled: res.chordNavEnabled ?? config.chordNavEnabled,
        enterOverrideEnabled: (res.enterOverrideEnabled !== undefined) ? !!res.enterOverrideEnabled : config.enterOverrideEnabled,
        enterOverrideMode: (res.enterOverrideMode === 'force') ? 'force' : 'auto'
      });
      enterDomainRules = res.enterDomainRules || {};
      enterPageRules = res.enterPageRules || {};
      compileWordRegex();
      ensureHighlightStyle();
      repaintHighlights();
      refreshEnterHooks();
    }
  );

  // --- Live updates via storage (no tabs permission needed) ---
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    const updated = {};
    if ('enabled' in changes) updated.enabled = !!changes.enabled.newValue;
    if ('wordChars' in changes) updated.wordChars = changes.wordChars.newValue;
    if ('highlightColor' in changes) updated.highlightColor = changes.highlightColor.newValue;
    if ('separator' in changes) updated.separator = changes.separator.newValue;
    if ('altDragEnabled' in changes) updated.altDragEnabled = !!changes.altDragEnabled.newValue;
    if ('multiSelectEnabled' in changes) updated.multiSelectEnabled = !!changes.multiSelectEnabled.newValue;
    if ('chordNavEnabled' in changes) updated.chordNavEnabled = !!changes.chordNavEnabled.newValue;
    if ('enterOverrideEnabled' in changes) updated.enterOverrideEnabled = !!changes.enterOverrideEnabled.newValue;
    if ('enterOverrideMode' in changes) updated.enterOverrideMode = (changes.enterOverrideMode.newValue === 'force') ? 'force' : 'auto';
    if ('enterDomainRules' in changes) enterDomainRules = changes.enterDomainRules.newValue || {};
    if ('enterPageRules' in changes) enterPageRules = changes.enterPageRules.newValue || {};

    if (Object.keys(updated).length) {
      Object.assign(config, updated);
      compileWordRegex();
      ensureHighlightStyle();
      repaintHighlights();
      if ('enabled' in updated && updated.enabled === false) cleanupAllUI();
      refreshEnterHooks();
    }
  });

  // --- Messaging: updateConfig + getSelections ---
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message) return;

    if (message.type === 'updateConfig') {
      if ('enabled' in message) config.enabled = !!message.enabled;
      if ('wordChars' in message) config.wordChars = message.wordChars || config.wordChars;
      if ('highlightColor' in message) config.highlightColor = message.highlightColor || config.highlightColor;
      if ('separator' in message) config.separator = message.separator || config.separator;
      if ('altDragEnabled' in message) config.altDragEnabled = !!message.altDragEnabled;
      if ('multiSelectEnabled' in message) config.multiSelectEnabled = !!message.multiSelectEnabled;
      if ('chordNavEnabled' in message) config.chordNavEnabled = !!message.chordNavEnabled;

      if ('enterOverrideEnabled' in message) config.enterOverrideEnabled = !!message.enterOverrideEnabled;
      if ('enterOverrideMode' in message) config.enterOverrideMode = (message.enterOverrideMode === 'force') ? 'force' : 'auto';
      if ('enterDomainRules' in message) enterDomainRules = message.enterDomainRules || {};
      if ('enterPageRules' in message) enterPageRules = message.enterPageRules || {};

      compileWordRegex();
      ensureHighlightStyle();
      repaintHighlights();

      if ('enabled' in message && message.enabled === false) {
        cleanupAllUI();
      }
      refreshEnterHooks();
      return;
    }

    if (message.type === 'getSelections') {
      try {
        const out = [];
        if (multiSelections && multiSelections.length > 0) {
          for (const r of multiSelections) {
            const t = (r && r.toString && r.toString()) || '';
            if (t && t.trim()) out.push({ text: t.trim() });
          }
        } else {
          const sel = window.getSelection && window.getSelection();
          const t = sel && sel.rangeCount > 0 ? sel.toString() : '';
          if (t && t.trim()) out.push({ text: t.trim() });
        }
        sendResponse({ selections: out });
      } catch (e) {
        try { sendResponse({ selections: [] }); } catch {}
      }
      return true;
    }
  });

  // --- Style for CSS Highlights ---
  function ensureHighlightStyle() {
    let style = document.getElementById(STYLE_ID);
    const rgba = hexToRgba(config.highlightColor, config.highlightAlpha);
    const css = supportsCustomHighlights ? `::highlight(${HIGHLIGHT_NAME}) { background-color: ${rgba}; }` : '';
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = css;
      document.documentElement.appendChild(style);
    } else if (style.textContent !== css) {
      style.textContent = css;
    }
  }

  // --- Modifier keys + Lock + Escape clear ---
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Control') ctrlPressed = true;
    if (e.key === 'Shift') shiftPressed = true;
    if (e.key === 'Alt') altPressed = true;

    if (ctrlPressed && !isEditable(e.target)) {
      const key = e.key.toLowerCase();
      if (key === 'z') {
        e.preventDefault();
        if (shiftPressed) redoSelection(); else undoSelection();
      } else if (key === 'y') {
        e.preventDefault();
        redoSelection();
      }
    }
    if (ctrlPressed && shiftPressed && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      lockMode = !lockMode;
      showToast(`Selection Lock: ${lockMode ? 'ON' : 'OFF'}`);
    }
    if (e.key === 'Escape') {
      if (multiSelections.length && !lockMode) {
        clearMultiSelection();
        repaintHighlights();
      }
    }
  });
  document.addEventListener('keyup', (e) => {
    if (e.key === 'Control') ctrlPressed = false;
    if (e.key === 'Shift') shiftPressed = false;
    if (e.key === 'Alt') altPressed = false;
  });
  window.addEventListener('blur', () => {
    ctrlPressed = shiftPressed = altPressed = false;
  });

  // --- Mouse flow ---
  document.addEventListener('mousedown', (e) => {
    if (!config.enabled) return;
    if (e.button !== 0) return;
    isMouseDown = true;
    isDragging = false;

    const selection = window.getSelection();
    startNode = null;
    startOffset = 0;
    if (selection.rangeCount > 0 && !selection.isCollapsed) {
      const range = selection.getRangeAt(0);
      startNode = range.startContainer;
      startOffset = range.startOffset;
    }
  }, true);

  document.addEventListener('mousemove', () => {
    if (!isMouseDown || !config.enabled) return;
    isDragging = true;
  }, true);

  document.addEventListener('mouseup', (e) => {
    if (!config.enabled) return;
    if (!isMouseDown) return;
    isMouseDown = false;
    if (!isDragging) return;
    isDragging = false;

    if (shiftPressed) return;

    const targetHost = getEditingHost(e.target);
    const selection = window.getSelection();
    if (!selection) return;

    if (targetHost && (targetHost.tagName === 'TEXTAREA' || targetHost.tagName === 'INPUT')) {
      if (ctrlPressed && config.multiSelectEnabled) showToast('Multi-selection is not supported in this input.');
      snapTextControlSelection(targetHost);
      return;
    }

    if (selection.rangeCount === 0 || selection.isCollapsed) return;

    if (altPressed && config.altDragEnabled) {
      if (handleAltDragLinkCopy(selection.getRangeAt(0))) return;
    }

    if (ctrlPressed && config.multiSelectEnabled) {
      const snappedRange = snapRangeToWords(selection.getRangeAt(0));
      if (!isRangeInMultiSelections(snappedRange)) {
        multiSelections.push(snappedRange);
        pushUndoState(multiSelections);
        redoStack = [];
        repaintHighlights();
      }
      clearSelection();
      return;
    }

    deferSnapCurrentSelection(2);
    if (!lockMode) clearMultiSelection();
    repaintHighlights();
  }, true);

  function isPlainInteraction(e) {
    return !(e.ctrlKey || e.shiftKey || e.altKey || e.metaKey);
  }
  
  // Check if click is on the selection popup
  function isClickOnPopup(e) {
    if (!selectionPopupHost) return false;
    // Check if target is the popup host or inside shadow DOM
    if (e.target === selectionPopupHost) return true;
    // Check composed path for shadow DOM
    const path = e.composedPath ? e.composedPath() : [];
    return path.includes(selectionPopupHost);
  }

  document.addEventListener('pointerdown', (e) => {
    if (!config.enabled) return;
    if (lockMode) return;
    if (e.button !== 0) return;
    if (!isPlainInteraction(e)) return;
    if (isClickOnPopup(e)) return; // Don't clear if clicking popup
    if (!multiSelections.length) return;
    clearMultiSelection();
    repaintHighlights();
  }, true);

  document.addEventListener('click', (e) => {
    if (!config.enabled) return;
    if (lockMode) return;
    if (!isPlainInteraction(e)) return;
    if (isClickOnPopup(e)) return; // Don't clear if clicking popup
    if (!multiSelections.length) return;
    clearMultiSelection();
    repaintHighlights();
  }, true);

  // --- Selection helpers ---
  function pushUndoState(selections) {
    undoStack.push(selections.map(r => r.cloneRange()));
    if (undoStack.length > 100) undoStack.shift();
  }
  function clearMultiSelection() {
    multiSelections = [];
    undoStack = [];
    redoStack = [];
    if (supportsCustomHighlights) CSS.highlights.delete(HIGHLIGHT_NAME);
    else removeOverlayHighlights();
  }
  function undoSelection() {
    if (undoStack.length < 2) return;
    redoStack.push(undoStack.pop());
    multiSelections = undoStack[undoStack.length - 1].map(r => r.cloneRange());
    repaintHighlights();
  }
  function redoSelection() {
    if (redoStack.length === 0) return;
    const state = redoStack.pop();
    undoStack.push(state.map(r => r.cloneRange()));
    multiSelections = state.map(r => r.cloneRange());
    repaintHighlights();
  }
  function clearSelection() {
    const sel = window.getSelection();
    if (sel) sel.removeAllRanges();
  }

  // --- Word snapping ---
  function snapRangeToWords(range) {
    const s = getWordBoundary(range.startContainer, range.startOffset, true);
    const e = getWordBoundary(range.endContainer, range.endOffset, false);
    const r = document.createRange();
    try { r.setStart(s.node, s.offset); } catch { r.setStart(range.startContainer, range.startOffset); }
    try { r.setEnd(e.node, e.offset); } catch { r.setEnd(range.endContainer, range.endOffset); }
    return r;
  }
  function getWordBoundary(node, offset, isStart) {
    if (node.nodeType !== Node.TEXT_NODE) {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
      if (isStart) { if (walker.nextNode()) { node = walker.currentNode; offset = 0; } }
      else { let last = null; while (walker.nextNode()) last = walker.currentNode; if (last) { node = last; offset = node.textContent.length; } }
    }
    if (node.nodeType !== Node.TEXT_NODE) return { node, offset };

    const text = node.textContent || '';
    let idx = Math.min(Math.max(offset, 0), text.length);
    if (isStart) while (idx > 0 && isWordChar(text[idx - 1])) idx--;
    else while (idx < text.length && isWordChar(text[idx])) idx++;
    return { node, offset: idx };
  }
  function deferSnapCurrentSelection(tries = 2) {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const original = sel.getRangeAt(0).cloneRange();
    const snapped = snapRangeToWords(original);
    const apply = () => {
      const s = window.getSelection(); if (!s) return;
      s.removeAllRanges(); s.addRange(snapped.cloneRange());
    };
    apply();
    if (tries > 1) requestAnimationFrame(() => apply());
  }

  // --- Snap in text controls ---
  function snapTextControlSelection(el) {
    try {
      const val = el.value || '';
      let start = el.selectionStart ?? 0;
      let end = el.selectionEnd ?? 0;
      if (start > end) [start, end] = [end, start];
      while (start > 0 && isWordChar(val[start - 1])) start--;
      while (end < val.length && isWordChar(val[end])) end++;
      el.setSelectionRange(start, end, 'none');
    } catch {}
  }

  // --- Overlap detection ---
  function isRangeInMultiSelections(range) {
    for (const selRange of multiSelections) if (rangesOverlap(selRange, range)) return true;
    return false;
  }
  function rangesOverlap(r1, r2) {
    if (r1.compareBoundaryPoints(Range.END_TO_START, r2) >= 0) return false;
    if (r1.compareBoundaryPoints(Range.START_TO_END, r2) <= 0) return false;
    return true;
  }

  // --- Highlights ---
  function verifyRangeConnected(r) {
    try { return r && r.startContainer && r.endContainer && r.startContainer.isConnected && r.endContainer.isConnected && !r.collapsed; }
    catch { return false; }
  }
  function repaintHighlights() {
    if (supportsCustomHighlights) {
      const connected = multiSelections.filter(verifyRangeConnected);
      try { const h = new Highlight(...connected); CSS.highlights.set(HIGHLIGHT_NAME, h); }
      catch { CSS.highlights.delete(HIGHLIGHT_NAME); }
    } else scheduleOverlayUpdate();
  }
  function getOverlay() {
    let container = document.getElementById(OVERLAY_ID);
    if (!container) {
      container = document.createElement('div');
      container.id = OVERLAY_ID;
      container.style.position = 'absolute';
      container.style.top = '0';
      container.style.left = '0';
      container.style.width = '100%';
      container.style.height = '100%';
      container.style.pointerEvents = 'none';
      container.style.zIndex = '2147483647';
      document.body.appendChild(container);
    }
    return container;
  }
  function removeOverlayHighlights() {
    const c = document.getElementById(OVERLAY_ID);
    if (c) c.innerHTML = '';
  }
  function scheduleOverlayUpdate() {
    if (!multiSelections.length) { removeOverlayHighlights(); return; }
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      const container = getOverlay();
      container.innerHTML = '';
      const rgba = hexToRgba(config.highlightColor, config.highlightAlpha);
      for (const r of multiSelections) {
        const rects = r.getClientRects();
        for (const rect of rects) {
          const div = document.createElement('div');
          div.style.position = 'absolute';
          div.style.left = rect.left + window.scrollX + 'px';
          div.style.top = rect.top + window.scrollY + 'px';
          div.style.width = rect.width + 'px';
          div.style.height = rect.height + 'px';
          div.style.background = rgba;
          div.style.borderRadius = '3px';
          div.style.pointerEvents = 'none';
          container.appendChild(div);
        }
      }
    });
  }
  document.addEventListener('scroll', () => {
    if (!config.enabled || supportsCustomHighlights) return;
    if (multiSelections.length === 0) return;
    scheduleOverlayUpdate();
  }, true);
  window.addEventListener('resize', () => {
    if (!config.enabled || supportsCustomHighlights) return;
    if (multiSelections.length === 0) return;
    scheduleOverlayUpdate();
  });

  // --- Copy combined (Ctrl+C) ---
  // Only intercept when there are 2+ multi-selections to combine
  // For single selection, let Chrome's native copy work (preserves formatting correctly)
  document.addEventListener('copy', (e) => {
    if (!config.enabled) return;
    if (!ctrlPressed) return;
    if (multiSelections.length < 2) return; // Let Chrome handle single or no selections
    if (isEditable(e.target)) return;

    e.preventDefault();
    // Use smart join to prevent double newlines when combining multiple selections
    const combined = smartJoinSelections(multiSelections);
    if (!combined) return;
    e.clipboardData.setData('text/plain', combined);
    showToast('Copied ' + multiSelections.length + ' selections!');
  });

  // --- Alt+drag link copy ---
  function handleAltDragLinkCopy(range) {
    if (!range) return false;
    let node = range.startContainer;
    while (node && node !== document) {
      if (node.nodeName === 'A' && node.href) {
        const linkRange = document.createRange();
        linkRange.selectNodeContents(node);
        highlightTemporary(linkRange);
        navigator.clipboard.writeText(node.href)
          .then(() => showToast('Link copied!'))
          .catch(() => showToast('Failed to copy link'));
        return true;
      }
      node = node.parentNode;
    }
    return false;
  }
  function highlightTemporary(range) {
    const rects = range.getClientRects();
    const c = getOverlay();
    const rgba = 'rgba(40, 167, 69, 0.35)';
    rects.forEach(rect => {
      const d = document.createElement('div');
      d.style.position = 'absolute';
      d.style.left = rect.left + window.scrollX + 'px';
      d.style.top = rect.top + window.scrollY + 'px';
      d.style.width = rect.width + 'px';
      d.style.height = rect.height + 'px';
      d.style.background = rgba;
      d.style.borderRadius = '4px';
      d.style.pointerEvents = 'none';
      c.appendChild(d);
      setTimeout(() => d.remove(), 650);
    });
  }

  // --- Toast ---
  let toastTimeout;
  function showToast(message) {
    let toast = document.getElementById('wordsnap-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'wordsnap-toast';
      toast.style.position = 'fixed';
      toast.style.bottom = '20px';
      toast.style.left = '50%';
      toast.style.transform = 'translateX(-50%)';
      toast.style.background = 'rgba(0,0,0,0.7)';
      toast.style.color = '#fff';
      toast.style.padding = '8px 16px';
      toast.style.borderRadius = '6px';
      toast.style.fontSize = '14px';
      toast.style.zIndex = '2147483647';
      toast.style.transition = 'opacity 150ms ease';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.opacity = '1';
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => { toast.style.opacity = '0'; }, 1500);
  }

  // ---------- Chat Enter Override (toggle-aware with rules) ----------
  function siteLikelyEnterSends(host) {
    try {
      const hintAttr = (host.getAttribute && host.getAttribute('enterkeyhint')) || '';
      const hintProp = (host.enterKeyHint) || '';
      const hint = (hintAttr || hintProp || '').toLowerCase();
      if (hint === 'send' || hint === 'go' || hint === 'search') return true;
    } catch {}

    const container = host.closest('form, [role="form"], [data-chat-root], .composer, .input, .toolbar') || host.parentElement || host;
    const text = (container && container.innerText || '').toLowerCase();
    if ((/shift\+enter/.test(text) && /new\s?line|newline|line break|add a new line/.test(text)) ||
        /enter to send|press enter to send|enter=send/.test(text)) {
      return true;
    }

    if (isChatGPTDomain()) return true;

    return false;
  }

  function shouldApplyEnterOverride(host) {
    if (!config.enabled || !config.enterOverrideEnabled) return false;
    if (!host || isCodeEditor(host)) return false;

    const pageKey = getPageKey();
    const domain = location.hostname;

    const p = enterPageRules[pageKey];
    if (p === 'on') return true;
    if (p === 'off') return false;

    const s = enterDomainRules[domain];
    if (s === 'on') return true;
    if (s === 'off') return false;

    if (config.enterOverrideMode === 'force') return true;
    return siteLikelyEnterSends(host);
  }

  let docEnterHandlerAttached = false;
  let docEnterHandler = null;

  function attachDocEnterHandler() {
    if (docEnterHandlerAttached) return;
    docEnterHandler = function(e) {
      if (!config.enabled || !config.enterOverrideEnabled) return;
      if (!e.isTrusted) return;
      if (e.key !== 'Enter' || e.repeat) return;

      const host = getEditingHost(e.target);
      if (!host) return;
      if (!shouldApplyEnterOverride(host)) return;

      e.preventDefault();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      e.stopPropagation();

      if (e.shiftKey) {
        sendMessageByDomain(host);
      } else {
        if (isChatGPTDomain()) insertNewlineInPM(host);
        else insertNewlineGeneric(host);
      }
    };
    document.addEventListener('keydown', docEnterHandler, true);
    docEnterHandlerAttached = true;
  }
  function detachDocEnterHandler() {
    if (!docEnterHandlerAttached) return;
    document.removeEventListener('keydown', docEnterHandler, true);
    docEnterHandler = null;
    docEnterHandlerAttached = false;
  }

  // ChatGPT editor-level resiliency
  let chatgptObserver = null;
  function setupChatGPTEnterOverride() {
    if (!isChatGPTDomain()) return;
    document.querySelectorAll('div.ProseMirror[contenteditable="true"]').forEach(attachChatGPTHandler);

    if (!chatgptObserver) {
      chatgptObserver = new MutationObserver((muts) => {
        for (const m of muts) {
          m.addedNodes && m.addedNodes.forEach(n => {
            if (n.nodeType === 1) {
              if (n.matches?.('div.ProseMirror[contenteditable="true"]')) attachChatGPTHandler(n);
              n.querySelectorAll?.('div.ProseMirror[contenteditable="true"]').forEach(attachChatGPTHandler);
            }
          });
        }
      });
      chatgptObserver.observe(document.documentElement, { childList: true, subtree: true });
    }
  }

  function attachChatGPTHandler(ed) {
    if (!ed || ed.__wss_enter_patched) return;
    ed.__wss_enter_patched = true;

    const handler = (e) => {
      if (!config.enabled || !config.enterOverrideEnabled) return;
      if (!isChatGPTDomain()) return;
      if (e.key !== 'Enter' || e.repeat) return;

      const host = getEditingHost(e.target) || ed;
      if (!shouldApplyEnterOverride(host)) return;

      e.preventDefault();
      if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
      e.stopPropagation();

      if (e.shiftKey) {
        sendChatGPT();
      } else {
        insertNewlineInPM(ed);
      }
    };
    ed.__wss_enter_handler = handler;
    ed.addEventListener('keydown', handler, true);
    ed.addEventListener('keydown', handler, false);
  }

  function detachChatGPTEnterOverride() {
    document.querySelectorAll('div.ProseMirror[contenteditable="true"]').forEach(ed => {
      const h = ed.__wss_enter_handler;
      if (h) {
        ed.removeEventListener('keydown', h, true);
        ed.removeEventListener('keydown', h, false);
        ed.__wss_enter_handler = null;
        ed.__wss_enter_patched = false;
      }
    });
    if (chatgptObserver) {
      chatgptObserver.disconnect();
      chatgptObserver = null;
    }
  }

  function refreshEnterHooks() {
    if (!config.enabled || !config.enterOverrideEnabled) {
      detachDocEnterHandler();
      detachChatGPTEnterOverride();
      return;
    }
    attachDocEnterHandler();
    setupChatGPTEnterOverride();
  }

  // Insert newline in ProseMirror (ChatGPT-safe)
  function insertNewlineInPM(ed) {
    try {
      ed.focus();
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !ed.contains(sel.anchorNode)) {
        const r = document.createRange();
        r.selectNodeContents(ed);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
      }
      manualBrAtSelection(ed);
      requestAnimationFrame(() => ensureBreakIfSpace(ed));
    } catch {}
  }

  // Generic newline
  function insertNewlineGeneric(el) {
    if (!el) return;
    if (el.isContentEditable) {
      if (dispatchEditorInsert(el, 'insertParagraph')) return;
      if (dispatchEditorInsert(el, 'insertLineBreak')) return;
      try { if (document.execCommand('insertParagraph')) return; } catch {}
      try { if (document.execCommand('insertLineBreak')) return; } catch {}
      try { if (document.execCommand('insertHTML', false, '<br>')) { placeCaretAfterLastNode(el); return; } } catch {}
      manualBrAtSelection(el);
    } else if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      try {
        const start = el.selectionStart ?? 0;
        const end = el.selectionEnd ?? 0;
        const val = el.value || '';
        el.value = val.slice(0, start) + '\n' + val.slice(end);
        el.setSelectionRange(start + 1, start + 1, 'none');
      } catch {}
    }
  }

  function dispatchEditorInsert(el, type) {
    try {
      const before = new InputEvent('beforeinput', { inputType: type, bubbles: true, cancelable: true, composed: true, data: null });
      const notCanceled = el.dispatchEvent(before);
      if (!notCanceled || before.defaultPrevented) return true;
      const input = new InputEvent('input', { inputType: type, bubbles: true, cancelable: false, composed: true, data: null });
      el.dispatchEvent(input);
      return true;
    } catch { return false; }
  }

  function ensureBreakIfSpace(root) {
    try {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return false;
      let sc = sel.anchorNode;
      let so = sel.anchorOffset;

      if (sc && sc.nodeType === Node.ELEMENT_NODE) {
        const prev = sc.childNodes[so - 1] || sc.childNodes[so];
        if (prev && prev.nodeType === Node.TEXT_NODE) { sc = prev; so = prev.textContent.length; }
      }
      if (!sc) return false;

      if (sc.nodeType === Node.TEXT_NODE) {
        const text = sc.textContent || '';
        if (so > 0 && text[so - 1] === ' ') {
          const parent = sc.parentNode;
          const before = text.slice(0, so - 1);
          const after = text.slice(so);
          sc.textContent = before;
          const br = document.createElement('br');
          const zwsp = document.createTextNode('\u200B');
          const afterNode = document.createTextNode(after);
          if (sc.nextSibling) parent.insertBefore(br, sc.nextSibling);
          else parent.appendChild(br);
          parent.insertBefore(zwsp, br.nextSibling);
          parent.insertBefore(afterNode, zwsp.nextSibling);

          const nr = document.createRange();
          nr.setStartAfter(zwsp);
          nr.collapse(true);
          sel.removeAllRanges();
          sel.addRange(nr);
          return true;
        }
      }
    } catch {}
    return false;
  }

  function placeCaretAfterLastNode(root) {
    try {
      const sel = window.getSelection();
      if (!sel) return;
      const r = document.createRange();
      let node = root;
      while (node && node.lastChild) node = node.lastChild;
      if (node && node.nodeType === Node.TEXT_NODE) r.setStart(node, node.textContent.length);
      else if (node) r.setStartAfter(node);
      else r.setStart(root, root.childNodes.length);
      r.collapse(true);
      sel.removeAllRanges();
      sel.addRange(r);
    } catch {}
  }

  function manualBrAtSelection(root) {
    try {
      const sel = window.getSelection();
      if (!sel) return;
      if (!sel.rangeCount || !root.contains(sel.anchorNode)) {
        const r = document.createRange();
        r.selectNodeContents(root);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
      }
      const r = sel.getRangeAt(0);
      r.deleteContents();
      const br = document.createElement('br');
      r.insertNode(br);
      const zwsp = document.createTextNode('\u200B');
      br.after(zwsp);
      const nr = document.createRange();
      nr.setStartAfter(zwsp);
      nr.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nr);
    } catch {}
  }

  // --- Sending helpers ---
  function sendMessageByDomain(el) {
    if (domainMatches(CHATGPT_DOMAINS)) {
      if (sendChatGPT()) return;
    }
    if (genericSend(el)) return;

    const evt = new Event('submit', { bubbles: true, cancelable: true });
    el?.dispatchEvent?.(evt);
  }
  function sendChatGPT() {
    const candidates = document.querySelectorAll(
      'button[data-testid="send-button"]:not([disabled]), ' +
      'button[aria-label*="send" i]:not([disabled]), ' +
      'button[type="submit"]:not([disabled])'
    );
    for (const btn of candidates) { btn.click(); return true; }
    return false;
  }
  function genericSend(el) {
    const form = el?.form || el?.closest?.('form');
    if (form) {
      const btn = form.querySelector('button[type="submit"]:not([disabled])');
      if (btn) { btn.click(); return true; }
      if (form.requestSubmit) { form.requestSubmit(); return true; }
      form.submit(); return true;
    }
    const root = el?.closest?.('form, [role="form"], [data-chat-root]') || document;
    const candidates = root.querySelectorAll(
      'button[type="submit"]:not([disabled]), ' +
      'button[data-testid*="send"]:not([disabled]), ' +
      'button[aria-label*="send" i]:not([disabled]), ' +
      '[role="button"][aria-label*="send" i]'
    );
    if (candidates.length) { candidates[0].click(); return true; }
    return false;
  }

  // --- Cleanup/refresh helpers ---
  function cleanupAllUI() {
    try { if (CSS.highlights) CSS.highlights.delete(HIGHLIGHT_NAME); } catch {}
    removeOverlayHighlights();
    clearMultiSelection();
    hideSelectionPopup();
  }

  // ==================== ULTRA-ROBUST SELECTION POPUP ====================
  // Uses Shadow DOM for complete isolation from website styles
  // Works everywhere: text boxes, contenteditable, code editors, etc.

  const POPUP_HOST_ID = 'wss-selection-popup-host';
  let selectionPopupHost = null;
  let selectionPopupRoot = null;
  let selectionPopupEl = null;
  let popupHideTimeout = null;
  let lastSelectionRect = null;
  let isPopupHovered = false;
  let lastActiveElement = null;
  let lastSelectionStart = null;
  let lastSelectionEnd = null;
  let lastSelectionText = '';
  let hasActiveSelection = false; // Track if we have a valid selection
  let lastValidRect = null; // Store last known good position

  // Create the popup host with Shadow DOM
  function ensureSelectionPopup() {
    if (selectionPopupHost && document.body.contains(selectionPopupHost)) return selectionPopupRoot;

    // Create host element
    selectionPopupHost = document.createElement('div');
    selectionPopupHost.id = POPUP_HOST_ID;
    selectionPopupHost.style.cssText = `
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      width: 0 !important;
      height: 0 !important;
      overflow: visible !important;
      z-index: 2147483647 !important;
      pointer-events: none !important;
    `;

    // Attach shadow DOM for complete isolation
    selectionPopupRoot = selectionPopupHost.attachShadow({ mode: 'closed' });

    // Inject styles into shadow DOM
    const style = document.createElement('style');
    style.textContent = `
      * {
        box-sizing: border-box !important;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif !important;
      }
      .wss-popup {
        position: fixed !important;
        display: none;
        flex-direction: row !important;
        align-items: center !important;
        gap: 2px !important;
        padding: 4px 6px !important;
        background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%) !important;
        border: 1px solid rgba(255,255,255,0.15) !important;
        border-radius: 8px !important;
        box-shadow: 0 4px 20px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,255,255,0.05) !important;
        z-index: 2147483647 !important;
        pointer-events: auto !important;
        opacity: 0;
        transform: translateY(5px) scale(0.95);
        transition: opacity 0.15s ease, transform 0.15s ease !important;
        backdrop-filter: blur(10px) !important;
        -webkit-backdrop-filter: blur(10px) !important;
      }
      .wss-popup.visible {
        display: flex !important;
        opacity: 1 !important;
        transform: translateY(0) scale(1) !important;
      }
      .wss-popup-btn {
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 4px !important;
        padding: 6px 10px !important;
        border: none !important;
        border-radius: 5px !important;
        background: transparent !important;
        color: #e0e0e0 !important;
        font-size: 12px !important;
        font-weight: 500 !important;
        cursor: pointer !important;
        transition: all 0.12s ease !important;
        white-space: nowrap !important;
        outline: none !important;
        min-width: 0 !important;
        line-height: 1 !important;
      }
      .wss-popup-btn:hover {
        background: rgba(255,255,255,0.12) !important;
        color: #fff !important;
        transform: translateY(-1px) !important;
      }
      .wss-popup-btn:active {
        transform: translateY(0) scale(0.97) !important;
        background: rgba(255,255,255,0.18) !important;
      }
      .wss-popup-btn svg {
        width: 14px !important;
        height: 14px !important;
        fill: currentColor !important;
        flex-shrink: 0 !important;
      }
      .wss-popup-divider {
        width: 1px !important;
        height: 18px !important;
        background: rgba(255,255,255,0.15) !important;
        margin: 0 2px !important;
      }
      .wss-popup-btn.copy-btn:hover { color: #4fc3f7 !important; }
      .wss-popup-btn.cut-btn:hover { color: #ffb74d !important; }
      .wss-popup-btn.search-btn:hover { color: #81c784 !important; }
      .wss-popup-btn.paste-btn:hover { color: #ba68c8 !important; }
    `;
    selectionPopupRoot.appendChild(style);

    // Create popup element
    selectionPopupEl = document.createElement('div');
    selectionPopupEl.className = 'wss-popup';
    selectionPopupEl.innerHTML = `
      <button class="wss-popup-btn copy-btn" data-action="copy" title="Copy (Ctrl+C)">
        <svg viewBox="0 0 24 24"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>
        <span>Copy</span>
      </button>
      <button class="wss-popup-btn cut-btn" data-action="cut" title="Cut (Ctrl+X)">
        <svg viewBox="0 0 24 24"><path d="M9.64 7.64c.23-.5.36-1.05.36-1.64 0-2.21-1.79-4-4-4S2 3.79 2 6s1.79 4 4 4c.59 0 1.14-.13 1.64-.36L10 12l-2.36 2.36C7.14 14.13 6.59 14 6 14c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4c0-.59-.13-1.14-.36-1.64L12 14l7 7h3v-1L9.64 7.64zM6 8c-1.1 0-2-.89-2-2s.9-2 2-2 2 .89 2 2-.9 2-2 2zm0 12c-1.1 0-2-.89-2-2s.9-2 2-2 2 .89 2 2-.9 2-2 2zm6-7.5c-.28 0-.5-.22-.5-.5s.22-.5.5-.5.5.22.5.5-.22.5-.5.5zM19 3l-6 6 2 2 7-7V3z"/></svg>
        <span>Cut</span>
      </button>
      <button class="wss-popup-btn search-btn" data-action="search" title="Search Google">
        <svg viewBox="0 0 24 24"><path d="M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z"/></svg>
        <span>Search</span>
      </button>
      <div class="wss-popup-divider"></div>
      <button class="wss-popup-btn paste-btn" data-action="paste" title="Paste (Ctrl+V)">
        <svg viewBox="0 0 24 24"><path d="M19 2h-4.18C14.4.84 13.3 0 12 0c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm7 18H5V4h2v3h10V4h2v16z"/></svg>
        <span>Paste</span>
      </button>
    `;
    selectionPopupRoot.appendChild(selectionPopupEl);

    // Event listeners inside shadow DOM
    selectionPopupEl.addEventListener('mouseenter', () => {
      isPopupHovered = true;
      clearTimeout(popupHideTimeout);
    });
    selectionPopupEl.addEventListener('mouseleave', () => {
      isPopupHovered = false;
      scheduleHidePopup(300);
    });

    // Button click handlers
    selectionPopupEl.querySelectorAll('.wss-popup-btn').forEach(btn => {
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const action = btn.dataset.action;
        handlePopupAction(action);
      });
    });

    // Append to body
    document.body.appendChild(selectionPopupHost);
    return selectionPopupRoot;
  }

  // Get selection info (works for both regular selection and input/textarea)
  function getSelectionInfo() {
    const activeEl = document.activeElement;
    const sel = window.getSelection();

    // Check for input/textarea selection
    if (activeEl && (activeEl.tagName === 'TEXTAREA' || 
        (activeEl.tagName === 'INPUT' && /text|search|url|tel|password/.test(activeEl.type || 'text')))) {
      const start = activeEl.selectionStart;
      const end = activeEl.selectionEnd;
      if (start !== end && start != null && end != null) {
        const text = activeEl.value.substring(start, end);
        if (text && text.trim()) {
          // Get position for input/textarea
          const rect = getInputSelectionRect(activeEl, start, end);
          return {
            type: 'input',
            element: activeEl,
            text: text,
            start: start,
            end: end,
            rect: rect
          };
        }
      }
    }

    // Check for regular text selection
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const text = sel.toString();
      if (text && text.trim()) {
        const range = sel.getRangeAt(0);
        const rects = range.getClientRects();
        
        if (rects.length > 0) {
          // Find the best visible rect for popup positioning
          // Priority: 1. First visible rect from top, 2. Any visible rect, 3. Last valid rect
          let bestRect = null;
          let firstVisibleRect = null;
          
          for (let i = 0; i < rects.length; i++) {
            const r = rects[i];
            // Check if this rect is at least partially visible in viewport
            const isVisible = r.bottom > 0 && r.top < window.innerHeight && 
                             r.right > 0 && r.left < window.innerWidth &&
                             r.width > 0 && r.height > 0;
            
            if (isVisible) {
              if (!firstVisibleRect) {
                firstVisibleRect = r;
              }
              // Prefer a rect that's fully visible and near the top of visible area
              if (!bestRect || r.top < bestRect.top) {
                bestRect = r;
              }
            }
          }
          
          // Use best visible rect, or first visible, or first rect as fallback
          const chosenRect = bestRect || firstVisibleRect || rects[0];
          
          const resultRect = {
            top: chosenRect.top,
            left: chosenRect.left,
            width: chosenRect.width,
            height: chosenRect.height,
            right: chosenRect.right,
            bottom: chosenRect.bottom
          };
          
          // Store as last valid rect
          lastValidRect = resultRect;
          
          return {
            type: 'selection',
            range: range.cloneRange(),
            text: text,
            rect: resultRect
          };
        } else if (lastValidRect && hasActiveSelection) {
          // No rects but we have a stored selection - use last known position
          return {
            type: 'selection',
            range: range.cloneRange(),
            text: text,
            rect: lastValidRect
          };
        }
      }
    }

    return null;
  }

  // Get approximate rect for input/textarea selection
  function getInputSelectionRect(el, start, end) {
    const rect = el.getBoundingClientRect();
    
    // Create a hidden div to measure text
    const mirror = document.createElement('div');
    const computed = window.getComputedStyle(el);
    
    mirror.style.cssText = `
      position: absolute !important;
      visibility: hidden !important;
      white-space: pre-wrap !important;
      word-wrap: break-word !important;
      overflow: hidden !important;
      font: ${computed.font} !important;
      padding: ${computed.padding} !important;
      border: ${computed.border} !important;
      width: ${el.offsetWidth}px !important;
      line-height: ${computed.lineHeight} !important;
      letter-spacing: ${computed.letterSpacing} !important;
    `;
    
    const text = el.value || '';
    const beforeText = text.substring(0, start);
    const selectedText = text.substring(start, end);
    
    const beforeSpan = document.createElement('span');
    beforeSpan.textContent = beforeText;
    
    const selectedSpan = document.createElement('span');
    selectedSpan.textContent = selectedText || 'X';
    
    mirror.appendChild(beforeSpan);
    mirror.appendChild(selectedSpan);
    document.body.appendChild(mirror);
    
    const selectedRect = selectedSpan.getBoundingClientRect();
    const mirrorRect = mirror.getBoundingClientRect();
    
    // Calculate offset within the input
    const offsetTop = selectedRect.top - mirrorRect.top;
    const offsetLeft = selectedRect.left - mirrorRect.left;
    
    document.body.removeChild(mirror);
    
    // Adjust for scroll
    const scrollTop = el.scrollTop || 0;
    const scrollLeft = el.scrollLeft || 0;
    
    return {
      top: rect.top + offsetTop - scrollTop,
      left: rect.left + Math.min(offsetLeft - scrollLeft, rect.width - 50),
      width: Math.min(selectedRect.width, rect.width),
      height: selectedRect.height || parseInt(computed.lineHeight) || 20,
      right: rect.left + offsetLeft + selectedRect.width,
      bottom: rect.top + offsetTop + selectedRect.height
    };
  }

  // Position and show the popup
  function showSelectionPopup(info) {
    if (!config.enabled) return;
    
    ensureSelectionPopup();
    if (!selectionPopupEl) return;

    clearTimeout(popupHideTimeout);

    const rect = info.rect;
    if (!rect) return;

    // Mark that we have an active selection
    hasActiveSelection = true;
    
    // Store selection info for later use
    lastSelectionText = info.text;
    lastActiveElement = info.element || null;
    lastSelectionStart = info.start;
    lastSelectionEnd = info.end;
    lastSelectionRect = rect;
    lastValidRect = rect; // Store as valid rect

    // Calculate position (above the selection)
    const popupHeight = 40;
    const popupWidth = 280;
    const margin = 8;

    let top = rect.top - popupHeight - margin;
    let left = rect.left + (rect.width / 2) - (popupWidth / 2);

    // If not enough space above, show below
    if (top < 10) {
      top = rect.bottom + margin;
    }

    // Keep within viewport
    if (left < 10) left = 10;
    if (left + popupWidth > window.innerWidth - 10) {
      left = window.innerWidth - popupWidth - 10;
    }

    selectionPopupEl.style.top = `${top}px`;
    selectionPopupEl.style.left = `${left}px`;

    // Show with animation
    requestAnimationFrame(() => {
      selectionPopupEl.classList.add('visible');
    });
  }

  function hideSelectionPopup(clearStoredInfo = true) {
    if (selectionPopupEl) {
      selectionPopupEl.classList.remove('visible');
      selectionPopupEl.style.opacity = '';
    }
    // Only clear stored info if explicitly requested (not needed for paste to work)
    if (clearStoredInfo) {
      hasActiveSelection = false;
      lastSelectionText = '';
      lastActiveElement = null;
      lastSelectionStart = null;
      lastSelectionEnd = null;
      lastValidRect = null;
    }
  }

  function scheduleHidePopup(delay = 200) {
    clearTimeout(popupHideTimeout);
    popupHideTimeout = setTimeout(() => {
      if (!isPopupHovered) {
        hideSelectionPopup();
      }
    }, delay);
  }

  // Handle popup button actions
  async function handlePopupAction(action) {
    const sel = window.getSelection();
    
    try {
      switch (action) {
        case 'copy':
          await performCopy();
          showToast('Copied!');
          hideSelectionPopup();
          break;

        case 'cut':
          await performCut();
          showToast('Cut!');
          hideSelectionPopup();
          break;

        case 'search':
          performSearch();
          hideSelectionPopup();
          break;

        case 'paste':
          await performPaste();
          showToast('Pasted!');
          hideSelectionPopup();
          break;
      }
    } catch (err) {
      console.error('Popup action error:', err);
      showToast('Action failed');
    }
  }

  // Copy action
  async function performCopy() {
    // For 2+ multi-selections, use our custom logic to combine them
    if (multiSelections.length >= 2) {
      const textToCopy = smartJoinSelections(multiSelections);
      if (textToCopy) {
        await navigator.clipboard.writeText(textToCopy);
        showToast('Copied ' + multiSelections.length + ' selections!');
      }
      return;
    }
    
    // For single multi-selection, restore it to the browser's selection and copy natively
    if (multiSelections.length === 1) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(multiSelections[0].cloneRange());
    }
    
    // For input/textarea, ensure it's focused and has selection
    if (lastActiveElement && (lastActiveElement.tagName === 'TEXTAREA' || lastActiveElement.tagName === 'INPUT')) {
      lastActiveElement.focus();
    }
    
    // Use Chrome's native copy - preserves formatting correctly
    const success = document.execCommand('copy');
    if (!success) {
      // Fallback to clipboard API if execCommand fails
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) {
        await navigator.clipboard.writeText(sel.toString());
      } else if (lastSelectionText) {
        await navigator.clipboard.writeText(lastSelectionText);
      }
    }
  }

  // Cut action
  async function performCut() {
    await performCopy();

    // Now delete the selection
    if (lastActiveElement && (lastActiveElement.tagName === 'TEXTAREA' || lastActiveElement.tagName === 'INPUT')) {
      const start = lastActiveElement.selectionStart;
      const end = lastActiveElement.selectionEnd;
      if (start !== end) {
        const val = lastActiveElement.value;
        lastActiveElement.value = val.substring(0, start) + val.substring(end);
        lastActiveElement.selectionStart = lastActiveElement.selectionEnd = start;
        lastActiveElement.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } else {
      // For contenteditable or regular selection
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) {
        const range = sel.getRangeAt(0);
        const container = range.commonAncestorContainer;
        const editHost = getEditingHost(container.nodeType === Node.ELEMENT_NODE ? container : container.parentElement);
        
        if (editHost && isEditable(editHost)) {
          // Delete the selected content
          try {
            document.execCommand('delete', false, null);
          } catch {
            range.deleteContents();
          }
        }
      }
    }
  }

  // Search action
  function performSearch() {
    let query = '';

    if (multiSelections.length > 0) {
      query = multiSelections.map(r => r.toString()).filter(t => t && t.trim()).join(' ');
    } else if (lastActiveElement && (lastActiveElement.tagName === 'TEXTAREA' || lastActiveElement.tagName === 'INPUT')) {
      const start = lastActiveElement.selectionStart;
      const end = lastActiveElement.selectionEnd;
      if (start !== end) {
        query = lastActiveElement.value.substring(start, end);
      }
    } else {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed) {
        query = sel.toString();
      } else if (lastSelectionText) {
        query = lastSelectionText;
      }
    }

    if (query && query.trim()) {
      window.open(`https://www.google.com/search?q=${encodeURIComponent(query.trim())}`, '_blank');
    }
  }

  // Paste action - ultra robust for all editors including Monaco, CodeMirror, Ace
  async function performPaste() {
    let clipboardText = '';
    
    try {
      clipboardText = await navigator.clipboard.readText();
    } catch (err) {
      console.log('Clipboard API failed, trying fallback:', err);
      // Fallback: try execCommand
      const textarea = document.createElement('textarea');
      textarea.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;';
      document.body.appendChild(textarea);
      textarea.focus();
      try {
        document.execCommand('paste');
        clipboardText = textarea.value;
      } catch (e) {
        console.log('execCommand paste failed:', e);
      }
      document.body.removeChild(textarea);
    }

    if (!clipboardText) {
      showToast('Clipboard empty or access denied');
      return;
    }

    // Store the target element before any async operations
    const storedActiveElement = lastActiveElement;
    const storedSelectionStart = lastSelectionStart;
    const storedSelectionEnd = lastSelectionEnd;
    
    // Determine where to paste - prioritize stored element from selection
    
    // Check if we have a stored active element (input/textarea) from when selection was made
    if (storedActiveElement && document.body.contains(storedActiveElement)) {
      if (storedActiveElement.tagName === 'TEXTAREA' || storedActiveElement.tagName === 'INPUT') {
        storedActiveElement.focus();
        // Restore selection position if available
        if (storedSelectionStart != null && storedSelectionEnd != null) {
          try {
            storedActiveElement.setSelectionRange(storedSelectionStart, storedSelectionEnd);
          } catch {}
        }
        await pasteIntoInputOrTextarea(storedActiveElement, clipboardText);
        return;
      } else if (isEditable(storedActiveElement)) {
        storedActiveElement.focus();
        await pasteIntoContentEditable(storedActiveElement, clipboardText, null, null);
        return;
      }
    }

    // Check current active element
    const activeEl = document.activeElement;
    if (activeEl && activeEl !== document.body && activeEl !== document.documentElement) {
      if (activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'INPUT') {
        await pasteIntoInputOrTextarea(activeEl, clipboardText);
        return;
      }

      // Check for code editors (Monaco, CodeMirror, Ace)
      const codeEditorHost = findCodeEditorHost(activeEl);
      if (codeEditorHost) {
        await pasteIntoCodeEditor(codeEditorHost, clipboardText);
        return;
      }

      if (isEditable(activeEl)) {
        await pasteIntoContentEditable(activeEl, clipboardText, null, null);
        return;
      }
    }

    // Check for contenteditable via selection
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const container = range.commonAncestorContainer;
      const el = container.nodeType === Node.ELEMENT_NODE ? container : container.parentElement;
      const editHost = getEditingHost(el);

      if (editHost && isEditable(editHost)) {
        editHost.focus();
        await pasteIntoContentEditable(editHost, clipboardText, range, sel);
        return;
      }
    }

    // Fallback: find any editable element on the page
    const editableEl = document.querySelector('[contenteditable="true"]:focus, textarea:focus, input[type="text"]:focus, input:not([type]):focus') ||
                       document.querySelector('[contenteditable="true"], textarea, input[type="text"], input:not([type])');
    if (editableEl) {
      editableEl.focus();
      if (editableEl.tagName === 'INPUT' || editableEl.tagName === 'TEXTAREA') {
        await pasteIntoInputOrTextarea(editableEl, clipboardText);
      } else {
        await pasteIntoContentEditable(editableEl, clipboardText, null, null);
      }
      return;
    }

    showToast('No editable field found to paste into');
  }

  // Paste into input or textarea - ultra robust, overrides site scripts
  async function pasteIntoInputOrTextarea(el, text) {
    if (!el || !text) return;
    
    // Store original handlers to restore later if needed
    const originalOnInput = el.oninput;
    const originalOnChange = el.onchange;
    
    try {
      el.focus();
      
      // Get current selection
      let start = el.selectionStart ?? 0;
      let end = el.selectionEnd ?? start;
      const val = el.value || '';
      
      // Method 1: Direct value manipulation (most reliable, bypasses all site scripts)
      const newValue = val.substring(0, start) + text + val.substring(end);
      const newPos = start + text.length;
      
      // Use Object.getOwnPropertyDescriptor to bypass any setters
      const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value') ||
                        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
      
      if (descriptor && descriptor.set) {
        descriptor.set.call(el, newValue);
      } else {
        el.value = newValue;
      }
      
      el.selectionStart = el.selectionEnd = newPos;
      
      // Dispatch events to notify frameworks (React, Vue, Angular, etc.)
      const inputEvent = new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertText',
        data: text
      });
      el.dispatchEvent(inputEvent);
      
      const changeEvent = new Event('change', { bubbles: true });
      el.dispatchEvent(changeEvent);
      
      // Also try native setter for React controlled inputs
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set ||
                                     Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
      if (nativeInputValueSetter) {
        nativeInputValueSetter.call(el, newValue);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      
    } catch (err) {
      console.log('Direct paste failed, trying fallback:', err);
      // Ultimate fallback
      try {
        el.value = (el.value || '').substring(0, el.selectionStart || 0) + text + (el.value || '').substring(el.selectionEnd || 0);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      } catch {}
    }
  }

  // Find code editor container
  function findCodeEditorHost(el) {
    if (!el) return null;
    
    // Monaco editor
    let monaco = el.closest('.monaco-editor');
    if (monaco) return { type: 'monaco', el: monaco };
    
    // CodeMirror
    let cm = el.closest('.CodeMirror');
    if (cm) return { type: 'codemirror', el: cm };
    
    // Ace editor
    let ace = el.closest('.ace_editor');
    if (ace) return { type: 'ace', el: ace };
    
    // Check by class on ancestors
    let current = el;
    while (current && current !== document.body) {
      const cls = current.className || '';
      if (/monaco-editor/i.test(cls)) return { type: 'monaco', el: current };
      if (/codemirror/i.test(cls)) return { type: 'codemirror', el: current };
      if (/ace_editor/i.test(cls)) return { type: 'ace', el: current };
      current = current.parentElement;
    }
    
    return null;
  }

  // Paste into code editors - ultra robust
  async function pasteIntoCodeEditor(editorInfo, text) {
    const { type, el } = editorInfo;
    
    // Find the actual input element in the editor
    const textArea = el.querySelector('textarea') || el.querySelector('[contenteditable="true"]');
    
    // Method 1: Try to access the editor instance directly
    if (type === 'monaco') {
      try {
        // Monaco stores instance in various ways
        const instances = window.monaco?.editor?.getEditors?.() || [];
        for (const editor of instances) {
          try {
            if (el.contains(editor.getDomNode?.())) {
              // Use executeEdits for proper undo support
              const selection = editor.getSelection();
              editor.executeEdits('paste', [{
                range: selection,
                text: text,
                forceMoveMarkers: true
              }]);
              return;
            }
          } catch {}
        }
        // Alternative: trigger paste command
        for (const editor of instances) {
          try {
            if (el.contains(editor.getDomNode?.())) {
              editor.trigger('keyboard', 'type', { text });
              return;
            }
          } catch {}
        }
      } catch {}
    }

    if (type === 'codemirror') {
      try {
        // CodeMirror 6
        const view = el.querySelector('.cm-content')?.cmView?.view;
        if (view) {
          const { state } = view;
          const transaction = state.update({
            changes: { from: state.selection.main.from, to: state.selection.main.to, insert: text }
          });
          view.dispatch(transaction);
          return;
        }
      } catch {}
      
      try {
        // CodeMirror 5 - instance is often on the wrapper
        const cm = el.CodeMirror || el.querySelector('.CodeMirror')?.CodeMirror;
        if (cm) {
          cm.replaceSelection(text, 'end');
          return;
        }
      } catch {}
    }

    if (type === 'ace') {
      try {
        // Ace stores editor on the element
        const ace = el.env?.editor || window.ace?.edit?.(el.id) || window.ace?.edit?.(el);
        if (ace) {
          ace.insert(text);
          return;
        }
      } catch {}
    }

    // Method 2: Simulate keyboard events with the text
    if (textArea) {
      textArea.focus();
      
      // Try direct insertion for textarea
      if (textArea.tagName === 'TEXTAREA' || textArea.tagName === 'INPUT') {
        await pasteIntoInputOrTextarea(textArea, text);
        return;
      }
      
      // For contenteditable, try multiple methods
      if (textArea.isContentEditable) {
        await pasteIntoContentEditable(textArea, text, null, null);
        return;
      }
    }
    
    // Method 3: Simulate paste event on the editor element
    try {
      const pasteEvent = new ClipboardEvent('paste', {
        bubbles: true,
        cancelable: true,
        clipboardData: new DataTransfer()
      });
      pasteEvent.clipboardData.setData('text/plain', text);
      
      if (textArea) {
        textArea.dispatchEvent(pasteEvent);
      } else {
        el.dispatchEvent(pasteEvent);
      }
    } catch {}
    
    // Method 4: Try execCommand on any focused element
    try {
      document.execCommand('insertText', false, text);
    } catch {}
  }

  // Paste into contenteditable - ultra robust, overrides site scripts
  async function pasteIntoContentEditable(el, text, range, sel) {
    if (!el || !text) return;
    
    el.focus();
    
    // Ensure we have selection
    if (!sel) sel = window.getSelection();
    if (!range && sel && sel.rangeCount > 0) range = sel.getRangeAt(0);
    
    // If still no range, create one at end of element
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false); // collapse to end
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }
    
    let success = false;
    
    // Method 1: execCommand insertText (best for undo support)
    if (!success) {
      try {
        success = document.execCommand('insertText', false, text);
      } catch {}
    }

    // Method 2: execCommand insertHTML
    if (!success) {
      try {
        const escaped = text
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/\n/g, '<br>');
        success = document.execCommand('insertHTML', false, escaped);
      } catch {}
    }

    // Method 3: InputEvent (for modern frameworks)
    if (!success) {
      try {
        const beforeInput = new InputEvent('beforeinput', {
          bubbles: true,
          cancelable: true,
          inputType: 'insertText',
          data: text
        });
        const notCanceled = el.dispatchEvent(beforeInput);
        if (notCanceled) {
          // Manual insertion as the event wasn't handled
          range.deleteContents();
          const textNode = document.createTextNode(text);
          range.insertNode(textNode);
          range.setStartAfter(textNode);
          range.collapse(true);
          sel.removeAllRanges();
          sel.addRange(range);
          success = true;
        } else {
          success = true; // Framework handled it
        }
      } catch {}
    }

    // Method 4: Direct DOM manipulation (bypasses everything)
    if (!success) {
      try {
        range.deleteContents();
        
        // Handle multi-line text
        const lines = text.split('\n');
        const fragment = document.createDocumentFragment();
        
        lines.forEach((line, i) => {
          if (i > 0) fragment.appendChild(document.createElement('br'));
          if (line) fragment.appendChild(document.createTextNode(line));
        });
        
        range.insertNode(fragment);
        
        // Move cursor to end
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
        success = true;
      } catch {}
    }

    // Method 5: innerHTML manipulation (last resort)
    if (!success) {
      try {
        const escaped = text
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/\n/g, '<br>');
        el.innerHTML += escaped;
        
        // Move cursor to end
        const newRange = document.createRange();
        newRange.selectNodeContents(el);
        newRange.collapse(false);
        sel.removeAllRanges();
        sel.addRange(newRange);
      } catch {}
    }
    
    // Dispatch input event for frameworks
    try {
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    } catch {}
  }

  // Selection change listener - shows popup during selection including while scrolling
  let selectionCheckTimeout = null;
  let lastSelectionTime = 0;
  function onSelectionChange() {
    if (!config.enabled) return;
    
    clearTimeout(selectionCheckTimeout);
    
    // Quick check for immediate feedback during active selection
    const now = Date.now();
    const timeSinceLast = now - lastSelectionTime;
    lastSelectionTime = now;
    
    // Use shorter delay during active selection (user is dragging)
    const delay = timeSinceLast < 100 ? 50 : 150;
    
    selectionCheckTimeout = setTimeout(() => {
      // First check if there's actually a selection using browser API directly
      const sel = window.getSelection();
      const hasSelection = sel && sel.rangeCount > 0 && !sel.isCollapsed && sel.toString().trim().length > 0;
      
      if (hasSelection) {
        const info = getSelectionInfo();
        if (info && info.text && info.text.trim().length > 0) {
          showSelectionPopup(info);
        } else if (hasActiveSelection && lastValidRect) {
          // We have a selection but couldn't get info - keep popup visible
          // This can happen during rapid scrolling
          ensureSelectionPopup();
          if (selectionPopupEl && !selectionPopupEl.classList.contains('visible')) {
            selectionPopupEl.classList.add('visible');
          }
        }
      } else {
        // No selection - hide popup immediately
        if (!isPopupHovered) {
          hideSelectionPopup();
        }
      }
    }, delay);
  }

  // Mouse up handler for selection detection
  function onMouseUpForPopup(e) {
    if (!config.enabled) return;
    // Don't process if clicking on the popup itself
    if (selectionPopupHost && (selectionPopupHost.contains(e.target) || isClickOnPopup(e))) return;
    
    // Delay to let selection settle
    setTimeout(() => {
      const sel = window.getSelection();
      const hasSelection = sel && sel.rangeCount > 0 && !sel.isCollapsed && sel.toString().trim().length > 0;
      
      if (hasSelection) {
        const info = getSelectionInfo();
        if (info && info.text && info.text.trim().length > 0) {
          showSelectionPopup(info);
        }
      } else {
        // No selection after click - hide popup
        hideSelectionPopup();
      }
    }, 10);
  }

  // Keyboard selection (Shift+Arrow, Ctrl+A, etc.)
  function onKeyUpForPopup(e) {
    if (!config.enabled) return;
    if (e.shiftKey || e.key === 'a' && e.ctrlKey) {
      setTimeout(() => {
        const info = getSelectionInfo();
        if (info && info.text && info.text.trim().length > 0) {
          showSelectionPopup(info);
        }
      }, 50);
    }
  }

  // Reposition popup on scroll/resize - keeps popup visible as long as there's a selection
  function onScrollForPopup() {
    if (!config.enabled) return;
    
    // Check if there's still a text selection
    const sel = window.getSelection();
    const hasSelection = sel && sel.rangeCount > 0 && !sel.isCollapsed && sel.toString().trim().length > 0;
    
    if (hasSelection) {
      // Get current selection info for positioning
      const info = getSelectionInfo();
      
      // Ensure popup exists
      ensureSelectionPopup();
      if (!selectionPopupEl) return;
      
      if (info && info.rect) {
        // If popup is not visible, show it
        if (!selectionPopupEl.classList.contains('visible')) {
          showSelectionPopup(info);
        } else {
          // Just reposition
          repositionPopup(info.rect);
        }
      } else if (lastValidRect && hasActiveSelection) {
        // No current rect but we have a stored one - keep popup at last position
        // Just ensure it stays visible
        if (!selectionPopupEl.classList.contains('visible')) {
          selectionPopupEl.classList.add('visible');
        }
        repositionPopup(lastValidRect);
      }
    } else if (!isPopupHovered) {
      // No selection anymore - hide popup
      hideSelectionPopup();
    }
  }

  // Reposition the popup without hiding/showing animation
  function repositionPopup(rect) {
    if (!selectionPopupEl || !rect) return;
    
    const popupHeight = 40;
    const popupWidth = 280;
    const margin = 8;

    let top = rect.top - popupHeight - margin;
    let left = rect.left + (rect.width / 2) - (popupWidth / 2);

    // If not enough space above, show below the rect
    if (top < 10) {
      top = rect.bottom + margin;
    }
    
    // If still off-screen (selection at very top), clamp to viewport
    if (top < 10) {
      top = 10;
    }
    
    // If popup would be below viewport, clamp to bottom
    if (top + popupHeight > window.innerHeight - 10) {
      top = window.innerHeight - popupHeight - 10;
    }

    // Keep within viewport horizontally
    if (left < 10) left = 10;
    if (left + popupWidth > window.innerWidth - 10) {
      left = window.innerWidth - popupWidth - 10;
    }
    
    // Always keep popup visible as long as there's a selection
    // Only fade slightly if selection is COMPLETELY off-screen
    const completelyOffScreen = rect.bottom < -100 || rect.top > window.innerHeight + 100;
    
    if (completelyOffScreen && !isPopupHovered) {
      selectionPopupEl.style.opacity = '0.5';
    } else {
      selectionPopupEl.style.opacity = '';
    }
    
    selectionPopupEl.style.top = `${top}px`;
    selectionPopupEl.style.left = `${left}px`;
  }

  // Throttled scroll handler for better performance
  let scrollThrottleTimeout = null;
  let scrollRAF = null;
  function onScrollForPopupThrottled() {
    // Cancel any pending RAF
    if (scrollRAF) {
      cancelAnimationFrame(scrollRAF);
    }
    
    // Use requestAnimationFrame for smooth updates
    scrollRAF = requestAnimationFrame(() => {
      scrollRAF = null;
      onScrollForPopup();
    });
  }

  // Initialize popup listeners
  function initSelectionPopup() {
    document.addEventListener('mouseup', onMouseUpForPopup, true);
    document.addEventListener('keyup', onKeyUpForPopup, true);
    document.addEventListener('selectionchange', onSelectionChange, true);
    
    // Listen for scroll on both window and document for scrollable containers
    // Use passive: false to ensure we can respond quickly
    window.addEventListener('scroll', onScrollForPopupThrottled, { capture: true, passive: true });
    document.addEventListener('scroll', onScrollForPopupThrottled, { capture: true, passive: true });
    window.addEventListener('resize', onScrollForPopup, true);
    
    // Also listen for wheel events (fires before scroll)
    window.addEventListener('wheel', onScrollForPopupThrottled, { capture: true, passive: true });
    
    // Also handle touch events for mobile
    document.addEventListener('touchend', (e) => {
      setTimeout(() => {
        const info = getSelectionInfo();
        if (info && info.text && info.text.trim().length > 0) {
          showSelectionPopup(info);
        }
      }, 300);
    }, true);
    
    // Handle touchmove for scrolling on mobile
    document.addEventListener('touchmove', onScrollForPopupThrottled, { capture: true, passive: true });

    // Protection: Observer to prevent websites from removing our popup
    const popupProtector = new MutationObserver((mutations) => {
      if (!config.enabled) return;
      for (const mutation of mutations) {
        for (const removed of mutation.removedNodes) {
          if (removed === selectionPopupHost || (removed.id && removed.id === POPUP_HOST_ID)) {
            // Someone tried to remove our popup, recreate it
            selectionPopupHost = null;
            selectionPopupRoot = null;
            selectionPopupEl = null;
            ensureSelectionPopup();
          }
        }
      }
    });
    
    // Start observing once body is ready
    if (document.body) {
      popupProtector.observe(document.body, { childList: true });
    } else {
      const bodyObserver = new MutationObserver(() => {
        if (document.body) {
          bodyObserver.disconnect();
          popupProtector.observe(document.body, { childList: true });
        }
      });
      bodyObserver.observe(document.documentElement, { childList: true });
    }
  }

  // Double-click word selection
  document.addEventListener('dblclick', (e) => {
    if (!config.enabled) return;
    setTimeout(() => {
      const info = getSelectionInfo();
      if (info && info.text && info.text.trim().length > 0) {
        showSelectionPopup(info);
      }
    }, 10);
  }, true);

  // Initialize
  initSelectionPopup();

  // ==================== END SELECTION POPUP ====================
}