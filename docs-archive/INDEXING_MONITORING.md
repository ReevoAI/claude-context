# Claude Context - Indexing Monitoring Guide

## 🎯 Quick Commands

### Check if Indexing is Active
```bash
make status-indexing
```
Shows:
- Ollama CPU activity (embedding generation)
- Active MCP processes
- Recently modified indexes

### Live Indexing Monitor
```bash
make monitor-indexing
# or
make watch-indexing
```
- Real-time progress display
- Updates every 2 seconds
- Shows files being processed
- CPU usage indicators
- Estimated progress bar

## 📊 Understanding Indexing Status

### Active Indexing Indicators

1. **Ollama Activity**
   - ✅ ACTIVE = CPU > 10% (generating embeddings)
   - ⚪ Idle = CPU < 10% (waiting)
   - ❌ Not running = Service stopped

2. **MCP Processes**
   - Shows count of `claude-context-mcp` processes
   - Active during indexing operations

3. **Recent Modifications**
   - Checks for merkle files modified in last 5 minutes
   - Fresh indexes indicate recent activity

## 🔍 Live Monitoring Dashboard

### Start the Monitor
```bash
make monitor-indexing
```

### What You'll See

```
╔══════════════════════════════════════════════════════╗
║       Claude Context - Indexing Monitor              ║
╚══════════════════════════════════════════════════════╝

📊 Indexing Status
═══════════════════════════════
⠸ INDEXING IN PROGRESS

📁 Repository: /Users/name/projects/my-repo
📄 Files indexed: 1250
   New files this session: +150

⚡ Activity Indicators
─────────────────────
Ollama Embeddings: ● Active (45.2% CPU)
Milvus Database:   ● Writing (12.1% CPU)
MCP Process:       ● Running

⏱️  Duration: 3m 45s

Progress: ████████████████████░░░░░░░░░░░░░░░░ 52% (estimated)
```

### Monitor Features

- **Real-time Updates**: Refreshes every 2 seconds
- **Progress Tracking**: Shows files processed
- **CPU Monitoring**: Tracks resource usage
- **Duration Timer**: How long indexing has been running
- **Connection Status**: Active connections to services
- **Progress Bar**: Estimated completion (based on activity)

## 📈 Monitoring Different Stages

### Stage 1: Starting
```
Ollama: ⚪ Idle
MCP: ✅ Running
Status: Preparing to index
```

### Stage 2: Scanning Files
```
Ollama: ⚪ Idle
MCP: ✅ Running
Status: Discovering files
```

### Stage 3: Generating Embeddings
```
Ollama: ✅ ACTIVE (High CPU)
MCP: ✅ Running
Status: Processing files
```

### Stage 4: Storing Vectors
```
Ollama: ⚪ Idle
Milvus: ✅ Writing
Status: Saving to database
```

### Stage 5: Complete
```
All services: ⚪ Idle
Recent modifications: Yes
Status: Indexing complete
```

## 🛠️ Advanced Monitoring

### Watch Specific Processes
```bash
# Watch Ollama CPU usage
watch -n 1 'ps aux | grep ollama | grep -v grep'

# Watch MCP processes
watch -n 1 'ps aux | grep claude-context-mcp'

# Watch merkle file changes
watch -n 1 'ls -la ~/.context/merkle/'
```

### Monitor File Changes
```bash
# Watch for new files being indexed
tail -f ~/.context/merkle/*.json 2>/dev/null | grep -E "path|hash"

# Count files in real-time
watch -n 1 'cat ~/.context/merkle/*.json | grep -c "\["'
```

### Resource Monitoring
```bash
# CPU usage by process
top -pid $(pgrep ollama)

# Docker stats for Milvus
docker stats --format "table {{.Container}}\t{{.CPUPerc}}\t{{.MemUsage}}"

# Network connections
lsof -i :11434  # Ollama
lsof -i :19530  # Milvus
```

## 📝 Indexing Performance

### Typical Speeds

| Repository Size | Files | Indexing Time | CPU Usage |
|----------------|-------|---------------|-----------|
| Small | <500 | 1-2 min | 20-40% |
| Medium | 500-2000 | 5-10 min | 40-60% |
| Large | 2000-5000 | 15-30 min | 60-80% |
| Very Large | 5000+ | 30-60 min | 70-90% |

### Factors Affecting Speed

1. **File Types**: Code files are faster than binary
2. **File Size**: Smaller files process quicker
3. **System Resources**: More CPU = faster embeddings
4. **Network**: Local is faster than remote
5. **Existing Index**: Updates are faster than fresh index

## 🚨 Troubleshooting

### Indexing Seems Stuck

Check with:
```bash
make status-indexing
make monitor-indexing
```

Possible causes:
- Large files taking time
- Ollama model loading
- Milvus write queue

### No Progress Shown

1. Check services are running:
```bash
make status
```

2. Check for errors:
```bash
make logs
```

3. Verify MCP connection:
```bash
make test-mcp
```

### High CPU Usage

Normal during indexing! But if concerned:
```bash
# Reduce batch size in ~/.context/.env
EMBEDDING_BATCH_SIZE=50  # Lower = less CPU

# Or pause/resume
# Ctrl+C in Claude Code (indexing pauses)
# Restart to resume
```

## 💡 Tips

### Best Practices

1. **Start monitoring before indexing**:
   ```bash
   make monitor-indexing
   # Then in Claude Code: "Index this codebase"
   ```

2. **Check status first**:
   ```bash
   make status-indexing
   # If already indexing, just monitor
   ```

3. **Watch multiple repos**:
   - Open multiple terminals
   - Run monitor in each
   - Track different projects

### Quick Status Check
```bash
# One-liner to check if indexing
make status-indexing | grep "✅"
```

### Background Monitoring
```bash
# Log to file
make monitor-indexing > indexing.log 2>&1 &

# Check log
tail -f indexing.log
```

## 🔄 Indexing Lifecycle

```mermaid
graph LR
    A[Start] --> B[Scan Files]
    B --> C[Generate Embeddings]
    C --> D[Store Vectors]
    D --> E[Update Merkle]
    E --> F[Complete]
```

Monitor shows different activity at each stage!

## 📊 Status Command Reference

| Command | Purpose | Update Rate |
|---------|---------|-------------|
| `make status-indexing` | Quick check | Once |
| `make monitor-indexing` | Live dashboard | Every 2s |
| `make status-full` | Complete status | Once |
| `make status-watch` | All status live | Every 5s |
| `make status-activity` | Resource usage | Once |

## 🎯 Common Scenarios

### "Is it indexing?"
```bash
make status-indexing
```

### "How much longer?"
```bash
make monitor-indexing
# Watch the progress bar and file count
```

### "Is it stuck?"
```bash
make status-activity
# Check CPU usage
```

### "What's being indexed?"
```bash
make monitor-indexing
# Shows repository path and files
```

### "How many files done?"
```bash
make status-index
# Shows file counts per repo
```

## Summary

Now you can monitor ongoing indexing with:
- **Quick check**: `make status-indexing`
- **Live monitor**: `make monitor-indexing`
- **Full details**: `make status-full`

The monitoring tools show:
- ✅ Active indexing status
- ✅ Files being processed
- ✅ CPU and resource usage
- ✅ Estimated progress
- ✅ Duration and speed