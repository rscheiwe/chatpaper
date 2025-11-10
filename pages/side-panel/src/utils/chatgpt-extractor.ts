import type { Chat, ChatMessage } from '../types';

/**
 * Extract chat UUID from ChatGPT URL
 * Example: https://chatgpt.com/c/690d37d0-94f0-8329-9d39-c850ddf1f7c9
 */
export const extractChatUUID = (url: string): string | null => {
  const match = url.match(/chatgpt\.com\/c\/([a-f0-9-]+)/i);
  return match ? match[1] : null;
};

/**
 * Test if we can access the ChatGPT backend API
 */
export const testAPIAccess = async (uuid: string): Promise<boolean> => {
  try {
    const response = await fetch(`https://chatgpt.com/backend-api/conversation/${uuid}`, {
      credentials: 'include', // Include cookies for authentication
      headers: {
        'Accept': 'application/json',
      },
    });

    console.log('API Response status:', response.status);
    console.log('API Response headers:', Object.fromEntries(response.headers.entries()));

    return response.ok;
  } catch (error) {
    console.error('API Access Error:', error);
    return false;
  }
};

/**
 * Fetch chat data from ChatGPT backend API
 */
export const fetchChatGPTConversation = async (uuid: string): Promise<Chat | null> => {
  try {
    const response = await fetch(`https://chatgpt.com/backend-api/conversation/${uuid}`, {
      credentials: 'include',
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      console.error('Failed to fetch conversation:', response.status, response.statusText);
      return null;
    }

    const data = await response.json();
    console.log('Raw ChatGPT API response:', data);

    // Parse ChatGPT's response format
    // Note: This is a placeholder - we need to see the actual structure
    return parseChatGPTResponse(data, uuid);
  } catch (error) {
    console.error('Error fetching ChatGPT conversation:', error);
    return null;
  }
};

/**
 * Parse ChatGPT API response into our Chat format
 * TODO: Adjust based on actual API response structure
 */
const parseChatGPTResponse = (data: any, uuid: string): Chat => {
  // Placeholder - structure depends on actual API response
  const messages: ChatMessage[] = [];

  // ChatGPT typically has a structure like:
  // { mapping: { [nodeId]: { message: { ... } } } }
  // We'll need to verify this structure with a real response

  if (data.mapping) {
    const nodes = Object.values(data.mapping) as any[];

    for (const node of nodes) {
      if (node.message && node.message.content) {
        const message = node.message;
        const role = message.author?.role || 'unknown';

        // Only include user and assistant messages
        if (role === 'user' || role === 'assistant') {
          const contentParts = message.content?.parts || [];
          const content = contentParts.join('\n');

          if (content) {
            messages.push({
              id: message.id || node.id,
              role: role === 'user' ? 'user' : 'assistant',
              content,
              timestamp: message.create_time ? message.create_time * 1000 : undefined,
              metadata: {
                model: message.metadata?.model_slug,
              },
            });
          }
        }
      }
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

/**
 * Get current tab URL and extract ChatGPT UUID
 */
export const getCurrentChatUUID = async (): Promise<string | null> => {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const activeTab = tabs[0];

  if (!activeTab?.url) {
    return null;
  }

  return extractChatUUID(activeTab.url);
};
