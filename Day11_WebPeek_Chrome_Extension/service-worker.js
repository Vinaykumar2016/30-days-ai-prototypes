// WebPeek Service Worker (Manifest V3)

chrome.runtime.onInstalled.addListener(async () => {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch (err) {
    console.warn("Failed to set side panel behavior:", err);
  }
});

// Fallback click handler for browsers where behavior needs explicit open
chrome.action.onClicked.addListener(async (tab) => {
  try {
    await chrome.sidePanel.open({ windowId: tab.windowId });
  } catch (err) {
    console.warn("Could not open side panel:", err);
  }
});
