#!/usr/bin/env node

// Web-based indexing monitor for claude-context
// Provides a real-time dashboard accessible via browser

const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const PORT = 3456;

class WebIndexingMonitor {
    constructor() {
        this.merkleDir = path.join(process.env.HOME, '.context', 'merkle');
        this.startTime = Date.now();
        this.data = {
            ollamaCpu: 0,
            milvusCpu: 0,
            mcpCount: 0,
            isIndexing: false,
            repositories: [],
            recentActivity: [],
            timestamp: new Date().toISOString(),
            runtime: 0
        };
    }

    async updateData() {
        // Update Ollama CPU
        const ollamaCpu = await new Promise((resolve) => {
            exec("ps aux | grep 'ollama' | grep -v grep | awk '{sum+=$3} END {print sum}'", 
                (error, stdout) => {
                    resolve(parseFloat(stdout.trim()) || 0);
            });
        });

        // Update Milvus CPU
        const milvusCpu = await new Promise((resolve) => {
            exec('docker stats --no-stream --format "{{.CPUPerc}}" milvus-standalone 2>/dev/null', 
                (error, stdout) => {
                    const cpu = parseFloat(stdout.replace('%', '').trim()) || 0;
                    resolve(cpu);
            });
        });

        // Check MCP processes
        const mcpCount = await new Promise((resolve) => {
            exec('pgrep -f "claude-context-mcp" | wc -l', (error, stdout) => {
                resolve(parseInt(stdout.trim()) || 0);
            });
        });

        // Get repository information
        const repositories = await this.getRepositories();

        // Update data object
        this.data = {
            ollamaCpu,
            milvusCpu,
            mcpCount,
            isIndexing: ollamaCpu > 10 || milvusCpu > 5 || mcpCount > 0,
            repositories,
            recentActivity: this.getRecentActivity(repositories),
            timestamp: new Date().toISOString(),
            runtime: Date.now() - this.startTime,
            connections: await this.getConnections()
        };
    }

    async getRepositories() {
        if (!fs.existsSync(this.merkleDir)) {
            return [];
        }

        const crypto = require('crypto');
        
        // Helper to find repository path from hash
        const findRepoPath = (hash) => {
            // First, check if there's a reverse mapping file
            const mappingFile = path.join(this.merkleDir, '.path_mapping.json');
            if (fs.existsSync(mappingFile)) {
                try {
                    const mapping = JSON.parse(fs.readFileSync(mappingFile, 'utf8'));
                    if (mapping[hash]) {
                        return mapping[hash];
                    }
                } catch (e) {}
            }
            
            // Try common project locations
            const homeDir = process.env.HOME;
            const possiblePaths = [
                // Current known repository
                '/Users/xinzhuventures.com/projects/adhoc/claude-context',
                // Common project directories
                path.join(homeDir, 'projects'),
                path.join(homeDir, 'Documents'),
                path.join(homeDir, 'Desktop'),
                path.join(homeDir, 'repos'),
                path.join(homeDir, 'workspace'),
                path.join(homeDir, 'dev'),
                path.join(homeDir, 'code'),
                path.join(homeDir, 'src'),
                // Current working directory
                process.cwd()
            ];
            
            // Check each possible base path
            for (const basePath of possiblePaths) {
                if (fs.existsSync(basePath)) {
                    // Check if this exact path matches
                    const testHash = crypto.createHash('md5').update(basePath).digest('hex');
                    if (testHash === hash) {
                        return basePath;
                    }
                    
                    // If it's a directory, check subdirectories
                    if (fs.statSync(basePath).isDirectory()) {
                        try {
                            const subdirs = fs.readdirSync(basePath, { withFileTypes: true })
                                .filter(dirent => dirent.isDirectory())
                                .map(dirent => path.join(basePath, dirent.name));
                            
                            for (const subdir of subdirs) {
                                const subHash = crypto.createHash('md5').update(subdir).digest('hex');
                                if (subHash === hash) {
                                    // Save this mapping for future use
                                    this.savePathMapping(hash, subdir);
                                    return subdir;
                                }
                            }
                        } catch (e) {
                            // Permission denied or other errors - skip
                        }
                    }
                }
            }
            
            return null;
        };

        const files = fs.readdirSync(this.merkleDir)
            .filter(f => f.endsWith('.json') && !f.startsWith('.'))  // Exclude hidden files like .path_mapping.json
            .map(f => {
                const fullPath = path.join(this.merkleDir, f);
                const stats = fs.statSync(fullPath);
                const hash = f.replace('.json', '');
                
                let fileCount = 0;
                let repoPath = findRepoPath(hash);
                
                try {
                    const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
                    fileCount = data.fileHashes ? data.fileHashes.length : 0;
                    
                    // If we still don't have a path, try to infer from file paths
                    if (!repoPath && data.fileHashes && data.fileHashes.length > 0) {
                        // Get common prefix from file paths
                        const filePaths = data.fileHashes
                            .slice(0, 10)
                            .map(f => Array.isArray(f) ? f[0] : (f.path || ''))
                            .filter(p => p);
                        
                        if (filePaths.length > 0) {
                            // These are relative paths, so we need to guess the base
                            repoPath = `Repository with ${fileCount} files (hash: ${hash.substring(0, 8)}...)`;
                        }
                    }
                } catch (e) {}
                
                // Final fallback
                if (!repoPath) {
                    repoPath = `Unknown repository (${hash.substring(0, 8)}...)`;
                }

                return {
                    hash: hash.substring(0, 12),
                    path: repoPath,
                    fileCount,
                    lastModified: stats.mtime.toISOString(),
                    isRecent: (Date.now() - stats.mtime.getTime()) < 300000,
                    size: (stats.size / 1024).toFixed(2) + ' KB'
                };
            });

        return files.sort((a, b) => 
            new Date(b.lastModified) - new Date(a.lastModified)
        );
    }

