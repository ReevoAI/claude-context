# Claude Context - Web Monitoring Dashboard

## 🌐 Quick Start

### Launch the Web Monitor
```bash
make monitor-indexing-full
```

### Open in Browser
The monitor will automatically open your browser to:
```
http://localhost:3456
```

## 📊 Dashboard Features

### Real-Time Monitoring
- **Auto-refresh**: Updates every 2 seconds
- **No flickering**: Smooth, professional interface
- **Beautiful UI**: Modern, gradient design
- **Responsive**: Works on any screen size

### Status Overview
- **Main Status Banner**
  - 🟢 Green: Idle (no indexing)
  - 🟡 Orange: Indexing in progress
  - Animated spinner during active indexing

### Service Monitoring

#### Ollama Card
- CPU usage percentage
- Visual progress bar
- Active connections count
- Color-coded status:
  - 🟢 Green: Low usage (< 10%)
  - 🟡 Orange: Medium (10-50%)
  - 🔴 Red: High (> 50%)

#### Milvus Card
- CPU usage percentage
- Visual progress bar
- Database connections
- Real-time write activity

#### MCP Processes
- Active process count
- Status indicator
- Process coordination info

### Repository Tracking
- List of all indexed repositories
- For each repo shows:
  - Full path
  - Number of files
  - Index size
  - Hash identifier
  - Last modified time
- Recently indexed repos highlighted

### Activity Feed
- Real-time activity log
- Color-coded by type:
  - 🟢 Embedding generation
  - 🔵 Database writes
  - 🟡 MCP coordination
  - 🟣 Recent indexing

## 🎨 Dashboard Layout

```
┌──────────────────────────────────────────┐
│         Header with Title & Runtime       │
├──────────────────────────────────────────┤
│     Status Banner (Idle/Indexing)         │
├────────────┬────────────┬────────────────┤
│   Ollama   │   Milvus   │      MCP       │
│    Card    │    Card    │     Card       │
├────────────┴────────────┴────────────────┤
│        Indexed Repositories List          │
│                                           │
├──────────────────────────┬────────────────┤
│                          │   Activity     │
│     (continued)          │     Feed       │
│                          │                │
└──────────────────────────┴────────────────┘
```

## 🔧 API Endpoints

### Status Endpoint
```bash
curl http://localhost:3456/api/status
```

Returns JSON with:
```json
{
  "ollamaCpu": 45.2,
  "milvusCpu": 12.1,
  "mcpCount": 1,
  "isIndexing": true,
  "repositories": [...],
  "recentActivity": [...],
  "timestamp": "2024-01-15T10:30:00Z",
  "runtime": 125000,
  "connections": {
    "ollama": 2,
    "milvus": 1
  }
}
```

## 🚀 Usage Scenarios

### Monitor Active Indexing
1. Start the web monitor:
   ```bash
   make monitor-indexing-full
   ```
2. In Claude Code, start indexing:
   ```
   "Index this codebase"
   ```
3. Watch the dashboard update in real-time:
   - Status changes to "INDEXING IN PROGRESS"
   - CPU usage rises
   - Activity feed shows operations
   - Progress updates live

### Check Historical Indexes
1. Open the web monitor
2. Look at "Indexed Repositories" section
3. See all previously indexed repos
4. Check last modified times
5. View file counts and sizes

### Monitor System Resources
1. Keep dashboard open during work
2. Watch CPU usage patterns
3. Monitor connection counts
4. Track database activity

## 💡 Tips & Tricks

### Keep Monitor Running
```bash
# Run in background
make monitor-indexing-full &

# Access anytime at http://localhost:3456
```

### Multiple Monitors
```bash
# Terminal monitor (simple)
make monitor-indexing

# Web dashboard
make monitor-indexing-full

# Both can run simultaneously
```

### Custom Port
Edit `monitor-indexing-web.js`:
```javascript
const PORT = 3456;  // Change to desired port
```

### Mobile Access
If on same network:
```
http://[your-computer-ip]:3456
```

## 🎯 Comparison: Web vs Terminal

| Feature | Web Dashboard | Terminal Monitor |
|---------|--------------|------------------|
| Interface | Beautiful HTML | Text-based |
| Updates | Smooth, no flicker | May flicker |
| Information | Comprehensive | Essential |
| Resource Usage | Slightly higher | Minimal |
| Remote Access | Yes (network) | No |
| Mobile Friendly | Yes | No |
| Auto-open Browser | Yes | N/A |

## 🛠️ Customization

### Change Refresh Rate
In `monitor-indexing-web.js`:
```javascript
// Change from 2 seconds to 5 seconds
setInterval(updateCountdown, 5000);
```

### Modify Colors
Edit the CSS in the HTML template:
```css
/* Change gradient colors */
background: linear-gradient(135deg, #your-color1 0%, #your-color2 100%);
```

### Add More Metrics
Extend the `updateData()` method to collect additional metrics.

## 🚨 Troubleshooting

### Port Already in Use
```bash
# Check what's using port 3456
lsof -i :3456

# Kill the process or use different port
```

### Can't Access Dashboard
1. Check monitor is running:
   ```bash
   ps aux | grep monitor-indexing-web
   ```
2. Try manual browser open:
   ```bash
   open http://localhost:3456
   ```
3. Check firewall settings

### Data Not Updating
1. Check browser console for errors
2. Verify API endpoint:
   ```bash
   curl http://localhost:3456/api/status
   ```
3. Restart the monitor

## 📱 Browser Compatibility

Works best with:
- ✅ Chrome/Edge (Recommended)
- ✅ Firefox
- ✅ Safari
- ✅ Mobile browsers
- ⚠️ IE11 (limited support)

## 🔒 Security Note

The web monitor runs locally on your machine:
- Only accessible from localhost by default
- No external connections
- No data sent outside your network
- Safe to leave running

## 🎉 Features Summary

The web dashboard provides:
- **Real-time monitoring** without flickering
- **Beautiful interface** that's easy to read
- **Comprehensive metrics** at a glance
- **Activity tracking** with history
- **Auto-refresh** every 2 seconds
- **Browser-based** - works anywhere
- **Mobile-friendly** responsive design

Perfect for monitoring indexing operations in a user-friendly way!