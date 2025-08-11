# Claude Context Local Setup Guide

## ✅ Completed Setup Steps

1. **Dependencies Installed**: 
   - Node.js v22.17.0 ✓
   - pnpm v10.14.0 ✓ (upgraded from v9.5.0)
   - All project dependencies installed successfully

2. **Project Built**: 
   - Core package built
   - MCP package built
   - Chrome extension built
   - Example project built

3. **Configuration File Created**: 
   - Created `.env.local` with template configuration

## 🔧 Next Steps to Complete Setup

### 1. Get Your API Keys

#### Option A: Quick Setup with Cloud Services (Recommended)
1. **OpenAI API Key** (for embeddings):
   - Go to [OpenAI Platform](https://platform.openai.com/api-keys)
   - Create an account or sign in
   - Generate a new API key
   - Copy the key (starts with `sk-`)

2. **Zilliz Cloud API Key** (for vector database):
   - Go to [Zilliz Cloud](https://cloud.zilliz.com/signup)
   - Sign up for a free account
   - Navigate to API Keys section
   - Create a Personal API Key
   - Copy the key

#### Option B: Fully Local Setup (Privacy-focused)
1. **Install Ollama** (for local embeddings):
   ```bash
   # Download from https://ollama.ai/
   # Then pull an embedding model:
   ollama pull nomic-embed-text
   ```

2. **Install Local Milvus** (for local vector database):
   ```bash
   # Using Docker Compose
   wget https://github.com/milvus-io/milvus/releases/download/v2.4.0/milvus-standalone-docker-compose.yml -O docker-compose.yml
   docker-compose up -d
   ```

### 2. Configure Your Environment

Edit the `.env.local` file with your actual API keys:

```bash
# For Cloud Setup:
EMBEDDING_PROVIDER=OpenAI
OPENAI_API_KEY=sk-your-actual-openai-key
MILVUS_TOKEN=your-actual-zilliz-cloud-key

# OR for Local Setup:
EMBEDDING_PROVIDER=Ollama
OLLAMA_HOST=http://127.0.0.1:11434
OLLAMA_MODEL=nomic-embed-text
MILVUS_ADDRESS=127.0.0.1:19530
```

### 3. Test the Setup

#### Basic Test:
```bash
# Run the basic example
pnpm example:basic
```

#### MCP Integration Test:
```bash
# Test MCP server locally
npx @zilliz/claude-context-mcp@latest
```

### 4. Use with AI Assistants

#### Claude Code (Recommended):
```bash
# Add to Claude Code with your keys
claude mcp add claude-context \
  -e OPENAI_API_KEY=your-key \
  -e MILVUS_TOKEN=your-key \
  -- npx @zilliz/claude-context-mcp@latest

# Then in Claude Code:
# - "Index this codebase"
# - "Search for functions that handle authentication"
```

#### VSCode Extension:
1. Open VSCode
2. Go to Extensions (Cmd+Shift+X)
3. Search for "Semantic Code Search"
4. Install the extension
5. Configure with your API keys in VSCode settings

## 📁 Project Structure

```
claude-context/
├── packages/
│   ├── core/           # Core indexing and search logic
│   ├── mcp/            # Model Context Protocol server
│   └── chrome-extension/ # Chrome extension (optional)
├── examples/
│   └── basic-usage/    # Example implementation
├── docs/              # Documentation
├── .env.local         # Your configuration (created)
└── SETUP.md          # This file
```

## 🔍 Available Commands

```bash
# Development
pnpm dev              # Run all packages in dev mode
pnpm dev:core         # Run core package only
pnpm dev:mcp          # Run MCP server only

# Building
pnpm build            # Build all packages
pnpm build:core       # Build core package
pnpm build:mcp        # Build MCP package

# Testing
pnpm example:basic    # Run basic example

# Linting & Type Checking
pnpm lint            # Run linter
pnpm lint:fix        # Fix linting issues
pnpm typecheck       # Run TypeScript checks
```

## 🚀 Quick Usage Example

Once configured, you can:

1. **Index a codebase**:
   ```javascript
   await indexCodebase({
     path: '/path/to/your/project',
     force: false // Set to true to re-index
   });
   ```

2. **Search the codebase**:
   ```javascript
   const results = await searchCode({
     path: '/path/to/your/project',
     query: 'functions that handle user authentication',
     limit: 10
   });
   ```

## ⚠️ Important Notes

- **API Keys Security**: Never commit your `.env.local` file to version control
- **Costs**: OpenAI and Zilliz Cloud have usage-based pricing (both offer free tiers)
- **Privacy**: Use the local setup (Ollama + Local Milvus) for complete privacy
- **File Types**: By default indexes common code files (.ts, .js, .py, etc.)
- **Gitignore**: Respects .gitignore and similar patterns

## 🆘 Troubleshooting

If you encounter issues:
1. Check the [FAQ](docs/troubleshooting/faq.md)
2. Ensure all API keys are correctly set
3. Verify Node.js version is 20+ and pnpm is 10+
4. Check network connectivity for cloud services
5. Review error messages in console output

## 📚 Additional Resources

- [Main Documentation](docs/README.md)
- [Troubleshooting FAQ](docs/troubleshooting/faq.md)
- [GitHub Repository](https://github.com/zilliztech/claude-context)
- [Zilliz Cloud Docs](https://docs.zilliz.com/)
- [OpenAI API Docs](https://platform.openai.com/docs/)