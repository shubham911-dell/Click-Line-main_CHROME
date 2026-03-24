// background.js

const IDS = {
  GOOGLE: 'wss_google',
  YT: 'wss_yt',
  WIKI: 'wss_wiki'
};

// Create context menus on install and set defaults
chrome.runtime.onInstalled.addListener(async (details) => {
  await recreateContextMenus();

  // Set defaults on fresh install only
  if (details.reason === 'install') {
    const defaults = {
      enabled: true,
      wordChars: '\\w\\-',
      highlightColor: '#ffeb3b',
      separator: '\\n',
      altDragEnabled: true,
      multiSelectEnabled: true,
      chordNavEnabled: true,
      enterOverrideEnabled: false, // OFF by default
      enterOverrideMode: 'auto',
      enterDomainRules: {},
      enterPageRules: {}
    };
    try {
      const existing = await chrome.storage.local.get(Object.keys(defaults));
      const toSet = {};
      for (const [k, v] of Object.entries(defaults)) {
        if (existing[k] === undefined) toSet[k] = v;
      }
      if (Object.keys(toSet).length) await chrome.storage.local.set(toSet);
    } catch { }
  }
});

// Build menus limited to 'selection' only
async function recreateContextMenus() {
  return new Promise((resolve) => {
    chrome.contextMenus.removeAll(() => {
      chrome.contextMenus.create({ id: IDS.GOOGLE, title: 'Search Google for selection(s)', contexts: ['selection'] });
      chrome.contextMenus.create({ id: IDS.YT, title: 'Search YouTube for selection(s)', contexts: ['selection'] });
      chrome.contextMenus.create({ id: IDS.WIKI, title: 'Search Wikipedia for selection(s)', contexts: ['selection'] });
      resolve();
    });
  });
}

function doGoogleSearch(q) {
  if (q) chrome.tabs.create({ url: `https://www.google.com/search?q=${encodeURIComponent(q)}` });
}
function doYouTubeSearch(q) {
  if (q) chrome.tabs.create({ url: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}` });
}
function doWikiSearch(q) {
  if (q) chrome.tabs.create({ url: `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}` });
}

// Context menu click handler with fallback to selectionText
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || !tab.id) return;

  chrome.tabs.sendMessage(tab.id, { type: 'getSelections' }, (resp) => {
    const _ = chrome.runtime.lastError; // ignore errors (restricted pages, etc.)

    let selections = (resp && resp.selections && Array.isArray(resp.selections))
      ? resp.selections.map(s => s.text).filter(Boolean)
      : [];

    // Fallback to browser-provided selectionText
    if (selections.length === 0 && info.selectionText && info.selectionText.trim()) {
      selections = [info.selectionText.trim()];
    }

    if (selections.length === 0) return;

    const query = selections.join(' ');
    if (info.menuItemId === IDS.GOOGLE) {
      doGoogleSearch(query);
    } else if (info.menuItemId === IDS.YT) {
      doYouTubeSearch(query);
    } else if (info.menuItemId === IDS.WIKI) {
      doWikiSearch(query);
    }
  });
});
