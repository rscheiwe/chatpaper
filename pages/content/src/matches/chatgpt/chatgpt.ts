/**
 * Content script for chatgpt.com
 * Extracts conversation data from DOM
 */

import TurndownService from 'turndown';

console.log('[ChatPaper] Content script loaded on ChatGPT');

// Initialize turndown service for HTML to markdown conversion
const turndownService = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  fence: '```',
  emDelimiter: '*',
  strongDelimiter: '**',
  bulletListMarker: '-',
});

// Add custom rule for ChatGPT code blocks
// ChatGPT uses <pre> with nested divs, language label in a header div
turndownService.addRule('chatgptCodeBlock', {
  filter: function (node: any) {
    if (node.nodeName !== 'PRE') return false;

    // Standard structure: <pre><code>
    if (node.firstChild && node.firstChild.nodeName === 'CODE') {
      return true;
    }

    // ChatGPT structure: <pre class="overflow-visible!">
    const className = node.className || '';
    if (className.includes('overflow-visible')) {
      return true;
    }

    return false;
  },
  replacement: function (content: string, node: any) {
    // For standard <pre><code> structure
    let codeNode = null;
    if (node.firstChild && node.firstChild.nodeName === 'CODE') {
      codeNode = node.firstChild;
    }

    // Extract code text - use codeNode if available, otherwise search for code content div
    let code = '';
    if (codeNode) {
      code = codeNode.textContent || '';
    } else {
      // ChatGPT structure: find the div with overflow-y-auto that contains code
      const findCodeDiv = (element: any): string => {
        if (!element) return '';

        // Look for div with overflow-y-auto class (contains code)
        if (element.nodeType === 1) { // Element node
          const className = element.className || '';
          if (typeof className === 'string' && className.includes('overflow-y-auto')) {
            return element.textContent || '';
          }

          // Search children
          for (const child of element.childNodes || []) {
            const result = findCodeDiv(child);
            if (result) return result;
          }
        }

        return '';
      };

      code = findCodeDiv(node);

      // Fallback: use all text content
      if (!code) {
        code = node.textContent || '';
      }
    }

    // Try to detect language from various possible attributes
    let language = '';

    if (codeNode) {
      // Check for class like "language-typescript" or "lang-typescript"
      const className = codeNode.className || '';
      const langMatch = className.match(/(?:language|lang)-(\w+)/);
      if (langMatch) {
        language = langMatch[1];
      }

      // Check for data-language attribute
      if (!language && codeNode.getAttribute) {
        language = codeNode.getAttribute('data-language') ||
                   codeNode.getAttribute('data-lang') || '';
      }
    }

    // Check parent pre for language info
    if (!language) {
      const preClassName = node.className || '';
      const preLangMatch = preClassName.match(/(?:language|lang)-(\w+)/);
      if (preLangMatch) {
        language = preLangMatch[1];
      }
    }

    // ChatGPT-specific: Look for language in the header div
    if (!language) {
      // Try to find the language label div (first div with text content)
      const findLanguageLabel = (element: any): string => {
        if (!element) return '';

        // For ChatGPT structure, look for div with flex/items-center classes
        if (element.nodeType === 1) {
          const className = element.className || '';
          if (typeof className === 'string' &&
              (className.includes('flex') && className.includes('items-center'))) {
            // Get direct text content (not nested)
            for (const child of element.childNodes || []) {
              if (child.nodeType === 3) { // Text node
                const text = (child.textContent || '').trim();
                if (text && text.length < 20) { // Language labels are short
                  return text.toLowerCase();
                }
              }
            }
          }

          // Search children
          for (const child of element.childNodes || []) {
            const result = findLanguageLabel(child);
            if (result) return result;
          }
        }

        return '';
      };

      language = findLanguageLabel(node);
    }

    // Fallback: Look for language keywords in parent/sibling elements
    if (!language && node.parentNode) {
      // Look through parent and its children for text that looks like a language name
      const searchForLanguage = (element: any): string => {
        if (!element) return '';

        // Check all text nodes and elements
        const allText = element.textContent || '';

        // Common language names to detect
        const languages = [
          'typescript', 'javascript', 'python', 'java', 'cpp', 'c\\+\\+', 'csharp', 'c#',
          'ruby', 'go', 'rust', 'php', 'swift', 'kotlin', 'scala', 'html', 'css',
          'json', 'xml', 'yaml', 'yml', 'markdown', 'md', 'sql', 'bash', 'sh',
          'shell', 'powershell', 'r', 'matlab', 'perl', 'lua', 'dart', 'elixir',
          'haskell', 'clojure', 'elm', 'fsharp', 'f#', 'ocaml', 'reasonml',
          'tsx', 'jsx', 'vue', 'svelte', 'ts', 'js', 'py', 'rb', 'rs'
        ];

        for (const lang of languages) {
          const regex = new RegExp('\\b' + lang + '\\b', 'i');
          if (regex.test(allText)) {
            // Normalize the language name
            let normalized = lang.toLowerCase();
            if (normalized === 'c++' || normalized === 'cpp') normalized = 'cpp';
            if (normalized === 'c#' || normalized === 'csharp') normalized = 'csharp';
            if (normalized === 'f#' || normalized === 'fsharp') normalized = 'fsharp';
            if (normalized === 'sh' || normalized === 'shell') normalized = 'bash';
            return normalized;
          }
        }

        return '';
      };

      // Search up to 3 levels of parents
      for (let i = 0; i < 3 && parent; i++) {
        language = searchForLanguage(parent);
        if (language) break;
        parent = parent.parentNode;
      }
    }

    console.log('[ChatPaper] Code block detected:', {
      language,
      codeClassName: codeNode?.className || '',
      preClassName: node.className,
      parentNodeName: node.parentNode?.nodeName,
    });

    return '\n\n```' + language + '\n' + code.replace(/\n$/, '') + '\n```\n\n';
  },
});

