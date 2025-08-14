# Claude Context - Fully Local Setup Guide

This guide provides instructions for setting up claude-context completely locally without any cloud dependencies.

## ✅ Setup Complete!

Your local claude-context installation is now fully configured with:
- **Ollama** for local embeddings (no OpenAI API needed)
- **Local Milvus** for vector storage (no Zilliz Cloud needed)
- **Claude Code integration** configured

## 🚀 Quick Start

### Services Status
- **Ollama**: Running at `http://127.0.0.1:11434`
  - Model: `nomic-embed-text` (768 dimensions, optimized for code)
  - Alternative models available: `mxbai-embed-large`, `all-minilm`
  
- **Milvus**: Running at `127.0.0.1:19530`
  - Health endpoint: `http://localhost:9091/healthz`
  - MinIO console: `http://localhost:9001` (minioadmin/minioadmin)

### Configuration Files Created
1. **Local project config**: `.env.local`
2. **Global config**: `~/.context/.env`
3. **Milvus Docker setup**: `milvus-local/docker-compose.yml`

## 📝 Usage Instructions

### With Claude Code

Claude Context is now integrated with Claude Code. To use it:

1. Open Claude Code in any project directory
2. Use these commands:
   - `Index this codebase` - Index the current project
   - `Search for [your query]` - Search indexed code
   - `Clear index` - Remove the index for current project

Example queries:
```
Find functions that handle authentication
Show me all database connection code
Where are the API endpoints defined?
Find error handling patterns
```

### Manual Testing

Test your setup:
```bash
node test-local-setup.js
```

Run the example:
```bash
cd examples/basic-usage
npm start
```

## 🔧 Service Management

### Ollama
```bash
# Start Ollama
brew services start ollama

# Stop Ollama
brew services stop ollama

# Check status
brew services list | grep ollama

# List installed models
ollama list

# Pull additional models
ollama pull mxbai-embed-large  # Higher quality embeddings
ollama pull all-minilm         # Lightweight option
```

### Milvus
```bash
# Start Milvus (from milvus-local directory)
cd milvus-local
docker compose up -d

# Stop Milvus
docker compose down

# View logs
docker compose logs -f

# Check status
docker compose ps

# Reset data (warning: deletes all indexed data)
docker compose down -v
docker compose up -d
```

## 🎯 Environment Variables

The following environment variables are configured:

```bash
# Embedding Provider
EMBEDDING_PROVIDER=Ollama
OLLAMA_HOST=http://127.0.0.1:11434
OLLAMA_MODEL=nomic-embed-text

# Vector Database
MILVUS_ADDRESS=127.0.0.1:19530

# Advanced Settings
EMBEDDING_BATCH_SIZE=100
SPLITTER_TYPE=ast
```

## 🚨 Troubleshooting

### Issue: "Cannot connect to Ollama"
```bash
# Check if Ollama is running
curl http://127.0.0.1:11434/api/tags

# Restart Ollama
brew services restart ollama

# Check logs
tail -f /usr/local/var/log/ollama.log
```

### Issue: "Cannot connect to Milvus"
```bash
# Check if containers are running
docker compose ps

# Check Milvus health
curl http://localhost:9091/healthz

# View Milvus logs
docker compose logs milvus-standalone

# Restart Milvus
docker compose restart
```

### Issue: "Dimension mismatch error"
This happens when switching between embedding models with different dimensions.
```bash
# Clear existing collections
cd milvus-local
docker compose down -v
docker compose up -d

# Clear local cache
rm -rf ~/.context/merkle/*.json
```

### Issue: "Index not created"
If you see errors about missing indexes:
1. The collection might be corrupted
2. Clear and recreate:
   ```bash
   # From milvus-local directory
   docker compose down -v
   docker compose up -d
   ```

## 📊 Performance Tuning

### Embedding Model Selection

| Model | Dimensions | Size | Use Case |
|-------|-----------|------|----------|
| **nomic-embed-text** | 768 | 274 MB | Best for code (default) |
| **mxbai-embed-large** | 1024 | 669 MB | Higher accuracy |
| **all-minilm** | 384 | 45 MB | Fast, lightweight |

To switch models, update `OLLAMA_MODEL` in your `.env` files.

### Memory Usage

- **Ollama**: ~500MB-2GB depending on model
- **Milvus**: ~500MB-1GB for small to medium codebases
- **Recommended**: 8GB+ RAM for smooth operation

### Indexing Performance

- Small projects (<1000 files): 1-2 minutes
- Medium projects (1000-5000 files): 5-10 minutes
- Large projects (5000+ files): 15-30 minutes

## 🔐 Security & Privacy

This setup ensures:
- ✅ **No data leaves your machine** - Everything runs locally
- ✅ **No API keys required** - No cloud service dependencies
- ✅ **Full control** - You manage all services and data
- ✅ **Data persistence** - Indexes stored locally in Docker volumes

## 📚 Additional Resources

- [Ollama Documentation](https://github.com/ollama/ollama)
- [Milvus Documentation](https://milvus.io/docs)
- [Claude Context GitHub](https://github.com/zilliztech/claude-context)
- [Troubleshooting FAQ](docs/troubleshooting/faq.md)

## 🎉 Next Steps

1. **Index your first project**: Open Claude Code in a project directory and run "Index this codebase"
2. **Try semantic search**: Search for concepts rather than keywords
3. **Explore different models**: Try `mxbai-embed-large` for higher accuracy
4. **Monitor performance**: Check resource usage and adjust batch sizes if needed

Your local claude-context setup is ready to use! Enjoy fast, private, and powerful semantic code search.