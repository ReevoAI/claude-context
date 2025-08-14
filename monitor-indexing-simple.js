#!/usr/bin/env node

// Simple non-flickering indexing monitor for claude-context
// Updates in place without clearing the screen

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const readline = require('readline');

// Colors for terminal output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    red: '\x1b[31m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m',
    gray: '\x1b[90m'
};

class SimpleIndexingMonitor {
    constructor() {
        this.merkleDir = path.join(process.env.HOME, '.context', 'merkle');
        this.lastFileCount = {};
        this.lastModified = {};
        this.startTime = Date.now();
        this.lineCount = 0;
        this.firstRun = true;
    }

    async checkOllamaActivity() {
        return new Promise((resolve) => {
            exec("ps aux | grep 'ollama' | grep -v grep | awk '{sum+=$3} END {print sum}'", 
                (error, stdout) => {
                    resolve(parseFloat(stdout.trim()) || 0);
            });
        });
    }

    async checkMilvusActivity() {
        return new Promise((resolve) => {
            exec('docker stats --no-stream --format "{{.CPUPerc}}" milvus-standalone 2>/dev/null', 
                (error, stdout) => {
                    const cpu = parseFloat(stdout.replace('%', '').trim()) || 0;
                    resolve(cpu);
            });
        });
    }

    async checkMCPProcess() {
        return new Promise((resolve) => {
            exec('pgrep -f "claude-context-mcp" | wc -l', (error, stdout) => {
                resolve(parseInt(stdout.trim()) || 0);
            });
        });
    }

    async getMerkleInfo() {
        if (!fs.existsSync(this.merkleDir)) {
            return { count: 0, recent: 0, files: [] };
        }
        
        const files = fs.readdirSync(this.merkleDir)
            .filter(f => f.endsWith('.json'))
            .map(f => {
                const fullPath = path.join(this.merkleDir, f);
                const stats = fs.statSync(fullPath);
                const hash = f.replace('.json', '');
                
                // Count files in merkle
                let fileCount = 0;
                try {
                    const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
                    fileCount = data.fileHashes ? data.fileHashes.length : 0;
                } catch (e) {}
                
                return {
                    hash: hash.substring(0, 8),
                    modified: stats.mtime,
                    fileCount: fileCount,
                    isRecent: (Date.now() - stats.mtime.getTime()) < 300000 // 5 minutes
                };
            });
        
        const recentCount = files.filter(f => f.isRecent).length;
        
        return {
            count: files.length,
            recent: recentCount,
            files: files.sort((a, b) => b.modified - a.modified).slice(0, 3)
        };
    }

    formatDuration(ms) {
        const seconds = Math.floor(ms / 1000) % 60;
        const minutes = Math.floor(ms / 60000) % 60;
        const hours = Math.floor(ms / 3600000);
        
        if (hours > 0) {
            return `${hours}h ${minutes}m ${seconds}s`;
        } else if (minutes > 0) {
            return `${minutes}m ${seconds}s`;
        } else {
            return `${seconds}s`;
        }
    }

    clearLines(count) {
        for (let i = 0; i < count; i++) {
            readline.moveCursor(process.stdout, 0, -1);
            readline.clearLine(process.stdout, 0);
        }
    }

