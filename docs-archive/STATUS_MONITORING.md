# Claude Context - Status Monitoring Guide

## 🎯 Quick Status Commands

### Check Everything at Once
```bash
make status-full
```
Shows:
- ✅ Ollama status & installed models
- ✅ Milvus health & containers
- ✅ Indexed repositories with details
- ✅ System activity (CPU, memory, disk)
- ✅ Environment configuration

### Quick Service Check
```bash
make status
```
Shows basic running/not running status for Ollama and Milvus.

### Live Dashboard (Real-time)
```bash
make status-watch
```
- Updates every 5 seconds
- Shows live CPU/memory usage
- Press Ctrl+C to stop

## 📊 Specific Status Checks

### Check Indexed Repositories
```bash
make status-index
```
Shows:
- Which repositories are indexed
- Number of files in each index
- When they were last indexed
- Index hash identifiers

### Check System Activity
```bash
make status-activity
```
Shows:
- Ollama CPU and memory usage
- Milvus container statistics
- Disk space used by indexes

### Check Logs
```bash
make logs           # Last 20 lines from all services
make logs-follow    # Stream live logs (Ctrl+C to stop)
```

## 🔍 Understanding the Status Output

### Ollama Status Indicators
- **✅ Running**: Service is active and responding
- **❌ Not running**: Service needs to be started
- **● Idle**: Running but not processing (CPU < 5%)
- **● Active**: Currently processing embeddings (CPU > 5%)

### Milvus Status Indicators
- **✅ Healthy**: All containers running properly
- **❌ Not Healthy**: One or more containers have issues
- Container states: `running`, `starting`, `unhealthy`, `stopped`

### Indexed Repository Information
```
Repository: /path/to/project
  Files: 1234           # Number of indexed files
  Hash: abc123...       # Unique identifier
  Last indexed: [date]  # When it was indexed
```

## 📝 Common Status Scenarios

### Everything Working
```
✅ Ollama: Running
✅ Milvus: Healthy
✅ Indexed repos: 3
```
Action: Ready to use!

### Ollama Not Running
```
❌ Ollama: Not running
✅ Milvus: Healthy
```
Fix: `make start-ollama`

### Milvus Not Running
```
✅ Ollama: Running
❌ Milvus: Not running
```
Fix: `make start-milvus`

### No Repositories Indexed
```
✅ Services running
📚 No repositories indexed yet
```
Action: Index a repo in Claude Code

### High CPU Usage
```
Ollama CPU: 45.2%
```
This is normal during indexing. Wait for completion.

## 🛠️ Advanced Monitoring

### Direct Status Scripts
```bash
# Comprehensive status with colors
node check-status.js

# Live monitoring mode
node check-status.js --watch

# Test MCP connection
node test-mcp-local.js
```

### Manual Checks
```bash
# Ollama API
curl http://127.0.0.1:11434/api/tags

# Milvus health
curl http://localhost:9091/healthz

# List Ollama models
ollama list

# Docker containers
docker ps | grep milvus
```

### Check Specific Ports
```bash
# Check if ports are in use
lsof -i :11434  # Ollama
lsof -i :19530  # Milvus
lsof -i :9091   # Milvus health
```

## 📊 Performance Monitoring

### Memory Usage
```bash
# Check overall memory
make status-activity

# Detailed Docker stats
docker stats
```

### Disk Usage
```bash
# Check index storage
du -sh ~/.context

# Check Docker volumes
docker system df
```

### Process Monitoring
```bash
# Watch Ollama process
ps aux | grep ollama

# Watch Docker processes
docker compose -f milvus-local/docker-compose.yml ps
```

## 🚨 Troubleshooting Status Issues

### Status Command Not Working
```bash
# Install dependencies
npm install

# Check Node.js
node --version
```

### Incorrect Status Displayed
```bash
# Clear and refresh
make clean-index
make restart
make status-full
```

### Services Show Running but Not Responding
```bash
# Full restart
make stop
make clean
make start
make doctor
```

## 📈 Status Dashboard Features

The `make status-watch` dashboard shows:
- **Real-time updates** every 5 seconds
- **Color-coded status** (green=good, yellow=warning, red=error)
- **Active monitoring** of CPU and memory
- **Auto-refresh** until you stop it
- **Clean display** that clears between updates

## 💡 Tips

1. **Regular Monitoring**: Run `make status` before starting work
2. **After Indexing**: Check `make status-index` to confirm
3. **Performance Issues**: Use `make status-watch` to monitor
4. **Daily Cleanup**: Check disk usage with `make status-activity`
5. **Debugging**: Use `make status-full` for complete information

## 🔧 Customization

Edit `check-status.js` to:
- Change refresh interval (default: 5 seconds)
- Add more metrics
- Customize output format
- Add alerts for thresholds

Edit Makefile to:
- Add custom status targets
- Change output formatting
- Add integration with other tools