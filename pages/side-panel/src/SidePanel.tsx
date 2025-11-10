import "@src/SidePanel.css";
import "@src/markdown.css";
import { useState, useEffect } from "react";
import { useStorage, withErrorBoundary, withSuspense } from "@extension/shared";
import { exampleThemeStorage } from "@extension/storage";
import { Reorder, useDragControls } from "framer-motion";
import {
  cn,
  ErrorDisplay,
  LoadingSpinner,
  Button,
  Card,
  CardContent,
  CardHeader,
  Badge,
  ScrollArea,
  Textarea,
} from "@extension/ui";
import {
  Download,
  Trash2,
  Edit3,
  GripVertical,
  Copy,
  Sparkles,
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  Eye,
  X,
  UserX,
  BotOff,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessage, Platform } from "./types";
import {
  getCurrentChatUUID,
  fetchChatGPTConversation,
  testAPIAccess,
} from "./utils/chatgpt-extractor";
import { CodeBlock } from "./components/CodeBlock";

// Message Item Component for drag and drop
const MessageItem = ({
  message,
  index,
  isLight,
  editingId,
  editContent,
  setEditContent,
  saveEdit,
  cancelEdit,
  collapsedMessages,
  toggleCollapse,
  startEdit,
  deleteMessage,
  removedBlocks,
}: any) => {
  const dragControls = useDragControls();
  let blockCounter = 0;

  // Wrapper component for filtering removed blocks in main UI
  const FilteredBlock = ({ children, blockType }: { children: any; blockType: string }) => {
    const blockId = `main-${message.id}-block-${blockCounter++}`;
    const isRemoved = removedBlocks.has(blockId.replace('main-', ''));

    if (isRemoved) {
      return null;
    }

    return <>{children}</>;
  };

  // Check if role label is removed
  const roleLabelBlockId = `${message.id}-block-role`;
  const isRoleLabelRemoved = removedBlocks.has(roleLabelBlockId);

  return (
    <Reorder.Item
      key={message.id}
      value={message}
      dragListener={false}
      dragControls={dragControls}
      className="relative select-none"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      transition={{ duration: 0.3 }}
      whileDrag={{ scale: 0.95, opacity: 0.7, cursor: 'grabbing' }}
    >
      <Card
        className={cn(
          "hover:shadow-md overflow-hidden",
          isLight ? "bg-white" : "bg-gray-800",
          message.role === "user"
            ? "border-blue-200"
            : "border-gray-200"
        )}
      >
        <CardHeader className="flex flex-row items-center gap-2 pb-2">
          <GripVertical
            className={cn(
              "h-4 w-4 cursor-grab active:cursor-grabbing",
              isLight ? "text-gray-400" : "text-gray-600"
            )}
            onPointerDown={(e) => dragControls.start(e)}
          />
          {!isRoleLabelRemoved && (
            <Badge
              variant={
                message.role === "user" ? "default" : "secondary"
              }
            >
              {message.role === "user" ? "👤 User" : "🤖 Assistant"}
            </Badge>
          )}
          <div className="ml-auto flex gap-1">
            {editingId === message.id ? (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => saveEdit(message.id)}
                >
                  Save
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={cancelEdit}
                >
                  Cancel
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleCollapse(message.id)}
                >
                  {collapsedMessages.has(message.id) ? (
                    <ChevronRight className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigator.clipboard.writeText(message.content)}
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => startEdit(message)}
                >
                  <Edit3 className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => deleteMessage(message.id)}
                >
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </>
            )}
          </div>
        </CardHeader>
        <CardContent className="overflow-x-hidden">
          {editingId === message.id ? (
            <Textarea
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="min-h-[100px] font-mono text-sm w-full"
              placeholder="Edit message content..."
            />
          ) : (
            <div className="relative">
              <div
                className={cn(
                  "markdown-content w-full transition-all",
                  isLight ? "text-gray-900" : "text-gray-100 dark",
                  collapsedMessages.has(message.id) && "max-h-[3rem] overflow-hidden"
                )}
              >
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    code({
                      node,
                      inline,
                      className,
                      children,
                      ...props
                    }) {
                      const match = /language-(\w+)/.exec(
                        className || ""
                      );
                      const language = match ? match[1] : "";

                      console.log("[SidePanel] Code block:", {
                        inline,
                        className,
                        language,
                        hasChildren: !!children,
                        childrenType: typeof children,
                      });

                      return !inline && language ? (
                        <FilteredBlock blockType="code">
                          <CodeBlock
                            language={language}
                            code={String(children).replace(/\n$/, "")}
                            isDark={!isLight}
                          />
                        </FilteredBlock>
                      ) : (
                        <code className={className} {...props}>
                          {children}
                        </code>
                      );
                    },
                    p: ({ children, ...props }) => (
                      <FilteredBlock blockType="paragraph">
                        <p {...props}>{children}</p>
                      </FilteredBlock>
                    ),
                    h1: ({ children, ...props }) => (
                      <FilteredBlock blockType="heading">
                        <h1 {...props}>{children}</h1>
                      </FilteredBlock>
                    ),
                    h2: ({ children, ...props }) => (
                      <FilteredBlock blockType="heading">
                        <h2 {...props}>{children}</h2>
                      </FilteredBlock>
                    ),
                    h3: ({ children, ...props }) => (
                      <FilteredBlock blockType="heading">
                        <h3 {...props}>{children}</h3>
                      </FilteredBlock>
                    ),
                    ul: ({ children, ...props }) => (
                      <FilteredBlock blockType="list">
                        <ul {...props}>{children}</ul>
                      </FilteredBlock>
                    ),
                    ol: ({ children, ...props }) => (
                      <FilteredBlock blockType="list">
                        <ol {...props}>{children}</ol>
                      </FilteredBlock>
                    ),
                    blockquote: ({ children, ...props }) => (
                      <FilteredBlock blockType="blockquote">
                        <blockquote {...props}>{children}</blockquote>
                      </FilteredBlock>
                    ),
                  }}
                >
                  {message.content}
                </ReactMarkdown>
              </div>
              {collapsedMessages.has(message.id) && (
                <div
                  className={cn(
                    "absolute bottom-0 left-0 right-0 h-8 pointer-events-none",
                    isLight
                      ? "bg-gradient-to-t from-white to-transparent"
                      : "bg-gradient-to-t from-gray-800 to-transparent"
                  )}
                />
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </Reorder.Item>
  );
};

