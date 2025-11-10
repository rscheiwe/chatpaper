# OpenAI ChatGPT Response Structure Analysis

Based on analysis of test responses in `tests/e2e/responses/openai/`.

## Message Roles

- `user` - User messages
- `assistant` - Assistant responses
- `system` - System prompts (usually hidden from UI)
- `tool` - Tool execution results

## Content Types

### 1. `text` - Standard Text Messages
```json
{
  "content_type": "text",
  "parts": ["Full message content with **markdown** and ```code blocks```"]
}
```
- **Most common type** for user and assistant messages
- `parts` array typically has **single element** with all content
- Content includes full markdown formatting
- Join strategy: Usually just `parts[0]`, but if multiple use `parts.join('')`

### 2. `multimodal_text` - Messages with Images
```json
{
  "content_type": "multimodal_text",
  "parts": [
    {
      "content_type": "image_asset_pointer",
      "asset_pointer": "sediment://file_...",
      "width": 2048,
      "height": 1514
    },
    "Text content after image"
  ]
}
```
- `parts` can contain:
  - **Strings** (text content)
  - **Objects** with `content_type: "image_asset_pointer"` (images)
- Need to filter/handle image pointers appropriately

### 3. `model_editable_context` - Metadata (SKIP)
```json
{
  "content_type": "model_editable_context",
  "model_set_context": "",
  "repository": null,
  "repo_summary": null
}
```
- Internal metadata message
- No user-facing content
- **Should be skipped**

### 4. `thoughts` - Thinking Process (SKIP)
```json
{
  "content_type": "thoughts",
  "thoughts": [],
  "source_analysis_msg_id": "..."
}
```
- From o1 reasoning models
- Internal thinking process
- **Should be skipped** (or optionally shown as metadata)

### 5. `reasoning_recap` - Reasoning Summary
```json
{
  "content_type": "reasoning_recap",
  "content": "Thought for a few seconds"
}
```
- Uses `content` field (string) instead of `parts`
- Brief summary of reasoning
- **Could be included** as message prefix

### 6. `code` - Code Execution (SKIP)
```json
{
  "content_type": "code",
  "language": "unknown",
  "text": "{\"search_query\": ...}"
}
```
- Internal code/tool execution
- **Should be skipped**

### 7. `tether_browsing_display` - Web Browsing Results (SKIP)
```json
{
  "content_type": "tether_browsing_display",
  "result": "Visible: 0% - 100%",
  "summary": null
}
```
- Tool execution results
- **Should be skipped** (final answer includes info)

## Filtering Logic

### Include Messages If:
```typescript
role === "user" || role === "assistant"
```

### Exclude Messages If:
```typescript
metadata.is_visually_hidden_from_conversation === true
|| content_type === "model_editable_context"
|| content_type === "thoughts"
|| content_type === "code"
|| (role === "tool")
```

### Content Extraction by Type:
```typescript
if (content_type === "text") {
  content = parts.length === 1 ? parts[0] : parts.join('');
}
else if (content_type === "multimodal_text") {
  // Filter out image pointers, keep only strings
  content = parts
    .filter(p => typeof p === "string")
    .join('\n\n');
}
else if (content_type === "reasoning_recap") {
  content = message.content.content; // Note: nested .content
}
```

## Special Cases

1. **Empty Parts**: Skip messages with `parts: [""]`
2. **Multiple Parts**: Rare, but join with `''` to preserve formatting
3. **Nested Children**: Use `children` array to traverse conversation tree
4. **Current Node**: Use `current_node` field to identify active branch
5. **Turn Summaries**: Available in `metadata.turn_summary` if needed

## Example Parser Logic

```typescript
for (const node of Object.values(mapping)) {
  if (!node.message) continue;

  const msg = node.message;
  const role = msg.author?.role;

  // Skip non-user/assistant messages
  if (role !== "user" && role !== "assistant") continue;

  // Skip hidden messages
  if (msg.metadata?.is_visually_hidden_from_conversation) continue;

  const contentType = msg.content?.content_type;

  // Extract content based on type
  let content = "";

  if (contentType === "text") {
    const parts = msg.content.parts || [];
    content = parts.length === 1 ? parts[0] : parts.join('');
  }
  else if (contentType === "multimodal_text") {
    const parts = msg.content.parts || [];
    content = parts
      .filter(p => typeof p === "string")
      .join('\n\n');
  }
  else if (contentType === "reasoning_recap") {
    content = msg.content.content || "";
  }
  else {
    // Skip unsupported content types
    continue;
  }

  // Skip if empty
  if (!content || !content.trim()) continue;

  messages.push({
    id: msg.id,
    role: role === "user" ? "user" : "assistant",
    content: content.trim(),
    timestamp: msg.create_time ? msg.create_time * 1000 : Date.now(),
    metadata: {
      model: msg.metadata?.model_slug,
      content_type: contentType,
    }
  });
}
```
