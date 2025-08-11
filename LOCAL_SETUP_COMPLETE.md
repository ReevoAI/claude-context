# Claude Context - Local Setup Guide

## ✅ Setup Complete

Your claude-context is configured for **fully local operation** without any cloud dependencies.

### Installed Components
- **Ollama**: Local embedding generation at `http://127.0.0.1:11434`
- **Milvus**: Local vector database at `127.0.0.1:19530`
- **MCP Integration**: Connected to Claude Code with local configuration

## 🚀 Quick Start Commands

### Essential Operations
```bash
# Service Management
make start            # Start Ollama + Milvus
make stop             # Stop all services
make restart          # Restart all services
make status           # Quick service check

# Monitoring
make monitor          # Simple terminal monitor (recommended)
make monitor-web      # Basic web dashboard at http://localhost:3456
make monitor-enhanced # 🚀 Enhanced performance dashboard (NEW!)

# Maintenance
make clean-index      # Clear all indexed data
make doctor           # Diagnose issues
```

## 📊 Monitoring Your Indexes

### Check Status
```bash
make status           # Quick check if services are running
make status-index     # See all indexed repositories
make monitor          # Live monitoring (no flicker)
```

### Web Dashboard (Basic)
```bash
make monitor-web
# Opens http://localhost:3456 automatically
```

### 🚀 Enhanced Performance Dashboard (NEW!)
```bash
make monitor-enhanced
# Opens http://localhost:3456 with advanced metrics
```

Enhanced Features:
- **Performance Metrics**: Real-time files/sec, chunks/sec, embeddings/sec
- **GPU Tracking**: Utilization percentage and memory usage (M3 Max optimized)
- **Search Performance**: Average query response time
- **Progress Bars**: Live indexing progress with ETA
- **Configuration Display**: Shows batch size, model, hybrid mode status
- **System Resources**: RAM and GPU memory monitoring
- **Speed Chart**: Live graph of indexing performance
- **Detailed Activity Feed**: Performance-aware status updates

## 🔧 Configuration

### Environment Variables
Located in `~/.context/.env` (global) and `.env.local` (project):
```bash
EMBEDDING_PROVIDER=Ollama
OLLAMA_HOST=http://127.0.0.1:11434
OLLAMA_MODEL=nomic-embed-text
MILVUS_ADDRESS=127.0.0.1:19530
EMBEDDING_BATCH_SIZE=100
SPLITTER_TYPE=ast
```

### Available Ollama Models
- `nomic-embed-text` - Best for code (768 dimensions) ✅ Default
- `mxbai-embed-large` - Higher quality (1024 dimensions)
- `all-minilm` - Lightweight (384 dimensions)

## 💡 Usage in Claude Code

1. **Start Claude Code in your project**:
   ```bash
   cd /path/to/your/project
   claude
   ```

2. **Index the codebase**:
   ```
   "Index this codebase"
   ```

3. **Search your code**:
   ```
   "Find functions that handle authentication"
   "Show me all database queries"
   "Where are API endpoints defined?"
   ```

## 🚨 Troubleshooting

### If Services Won't Start
```bash
make doctor          # Run diagnostics
make fix-common      # Apply common fixes
make logs           # Check service logs
```

### If Indexing Shows "Unknown" Repository
```bash
make fix-unknown-repos    # Identify and fix paths
make clean-index         # Or start fresh
```

### Port Conflicts
- Ollama: 11434
- Milvus: 19530, 9091
- MinIO: 9000, 9001
- Web Monitor: 3456

Check what's using a port:
```bash
lsof -i :11434
```

## 📁 Project Structure

```
claude-context/
├── Makefile                    # All management commands
├── .env.local                  # Local configuration
├── monitor-indexing-simple.js  # Terminal monitor
├── monitor-indexing-web.js     # Web dashboard
├── check-status.js            # Status checker
├── test-local-setup.js        # Setup verification
└── milvus-local/              # Milvus Docker setup
    └── docker-compose.yml
```

## 🔐 Privacy & Security

- ✅ **No cloud services** - Everything runs locally
- ✅ **No API keys required** - No OpenAI or Zilliz needed
- ✅ **Data stays local** - Indexes stored in Docker volumes
- ✅ **Network isolated** - Only localhost connections

## 📝 Common Workflows

### Daily Usage
```bash
# Morning startup
make start
make status

# Monitor while working
make monitor         # Keep running in terminal

# End of day
make stop
```

### Index Multiple Projects
```bash
# Project 1
cd ~/projects/project1
claude
# "Index this codebase"

# Project 2
cd ~/projects/project2
claude
# "Index this codebase"

# Check all indexes
make status-index
```

### Clean and Re-index
```bash
make clean-index     # Remove all indexes
cd /your/project
claude
# "Index this codebase"
```

## 🆘 Getting Help

```bash
make help            # Show all available commands
make doctor          # Run diagnostics
make info            # Show configuration
```

## 📊 Performance Tips

- **Indexing Speed**: 
  - Small repos (<500 files): 1-2 minutes
  - Medium repos (500-2000 files): 5-10 minutes
  - Large repos (2000+ files): 15-30 minutes

- **Resource Usage**:
  - Ollama: ~500MB-2GB RAM
  - Milvus: ~500MB-1GB RAM
  - Recommended: 8GB+ total RAM

- **Optimization**:
  - Reduce batch size if low on memory
  - Use `all-minilm` model for faster processing
  - Index during low-activity periods

## 🎯 Quick Reference

| Task | Command |
|------|---------|
| Start services | `make start` |
| Check status | `make status` |
| Monitor indexing | `make monitor` |
| Web dashboard | `make monitor-web` |
| See indexed repos | `make status-index` |
| Clear indexes | `make clean-index` |
| Fix issues | `make doctor` |
| Stop services | `make stop` |

---

Your local claude-context setup is ready! All processing happens on your machine with complete privacy.