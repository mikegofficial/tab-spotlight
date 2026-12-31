# Tab Spotlight

A minimal, Spotlight-style browser extension to search and switch open tabs across windows and close duplicate tabs.

![Tab Spotlight screenshot](screenshot.png)

## Features

- **Cross-window tab switcher:** Fuzzy search across tab titles and URLs with highlighted matches. Selecting a tab focuses both the tab and its window.
- **Quick duplicate cleanup:** With an empty search bar, **Close duplicate tabs** appears at the top of the list so **`Alt+Shift+K` → `↓` → `↵`** (or **`⌘⇧K` → `↓` → `↵`** on macOS) closes duplicates immediately and dismisses the popup.
- **Normalized duplicate matching:** Ignores `#hash` fragments and trailing slashes while keeping query params. Keeps pinned tabs first, otherwise the most recently accessed tab.
- **Actions dropdown (`Tab` or `Ctrl+E`):**
  - Close duplicate tabs (all windows)
  - Close duplicate tabs (current window)
  - Close highlighted tab
  - Copy URL
  - Mute / Unmute tab
- **Clean Minimal UI:** Favicon, title, and muted domain with automatic system light/dark mode.

## Default Shortcuts

- **Windows / Linux:** `Alt+Shift+K`
- **macOS:** `Command+Shift+K` (`⌘⇧K`)

You can customize the shortcut anytime:
- **Chrome / Brave / Arc:** Click the shortcut badge in the popup, or visit `chrome://extensions/shortcuts`
- **Edge:** Click the shortcut badge in the popup, or visit `edge://extensions/shortcuts`
- **Firefox:** Open `about:addons` → gear icon → **Manage Extension Shortcuts**

## Install

### Chrome / Edge / Brave / Chromium
1. Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this folder.

### Firefox
1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…** and select `manifest.json` from this folder.
   *(Note: Permanent installs in release Firefox require signing via AMO; the manifest already includes `browser_specific_settings.gecko.id`.)*

---

<p align="center">Made with ❤️ using Google Antigravity and Gemini Helium</p>