const SidePanel = () => {
  const { isLight } = useStorage(exampleThemeStorage);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [platform, setPlatform] = useState<Platform | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoExtractNotification, setAutoExtractNotification] = useState<
    string | null
  >(null);
  const [collapsedMessages, setCollapsedMessages] = useState<Set<string>>(new Set());
  const [showPreview, setShowPreview] = useState(false);
  const [hoveredBlock, setHoveredBlock] = useState<string | null>(null);
  const [editingBlock, setEditingBlock] = useState<string | null>(null);
  const [editingBlockContent, setEditingBlockContent] = useState("");
  const [removedBlocks, setRemovedBlocks] = useState<Set<string>>(new Set());

  // Listen for auto-extracted conversations
  useEffect(() => {
    const messageListener = (message: any) => {
      if (message.action === "conversationAutoExtracted") {
        console.log("[SidePanel] Conversation auto-extracted:", message);
        setAutoExtractNotification(
          `${message.messageCount} messages ready to load`
        );
        // Auto-load if we don't have messages yet
        if (messages.length === 0) {
          extractChat();
        }
      }
    };

    chrome.runtime.onMessage.addListener(messageListener);

    // Check on mount if there's already a cached conversation
    getCurrentChatUUID().then((uuid) => {
      if (uuid) {
        chrome.runtime.sendMessage(
          { action: "getConversation", uuid },
          (response) => {
            if (response?.data && response.data.messages?.length > 0) {
              console.log("[SidePanel] Found cached conversation on mount");
              setMessages(response.data.messages);
              setPlatform("chatgpt");
            }
          }
        );
      }
    });

    return () => {
      chrome.runtime.onMessage.removeListener(messageListener);
    };
  }, []);

  const extractChat = async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Get chat UUID from current tab
      const uuid = await getCurrentChatUUID();

      if (!uuid) {
        setError(
          "Not a ChatGPT conversation page. Please navigate to a ChatGPT chat."
        );
        setIsLoading(false);
        return;
      }

      console.log("Found ChatGPT UUID:", uuid);

      // Request extraction from content script
      const response: any = await chrome.runtime.sendMessage({
        action: "extractFromTab",
      });

      console.log("Response from background:", response);

      if (!response) {
        setError("Content script not loaded. Try refreshing the ChatGPT page.");
        setIsLoading(false);
        return;
      }

      if (response.error) {
        setError(response.error);
        setIsLoading(false);
        return;
      }

      if (
        !response.success ||
        !response.data ||
        !response.data.messages ||
        response.data.messages.length === 0
      ) {
        setError(
          "Could not extract messages from this conversation. Make sure the page is fully loaded."
        );
        setIsLoading(false);
        return;
      }

      setMessages(response.data.messages);
      setPlatform("chatgpt");
      console.log("Extracted messages:", response.data.messages);
    } catch (err) {
      console.error("Error extracting chat:", err);
      setError(err instanceof Error ? err.message : "Unknown error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  const deleteMessage = (id: string) => {
    setMessages(messages.filter((msg) => msg.id !== id));
  };

  const startEdit = (message: ChatMessage) => {
    setEditingId(message.id);
    setEditContent(message.content);
  };

  const saveEdit = (id: string) => {
    setMessages(
      messages.map((msg) =>
        msg.id === id ? { ...msg, content: editContent } : msg
      )
    );
    setEditingId(null);
    setEditContent("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditContent("");
  };

  const exportMarkdown = () => {
    const markdown = messages
      .map((msg) => {
        const role = msg.role === "user" ? "**User**" : "**Assistant**";
        return `${role}\n\n${msg.content}\n\n---\n`;
      })
      .join("\n");

    const blob = new Blob([markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chat-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyToClipboard = () => {
    const markdown = messages
      .map((msg) => {
        const role = msg.role === "user" ? "**User**" : "**Assistant**";
        return `${role}\n\n${msg.content}\n\n---\n`;
      })
      .join("\n");
    navigator.clipboard.writeText(markdown);
  };

  const toggleCollapse = (messageId: string) => {
    setCollapsedMessages(prev => {
      const newSet = new Set(prev);
      if (newSet.has(messageId)) {
        newSet.delete(messageId);
      } else {
        newSet.add(messageId);
      }
      return newSet;
    });
  };

  const toggleCollapseAll = () => {
    if (collapsedMessages.size === messages.length) {
      // All collapsed, expand all
      setCollapsedMessages(new Set());
    } else {
      // Some expanded or all expanded, collapse all
      setCollapsedMessages(new Set(messages.map(m => m.id)));
    }
  };

  const updateBlockContent = (messageId: string, blockId: string, newContent: string) => {
    // Update the message by replacing the block
    // Note: This is a simplified approach - for production you'd want proper markdown parsing
    setMessages(messages.map(msg => {
      if (msg.id === messageId) {
        // For now, we'll just update the content directly
        // A more sophisticated approach would parse and reconstruct the markdown
        return { ...msg, content: newContent };
      }
      return msg;
    }));
    setEditingBlock(null);
    setEditingBlockContent("");
  };

  const removeBlock = (messageId: string, blockId: string) => {
    setRemovedBlocks(prev => new Set([...prev, blockId]));
  };

  const deleteAllUser = () => {
    setMessages(messages.filter(msg => msg.role !== "user"));
  };

  const deleteAllAssistant = () => {
    setMessages(messages.filter(msg => msg.role !== "assistant"));
  };

  return (
    <div
      className={cn(
        "flex h-screen flex-col",
        isLight ? "bg-slate-50" : "bg-gray-900"
      )}
    >
      {/* Header */}
      <header
        className={cn(
          "flex items-center justify-between border-b px-4 py-3",
          isLight ? "border-gray-200 bg-white" : "border-gray-800 bg-gray-950"
        )}
      >
        <div className="flex items-center gap-2">
          <img
            src={chrome.runtime.getURL("side-panel/chatpaper_logo.svg")}
            className="h-8 w-8"
            alt="logo"
          />
          <span
            className={cn(
              "text-lg font-semibold",
              isLight ? "text-gray-900" : "text-gray-100"
            )}
          >
            ChatPaper
          </span>
        </div>

        {messages.length > 0 && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={deleteAllUser}>
              <UserX className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={deleteAllAssistant}>
              <BotOff className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={toggleCollapseAll}>
              <ChevronsDownUp className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setShowPreview(true)}>
              <Eye className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={copyToClipboard}>
              <Copy className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={exportMarkdown}>
              <Download className="h-4 w-4" />
            </Button>
          </div>
        )}
      </header>

      {/* Platform Detection */}
      {platform && (
        <div
          className={cn(
            "border-b px-4 py-2",
            isLight
              ? "border-gray-200 bg-blue-50"
              : "border-gray-800 bg-blue-950"
          )}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-600" />
            <span
              className={cn(
                "text-sm",
                isLight ? "text-blue-900" : "text-blue-300"
              )}
            >
              Detected: {platform.charAt(0).toUpperCase() + platform.slice(1)}
            </span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <ScrollArea className="flex-1" style={{ display: "block !important" }}>
        <div className="p-4">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              {isLoading ? (
                <>
                  <LoadingSpinner />
                  <p
                    className={cn(
                      "mt-4 text-sm",
                      isLight ? "text-gray-600" : "text-gray-400"
                    )}
                  >
                    Extracting chat...
                  </p>
                </>
              ) : error ? (
                <>
                  <AlertCircle className={cn("mb-4 h-12 w-12 text-red-500")} />
                  <h3
                    className={cn(
                      "mb-2 text-lg font-medium",
                      isLight ? "text-gray-900" : "text-gray-100"
                    )}
                  >
                    Error
                  </h3>
                  <p
                    className={cn(
                      "mb-6 text-sm",
                      isLight ? "text-gray-600" : "text-gray-400"
                    )}
                  >
                    {error}
                  </p>
                  <Button onClick={extractChat}>
                    <Sparkles className="mr-2 h-4 w-4" />
                    Try Again
                  </Button>
                </>
              ) : (
                <>
                  <Sparkles
                    className={cn(
                      "mb-4 h-12 w-12",
                      isLight ? "text-gray-400" : "text-gray-600"
                    )}
                  />
                  <h3
                    className={cn(
                      "mb-2 text-lg font-medium",
                      isLight ? "text-gray-900" : "text-gray-100"
                    )}
                  >
                    No chat extracted yet
                  </h3>
                  <p
                    className={cn(
                      "mb-6 text-sm",
                      isLight ? "text-gray-600" : "text-gray-400"
                    )}
                  >
                    Navigate to a ChatGPT conversation and click "Extract Chat"
                  </p>
                  <Button onClick={extractChat} disabled={isLoading}>
                    <Sparkles className="mr-2 h-4 w-4" />
                    Extract Chat
                  </Button>
                </>
              )}
            </div>
          ) : (
            <Reorder.Group
              axis="y"
              values={messages}
              onReorder={setMessages}
              className="space-y-4 max-w-full"
            >
              {messages.map((message, index) => (
                <MessageItem
                  key={message.id}
                  message={message}
                  index={index}
                  isLight={isLight}
                  editingId={editingId}
                  editContent={editContent}
                  setEditContent={setEditContent}
                  saveEdit={saveEdit}
                  cancelEdit={cancelEdit}
                  collapsedMessages={collapsedMessages}
                  toggleCollapse={toggleCollapse}
                  startEdit={startEdit}
                  deleteMessage={deleteMessage}
                  removedBlocks={removedBlocks}
                />
              ))}
            </Reorder.Group>
          )}
        </div>
      </ScrollArea>

      {/* Footer Actions */}
      {messages.length > 0 && (
        <div
          className={cn(
            "border-t px-4 py-3",
            isLight ? "border-gray-200 bg-white" : "border-gray-800 bg-gray-950"
          )}
        >
          <Button onClick={extractChat} variant="outline" className="w-full transition-all hover:scale-[1.02] hover:shadow-md">
            <Sparkles className="mr-2 h-4 w-4" />
            Re-extract Chat
          </Button>
        </div>
      )}

      {/* Preview Modal */}
      {showPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div
            className={cn(
              "relative w-full h-full flex flex-col",
              isLight ? "bg-white" : "bg-gray-900"
            )}
          >
            {/* Modal Header */}
            <div
              className={cn(
                "flex items-center justify-between border-b px-6 py-4",
                isLight ? "border-gray-200 bg-white" : "border-gray-800 bg-gray-950"
              )}
            >
              <h2
                className={cn(
                  "text-xl font-semibold",
                  isLight ? "text-gray-900" : "text-gray-100"
                )}
              >
                Print Preview
              </h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowPreview(false);
                  setEditingBlock(null);
                  setEditingBlockContent("");
                }}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            {/* Preview Content */}
            <ScrollArea className="flex-1">
              <div
                className={cn(
                  "max-w-4xl mx-auto p-8",
                  isLight ? "text-gray-900" : "text-gray-100"
                )}
              >
                {messages.map((message, index) => {
                  let blockCounter = 0;

                  // Wrapper component for editable blocks
                  const EditableBlock = ({ children, blockType }: { children: any; blockType: string }) => {
                    // Special handling for role labels and dividers to ensure consistent IDs
                    const blockId = blockType === 'role-label'
                      ? `${message.id}-block-role`
                      : blockType === 'divider'
                      ? `${message.id}-block-divider`
                      : `${message.id}-block-${blockCounter++}`;
                    const isHovered = hoveredBlock === blockId;
                    const isEditing = editingBlock === blockId;
                    const isRemoved = removedBlocks.has(blockId);

                    if (isRemoved) {
                      return null;
                    }

                    return (
                      <div
                        id={blockId}
                        className="relative group"
                        onMouseEnter={() => setHoveredBlock(blockId)}
                        onMouseLeave={() => setHoveredBlock(null)}
                      >
                        {isEditing ? (
                          <div className="relative">
                            <Textarea
                              value={editingBlockContent}
                              onChange={(e) => setEditingBlockContent(e.target.value)}
                              className="min-h-[100px] font-mono text-sm w-full"
                              autoFocus
                            />
                            <div className="flex gap-2 mt-2">
                              <Button
                                size="sm"
                                onClick={() => updateBlockContent(message.id, blockId, editingBlockContent)}
                              >
                                Save
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingBlock(null);
                                  setEditingBlockContent("");
                                }}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {isHovered && (
                              <div className="absolute -right-0 top-0 flex gap-1.5 z-10 opacity-0 group-hover:opacity-100 transition-opacity">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className={cn(
                                    "h-7 w-7 p-0 border",
                                    isLight
                                      ? "bg-white hover:bg-gray-100 border-gray-300"
                                      : "bg-gray-800 hover:bg-gray-700 border-gray-600"
                                  )}
                                  onClick={() => {
                                    const element = document.getElementById(blockId);
                                    const textContent = element?.textContent || "";
                                    setEditingBlock(blockId);
                                    setEditingBlockContent(textContent);
                                  }}
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className={cn(
                                    "h-7 w-7 p-0 border",
                                    isLight
                                      ? "bg-white hover:bg-red-50 border-gray-300 hover:border-red-300"
                                      : "bg-gray-800 hover:bg-red-950 border-gray-600 hover:border-red-800"
                                  )}
                                  onClick={() => removeBlock(message.id, blockId)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-500" />
                                </Button>
                              </div>
                            )}
                            <div className={cn(
                              "transition-colors rounded px-1 -mx-1",
                              isHovered && (isLight ? "bg-blue-50" : "bg-gray-800")
                            )}>
                              {children}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  };

                  return (
                    <div key={message.id} className="mb-8">
                      <EditableBlock blockType="role-label">
                        <div className="flex items-center gap-2 mb-3">
                          <h3 className="font-bold text-lg">
                            {message.role === "user" ? "User" : "Assistant"}
                          </h3>
                        </div>
                      </EditableBlock>
                      <div className={cn("markdown-content", !isLight && "dark")}>
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            code({ node, inline, className, children, ...props }) {
                              const match = /language-(\w+)/.exec(className || "");
                              const language = match ? match[1] : "";

                              return !inline && language ? (
                                <EditableBlock blockType="code">
                                  <CodeBlock
                                    language={language}
                                    code={String(children).replace(/\n$/, "")}
                                    isDark={!isLight}
                                  />
                                </EditableBlock>
                              ) : (
                                <code className={className} {...props}>
                                  {children}
                                </code>
                              );
                            },
                            p: ({ children, ...props }) => (
                              <EditableBlock blockType="paragraph">
                                <p {...props}>{children}</p>
                              </EditableBlock>
                            ),
                            h1: ({ children, ...props }) => (
                              <EditableBlock blockType="heading">
                                <h1 {...props}>{children}</h1>
                              </EditableBlock>
                            ),
                            h2: ({ children, ...props }) => (
                              <EditableBlock blockType="heading">
                                <h2 {...props}>{children}</h2>
                              </EditableBlock>
                            ),
                            h3: ({ children, ...props }) => (
                              <EditableBlock blockType="heading">
                                <h3 {...props}>{children}</h3>
                              </EditableBlock>
                            ),
                            ul: ({ children, ...props }) => (
                              <EditableBlock blockType="list">
                                <ul {...props}>{children}</ul>
                              </EditableBlock>
                            ),
                            ol: ({ children, ...props }) => (
                              <EditableBlock blockType="list">
                                <ol {...props}>{children}</ol>
                              </EditableBlock>
                            ),
                            blockquote: ({ children, ...props }) => (
                              <EditableBlock blockType="blockquote">
                                <blockquote {...props}>{children}</blockquote>
                              </EditableBlock>
                            ),
                          }}
                        >
                          {message.content}
                        </ReactMarkdown>
                      </div>
                      {index < messages.length - 1 && (
                        <EditableBlock blockType="divider">
                          <hr
                            className={cn(
                              "my-6",
                              isLight ? "border-gray-300" : "border-gray-700"
                            )}
                          />
                        </EditableBlock>
                      )}
                    </div>
                  );
                })}
              </div>
            </ScrollArea>

            {/* Modal Footer */}
            <div
              className={cn(
                "border-t px-6 py-4 flex gap-3",
                isLight ? "border-gray-200 bg-white" : "border-gray-800 bg-gray-950"
              )}
            >
              <Button onClick={() => {
                setShowPreview(false);
                setEditingBlock(null);
                setEditingBlockContent("");
              }} variant="outline">
                Close
              </Button>
              <Button onClick={exportMarkdown}>
                <Download className="mr-2 h-4 w-4" />
                Download Markdown
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default withErrorBoundary(
  withSuspense(SidePanel, <LoadingSpinner />),
  ErrorDisplay
);
