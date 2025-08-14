# Indexing Monitor Comparison

## Two Monitor Versions Available

### 1. Simple Monitor (Non-Flickering) ✨ Recommended
```bash
make monitor-indexing
```

**Pros:**
- ✅ No screen flickering
- ✅ Updates in place smoothly
- ✅ Easy to read
- ✅ Compact display
- ✅ Updates every second

**Display:**
```
═══════════════════════════════════════════════════
    Claude Context - Indexing Monitor (Simple)
═══════════════════════════════════════════════════

✓ Idle  [3:01:56 PM] Runtime: 2m 15s

Ollama: Active 45.2% | Milvus: Active 12.1% | MCP: 1 running
Repos: 3 indexed | Recent: 1
Latest: fe40780e(150), a1b2c3d4(230), x9y8z7w6(89)

⠸ Processing...
  → Generating embeddings
  → Writing to vector database
```

**Best for:**
- Continuous monitoring
- Keeping in background
- Quick status checks
- Terminal with limited space

### 2. Full Dashboard Monitor
```bash
make monitor-indexing-full
```

**Pros:**
- ✅ Detailed information
- ✅ Progress bar
- ✅ Connection monitoring
- ✅ More statistics
- ✅ Color-coded sections

**Cons:**
- ⚠️ May flicker on some terminals
- ⚠️ Takes more screen space

**Display:**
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

**Best for:**
- Detailed analysis
- First-time users
- Troubleshooting
- Full-screen terminal

## Quick Command Reference

| Command | Description | Flickering |
|---------|-------------|------------|
| `make monitor-indexing` | Simple, clean monitor | No ✅ |
| `make monitor-indexing-full` | Full dashboard | Maybe ⚠️ |
| `make watch-indexing` | Alias for simple monitor | No ✅ |
| `make status-indexing` | One-time check | N/A |

## Choosing Which Monitor

### Use Simple Monitor when:
- You want to keep it running in background
- Terminal space is limited
- You prefer clean, stable display
- Monitoring for extended periods

### Use Full Monitor when:
- You need detailed progress information
- Troubleshooting indexing issues
- Want to see all metrics at once
- Have a large terminal window

## Terminal Compatibility

### Simple Monitor works best with:
- ✅ All terminal emulators
- ✅ SSH sessions
- ✅ tmux/screen
- ✅ Small terminal windows
- ✅ VS Code integrated terminal

### Full Monitor works best with:
- ✅ iTerm2
- ✅ Terminal.app (macOS)
- ✅ Large terminal windows
- ⚠️ May flicker in: VS Code terminal, older terminals

## Tips for Best Experience

### Reduce Flickering (Full Monitor)
```bash
# Use a modern terminal emulator
# Increase terminal buffer size
# Run in full-screen mode
```

### Run in Background
```bash
# Simple monitor in background
make monitor-indexing &

# Check it later
fg  # Bring to foreground
```

### Split Screen Monitoring
```bash
# In tmux or screen
# Split window
# Run monitor in one pane
# Work in the other
```

## Customization

### Adjust Update Frequency

Edit `monitor-indexing-simple.js`:
```javascript
// Change from 1000ms to 2000ms for slower updates
setInterval(async () => {
    await this.display();
}, 2000);  // Update every 2 seconds
```

Edit `monitor-indexing.js`:
```javascript
// Change from 2000ms to 5000ms for less frequent updates
setInterval(async () => {
    await this.displayStatus();
}, 5000);  // Update every 5 seconds
```

## Summary

- **Default**: `make monitor-indexing` - Simple, non-flickering
- **Detailed**: `make monitor-indexing-full` - Full dashboard
- **Quick Check**: `make status-indexing` - One-time status

Choose based on your needs and terminal capabilities!