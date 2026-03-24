# Click-Line — Chrome Extension

Developer: Shubham Dhakal  
Version: 3.7.0

Click-Line makes text selection and copying precise and fast. It features a smart selection popup with Copy, Cut, Search, and Paste actions, multi-selection highlights, and an optional universal "chat enter" behavior you can control globally, per-site, and per-page.

## Features

### Selection Popup (NEW in 3.5.0+)
- **Floating context menu** appears above selected text with:
  - **Copy** — Copy selected text to clipboard
  - **Cut** — Cut selected text (works in editable areas)
  - **Search** — Search Google for selected text
  - **Paste** — Paste clipboard content at cursor position
- **Ultra-robust design:**
  - Uses Shadow DOM for complete isolation from website styles
  - Works everywhere: text boxes, comment boxes, code editors (Monaco, CodeMirror, Ace), contenteditable elements
  - Protected against websites trying to remove or interfere with the popup
  - Highest z-index to always stay on top
- **Smart scroll behavior:**
  - Popup stays visible and repositions during scrolling
  - Follows the selection as page scrolls up or down
  - Only hides when text is actually deselected

### Core Selection Features
- Snap selection to whole words (works in contentEditable areas)
- Multi-selections with smooth highlights (Ctrl+Drag)
- Alt+Drag on a link to copy its URL
- Visual selection preview with undo/redo and lock

### Chat Enter Behavior (Optional)
- Enter = new line
- Shift+Enter = send (smart detection + per-site/page rules)
- Works on ChatGPT and other chat applications

### Context Menu Actions
- Search Google for selection(s)
- Search YouTube for selection(s)
- Search Wikipedia for selection(s)

## Defaults on Install
- All features ON by default, except Chat Enter Behavior (global) which is OFF by default.

## Chat Enter Behavior (ON/OFF rules)
- Turning it ON on any page enables it globally (all pages).
- Turning it OFF on a page (while global is ON) disables it only on that page; other pages stay ON.
- You can also force ON/OFF per site or page via the popup.

## Permissions
- **storage** — Save user preferences and rules (enable/disable, word character set, highlight color, copy separator, Alt+Drag toggle, multi-selection toggle, chat Enter behavior mode, and per-site/page rules)
- **clipboardWrite** — Copy to clipboard on user actions (Alt+Drag link copy, Ctrl+C multi-selections, selection popup Copy/Cut)
- **clipboardRead** — Read clipboard for Paste functionality in selection popup
- **contextMenus** — Right-click search items (Google, YouTube, Wikipedia)
- **host_permissions: `<all_urls>`** — Required so the content script can run on all pages and provide core functionality automatically (word-snapped selection, multi-selection highlights, selection popup, combined copy, Alt+Drag link copy, and optional chat Enter behavior)

Notes:
- No optional permissions, no scripting/activeTab, no tabs, no remote code, no analytics/tracking.

## Usage

### Selection Popup
- Select any text on a webpage to see the popup appear
- Click **Copy** to copy, **Cut** to cut, **Search** to Google search, **Paste** to paste
- Popup stays visible during scrolling and repositions automatically
- Popup hides when you click elsewhere and deselect text

### Selection & Copy
- Drag to snap to whole words
- Ctrl+Drag to add multiple ranges
- Ctrl+C to copy combined (uses your chosen separator)
- Click anywhere to clear selections (unless locked)

### Link Copy
- Alt+Drag across a link copies its URL (toast shown)

### Lock & Undo/Redo
- Ctrl+Shift+L toggles Lock
- Ctrl+Z / Ctrl+Y undo/redo selections

### Chat Enter Behavior
- Toggle "Enable Enter Override" ON on any page to enable globally
- To turn it OFF only on one page, toggle it OFF on that page or set Page Rule: OFF

## Compatibility
- Chrome (latest) on Windows/macOS/Linux/ChromeOS
- Works in iframes and complex layouts
- Works with code editors (Monaco, CodeMirror, Ace)
- Limitation: multi-selection not supported inside `<input>`/`<textarea>`

## Troubleshooting
- Want Enter=new line everywhere? Enable Enter Override and set Global Mode to Force.  
- Want Enter override OFF on just one page? Toggle it OFF on that page or use Page Rule: OFF.  
- Highlights not visible? Reload the page; check for conflicting extensions.
- Paste not working? Make sure you've granted clipboard permissions when prompted.
- Popup not appearing? Reload the page and ensure the extension is enabled.

## Changelog
- **v3.7.0**: Improved selection popup scroll behavior - stays visible during scrolling, properly hides when text is deselected.
- **v3.6.0**: Enhanced paste functionality with ultra-robust methods for all input types and code editors.
- **v3.5.0**: Added selection popup with Copy, Cut, Search, Paste buttons using Shadow DOM for isolation.
- v3.4.1: Removed "tabs" permission; settings update via storage.onChanged; minimal background code.
- v3.4.0: Auto-run on all sites by default; defaults set on install.
- v3.3.1: Persistent content script registration (optional), robust context menus, reliable saved toggles.

## Install from Chrome Web Store

You can install the extension directly from the Chrome Web Store by clicking the link below:

[Install Extension](https://chromewebstore.google.com/detail/apljmbdaapflnpinclpfkbjfdcnfaidh?utm_source=item-share-cb)

## Support
- Email: shubhamdhakal01@gmail.com