    getRecentActivity(repositories) {
        const activities = [];
        
        if (this.data.ollamaCpu > 10) {
            activities.push({
                type: 'embedding',
                message: 'Generating embeddings',
                cpu: this.data.ollamaCpu.toFixed(1) + '%'
            });
        }
        
        if (this.data.milvusCpu > 5) {
            activities.push({
                type: 'database',
                message: 'Writing to vector database',
                cpu: this.data.milvusCpu.toFixed(1) + '%'
            });
        }
        
        if (this.data.mcpCount > 0) {
            activities.push({
                type: 'mcp',
                message: `${this.data.mcpCount} MCP process(es) active`,
                cpu: 'N/A'
            });
        }

        repositories.forEach(repo => {
            if (repo.isRecent) {
                activities.push({
                    type: 'index',
                    message: `Recently indexed: ${repo.path}`,
                    cpu: 'N/A'
                });
            }
        });

        return activities;
    }

    savePathMapping(hash, repoPath) {
        try {
            const mappingFile = path.join(this.merkleDir, '.path_mapping.json');
            let mapping = {};
            
            if (fs.existsSync(mappingFile)) {
                mapping = JSON.parse(fs.readFileSync(mappingFile, 'utf8'));
            }
            
            mapping[hash] = repoPath;
            fs.writeFileSync(mappingFile, JSON.stringify(mapping, null, 2));
        } catch (e) {
            // Silently fail if can't save mapping
        }
    }

    async getConnections() {
        const connections = {};
        
        // Check Ollama connections
        await new Promise((resolve) => {
            exec('lsof -i :11434 2>/dev/null | grep ESTABLISHED | wc -l', (err, stdout) => {
                connections.ollama = parseInt(stdout.trim()) || 0;
                resolve();
            });
        });

        // Check Milvus connections
        await new Promise((resolve) => {
            exec('lsof -i :19530 2>/dev/null | grep ESTABLISHED | wc -l', (err, stdout) => {
                connections.milvus = parseInt(stdout.trim()) || 0;
                resolve();
            });
        });

        return connections;
    }

    getHTML() {
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Claude Context - Indexing Monitor</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            padding: 20px;
        }
        
        .container {
            max-width: 1400px;
            margin: 0 auto;
        }
        
        .header {
            background: white;
            border-radius: 16px;
            padding: 30px;
            margin-bottom: 30px;
            box-shadow: 0 10px 40px rgba(0,0,0,0.1);
        }
        
        .header h1 {
            color: #2d3748;
            font-size: 32px;
            margin-bottom: 10px;
        }
        
        .header .subtitle {
            color: #718096;
            font-size: 14px;
        }
        
