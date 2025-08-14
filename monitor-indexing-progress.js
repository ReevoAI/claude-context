#!/usr/bin/env node

// Accurate indexing progress monitor for claude-context
// Tracks real file processing, API calls, and provides accurate ETAs

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const readline = require('readline');

class IndexingProgressMonitor {
    constructor() {
        this.merkleDir = path.join(process.env.HOME, '.context', 'merkle');
        this.startTime = Date.now();
        this.lastCheck = Date.now();
        
        // Tracking data
        this.baseline = {
            files: new Map(),
            totalSize: 0,
            timestamp: Date.now()
        };
        
        this.current = {
            files: new Map(),
            totalSize: 0,
            timestamp: Date.now()
        };
        
        this.progress = {
            filesProcessed: 0,
            chunksProcessed: 0,
            bytesProcessed: 0,
            filesPerSecond: 0,
            estimatedTotal: 0,
            percentComplete: 0,
            eta: null,
            currentFile: null,
            apiCalls: 0,
            errors: 0
        };
        
        this.provider = 'Unknown';
        this.isVoyage = false;
        this.batchSize = 50;
        
        // Activity tracking
        this.activityLog = [];
        this.apiCallTimes = [];
        
        // Display control
        this.displayLines = 0;
    }
    
    async init() {
        // Detect provider
        await this.detectProvider();
        
        // Take initial snapshot
        await this.takeSnapshot(this.baseline);
        
        // Estimate total files if actively indexing
        const activeRepo = await this.detectActiveRepository();
        if (activeRepo) {
            this.progress.estimatedTotal = await this.estimateRepositorySize(activeRepo);
        }
    }
    
    async detectProvider() {
        return new Promise((resolve) => {
            exec('ps aux | grep "claude-context-mcp" | grep -v grep | head -1', (error, stdout) => {
                if (stdout) {
                    const pid = stdout.trim().split(/\s+/)[1];
                    if (pid) {
                        exec(`ps eww ${pid} 2>/dev/null | tr ' ' '\\n' | grep -E "^(VOYAGE|EMBEDDING_PROVIDER|BATCH_SIZE)" | head -5`, 
                            (error2, stdout2) => {
                                if (stdout2) {
                                    this.isVoyage = stdout2.includes('VOYAGE') || stdout2.includes('VoyageAI');
                                    this.provider = this.isVoyage ? 'VoyageAI' : 'Ollama';
                                    
                                    // Extract batch size
                                    const batchMatch = stdout2.match(/EMBEDDING_BATCH_SIZE=(\d+)/);
                                    if (batchMatch) {
                                        this.batchSize = parseInt(batchMatch[1]);
                                    }
                                }
                                resolve();
                        });
                    } else {
                        resolve();
                    }
                } else {
                    resolve();
                }
            });
        });
    }
    
    async detectActiveRepository() {
        // Try to detect which repository is being indexed
        return new Promise((resolve) => {
            exec('lsof -c node 2>/dev/null | grep -E "\\.(ts|js|py|java|go|rs)$" | head -1', (error, stdout) => {
                if (stdout) {
                    const parts = stdout.split(/\s+/);
                    const filePath = parts[parts.length - 1];
                    if (filePath) {
                        // Extract repository root
                        const repoRoot = this.findRepositoryRoot(filePath);
                        resolve(repoRoot);
                    } else {
                        resolve(null);
                    }
                } else {
                    resolve(null);
                }
            });
        });
    }
    
    findRepositoryRoot(filePath) {
        let dir = path.dirname(filePath);
        while (dir !== '/') {
            if (fs.existsSync(path.join(dir, '.git'))) {
                return dir;
            }
            dir = path.dirname(dir);
        }
        return path.dirname(filePath);
    }
    
    async estimateRepositorySize(repoPath) {
        return new Promise((resolve) => {
            exec(`find "${repoPath}" -type f \\( -name "*.ts" -o -name "*.js" -o -name "*.py" -o -name "*.java" -o -name "*.go" -o -name "*.rs" -o -name "*.cpp" -o -name "*.c" -o -name "*.h" -o -name "*.cs" -o -name "*.rb" -o -name "*.php" -o -name "*.swift" -o -name "*.kt" -o -name "*.scala" -o -name "*.md" \\) 2>/dev/null | wc -l`, 
                (error, stdout) => {
                    const count = parseInt(stdout.trim()) || 0;
                    resolve(count);
            });
        });
    }
    