// Intercept fetch requests to capture conversation JSON
const originalFetch = window.fetch;
window.fetch = async function(...args) {
  const response = await originalFetch.apply(this, args);

  // Check if this is a conversation API request
  const url = args[0]?.toString() || '';
  if (url.includes('/backend-api/conversation/') && !url.includes('?')) {
    console.log('[ChatPaper] Intercepted conversation API:', url);

    // Clone the response so we don't interfere with ChatGPT
    const clonedResponse = response.clone();

    try {
      const data = await clonedResponse.json();
      console.log('[ChatPaper] Captured conversation JSON:', data);

      // Extract UUID from URL
      const uuidMatch = url.match(/\/conversation\/([a-f0-9-]+)/i);
      const uuid = uuidMatch ? uuidMatch[1] : null;

      if (uuid) {
        // Parse and cache the conversation
        const parsedConversation = parseAPIResponse(data, uuid);
        if (parsedConversation && parsedConversation.messages.length > 0) {
          console.log('[ChatPaper] Parsed conversation from API:', parsedConversation);
          chrome.runtime.sendMessage({
            action: 'cacheConversation',
            uuid,
            data: parsedConversation,
          });

          chrome.runtime.sendMessage({
            action: 'conversationReady',
            uuid,
            messageCount: parsedConversation.messages.length,
          });
        }
      }
    } catch (error) {
      console.error('[ChatPaper] Error parsing API response:', error);
    }
  }

  return response;
};

