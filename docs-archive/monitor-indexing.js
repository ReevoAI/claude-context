#!/usr/bin/env node

// Real-time indexing monitor for claude-context
// Shows live progress of ongoing indexing operations

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

// Colors for terminal output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    red: '\x1b[31m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m',
    gray: '\x1b[90m',
    magenta: '\x1b[35m'
};

// Animation frames for spinner
const spinner = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
let spinnerIndex = 0;

class IndexingMonitor {
    constructor() {
        this.merkleDir = path.join(process.env.HOME, '.context', 'merkle');
        this.cacheDir = path.join(process.env.HOME, '.context', 'cache');
        this.lastStats = {};
        this.startTime = Date.now();
        this.isIndexing = false;
        this.currentRepo = null;
        this.filesProcessed = 0;
        this.lastFileCount = 0;
        this.lastModified = {};
    }

    async checkOllamaActivity() {
        return new Promise((resolve) => {
            exec("ps aux | grep 'ollama' | grep -v grep", (error, stdout) => {
                if (!error && stdout) {
                    // Parse CPU usage
                    const lines = stdout.trim().split('\n');
                    let totalCpu = 0;
                    lines.forEach(line => {
                        const parts = line.split(/\s+/);
                        if (parts[2]) {
                            totalCpu += parseFloat(parts[2]);
                        }
                    });
                    resolve(totalCpu);
                } else {
                    resolve(0);
                }
            });
        });
    }

    async checkMilvusActivity() {
        return new Promise((resolve) => {
            exec('docker stats --no-stream --format "{{.Container}}\t{{.CPUPerc}}" 2>/dev/null | grep milvus', 
                (error, stdout) => {
                if (!error && stdout) {
                    const lines = stdout.trim().split('\n');
                    let maxCpu = 0;
                    lines.forEach(line => {
                        const parts = line.split('\t');
                        if (parts[1]) {
                            const cpu = parseFloat(parts[1].replace('%', ''));
                            maxCpu = Math.max(maxCpu, cpu);
                        }
                    });
                    resolve(maxCpu);
                } else {
                    resolve(0);
                }
            });
        });
    }

    async checkActiveIndexing() {
        // Check for active MCP processes
        return new Promise((resolve) => {
            exec('ps aux | grep -E "claude-context-mcp|npx.*claude-context" | grep -v grep', (error, stdout) => {
                if (!error && stdout) {
                    const lines = stdout.trim().split('\n').filter(l => l.length > 0);
                    resolve(lines.length > 0);
                } else {
                    resolve(false);
                }
            });
        });
    }

    async getMerkleFiles() {
        if (!fs.existsSync(this.merkleDir)) {
            return [];
        }
        
        const files = fs.readdirSync(this.merkleDir)
            .filter(f => f.endsWith('.json'))
            .map(f => {
                const fullPath = path.join(this.merkleDir, f);
                const stats = fs.statSync(fullPath);
                return {
                    name: f,
                    path: fullPath,
                    size: stats.size,
                    modified: stats.mtime
                };
            });
        
        return files;
    }

    detectNewIndexing(files) {
        // Check for new or growing merkle files
        for (const file of files) {
            const lastMod = this.lastModified[file.name];
            const lastSize = this.lastStats[file.name];
            
            if (!lastMod || file.modified > lastMod) {
                // File is new or recently modified
                this.isIndexing = true;
                this.currentRepo = file.name.replace('.json', '');
                
                // Try to determine the repository path
                const crypto = require('crypto');
                const testPath = '/Users/xinzhuventures.com/projects/adhoc/claude-context';
                const testHash = crypto.createHash('md5').update(testPath).digest('hex');
                if (testHash === this.currentRepo) {
                    this.currentRepo = testPath;
                }
                
                // Count files in the merkle file
                try {
                    const data = JSON.parse(fs.readFileSync(file.path, 'utf8'));
                    const currentCount = data.fileHashes ? data.fileHashes.length : 0;
                    
                    if (lastSize && currentCount > this.lastFileCount) {
                        this.filesProcessed = currentCount - this.lastFileCount;
                    }
                    this.lastFileCount = currentCount;
                } catch (e) {
                    // File might be in the process of being written
                }
            }
            
            this.lastModified[file.name] = file.modified;
            this.lastStats[file.name] = file.size;
        }
    }