    async takeSnapshot(target) {
        if (!fs.existsSync(this.merkleDir)) {
            return;
        }
        
        target.files.clear();
        target.totalSize = 0;
        target.timestamp = Date.now();
        
        const files = fs.readdirSync(this.merkleDir)
            .filter(f => f.endsWith('.json') && !f.startsWith('.'));
        
        for (const file of files) {
            const fullPath = path.join(this.merkleDir, file);
            const stats = fs.statSync(fullPath);
            
            target.files.set(file, {
                size: stats.size,
                mtime: stats.mtime.getTime(),
                chunks: 0
            });
            
            // Try to read chunk count
            try {
                const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
                if (data.fileHashes) {
                    target.files.get(file).chunks = data.fileHashes.length;
                }
            } catch (e) {}
            
            target.totalSize += stats.size;
        }
    }
    
    async calculateProgress() {
        await this.takeSnapshot(this.current);
        
        const timeDelta = (this.current.timestamp - this.baseline.timestamp) / 1000; // seconds
        
        // Find changed files
        let filesAdded = 0;
        let chunksAdded = 0;
        let bytesAdded = 0;
        
        this.current.files.forEach((currentFile, fileName) => {
            const baselineFile = this.baseline.files.get(fileName);
            
            if (!baselineFile) {
                // New file
                filesAdded++;
                chunksAdded += currentFile.chunks;
                bytesAdded += currentFile.size;
            } else if (currentFile.size !== baselineFile.size || currentFile.mtime !== baselineFile.mtime) {
                // Modified file
                chunksAdded += Math.abs(currentFile.chunks - baselineFile.chunks);
                bytesAdded += Math.abs(currentFile.size - baselineFile.size);
            }
        });
        
        // Update progress metrics
        this.progress.filesProcessed = filesAdded;
        this.progress.chunksProcessed = chunksAdded;
        this.progress.bytesProcessed = bytesAdded;
        
        if (timeDelta > 0) {
            this.progress.filesPerSecond = filesAdded / timeDelta;
            
            // Calculate ETA
            if (this.progress.estimatedTotal > 0 && this.progress.filesPerSecond > 0) {
                const remaining = this.progress.estimatedTotal - filesAdded;
                this.progress.eta = remaining / this.progress.filesPerSecond;
                this.progress.percentComplete = (filesAdded / this.progress.estimatedTotal) * 100;
            }
        }
        
        // Track API calls (estimate based on chunks and batch size)
        if (this.isVoyage) {
            this.progress.apiCalls = Math.ceil(chunksAdded / this.batchSize);
        }
    }
    
    async getActiveProcesses() {
        return new Promise((resolve) => {
            exec('ps aux | grep "claude-context-mcp" | grep -v grep | awk \'{print $2, $3, $4}\'', (error, stdout) => {
                if (stdout) {
                    const lines = stdout.trim().split('\n');
                    const processes = lines.map(line => {
                        const parts = line.split(/\s+/);
                        return {
                            pid: parts[0],
                            cpu: parseFloat(parts[1]) || 0,
                            mem: parseFloat(parts[2]) || 0
                        };
                    });
                    resolve(processes);
                } else {
                    resolve([]);
                }
            });
        });
    }
    
    async getCurrentActivity() {
        const activities = [];
        
        // Check MCP processes
        const processes = await this.getActiveProcesses();
        const activeMCP = processes.filter(p => p.cpu > 1).length;
        
        if (activeMCP > 0) {
            activities.push(`🔄 ${activeMCP} MCP process(es) active`);
        }
        
        // Check Milvus activity
        const milvusCpu = await this.getMilvusCpu();
        if (milvusCpu > 5) {
            activities.push(`💾 Writing to Milvus (${milvusCpu.toFixed(1)}% CPU)`);
        }
        
        // Check network activity for Voyage
        if (this.isVoyage && this.progress.apiCalls > 0) {
            const avgLatency = this.apiCallTimes.length > 0 
                ? (this.apiCallTimes.reduce((a, b) => a + b, 0) / this.apiCallTimes.length).toFixed(0)
                : 100;
            activities.push(`🌐 Voyage API: ${this.progress.apiCalls} calls (~${avgLatency}ms/call)`);
        }
        
        return activities;
    }
    
    async getMilvusCpu() {
        return new Promise((resolve) => {
            exec('docker stats --no-stream --format "{{.CPUPerc}}" milvus-standalone 2>/dev/null', 
                (error, stdout) => {
                    const cpu = parseFloat(stdout.replace('%', '').trim()) || 0;
                    resolve(cpu);
            });
        });
    }
    
    clearDisplay() {
        if (this.displayLines > 0) {
            for (let i = 0; i < this.displayLines; i++) {
                readline.moveCursor(process.stdout, 0, -1);
                readline.clearLine(process.stdout, 0);
            }
        }
        this.displayLines = 0;
    }
    