// Parse ChatGPT API response format
// See OPENAI_RESPONSE_ANALYSIS.md for detailed structure documentation
const parseAPIResponse = (data: any, uuid: string) => {
  const messages: any[] = [];

  // ChatGPT API structure: { mapping: { [nodeId]: { message: {...} } } }
  if (data.mapping) {
    const nodes = Object.values(data.mapping) as any[];

    for (const node of nodes) {
      // Skip nodes without messages
      if (!node.message) continue;

      const message = node.message;
      const role = message.author?.role;

      // Only include user and assistant messages
      if (role !== 'user' && role !== 'assistant') continue;

      // Skip messages marked as hidden from conversation
      if (message.metadata?.is_visually_hidden_from_conversation === true) continue;

      const contentType = message.content?.content_type;

      // Extract content based on content type
      let content = '';

      if (contentType === 'text') {
        // Standard text messages - parts array typically has 1 element with all content
        const parts = message.content.parts || [];
        if (parts.length === 0) continue; // Skip empty

        // Join parts (usually just 1, but handle multiple)
        content = parts.length === 1 ? parts[0] : parts.join('');
      } else if (contentType === 'multimodal_text') {
        // Multimodal messages (text + images)
        // Filter out image pointers, keep only text strings
        const parts = message.content.parts || [];
        content = parts
          .filter((p: any) => typeof p === 'string')
          .join('\n\n');
      } else if (contentType === 'reasoning_recap') {
        // o1 reasoning summary - uses 'content' field instead of 'parts'
        content = message.content.content || '';
      } else {
        // Skip unsupported content types:
        // - model_editable_context (internal metadata)
        // - thoughts (internal reasoning)
        // - code (tool execution)
        // - tether_browsing_display (tool results)
        continue;
      }

      // Skip if content is empty or whitespace only
      if (!content || !content.trim()) continue;

      messages.push({
        id: message.id || node.id,
        role: role === 'user' ? 'user' : 'assistant',
        content: content.trim(),
        timestamp: message.create_time ? message.create_time * 1000 : Date.now(),
        metadata: {
          model: message.metadata?.model_slug,
          content_type: contentType,
          finish_details: message.metadata?.finish_details,
        },
      });
    }
  }

  return {
    id: uuid,
    platform: 'chatgpt',
    title: data.title || 'Untitled Conversation',
    messages,
    createdAt: data.create_time ? data.create_time * 1000 : Date.now(),
  };
};

// Extract conversation UUID from URL
const getConversationUUID = (): string | null => {
  const match = window.location.pathname.match(/\/c\/([a-f0-9-]+)/i);
  return match ? match[1] : null;
};

// Try to extract conversation from window object
const extractFromWindowData = (): any | null => {
  try {
    // ChatGPT may store data in __NEXT_DATA__ or similar
    const nextData = (window as any).__NEXT_DATA__;
    if (nextData) {
      console.log('[ChatPaper] Found __NEXT_DATA__:', nextData);
      return nextData;
    }

    // Try to find Redux store or other state containers
    const scripts = document.querySelectorAll('script');
    for (const script of scripts) {
      if (script.textContent?.includes('conversation') || script.textContent?.includes('messages')) {
        console.log('[ChatPaper] Found potential data in script tag');
        // Could parse JSON from script tags if needed
      }
    }
  } catch (error) {
    console.error('[ChatPaper] Error extracting from window:', error);
  }
  return null;
};