    async checkTempFiles() {
        // Check for temporary indexing files
        const tempPatterns = [
            path.join(process.env.HOME, '.context', '*.tmp'),
            path.join(process.env.HOME, '.context', 'indexing-*'),
            '/tmp/claude-context-*'
        ];
        
        for (const pattern of tempPatterns) {
            const dir = path.dirname(pattern);
            if (fs.existsSync(dir)) {
                const files = fs.readdirSync(dir).filter(f => 
                    f.includes('tmp') || f.includes('indexing') || f.includes('claude-context')
                );
                if (files.length > 0) {
                    return true;
                }
            }
        }
        return false;
    }

    formatDuration(ms) {
        const seconds = Math.floor(ms / 1000);
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        
        if (hours > 0) {
            return `${hours}h ${minutes % 60}m`;
        } else if (minutes > 0) {
            return `${minutes}m ${seconds % 60}s`;
        } else {
            return `${seconds}s`;
        }
    }

    moveCursor(line) {
        // Move cursor to specific line
        process.stdout.write(`\x1b[${line};0H`);
    }

    clearLine() {
        // Clear current line
        process.stdout.write('\x1b[2K');
    }

    clearFromCursor() {
        // Clear from cursor to end of screen
        process.stdout.write('\x1b[0J');
    }

    async displayStatus() {
        // Only clear screen on first run
        if (!this.initialized) {
            console.clear();
            this.initialized = true;
            
            // Draw static header once
            console.log(`${colors.bright}${colors.blue}╔══════════════════════════════════════════════════════╗${colors.reset}`);
            console.log(`${colors.bright}${colors.blue}║       Claude Context - Indexing Monitor              ║${colors.reset}`);
            console.log(`${colors.bright}${colors.blue}╚══════════════════════════════════════════════════════╝${colors.reset}`);
            console.log('');
        }
        
        // Move cursor to line 5 for dynamic content
        this.moveCursor(5);
        this.clearFromCursor();
        
        // Get current status
        const ollamaCpu = await this.checkOllamaActivity();
        const milvusCpu = await this.checkMilvusActivity();
        const mcpActive = await this.checkActiveIndexing();
        const merkleFiles = await this.getMerkleFiles();
        const hasTempFiles = await this.checkTempFiles();
        
        this.detectNewIndexing(merkleFiles);
        
        // Determine if indexing is happening
        const isActivelyIndexing = (ollamaCpu > 10) || (milvusCpu > 10) || mcpActive || hasTempFiles;
        
        // Status indicator
        console.log(`\n${colors.bright}📊 Indexing Status${colors.reset}`);
        console.log('═══════════════════════════════');
        
        if (isActivelyIndexing) {
            const frame = spinner[spinnerIndex++ % spinner.length];
            console.log(`${colors.yellow}${frame} INDEXING IN PROGRESS${colors.reset}`);
            
            if (this.currentRepo) {
                console.log(`\n📁 Repository: ${colors.cyan}${this.currentRepo}${colors.reset}`);
            }
            
            if (this.lastFileCount > 0) {
                console.log(`📄 Files indexed: ${colors.green}${this.lastFileCount}${colors.reset}`);
                if (this.filesProcessed > 0) {
                    console.log(`   New files this session: +${this.filesProcessed}`);
                }
            }
            
            // Progress indicators
            console.log(`\n${colors.bright}⚡ Activity Indicators${colors.reset}`);
            console.log('─────────────────────');
            
            // Ollama activity
            const ollamaStatus = ollamaCpu > 10 ? 
                `${colors.green}● Active${colors.reset} (${ollamaCpu.toFixed(1)}% CPU)` : 
                `${colors.gray}○ Idle${colors.reset}`;
            console.log(`Ollama Embeddings: ${ollamaStatus}`);
            
            // Milvus activity
            const milvusStatus = milvusCpu > 5 ? 
                `${colors.green}● Writing${colors.reset} (${milvusCpu.toFixed(1)}% CPU)` : 
                `${colors.gray}○ Waiting${colors.reset}`;
            console.log(`Milvus Database:   ${milvusStatus}`);
            
            // MCP process
            const mcpStatus = mcpActive ? 
                `${colors.green}● Running${colors.reset}` : 
                `${colors.gray}○ Not detected${colors.reset}`;
            console.log(`MCP Process:       ${mcpStatus}`);
            
            // Duration
            const duration = Date.now() - this.startTime;
            console.log(`\n⏱️  Duration: ${this.formatDuration(duration)}`);
            
            // Estimated progress (rough estimate based on CPU activity)
            if (ollamaCpu > 10 || milvusCpu > 5) {
                const progressBar = this.makeProgressBar(ollamaCpu, milvusCpu);
                console.log(`\n${progressBar}`);
            }
            
        } else {
            console.log(`${colors.green}✓ No active indexing detected${colors.reset}`);
            
            // Show recent indexes
            if (merkleFiles.length > 0) {
                console.log(`\n${colors.bright}📚 Recent Indexes${colors.reset}`);
                console.log('─────────────────');
                
                // Sort by modification time
                merkleFiles.sort((a, b) => b.modified - a.modified);
                
                merkleFiles.slice(0, 3).forEach(file => {
                    const age = Date.now() - file.modified.getTime();
                    const ageStr = this.formatDuration(age);
                    const hash = file.name.replace('.json', '');
                    
                    // Try to get file count
                    let fileCount = 0;
                    try {
                        const data = JSON.parse(fs.readFileSync(file.path, 'utf8'));
                        fileCount = data.fileHashes ? data.fileHashes.length : 0;
                    } catch (e) {}
                    
                    console.log(`${colors.gray}• ${hash.substring(0, 8)}... (${fileCount} files) - ${ageStr} ago${colors.reset}`);
                });
            }
        }
        
        // Tips section
        console.log(`\n${colors.bright}💡 Tips${colors.reset}`);
        console.log('─────────');
        if (isActivelyIndexing) {
            console.log(`${colors.gray}• Indexing speed depends on repository size${colors.reset}`);
            console.log(`${colors.gray}• High CPU usage is normal during embedding generation${colors.reset}`);
            console.log(`${colors.gray}• Press Ctrl+C to stop monitoring (indexing continues)${colors.reset}`);
        } else {
            console.log(`${colors.gray}• Start indexing in Claude Code: "Index this codebase"${colors.reset}`);
            console.log(`${colors.gray}• Check indexed repos: make status-index${colors.reset}`);
            console.log(`${colors.gray}• This monitor updates every 2 seconds${colors.reset}`);
        }
        
        // Network/connection monitoring
        if (isActivelyIndexing) {
            console.log(`\n${colors.bright}🔌 Connections${colors.reset}`);
            console.log('─────────────');
            
            // Check Ollama connection
            exec('lsof -i :11434 2>/dev/null | grep ESTABLISHED | wc -l', (err, stdout) => {
                const connections = parseInt(stdout.trim()) || 0;
                if (connections > 0) {
                    console.log(`${colors.green}✓ Ollama: ${connections} active connection(s)${colors.reset}`);
                }
            });
            
            // Check Milvus connection
            exec('lsof -i :19530 2>/dev/null | grep ESTABLISHED | wc -l', (err, stdout) => {
                const connections = parseInt(stdout.trim()) || 0;
                if (connections > 0) {
                    console.log(`${colors.green}✓ Milvus: ${connections} active connection(s)${colors.reset}`);
                }
            });
        }
        
        // Footer
        console.log(`\n${colors.gray}Last updated: ${new Date().toLocaleTimeString()}${colors.reset}`);
        console.log(`${colors.gray}Press Ctrl+C to exit${colors.reset}`);
    }