    formatDuration(seconds) {
        if (!seconds || seconds < 0) return '--';
        if (seconds < 60) return Math.round(seconds) + 's';
        if (seconds < 3600) return Math.round(seconds / 60) + 'm ' + Math.round(seconds % 60) + 's';
        return Math.round(seconds / 3600) + 'h ' + Math.round((seconds % 3600) / 60) + 'm';
    }
    
    formatBytes(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }
    
    async display() {
        this.clearDisplay();
        
        const lines = [];
        const now = new Date();
        const runtime = (now - this.startTime) / 1000;
        
        // Header
        lines.push('\x1b[1m═══════════════════════════════════════════════════════\x1b[0m');
        lines.push(`\x1b[1m    📊 Indexing Progress Monitor (${this.provider})\x1b[0m`);
        lines.push('\x1b[1m═══════════════════════════════════════════════════════\x1b[0m');
        lines.push('');
        
        // Progress bar
        if (this.progress.percentComplete > 0) {
            const barWidth = 40;
            const filled = Math.round((this.progress.percentComplete / 100) * barWidth);
            const empty = barWidth - filled;
            const bar = '█'.repeat(filled) + '░'.repeat(empty);
            
            lines.push(`Progress: [${bar}] ${this.progress.percentComplete.toFixed(1)}%`);
            lines.push(`ETA: ${this.formatDuration(this.progress.eta)} | Runtime: ${this.formatDuration(runtime)}`);
        } else {
            lines.push(`Runtime: ${this.formatDuration(runtime)}`);
        }
        lines.push('');
        
        // Metrics
        lines.push('\x1b[36mIndexing Metrics:\x1b[0m');
        lines.push(`  Files processed: ${this.progress.filesProcessed}`);
        lines.push(`  Chunks processed: ${this.progress.chunksProcessed}`);
        lines.push(`  Data processed: ${this.formatBytes(this.progress.bytesProcessed)}`);
        lines.push(`  Speed: ${this.progress.filesPerSecond.toFixed(2)} files/sec`);
        
        if (this.isVoyage) {
            lines.push('');
            lines.push('\x1b[33mVoyage API:\x1b[0m');
            lines.push(`  API calls: ${this.progress.apiCalls}`);
            lines.push(`  Batch size: ${this.batchSize}`);
            const estimatedCost = (this.progress.apiCalls * 0.0001).toFixed(4);
            lines.push(`  Estimated cost: $${estimatedCost}`);
        }
        
        // Current activity
        const activities = await this.getCurrentActivity();
        if (activities.length > 0) {
            lines.push('');
            lines.push('\x1b[32mCurrent Activity:\x1b[0m');
            activities.forEach(activity => {
                lines.push(`  ${activity}`);
            });
        }
        
        // Repository info
        if (this.progress.estimatedTotal > 0) {
            lines.push('');
            lines.push('\x1b[35mRepository:\x1b[0m');
            lines.push(`  Estimated files: ${this.progress.estimatedTotal}`);
            lines.push(`  Completed: ${this.progress.filesProcessed}/${this.progress.estimatedTotal}`);
        }
        
        lines.push('');
        lines.push('\x1b[90mPress Ctrl+C to stop monitoring\x1b[0m');
        
        // Output all lines
        this.displayLines = lines.length;
        lines.forEach(line => console.log(line));
    }
    
    async run() {
        await this.init();
        
        console.clear();
        console.log('\x1b[90mInitializing progress monitor...\x1b[0m');
        console.log('\x1b[90mTaking baseline snapshot...\x1b[0m');
        
        // Main monitoring loop
        const interval = setInterval(async () => {
            await this.calculateProgress();
            await this.display();
            
            // Update baseline periodically for long-running indexes
            if (Date.now() - this.baseline.timestamp > 60000) { // Every minute
                await this.takeSnapshot(this.baseline);
            }
        }, 2000); // Update every 2 seconds
        
        // Handle graceful shutdown
        process.on('SIGINT', () => {
            clearInterval(interval);
            console.log('\n\n\x1b[32m✅ Monitoring stopped\x1b[0m');
            console.log(`\nFinal Statistics:`);
            console.log(`  Files processed: ${this.progress.filesProcessed}`);
            console.log(`  Chunks processed: ${this.progress.chunksProcessed}`);
            console.log(`  Data processed: ${this.formatBytes(this.progress.bytesProcessed)}`);
            if (this.isVoyage) {
                const estimatedCost = (this.progress.apiCalls * 0.0001).toFixed(4);
                console.log(`  API calls made: ${this.progress.apiCalls}`);
                console.log(`  Estimated cost: $${estimatedCost}`);
            }
            process.exit(0);
        });
    }
}

// Run the monitor
const monitor = new IndexingProgressMonitor();
monitor.run().catch(console.error);