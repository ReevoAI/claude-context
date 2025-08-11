# 🚀 Setting Up Claude Context with Voyage AI

## Why Voyage AI?

Voyage AI's `voyage-code-3` model provides:
- **13-17% better code search accuracy** than OpenAI models
- **32K token context** (4x longer than nomic-embed-text)
- **Specialized for 300+ programming languages**
- **Optimized for code retrieval tasks**

## Setup Instructions

### 1. Get Your Voyage AI API Key

Visit https://www.voyageai.com/ to sign up and get your API key.

### 2. Remove Existing MCP Configuration (if any)

```bash
claude mcp remove claude-context
```

### 3. Add Claude Context with Voyage AI

Run this command, replacing `YOUR_ACTUAL_API_KEY` with your Voyage AI API key:

```bash
claude mcp add claude-context \
  -e EMBEDDING_PROVIDER=VoyageAI \
  -e VOYAGE_API_KEY=YOUR_ACTUAL_API_KEY \
  -e VOYAGE_MODEL=voyage-code-3 \
  -e MILVUS_ADDRESS=127.0.0.1:19530 \
  -e EMBEDDING_BATCH_SIZE=50 \
  -e SPLITTER_TYPE=ast \
  -- npx @zilliz/claude-context-mcp@latest
```

### 4. Verify Configuration

After adding the MCP, verify it's configured:

```bash
claude mcp list | grep claude-context
```

You should see claude-context listed with the Voyage environment variables.

### 5. Test the Setup

Create a test file to verify Voyage AI is working:

```javascript
// Save as test-voyage.js
const https = require('https');

const apiKey = 'YOUR_ACTUAL_API_KEY'; // Replace with your key
const testPayload = JSON.stringify({
    input: "function hello() { return 'world'; }",
    model: "voyage-code-3",
    input_type: "document"
});

const options = {
    hostname: 'api.voyageai.com',
    port: 443,
    path: '/v1/embeddings',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'Content-Length': testPayload.length
    }
};

const req = https.request(options, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
        const response = JSON.parse(data);
        if (response.data && response.data[0]) {
            console.log('✅ Voyage AI working!');
            console.log('Model:', response.model);
            console.log('Dimensions:', response.data[0].embedding.length);
        } else {
            console.log('❌ Error:', response.error);
        }
    });
});

req.on('error', e => console.log('Error:', e.message));
req.write(testPayload);
req.end();
```

Run the test:
```bash
node test-voyage.js
```

## Important Notes

### No ~/.context/.env Needed!

When using MCP configuration directly through `claude mcp add`, the environment variables are stored in Claude's internal configuration. You **don't need** the `~/.context/.env` file anymore.

### Configuration Storage

The MCP configuration is stored internally by Claude Code. The environment variables passed with `-e` flags are saved and used whenever the MCP server starts.

### Restart Claude Code

After configuration, restart Claude Code for the changes to take effect:
1. Close any running Claude Code sessions
2. Start Claude Code again in your project

## Usage

Once configured, use Claude Code as normal:

```bash
# In your project directory
claude

# Then ask Claude to:
# "Index this codebase"
# "Search for authentication functions"
# "Find all database queries"
```

## Performance Comparison

| Metric | Ollama (nomic-embed-text) | Voyage (voyage-code-3) |
|--------|---------------------------|------------------------|
| Context Length | 8K tokens | 32K tokens |
| Code Languages | General text | 300+ languages |
| Accuracy | Baseline | +13-17% better |
| Speed | Local (fast) | API (~100-200ms) |
| Cost | Free | Pay-per-use |
| Privacy | Fully local | API calls |

## Monitoring

Use the enhanced dashboard to monitor performance:

```bash
make monitor-enhanced
```

Open http://localhost:3456 to see:
- Embedding generation rate
- API response times
- Indexing progress
- Configuration details

## Switching Back to Ollama

If you want to switch back to local Ollama:

```bash
# Remove Voyage configuration
claude mcp remove claude-context

# Add back with Ollama
claude mcp add claude-context \
  -e EMBEDDING_PROVIDER=Ollama \
  -e OLLAMA_HOST=http://127.0.0.1:11434 \
  -e OLLAMA_MODEL=nomic-embed-text \
  -e MILVUS_ADDRESS=127.0.0.1:19530 \
  -e EMBEDDING_BATCH_SIZE=100 \
  -e SPLITTER_TYPE=ast \
  -- npx @zilliz/claude-context-mcp@latest
```

## Troubleshooting

### API Key Issues
- Make sure you're using your actual API key, not the placeholder
- Check the key starts with `voyage_` or similar prefix
- Verify the key at https://www.voyageai.com/

### Connection Errors
- Ensure you have internet connectivity
- Check if Voyage API is accessible
- Verify Milvus is running: `make status`

### Indexing Issues
- Clear old indexes: `make clean-index`
- Re-index after switching providers
- Monitor progress: `make monitor-enhanced`

## Cost Considerations

Voyage AI charges per API call. Typical costs:
- Indexing 1,000 files: ~$0.50-$1.00
- Search queries: ~$0.001 per query

For cost-effective usage:
- Index once, search many times
- Use local Ollama for development
- Use Voyage for production searches