// Extract conversation from DOM
const extractFromDOM = (): any => {
  const uuid = getConversationUUID();
  if (!uuid) {
    return null;
  }

  const messages: any[] = [];

  // ChatGPT's message structure
  const messageElements = document.querySelectorAll('[data-message-author-role]');

  messageElements.forEach((el, index) => {
    const role = el.getAttribute('data-message-author-role');

    // Only process user and assistant messages
    if (role !== 'user' && role !== 'assistant') return;

    // Find the content container within the message
    // ChatGPT uses nested structure: message element > content wrapper > actual content
    const contentEl = el.querySelector('[data-message-id]') || el;

    // Extract HTML content
    let htmlContent = contentEl.innerHTML?.trim();

    if (!htmlContent) return;

    // Convert HTML to markdown
    const markdown = turndownService.turndown(htmlContent);

    if (!markdown || !markdown.trim()) return;

    messages.push({
      id: `${uuid}-${index}`,
      role: role === 'user' ? 'user' : 'assistant',
      content: markdown.trim(),
      timestamp: Date.now(),
    });
  });

  if (messages.length === 0) {
    console.log('[ChatPaper] No messages found with data-message-author-role, trying alternative selectors');

    // Try alternative selectors for ChatGPT's conversation structure
    const altMessages = document.querySelectorAll('[class*="group"][class*="conversation"]');

    altMessages.forEach((el, index) => {
      // Try to detect role from structure or classes
      const isUserMessage = el.classList.contains('user-turn') ||
                           el.querySelector('[data-message-author-role="user"]');
      const isAssistantMessage = el.classList.contains('agent-turn') ||
                                el.querySelector('[data-message-author-role="assistant"]');

      if (!isUserMessage && !isAssistantMessage) return;

      const role = isUserMessage ? 'user' : 'assistant';

      // Extract HTML and convert to markdown
      let htmlContent = el.innerHTML?.trim();
      if (!htmlContent) return;

      const markdown = turndownService.turndown(htmlContent);
      if (!markdown || !markdown.trim()) return;

      messages.push({
        id: `${uuid}-${index}`,
        role,
        content: markdown.trim(),
        timestamp: Date.now(),
      });
    });
  }

  console.log(`[ChatPaper] Extracted ${messages.length} messages from DOM`);

  return {
    id: uuid,
    platform: 'chatgpt',
    title: document.title || 'Untitled Conversation',
    messages,
    createdAt: Date.now(),
  };
};

// Listen for messages from background/sidepanel
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'extractConversation') {
    console.log('[ChatPaper] Extract request - extracting from DOM...');

    // Get UUID
    const uuid = getConversationUUID();
    if (!uuid) {
      sendResponse({
        success: false,
        error: 'Not on a conversation page',
      });
      return true;
    }

    // Extract directly from DOM
    const data = extractFromDOM();

    if (data && data.messages?.length > 0) {
      console.log(`[ChatPaper] Successfully extracted ${data.messages.length} messages from DOM`);
      sendResponse({ success: true, data });

      // Also cache for future use
      chrome.runtime.sendMessage({
        action: 'cacheConversation',
        uuid,
        data,
      });
    } else {
      console.error('[ChatPaper] No messages found in DOM');
      sendResponse({
        success: false,
        error: 'No conversation data found. Make sure you\'re on a conversation page.',
      });
    }

    return true; // Keep channel open for async response
  }
});

// Auto-detect and cache conversation when page loads
if (window.location.pathname.includes('/c/')) {
  console.log('[ChatPaper] Conversation page detected, waiting for content to load...');

  // Notify that content script is ready
  chrome.runtime.sendMessage({
    action: 'contentScriptReady',
    platform: 'chatgpt',
    url: window.location.href,
  });

  // Wait for page to be fully loaded and auto-extract
  const checkAndExtract = () => {
    const uuid = getConversationUUID();
    if (uuid) {
      setTimeout(() => {
        const data = extractFromDOM();
        if (data && data.messages.length > 0) {
          console.log(`[ChatPaper] Auto-extracted ${data.messages.length} messages from DOM on page load`);
          chrome.runtime.sendMessage({
            action: 'cacheConversation',
            uuid,
            data,
          });
          // Notify sidepanel that data is ready
          chrome.runtime.sendMessage({
            action: 'conversationReady',
            uuid,
            messageCount: data.messages.length,
          });
        } else {
          console.log('[ChatPaper] No messages found during auto-extract, will try again on manual extract');
        }
      }, 3000); // Wait 3s for content to fully render
    }
  };

  if (document.readyState === 'complete') {
    checkAndExtract();
  } else {
    window.addEventListener('load', checkAndExtract);
  }
}
