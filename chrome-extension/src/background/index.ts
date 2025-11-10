import 'webextension-polyfill';
import { exampleThemeStorage } from '@extension/storage';

exampleThemeStorage.get().then(theme => {
  console.log('theme', theme);
});

// Open sidepanel when clicking extension icon
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(error => console.error(error));

// Store captured conversations
const conversationCache = new Map<string, any>();
const pendingRequests = new Map<string, string>(); // requestId -> conversationId

// Listen for messages from content scripts and sidepanel
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'cacheConversation') {
    // Cache conversation data from content script
    const { uuid, data } = message;
    conversationCache.set(uuid, data);
    console.log('[Background] Cached conversation:', uuid);
    sendResponse({ success: true });
    return true;
  }

  if (message.action === 'getConversation') {
    // Get cached conversation for sidepanel
    const { uuid } = message;
    const data = conversationCache.get(uuid);
    sendResponse({ data });
    return true;
  }

  if (message.action === 'contentScriptReady') {
    // Content script loaded on a supported page
    console.log('[Background] Content script ready on:', message.platform, message.url);
    // Could update badge or icon here
    sendResponse({ success: true });
    return true;
  }

  if (message.action === 'conversationReady') {
    // Conversation auto-extracted and cached
    console.log('[Background] Conversation ready:', message.uuid, `(${message.messageCount} messages)`);

    // Try to notify sidepanel if it's open
    chrome.runtime.sendMessage({
      action: 'conversationAutoExtracted',
      uuid: message.uuid,
      messageCount: message.messageCount,
    }).catch(() => {
      // Sidepanel not open, that's ok
      console.log('[Background] Sidepanel not open, conversation cached for later');
    });

    sendResponse({ success: true });
    return true;
  }

  if (message.action === 'extractFromTab') {
    // Inject content script to extract conversation from current tab
    chrome.tabs.query({ active: true, currentWindow: true }, async tabs => {
      const tabId = tabs[0]?.id;
      const tabUrl = tabs[0]?.url;

      if (!tabId || !tabUrl) {
        sendResponse({ error: 'No active tab found' });
        return;
      }

      // Check if it's a ChatGPT URL
      if (!tabUrl.includes('chatgpt.com')) {
        sendResponse({ error: 'Not a ChatGPT page' });
        return;
      }

      console.log('[Background] Sending extractConversation to tab:', tabId);

      // Helper function to try sending message
      const tryExtract = () => {
        return new Promise((resolve) => {
          chrome.tabs.sendMessage(tabId, { action: 'extractConversation' }, response => {
            if (chrome.runtime.lastError) {
              resolve({ error: chrome.runtime.lastError.message, needsInjection: true });
            } else {
              resolve(response || { error: 'No response from content script' });
            }
          });
        });
      };

      // First attempt
      let result: any = await tryExtract();

      // If content script not loaded, inject it
      if (result.needsInjection) {
        console.log('[Background] Content script not loaded, injecting...');

        try {
          await chrome.scripting.executeScript({
            target: { tabId },
            files: ['content/chatgpt.iife.js'],
          });

          console.log('[Background] Content script injected, waiting 500ms...');
          await new Promise(resolve => setTimeout(resolve, 500));

          // Try again
          result = await tryExtract();
        } catch (error) {
          console.error('[Background] Failed to inject content script:', error);
          sendResponse({ error: 'Failed to inject content script: ' + (error as Error).message });
          return;
        }
      }

      console.log('[Background] Got response from content script:', result);
      sendResponse(result);
    });
    return true; // Keep the message channel open for async response
  }
});

console.log('Background loaded');
console.log("Edit 'chrome-extension/src/background/index.ts' and save to reload.");