    async display() {
        // Get current status
        const ollamaCpu = await this.checkOllamaActivity();
        const milvusCpu = await this.checkMilvusActivity();
        const mcpCount = await this.checkMCPProcess();
        const merkleInfo = await this.getMerkleInfo();
        
        // Determine if actively indexing
        const isIndexing = ollamaCpu > 10 || milvusCpu > 5 || mcpCount > 0;
        
        // Build output lines
        const lines = [];
        
        if (this.firstRun) {
            lines.push(`${colors.bright}═══════════════════════════════════════════════════${colors.reset}`);
            lines.push(`${colors.bright}    Claude Context - Indexing Monitor (Simple)${colors.reset}`);
            lines.push(`${colors.bright}═══════════════════════════════════════════════════${colors.reset}`);
            lines.push('');
            this.firstRun = false;
        }
        
        // Status line
        const timestamp = new Date().toLocaleTimeString();
        const runtime = this.formatDuration(Date.now() - this.startTime);
        
        if (isIndexing) {
            lines.push(`${colors.yellow}⚡ INDEXING ACTIVE${colors.reset}  [${timestamp}] Runtime: ${runtime}`);
        } else {
            lines.push(`${colors.green}✓ Idle${colors.reset}  [${timestamp}] Runtime: ${runtime}`);
        }
        
        lines.push('');
        
        // Service status in one line
        const ollamaStatus = ollamaCpu > 10 ? 
            `${colors.green}Active ${ollamaCpu.toFixed(1)}%${colors.reset}` : 
            ollamaCpu > 0 ? `${colors.gray}Idle${colors.reset}` : `${colors.red}Off${colors.reset}`;
        
        const milvusStatus = milvusCpu > 5 ? 
            `${colors.green}Active ${milvusCpu.toFixed(1)}%${colors.reset}` : 
            milvusCpu > 0 ? `${colors.gray}Idle${colors.reset}` : `${colors.red}Off${colors.reset}`;
        
        const mcpStatus = mcpCount > 0 ? 
            `${colors.green}${mcpCount} running${colors.reset}` : 
            `${colors.gray}None${colors.reset}`;
        
        lines.push(`Ollama: ${ollamaStatus} | Milvus: ${milvusStatus} | MCP: ${mcpStatus}`);
        
        // Repository info
        if (merkleInfo.count > 0) {
            lines.push(`Repos: ${colors.cyan}${merkleInfo.count}${colors.reset} indexed | Recent: ${colors.yellow}${merkleInfo.recent}${colors.reset}`);
            
            // Show recent repos
            if (merkleInfo.files.length > 0) {
                const repoList = merkleInfo.files.map(f => 
                    `${f.hash}(${f.fileCount})`
                ).join(', ');
                lines.push(`Latest: ${colors.gray}${repoList}${colors.reset}`);
            }
        } else {
            lines.push(`${colors.gray}No repositories indexed yet${colors.reset}`);
        }
        
        // Activity indicator
        if (isIndexing) {
            const spinner = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
            const frame = spinner[Math.floor(Date.now() / 100) % spinner.length];
            lines.push('');
            lines.push(`${colors.yellow}${frame} Processing...${colors.reset}`);
            
            // Show what's happening
            if (ollamaCpu > 10) {
                lines.push(`  ${colors.cyan}→ Generating embeddings${colors.reset}`);
            }
            if (milvusCpu > 5) {
                lines.push(`  ${colors.cyan}→ Writing to vector database${colors.reset}`);
            }
            if (mcpCount > 0) {
                lines.push(`  ${colors.cyan}→ MCP coordinating${colors.reset}`);
            }
        }
        
        // Clear previous output and write new
        if (this.lineCount > 0) {
            this.clearLines(this.lineCount);
        }
        
        // Write new lines
        lines.forEach(line => console.log(line));
        this.lineCount = lines.length;
    }

    async start() {
        console.log(`${colors.gray}Starting monitor... Press Ctrl+C to stop${colors.reset}`);
        console.log(`${colors.gray}This monitor updates in-place without flickering${colors.reset}`);
        console.log('');
        
        // Initial display
        await this.display();
        
        // Update every 1 second for smoother updates
        this.interval = setInterval(async () => {
            await this.display();
        }, 1000);
    }

    stop() {
        if (this.interval) {
            clearInterval(this.interval);
        }
        console.log('');
        console.log(`${colors.green}✓ Monitoring stopped${colors.reset}`);
    }
}

// Main execution
const monitor = new SimpleIndexingMonitor();

// Handle graceful exit
process.on('SIGINT', () => {
    monitor.stop();
    process.exit(0);
});

// Start monitoring
monitor.start().catch(err => {
    console.error(`${colors.red}Error:${colors.reset}`, err.message);
    process.exit(1);
});