        .status-banner {
            background: white;
            border-radius: 12px;
            padding: 20px;
            margin-bottom: 30px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.1);
            display: flex;
            align-items: center;
            justify-content: space-between;
        }
        
        .status-indicator {
            display: flex;
            align-items: center;
            gap: 15px;
        }
        
        .status-dot {
            width: 20px;
            height: 20px;
            border-radius: 50%;
            animation: pulse 2s infinite;
        }
        
        .status-dot.active {
            background: #48bb78;
        }
        
        .status-dot.idle {
            background: #cbd5e0;
        }
        
        .status-dot.indexing {
            background: #f6ad55;
        }
        
        @keyframes pulse {
            0% { opacity: 1; }
            50% { opacity: 0.5; }
            100% { opacity: 1; }
        }
        
        .grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 20px;
            margin-bottom: 30px;
        }
        
        .card {
            background: white;
            border-radius: 12px;
            padding: 25px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.1);
        }
        
        .card h2 {
            color: #2d3748;
            font-size: 18px;
            margin-bottom: 20px;
            padding-bottom: 10px;
            border-bottom: 2px solid #e2e8f0;
        }
        
        .metric {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 15px;
        }
        
        .metric-label {
            color: #718096;
            font-size: 14px;
        }
        
        .metric-value {
            font-size: 24px;
            font-weight: bold;
            color: #2d3748;
        }
        
        .metric-value.high {
            color: #f56565;
        }
        
        .metric-value.medium {
            color: #f6ad55;
        }
        
        .metric-value.low {
            color: #48bb78;
        }
        
        .progress-bar {
            width: 100%;
            height: 30px;
            background: #e2e8f0;
            border-radius: 15px;
            overflow: hidden;
            margin-top: 10px;
        }
        
        .progress-fill {
            height: 100%;
            background: linear-gradient(90deg, #667eea, #764ba2);
            transition: width 0.3s ease;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-size: 12px;
            font-weight: bold;
        }
        
        .repository-list {
            max-height: 400px;
            overflow-y: auto;
        }
        
        .repository-item {
            background: #f7fafc;
            border-radius: 8px;
            padding: 15px;
            margin-bottom: 10px;
            border-left: 4px solid #667eea;
        }
        
        .repository-path {
            font-size: 14px;
            color: #2d3748;
            font-weight: 600;
            margin-bottom: 5px;
            word-break: break-all;
        }
        
        .repository-meta {
            font-size: 12px;
            color: #718096;
            display: flex;
            gap: 15px;
        }
        
        .activity-feed {
            max-height: 300px;
            overflow-y: auto;
        }
        
        .activity-item {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 10px;
            margin-bottom: 5px;
            background: #f7fafc;
            border-radius: 6px;
            font-size: 14px;
        }
        
        .activity-icon {
            width: 8px;
            height: 8px;
            border-radius: 50%;
        }
        
        .activity-icon.embedding {
            background: #48bb78;
        }
        
        .activity-icon.database {
            background: #4299e1;
        }
        
        .activity-icon.mcp {
            background: #f6ad55;
        }
        
        .activity-icon.index {
            background: #9f7aea;
        }
        
        .refresh-notice {
            text-align: center;
            padding: 10px;
            color: #718096;
            font-size: 12px;
        }
        
        .chart-container {
            height: 200px;
            position: relative;
            margin-top: 20px;
        }
        
        .connections {
            display: flex;
            justify-content: space-around;
            margin-top: 20px;
        }
        
        .connection-status {
            text-align: center;
        }
        
        .connection-count {
            font-size: 28px;
            font-weight: bold;
            color: #2d3748;
        }
        
        .connection-label {
            font-size: 12px;
            color: #718096;
            margin-top: 5px;
        }

        .spinner {
            display: inline-block;
            width: 20px;
            height: 20px;
            border: 3px solid rgba(0,0,0,.1);
            border-radius: 50%;
            border-top-color: #667eea;
            animation: spin 1s ease-in-out infinite;
        }

        @keyframes spin {
            to { transform: rotate(360deg); }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>🔍 Claude Context - Indexing Monitor</h1>
            <div class="subtitle">
                <span id="timestamp"></span> | 
                Runtime: <span id="runtime"></span> | 
                <span id="refresh-countdown"></span>
            </div>
        </div>
        
        <div class="status-banner">
            <div class="status-indicator">
                <div class="status-dot" id="status-dot"></div>
                <div>
                    <div style="font-size: 20px; font-weight: bold; color: #2d3748;" id="status-text">Checking...</div>
                    <div style="font-size: 12px; color: #718096;" id="status-detail"></div>
                </div>
            </div>
            <div id="indexing-spinner" style="display: none;">
                <div class="spinner"></div>
            </div>
        </div>
        
        <div class="grid">
            <div class="card">
                <h2>🦙 Ollama Status</h2>
                <div class="metric">
                    <span class="metric-label">CPU Usage</span>
                    <span class="metric-value" id="ollama-cpu">0%</span>
                </div>
                <div class="progress-bar">
                    <div class="progress-fill" id="ollama-progress" style="width: 0%"></div>
                </div>
                <div class="connections" style="margin-top: 15px;">
                    <div class="connection-status">
                        <div class="connection-count" id="ollama-connections">0</div>
                        <div class="connection-label">Connections</div>
                    </div>
                </div>
            </div>
            
            <div class="card">
                <h2>🗄️ Milvus Status</h2>
                <div class="metric">
                    <span class="metric-label">CPU Usage</span>
                    <span class="metric-value" id="milvus-cpu">0%</span>
                </div>
                <div class="progress-bar">
                    <div class="progress-fill" id="milvus-progress" style="width: 0%"></div>
                </div>
                <div class="connections" style="margin-top: 15px;">
                    <div class="connection-status">
                        <div class="connection-count" id="milvus-connections">0</div>
                        <div class="connection-label">Connections</div>
                    </div>
                </div>
            </div>
            
            <div class="card">
                <h2>⚡ MCP Processes</h2>
                <div class="metric">
                    <span class="metric-label">Active Processes</span>
                    <span class="metric-value" id="mcp-count">0</span>
                </div>
                <div id="mcp-status" style="margin-top: 20px; padding: 10px; background: #f7fafc; border-radius: 6px; text-align: center; color: #718096; font-size: 14px;">
                    No MCP processes running
                </div>
            </div>
        </div>
        
        <div class="grid">
            <div class="card" style="grid-column: span 2;">
                <h2>📚 Indexed Repositories</h2>
                <div class="repository-list" id="repository-list">
                    <div style="text-align: center; color: #718096; padding: 20px;">
                        No repositories indexed yet
                    </div>
                </div>
            </div>
            
            <div class="card">
                <h2>📊 Recent Activity</h2>
                <div class="activity-feed" id="activity-feed">
                    <div style="text-align: center; color: #718096; padding: 20px;">
                        No recent activity
                    </div>
                </div>
            </div>
        </div>
        
        <div class="refresh-notice">
            Auto-refreshing every 2 seconds | Port ${PORT} | 
            <a href="#" onclick="location.reload(); return false;">Manual Refresh</a> | 
            <a href="#" onclick="clearData(); return false;">Clear Display</a>
        </div>
    </div>
    
    <script>
        let countDown = 2;
        
        function formatDuration(ms) {
            const seconds = Math.floor(ms / 1000) % 60;
            const minutes = Math.floor(ms / 60000) % 60;
            const hours = Math.floor(ms / 3600000);
            
            if (hours > 0) {
                return hours + 'h ' + minutes + 'm ' + seconds + 's';
            } else if (minutes > 0) {
                return minutes + 'm ' + seconds + 's';
            } else {
                return seconds + 's';
            }
        }
        
        function updateDisplay(data) {
            // Update timestamp and runtime
            document.getElementById('timestamp').textContent = new Date(data.timestamp).toLocaleTimeString();
            document.getElementById('runtime').textContent = formatDuration(data.runtime);
            
            // Update status
            const statusDot = document.getElementById('status-dot');
            const statusText = document.getElementById('status-text');
            const statusDetail = document.getElementById('status-detail');
            const spinner = document.getElementById('indexing-spinner');
            
            if (data.isIndexing) {
                statusDot.className = 'status-dot indexing';
                statusText.textContent = 'INDEXING IN PROGRESS';
                statusDetail.textContent = 'Processing files and generating embeddings';
                spinner.style.display = 'block';
            } else {
                statusDot.className = 'status-dot idle';
                statusText.textContent = 'IDLE';
                statusDetail.textContent = 'No active indexing operations';
                spinner.style.display = 'none';
            }
            
            // Update Ollama
            const ollamaCpu = data.ollamaCpu.toFixed(1);
            const ollamaCpuEl = document.getElementById('ollama-cpu');
            ollamaCpuEl.textContent = ollamaCpu + '%';
            ollamaCpuEl.className = 'metric-value ' + 
                (data.ollamaCpu > 50 ? 'high' : data.ollamaCpu > 10 ? 'medium' : 'low');
            document.getElementById('ollama-progress').style.width = Math.min(100, data.ollamaCpu) + '%';
            document.getElementById('ollama-progress').textContent = ollamaCpu + '%';
            document.getElementById('ollama-connections').textContent = data.connections?.ollama || 0;
            
            // Update Milvus
            const milvusCpu = data.milvusCpu.toFixed(1);
            const milvusCpuEl = document.getElementById('milvus-cpu');
            milvusCpuEl.textContent = milvusCpu + '%';
            milvusCpuEl.className = 'metric-value ' + 
                (data.milvusCpu > 50 ? 'high' : data.milvusCpu > 10 ? 'medium' : 'low');
            document.getElementById('milvus-progress').style.width = Math.min(100, data.milvusCpu) + '%';
            document.getElementById('milvus-progress').textContent = milvusCpu + '%';
            document.getElementById('milvus-connections').textContent = data.connections?.milvus || 0;
            
            // Update MCP
            document.getElementById('mcp-count').textContent = data.mcpCount;
            document.getElementById('mcp-count').className = 'metric-value ' + 
                (data.mcpCount > 0 ? 'medium' : 'low');
            document.getElementById('mcp-status').innerHTML = 
                data.mcpCount > 0 ? 
                '<span style="color: #48bb78;">✓</span> ' + data.mcpCount + ' process(es) coordinating indexing' :
                'No MCP processes running';
            
            // Update repositories
            const repoList = document.getElementById('repository-list');
            if (data.repositories && data.repositories.length > 0) {
                repoList.innerHTML = data.repositories.map(repo => \`
                    <div class="repository-item">
                        <div class="repository-path">\${repo.path}</div>
                        <div class="repository-meta">
                            <span>📄 \${repo.fileCount} files</span>
                            <span>📦 \${repo.size}</span>
                            <span>🔖 \${repo.hash}</span>
                            <span>🕐 \${new Date(repo.lastModified).toLocaleString()}</span>
                        </div>
                    </div>
                \`).join('');
            } else {
                repoList.innerHTML = '<div style="text-align: center; color: #718096; padding: 20px;">No repositories indexed yet</div>';
            }
            
            // Update activity feed
            const activityFeed = document.getElementById('activity-feed');
            if (data.recentActivity && data.recentActivity.length > 0) {
                activityFeed.innerHTML = data.recentActivity.map(activity => \`
                    <div class="activity-item">
                        <div class="activity-icon \${activity.type}"></div>
                        <div style="flex: 1;">\${activity.message}</div>
                        <div style="color: #718096; font-size: 12px;">\${activity.cpu}</div>
                    </div>
                \`).join('');
            } else {
                activityFeed.innerHTML = '<div style="text-align: center; color: #718096; padding: 20px;">No recent activity</div>';
            }
        }
        
        function fetchData() {
            fetch('/api/status')
                .then(response => response.json())
                .then(data => {
                    updateDisplay(data);
                    countDown = 2;
                })
                .catch(error => {
                    console.error('Error fetching data:', error);
                });
        }
        
        function updateCountdown() {
            countDown--;
            if (countDown <= 0) {
                countDown = 2;
                fetchData();
            }
            document.getElementById('refresh-countdown').textContent = 'Next refresh in ' + countDown + 's';
        }
        
        function clearData() {
            if (confirm('Clear the display? (This won\\'t affect actual indexing)')) {
                document.getElementById('repository-list').innerHTML = '<div style="text-align: center; color: #718096; padding: 20px;">Cleared</div>';
                document.getElementById('activity-feed').innerHTML = '<div style="text-align: center; color: #718096; padding: 20px;">Cleared</div>';
            }
        }
        
        // Initial fetch
        fetchData();
        
        // Set up auto-refresh
        setInterval(updateCountdown, 1000);
    </script>
</body>
</html>`;
    }

    startServer() {
        const server = http.createServer(async (req, res) => {
            if (req.url === '/') {
                res.writeHead(200, { 'Content-Type': 'text/html' });
                res.end(this.getHTML());
            } else if (req.url === '/api/status') {
                await this.updateData();
                res.writeHead(200, { 
                    'Content-Type': 'application/json',
                    'Access-Control-Allow-Origin': '*'
                });
                res.end(JSON.stringify(this.data, null, 2));
            } else {
                res.writeHead(404);
                res.end('Not Found');
            }
        });

        server.listen(PORT, () => {
            console.log(`\n🌐 Web Monitor Started!`);
            console.log(`\n📊 Open in your browser:`);
            console.log(`   http://localhost:${PORT}`);
            console.log(`\n✨ Features:`);
            console.log(`   • Real-time updates every 2 seconds`);
            console.log(`   • Beautiful dashboard interface`);
            console.log(`   • CPU usage graphs`);
            console.log(`   • Repository tracking`);
            console.log(`   • Activity feed`);
            console.log(`\n Press Ctrl+C to stop the server\n`);
            
            // Try to open browser automatically
            const platform = process.platform;
            const openCommand = platform === 'darwin' ? 'open' : 
                               platform === 'win32' ? 'start' : 'xdg-open';
            
            exec(`${openCommand} http://localhost:${PORT}`, (error) => {
                if (!error) {
                    console.log(`🚀 Browser opened automatically!`);
                }
            });
        });
    }
}

// Main execution
const monitor = new WebIndexingMonitor();

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('\n\n✅ Web monitor stopped');
    process.exit(0);
});

// Start the server
monitor.startServer();