    makeProgressBar(ollamaCpu, milvusCpu) {
        // Rough estimation based on CPU activity
        const activity = Math.max(ollamaCpu, milvusCpu);
        const estimatedProgress = Math.min(95, activity * 2); // Never show 100% until done
        
        const barLength = 40;
        const filled = Math.floor((estimatedProgress / 100) * barLength);
        const empty = barLength - filled;
        
        const bar = `${'█'.repeat(filled)}${'░'.repeat(empty)}`;
        const percentage = `${estimatedProgress.toFixed(0)}%`;
        
        return `Progress: ${colors.cyan}${bar}${colors.reset} ${percentage} (estimated)`;
    }

    async startMonitoring() {
        // Initial display
        await this.displayStatus();
        
        // Update every 2 seconds
        setInterval(async () => {
            await this.displayStatus();
        }, 2000);
    }
}

// Main execution
const monitor = new IndexingMonitor();

console.log(`${colors.cyan}Starting indexing monitor...${colors.reset}`);
console.log(`${colors.gray}This will show real-time indexing progress${colors.reset}\n`);

// Handle graceful exit
process.on('SIGINT', () => {
    console.clear();
    console.log(`\n${colors.green}✓ Monitoring stopped${colors.reset}`);
    console.log(`${colors.gray}Note: Any ongoing indexing will continue in the background${colors.reset}`);
    process.exit(0);
});

// Start the monitor
monitor.startMonitoring().catch(console.error);