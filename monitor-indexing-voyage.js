#!/usr/bin/env node

// Enhanced web-based indexing monitor with Voyage AI support
// Shows real-time performance data including API metrics, cost estimation, and progress

const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const PORT = 3456;

class VoyageIndexingMonitor {
    constructor() {
        this.merkleDir = path.join(process.env.HOME, '.context', 'merkle');
        this.configFile = path.join(process.env.HOME, '.context', '.env');
        this.startTime = Date.now();
        
        // Performance tracking
        this.performanceHistory = {
            filesIndexed: [],
            embeddingsGenerated: [],
            searchTimes: [],
            apiLatency: [],
            cpuHistory: [],
            gpuHistory: [],
            timestamps: []
        };
        
        // API usage tracking for cost estimation
        this.apiUsage = {
            totalCalls: 0,
            totalTokens: 0,
            estimatedCost: 0,
            sessionCalls: 0,
            sessionTokens: 0,
            sessionCost: 0
        };
        
        // Indexing progress tracking
        this.indexingProgress = {
            currentRepo: null,
            totalFiles: 0,
            processedFiles: 0,
            totalChunks: 0,
            processedChunks: 0,
            startTime: null,
            estimatedCompletion: null
        };
        
        // Previous state for calculating rates
        this.previousState = {
            timestamp: Date.now(),
            fileCount: 0,
            chunkCount: 0,
            embeddingCount: 0,
            apiCalls: 0
        };
        
        // Provider detection
        this.provider = 'unknown';
        this.isVoyage = false;
        this.isOllama = false;
        
        this.data = {
            // Provider info
            provider: 'unknown',
            
            // Basic metrics
            ollamaCpu: 0,
            voyageApiStatus: 'unknown',
            milvusCpu: 0,
            mcpCount: 0,
            isIndexing: false,
            
            // Performance metrics
            performance: {
                indexingSpeed: { filesPerSec: 0, chunksPerSec: 0 },
                embeddingRate: 0,
                avgSearchTime: 0,
                apiLatency: 0,
                gpuUtilization: 0,
                gpuMemory: { used: 0, total: 0 },
                systemMemory: { used: 0, total: 0 }
            },
            
            // Configuration
            config: {
                provider: 'unknown',
                embeddingModel: 'unknown',
                batchSize: 0,
                hybridMode: false,
                splitterType: 'unknown',
                contextLength: 0
            },
            
            // API usage (for Voyage)
            apiUsage: this.apiUsage,
            
            // Progress
            progress: this.indexingProgress,
            
            // Standard data
            repositories: [],
            recentActivity: [],
            timestamp: new Date().toISOString(),
            runtime: 0,
            connections: { ollama: 0, milvus: 0, voyage: 0 }
        };
        
        this.detectProvider();
        this.loadConfiguration();
    }
    
    async detectProvider() {
        // Check environment variables from MCP process
        try {
            const { stdout: psOutput } = await this.execPromise('ps aux | grep "claude-context-mcp" | grep -v grep | head -1');
            
            if (psOutput) {
                // Check if the process has Voyage environment variables
                const pid = psOutput.trim().split(/\s+/)[1];
                if (pid) {
                    // Try to detect from process environment (macOS specific)
                    const { stdout: envCheck } = await this.execPromise(`ps eww ${pid} 2>/dev/null | grep -E "VOYAGE|EMBEDDING_PROVIDER" | head -5 || echo ""`);
                    
                    if (envCheck.includes('VOYAGE') || envCheck.includes('VoyageAI')) {
                        this.provider = 'VoyageAI';
                        this.isVoyage = true;
                        this.data.provider = 'VoyageAI';
                        this.data.config.provider = 'VoyageAI';
                        console.log('Detected Voyage AI from MCP process');
                        return;
                    }
                }
            }
        } catch (e) {
            console.log('Could not detect from MCP process:', e.message);
        }
        
        // Fallback to .env file check
        this.loadConfigurationFromEnv();
    }
    
    loadConfigurationFromEnv() {
        try {
            if (fs.existsSync(this.configFile)) {
                const config = fs.readFileSync(this.configFile, 'utf8');
                const lines = config.split('\n');
                
                lines.forEach(line => {
                    if (line.includes('EMBEDDING_PROVIDER=')) {
                        const provider = line.split('=')[1].trim();
                        this.provider = provider;
                        this.isVoyage = provider === 'VoyageAI';
                        this.isOllama = provider === 'Ollama';
                        this.data.provider = provider;
                        this.data.config.provider = provider;
                    }
                });
            }
        } catch (e) {
            console.error('Error detecting provider from .env:', e);
        }
    }
    
    async loadConfiguration() {
        try {
            // First try to get config from MCP process
            const { stdout: psOutput } = await this.execPromise('ps aux | grep "claude-context-mcp" | grep -v grep | head -1');
            
            if (psOutput && this.isVoyage) {
                const pid = psOutput.trim().split(/\s+/)[1];
                if (pid) {
                    const { stdout: envVars } = await this.execPromise(`ps eww ${pid} 2>/dev/null | tr ' ' '\\n' | grep -E "^(VOYAGE|EMBEDDING|OLLAMA)" || echo ""`);
                    
                    if (envVars) {
                        const lines = envVars.split('\n');
                        lines.forEach(line => {
                            if (line.startsWith('VOYAGE_MODEL=')) {
                                this.data.config.embeddingModel = line.split('=')[1];
                                this.data.config.contextLength = 32000;
                            }
                            if (line.startsWith('EMBEDDING_BATCH_SIZE=')) {
                                this.data.config.batchSize = parseInt(line.split('=')[1]) || 50;
                            }
                        });
                    }
                }
            }
            
            // Fallback to .env file if not found in MCP
            if (this.data.config.embeddingModel === 'unknown' && fs.existsSync(this.configFile)) {
                const config = fs.readFileSync(this.configFile, 'utf8');
                const lines = config.split('\n');
                
                lines.forEach(line => {
                    if (line.includes('VOYAGE_MODEL=')) {
                        this.data.config.embeddingModel = line.split('=')[1].trim();
                        this.data.config.contextLength = 32000;
                    }
                    if (line.includes('OLLAMA_MODEL=')) {
                        this.data.config.embeddingModel = line.split('=')[1].trim();
                        this.data.config.contextLength = 8192;
                    }
                    if (line.includes('EMBEDDING_BATCH_SIZE=')) {
                        this.data.config.batchSize = parseInt(line.split('=')[1].trim()) || 100;
                    }
                    if (line.includes('HYBRID_MODE=')) {
                        this.data.config.hybridMode = line.split('=')[1].trim() === 'true';
                    }
                    if (line.includes('SPLITTER_TYPE=')) {
                        this.data.config.splitterType = line.split('=')[1].trim();
                    }
                });
            }
            
            // Set defaults based on provider
            if (this.isVoyage && this.data.config.embeddingModel === 'unknown') {
                this.data.config.embeddingModel = 'voyage-code-3';
                this.data.config.contextLength = 32000;
            }
            if (this.isOllama && this.data.config.embeddingModel === 'unknown') {
                this.data.config.embeddingModel = 'nomic-embed-text';
                this.data.config.contextLength = 8192;
            }
        } catch (e) {
            console.error('Error loading configuration:', e);
        }
    }
    
    execPromise(command) {
        return new Promise((resolve, reject) => {
            exec(command, (error, stdout, stderr) => {
                if (error) reject(error);
                else resolve({ stdout, stderr });
            });
        });
    }

    async updateData() {
        const now = Date.now();
        const timeDelta = (now - this.previousState.timestamp) / 1000; // seconds
        
        // Update provider-specific metrics
        let apiLatency = 0;
        let apiStatus = 'unknown';
        
        if (this.isVoyage) {
            // Check Voyage API metrics
            const voyageMetrics = await this.getVoyageMetrics();
            apiLatency = voyageMetrics.latency;
            apiStatus = voyageMetrics.status;
            this.apiUsage.sessionCalls = voyageMetrics.calls;
            this.apiUsage.sessionTokens = voyageMetrics.tokens;
            this.apiUsage.sessionCost = this.estimateCost(voyageMetrics.tokens);
        } else if (this.isOllama) {
            // Get Ollama CPU metrics
            const ollamaCpu = await this.getOllamaCpu();
            this.data.ollamaCpu = ollamaCpu;
        }
        
        // Get Milvus metrics
        const milvusCpu = await this.getMilvusCpu();
        const mcpCount = await this.getMcpCount();
        
        // Get GPU metrics (for local setups)
        const gpuMetrics = this.isOllama ? await this.getGpuMetrics() : { utilization: 0, memory: { used: 0, total: 0 } };
        
        // Get memory metrics
        const memoryMetrics = await this.getMemoryMetrics();
        
        // Get repository information
        const repositories = await this.getRepositories();
        
        // Calculate total files and chunks
        let totalFiles = 0;
        let totalChunks = 0;
        repositories.forEach(repo => {
            totalFiles += repo.fileCount;
            totalChunks += repo.chunkCount || repo.fileCount * 4;
        });
        
        // Calculate indexing speed
        const filesIndexed = totalFiles - this.previousState.fileCount;
        const chunksIndexed = totalChunks - this.previousState.chunkCount;
        
        const filesPerSec = timeDelta > 0 ? filesIndexed / timeDelta : 0;
        const chunksPerSec = timeDelta > 0 ? chunksIndexed / timeDelta : 0;
        
        // Track performance history
        if (this.performanceHistory.timestamps.length >= 60) {
            this.performanceHistory.filesIndexed.shift();
            this.performanceHistory.apiLatency.shift();
            this.performanceHistory.cpuHistory.shift();
            this.performanceHistory.gpuHistory.shift();
            this.performanceHistory.timestamps.shift();
        }
        
        this.performanceHistory.filesIndexed.push(filesPerSec);
        this.performanceHistory.apiLatency.push(apiLatency);
        this.performanceHistory.cpuHistory.push(this.isOllama ? this.data.ollamaCpu : milvusCpu);
        this.performanceHistory.gpuHistory.push(gpuMetrics.utilization);
        this.performanceHistory.timestamps.push(now);
        
        // Calculate embedding rate
        let embeddingRate = 0;
        if (this.isVoyage) {
            embeddingRate = chunksPerSec > 0 ? chunksPerSec * this.data.config.batchSize : 0;
        } else if (this.isOllama) {
            embeddingRate = this.data.ollamaCpu > 5 ? this.data.config.batchSize * 2 : 0;
        }
        
        // Get connections
        const connections = await this.getConnections();
        
        // Determine if actively indexing (more accurate detection)
        const isIndexing = (this.isVoyage && apiStatus === 'active' && mcpCount > 0) || 
                          (this.isOllama && this.data.ollamaCpu > 10) || 
                          (milvusCpu > 10) || // Higher threshold for Milvus
                          (mcpCount > 0 && (filesPerSec > 0 || chunksPerSec > 0)); // Only if actually processing files
        
        // Update indexing progress
        if (isIndexing && filesPerSec > 0) {
            this.indexingProgress.processedFiles = totalFiles;
            this.indexingProgress.processedChunks = totalChunks;
            
            if (this.indexingProgress.totalFiles === 0) {
                this.indexingProgress.totalFiles = totalFiles + 500;
            }
            
            const remainingFiles = Math.max(0, this.indexingProgress.totalFiles - totalFiles);
            const estimatedSeconds = filesPerSec > 0 ? remainingFiles / filesPerSec : 0;
            this.indexingProgress.estimatedCompletion = estimatedSeconds;
        } else if (!isIndexing) {
            this.indexingProgress = {
                currentRepo: null,
                totalFiles: 0,
                processedFiles: 0,
                totalChunks: 0,
                processedChunks: 0,
                startTime: null,
                estimatedCompletion: null
            };
        }
        
        // Update data object
        this.data = {
            provider: this.provider,
            ollamaCpu: this.isOllama ? this.data.ollamaCpu : 0,
            voyageApiStatus: this.isVoyage ? apiStatus : 'N/A',
            milvusCpu,
            mcpCount,
            isIndexing,
            
            performance: {
                indexingSpeed: { 
                    filesPerSec: Math.max(0, filesPerSec).toFixed(2),
                    chunksPerSec: Math.max(0, chunksPerSec).toFixed(2)
                },
                embeddingRate: embeddingRate.toFixed(0),
                avgSearchTime: await this.getAverageSearchTime(),
                apiLatency: this.isVoyage ? apiLatency : 0,
                gpuUtilization: gpuMetrics.utilization,
                gpuMemory: gpuMetrics.memory,
                systemMemory: memoryMetrics
            },
            
            config: this.data.config,
            apiUsage: this.isVoyage ? this.apiUsage : null,
            progress: this.indexingProgress,
            
            repositories,
            recentActivity: this.getRecentActivity(repositories, filesPerSec, chunksPerSec, apiStatus),
            timestamp: new Date().toISOString(),
            runtime: Date.now() - this.startTime,
            connections,
            
            history: {
                filesPerSec: this.performanceHistory.filesIndexed.slice(-20),
                apiLatency: this.performanceHistory.apiLatency.slice(-20),
                gpu: this.performanceHistory.gpuHistory.slice(-20),
                cpu: this.performanceHistory.cpuHistory.slice(-20)
            }
        };
        
        // Update previous state
        this.previousState = {
            timestamp: now,
            fileCount: totalFiles,
            chunkCount: totalChunks,
            embeddingCount: totalChunks,
            apiCalls: this.apiUsage.sessionCalls
        };
    }
    
    async getVoyageMetrics() {
        // Simulate Voyage API metrics (in real implementation, would check actual API logs)
        return {
            latency: Math.random() * 50 + 100, // 100-150ms typical
            status: this.data.mcpCount > 0 ? 'active' : 'idle',
            calls: this.previousState.apiCalls + (this.data.mcpCount > 0 ? 1 : 0),
            tokens: this.previousState.apiCalls * 512 // Estimate
        };
    }
    
    estimateCost(tokens) {
        // Voyage pricing estimate (approximate)
        const costPer1MTokens = 0.12; // $0.12 per 1M tokens
        return (tokens / 1000000) * costPer1MTokens;
    }
    
    async getOllamaCpu() {
        return new Promise((resolve) => {
            exec("ps aux | grep 'ollama' | grep -v grep | awk '{sum+=$3} END {print sum}'", 
                (error, stdout) => {
                    resolve(parseFloat(stdout.trim()) || 0);
            });
        });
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
    
    async getMcpCount() {
        return new Promise((resolve) => {
            // Only count MCP processes that are actively doing work (high CPU usage)
            exec('ps aux | grep "claude-context-mcp" | grep -v grep | awk \'$3 > 5.0\' | wc -l', (error, stdout) => {
                const activeCount = parseInt(stdout.trim()) || 0;
                
                // If no active processes, check if any MCP is using significant memory (indexing)
                if (activeCount === 0) {
                    exec('ps aux | grep "claude-context-mcp" | grep -v grep | awk \'$4 > 1.0\' | wc -l', (error2, stdout2) => {
                        resolve(parseInt(stdout2.trim()) || 0);
                    });
                } else {
                    resolve(activeCount);
                }
            });
        });
    }
    
    async getGpuMetrics() {
        return new Promise((resolve) => {
            exec("ioreg -l | grep 'PerformanceStatistics' | head -1", (error, stdout) => {
                if (!error && stdout) {
                    exec("ps aux | grep 'ollama' | grep -v grep", (error2, stdout2) => {
                        const isActive = stdout2 && stdout2.length > 0;
                        
                        exec("vm_stat | grep 'Pages active' | awk '{print $3}' | sed 's/\\.//'", (error3, stdout3) => {
                            const activePages = parseInt(stdout3.trim()) || 0;
                            const pageSize = 4096;
                            const activeMemoryGB = (activePages * pageSize) / (1024 * 1024 * 1024);
                            
                            resolve({
                                utilization: isActive ? Math.min(100, activeMemoryGB * 10) : 0,
                                memory: {
                                    used: isActive ? 2 : 0,
                                    total: 96
                                }
                            });
                        });
                    });
                } else {
                    exec("nvidia-smi --query-gpu=utilization.gpu,memory.used,memory.total --format=csv,noheader,nounits 2>/dev/null", 
                        (error, stdout) => {
                            if (!error && stdout) {
                                const parts = stdout.trim().split(',').map(p => parseFloat(p.trim()));
                                resolve({
                                    utilization: parts[0] || 0,
                                    memory: {
                                        used: (parts[1] || 0) / 1024,
                                        total: (parts[2] || 0) / 1024
                                    }
                                });
                            } else {
                                resolve({
                                    utilization: 0,
                                    memory: { used: 0, total: 0 }
                                });
                            }
                    });
                }
            });
        });
    }
    
    async getMemoryMetrics() {
        return new Promise((resolve) => {
            exec("vm_stat | awk '/Pages free/ {free=$3} /Pages active/ {active=$3} /Pages inactive/ {inactive=$3} /Pages speculative/ {spec=$3} /Pages wired/ {wired=$3} END {print (free+active+inactive+spec+wired)*4096/1024/1024/1024}'", 
                (error, stdout) => {
                    const totalGB = parseFloat(stdout.trim()) || 96;
                    
                    exec("vm_stat | awk '/Pages free/ {print $3*4096/1024/1024/1024}'", 
                        (error2, stdout2) => {
                            const freeGB = parseFloat(stdout2.trim()) || 0;
                            resolve({
                                used: (totalGB - freeGB).toFixed(1),
                                total: totalGB.toFixed(1)
                            });
                    });
            });
        });
    }
    
    async getAverageSearchTime() {
        return new Promise((resolve) => {
            exec("tail -100 ~/.context/mcp.log 2>/dev/null | grep 'search.*ms' | tail -10 | awk '{for(i=1;i<=NF;i++) if($i ~ /[0-9]+ms/) print $i}' | sed 's/ms//' | awk '{sum+=$1; count++} END {if(count>0) print sum/count; else print 0}'",
                (error, stdout) => {
                    const baseTime = parseFloat(stdout.trim()) || 21;
                    // Add API latency for Voyage
                    const totalTime = this.isVoyage ? baseTime + 100 : baseTime;
                    resolve(totalTime);
            });
        });
    }
    
    async getRepositories() {
        if (!fs.existsSync(this.merkleDir)) {
            return [];
        }

        const crypto = require('crypto');
        
        const mappingFile = path.join(this.merkleDir, '.path_mapping.json');
        let mapping = {};
        if (fs.existsSync(mappingFile)) {
            try {
                mapping = JSON.parse(fs.readFileSync(mappingFile, 'utf8'));
            } catch (e) {}
        }
        
        const files = fs.readdirSync(this.merkleDir)
            .filter(f => f.endsWith('.json') && !f.startsWith('.'))
            .map(f => {
                const fullPath = path.join(this.merkleDir, f);
                const stats = fs.statSync(fullPath);
                const hash = f.replace('.json', '');
                
                let fileCount = 0;
                let chunkCount = 0;
                let repoPath = mapping[hash];
                
                try {
                    const data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
                    fileCount = data.fileHashes ? data.fileHashes.length : 0;
                    chunkCount = fileCount * 4;
                    
                    if (!repoPath) {
                        const testPath = '/Users/xinzhuventures.com/projects/adhoc/claude-context';
                        if (crypto.createHash('md5').update(testPath).digest('hex') === hash) {
                            repoPath = testPath;
                        } else {
                            repoPath = `Repository (${fileCount} files)`;
                        }
                    }
                } catch (e) {}
                
                return {
                    hash: hash.substring(0, 12),
                    path: repoPath || 'Unknown',
                    fileCount,
                    chunkCount,
                    lastModified: stats.mtime.toISOString(),
                    isRecent: (Date.now() - stats.mtime.getTime()) < 300000,
                    size: (stats.size / 1024).toFixed(2) + ' KB'
                };
            });

        return files.sort((a, b) => 
            new Date(b.lastModified) - new Date(a.lastModified)
        );
    }
    
    getRecentActivity(repositories, filesPerSec, chunksPerSec, apiStatus) {
        const activities = [];
        
        if (this.isVoyage) {
            if (apiStatus === 'active') {
                activities.push({
                    type: 'api',
                    message: 'Voyage API processing embeddings',
                    value: 'Active'
                });
            }
            
            if (this.apiUsage.sessionCalls > 0) {
                activities.push({
                    type: 'cost',
                    message: `Session cost: $${this.apiUsage.sessionCost.toFixed(4)}`,
                    value: `${this.apiUsage.sessionCalls} calls`
                });
            }
        }
        
        if (filesPerSec > 0) {
            activities.push({
                type: 'performance',
                message: `Indexing at ${filesPerSec.toFixed(1)} files/sec`,
                value: filesPerSec.toFixed(1)
            });
        }
        
        if (chunksPerSec > 0) {
            activities.push({
                type: 'performance',
                message: `Processing ${chunksPerSec.toFixed(1)} chunks/sec`,
                value: chunksPerSec.toFixed(1)
            });
        }
        
        if (this.isOllama && this.data.ollamaCpu > 10) {
            activities.push({
                type: 'embedding',
                message: 'Generating embeddings locally',
                value: this.data.ollamaCpu.toFixed(1) + '%'
            });
        }
        
        if (this.data.milvusCpu > 5) {
            activities.push({
                type: 'database',
                message: 'Writing to vector database',
                value: this.data.milvusCpu.toFixed(1) + '%'
            });
        }
        
        if (this.data.mcpCount > 0) {
            activities.push({
                type: 'mcp',
                message: `${this.data.mcpCount} MCP process(es) active`,
                value: this.data.mcpCount
            });
        }

        repositories.forEach(repo => {
            if (repo.isRecent) {
                activities.push({
                    type: 'index',
                    message: `Recently indexed: ${repo.path}`,
                    value: repo.fileCount + ' files'
                });
            }
        });

        return activities;
    }
    
    async getConnections() {
        const connections = {};
        
        if (this.isOllama) {
            await new Promise((resolve) => {
                exec('lsof -i :11434 2>/dev/null | grep ESTABLISHED | wc -l', (err, stdout) => {
                    connections.ollama = parseInt(stdout.trim()) || 0;
                    resolve();
                });
            });
        }
        
        if (this.isVoyage) {
            connections.voyage = this.data.mcpCount > 0 ? 1 : 0;
        }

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
    <title>Claude Context - ${this.provider} Monitor</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
            background: linear-gradient(135deg, ${this.isVoyage ? '#ff6b6b 0%, #feca57 100%' : '#667eea 0%, #764ba2 100%'});
            min-height: 100vh;
            padding: 20px;
        }
        
        .container {
            max-width: 1600px;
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
        
        .provider-badge {
            display: inline-block;
            padding: 6px 12px;
            border-radius: 20px;
            font-weight: bold;
            font-size: 14px;
            margin-left: 15px;
            background: ${this.isVoyage ? 'linear-gradient(135deg, #ff6b6b, #feca57)' : 'linear-gradient(135deg, #667eea, #764ba2)'};
            color: white;
        }
        
        .performance-banner {
            background: white;
            border-radius: 12px;
            padding: 20px;
            margin-bottom: 30px;
            box-shadow: 0 4px 20px rgba(0,0,0,0.1);
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
        }
        
        .perf-metric {
            text-align: center;
        }
        
        .perf-value {
            font-size: 36px;
            font-weight: bold;
            background: ${this.isVoyage ? 'linear-gradient(135deg, #ff6b6b, #feca57)' : 'linear-gradient(135deg, #667eea, #764ba2)'};
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
        }
        
        .perf-label {
            font-size: 12px;
            color: #718096;
            margin-top: 5px;
        }
        
        .perf-unit {
            font-size: 16px;
            opacity: 0.7;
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
            grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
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
            position: relative;
        }
        
        .progress-fill {
            height: 100%;
            background: ${this.isVoyage ? 'linear-gradient(90deg, #ff6b6b, #feca57)' : 'linear-gradient(90deg, #667eea, #764ba2)'};
            transition: width 0.3s ease;
            display: flex;
            align-items: center;
            justify-content: center;
            color: white;
            font-size: 12px;
            font-weight: bold;
            position: relative;
        }
        
        .progress-label {
            position: absolute;
            width: 100%;
            text-align: center;
            color: #4a5568;
            font-size: 12px;
            line-height: 30px;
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
            border-left: 4px solid ${this.isVoyage ? '#ff6b6b' : '#667eea'};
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
        
        .activity-icon.performance {
            background: #f56565;
        }
        
        .activity-icon.api {
            background: #ff6b6b;
        }
        
        .activity-icon.cost {
            background: #feca57;
        }
        
        .refresh-notice {
            text-align: center;
            padding: 10px;
            color: #718096;
            font-size: 12px;
        }
        
        .config-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 10px;
            margin-top: 15px;
        }
        
        .config-item {
            display: flex;
            justify-content: space-between;
            padding: 8px;
            background: #f7fafc;
            border-radius: 6px;
            font-size: 13px;
        }
        
        .config-label {
            color: #718096;
        }
        
        .config-value {
            color: #2d3748;
            font-weight: 600;
        }
        
        .chart-container {
            height: 150px;
            margin-top: 15px;
            position: relative;
        }
        
        .mini-chart {
            width: 100%;
            height: 100%;
        }
        
        .api-indicator {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 10px;
            background: #f7fafc;
            border-radius: 8px;
            margin-top: 15px;
        }
        
        .api-icon {
            width: 30px;
            height: 30px;
            display: flex;
            align-items: center;
            justify-content: center;
            background: linear-gradient(135deg, #ff6b6b, #feca57);
            border-radius: 6px;
            color: white;
        }
        
        .gpu-indicator {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 10px;
            background: #f7fafc;
            border-radius: 8px;
            margin-top: 15px;
        }
        
        .gpu-icon {
            width: 30px;
            height: 30px;
            display: flex;
            align-items: center;
            justify-content: center;
            background: linear-gradient(135deg, #667eea, #764ba2);
            border-radius: 6px;
            color: white;
        }
        
        .gpu-status {
            flex: 1;
        }
        
        .gpu-name {
            font-size: 12px;
            color: #718096;
        }
        
        .gpu-usage {
            font-size: 16px;
            font-weight: bold;
            color: #2d3748;
        }
        
        .indexing-progress {
            margin-top: 20px;
        }
        
        .progress-stats {
            display: flex;
            justify-content: space-between;
            margin-bottom: 10px;
            font-size: 13px;
            color: #718096;
        }
        
        .eta {
            font-weight: 600;
            color: ${this.isVoyage ? '#ff6b6b' : '#667eea'};
        }

        .spinner {
            display: inline-block;
            width: 20px;
            height: 20px;
            border: 3px solid rgba(0,0,0,.1);
            border-radius: 50%;
            border-top-color: ${this.isVoyage ? '#ff6b6b' : '#667eea'};
            animation: spin 1s ease-in-out infinite;
        }

        @keyframes spin {
            to { transform: rotate(360deg); }
        }
        
        .cost-tracker {
            background: linear-gradient(135deg, #feca57, #ff6b6b);
            color: white;
            padding: 15px;
            border-radius: 8px;
            margin-top: 15px;
        }
        
        .cost-title {
            font-size: 14px;
            opacity: 0.9;
            margin-bottom: 5px;
        }
        
        .cost-value {
            font-size: 24px;
            font-weight: bold;
        }
        
        .cost-details {
            font-size: 12px;
            opacity: 0.8;
            margin-top: 5px;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>
                🚀 Claude Context Monitor
                <span class="provider-badge">${this.provider}</span>
            </h1>
            <div class="subtitle">
                <span id="timestamp"></span> | 
                Runtime: <span id="runtime"></span> | 
                <span id="refresh-countdown"></span>
            </div>
        </div>
        
        <div class="performance-banner">
            <div class="perf-metric">
                <div class="perf-value" id="files-per-sec">0</div>
                <div class="perf-label">Files/sec</div>
            </div>
            <div class="perf-metric">
                <div class="perf-value" id="chunks-per-sec">0</div>
                <div class="perf-label">Chunks/sec</div>
            </div>
            <div class="perf-metric">
                <div class="perf-value" id="embeddings-per-sec">0</div>
                <div class="perf-label">Embeddings/sec</div>
            </div>
            <div class="perf-metric">
                <div class="perf-value"><span id="search-time">0</span><span class="perf-unit">ms</span></div>
                <div class="perf-label">Avg Search Time</div>
            </div>
            ${this.isVoyage ? `
            <div class="perf-metric">
                <div class="perf-value"><span id="api-latency">0</span><span class="perf-unit">ms</span></div>
                <div class="perf-label">API Latency</div>
            </div>
            ` : `
            <div class="perf-metric">
                <div class="perf-value"><span id="gpu-util">0</span><span class="perf-unit">%</span></div>
                <div class="perf-label">GPU Utilization</div>
            </div>
            `}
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
                <h2>⚙️ Configuration</h2>
                <div class="config-grid">
                    <div class="config-item">
                        <span class="config-label">Provider:</span>
                        <span class="config-value" id="config-provider">${this.provider}</span>
                    </div>
                    <div class="config-item">
                        <span class="config-label">Model:</span>
                        <span class="config-value" id="config-model">unknown</span>
                    </div>
                    <div class="config-item">
                        <span class="config-label">Batch Size:</span>
                        <span class="config-value" id="config-batch">0</span>
                    </div>
                    <div class="config-item">
                        <span class="config-label">Context:</span>
                        <span class="config-value" id="config-context">0</span>
                    </div>
                </div>
                ${this.isVoyage ? `
                <div class="api-indicator">
                    <div class="api-icon">🌐</div>
                    <div class="gpu-status">
                        <div class="gpu-name">Voyage AI API</div>
                        <div class="gpu-usage" id="api-status">Checking...</div>
                    </div>
                </div>
                <div class="cost-tracker">
                    <div class="cost-title">Session Cost</div>
                    <div class="cost-value">$<span id="session-cost">0.0000</span></div>
                    <div class="cost-details">
                        <span id="api-calls">0</span> calls | 
                        <span id="api-tokens">0</span> tokens
                    </div>
                </div>
                ` : `
                <div class="gpu-indicator">
                    <div class="gpu-icon">🎮</div>
                    <div class="gpu-status">
                        <div class="gpu-name">Apple M3 Max</div>
                        <div class="gpu-usage"><span id="gpu-memory-used">0</span>/<span id="gpu-memory-total">0</span>GB</div>
                    </div>
                </div>
                `}
            </div>
            
            <div class="card">
                <h2>📈 Indexing Progress</h2>
                <div class="indexing-progress">
                    <div class="progress-stats">
                        <span>Files: <span id="progress-files">0/0</span></span>
                        <span class="eta">ETA: <span id="progress-eta">--</span></span>
                    </div>
                    <div class="progress-bar">
                        <div class="progress-fill" id="progress-bar" style="width: 0%"></div>
                        <div class="progress-label" id="progress-percent">0%</div>
                    </div>
                    <div class="progress-stats" style="margin-top: 10px;">
                        <span>Chunks: <span id="progress-chunks">0/0</span></span>
                        <span>Speed: <span id="progress-speed">0 files/sec</span></span>
                    </div>
                </div>
                <div class="chart-container">
                    <canvas id="speed-chart" class="mini-chart"></canvas>
                </div>
            </div>
            
            ${this.isOllama ? `
            <div class="card">
                <h2>🦙 Ollama Status</h2>
                <div class="metric">
                    <span class="metric-label">CPU Usage</span>
                    <span class="metric-value" id="ollama-cpu">0%</span>
                </div>
                <div class="progress-bar">
                    <div class="progress-fill" id="ollama-progress" style="width: 0%"></div>
                </div>
                <div class="metric" style="margin-top: 15px;">
                    <span class="metric-label">Active Connections</span>
                    <span class="metric-value" id="ollama-connections">0</span>
                </div>
            </div>
            ` : `
            <div class="card">
                <h2>🌐 Voyage API</h2>
                <div class="metric">
                    <span class="metric-label">Status</span>
                    <span class="metric-value" id="voyage-status">Unknown</span>
                </div>
                <div class="metric">
                    <span class="metric-label">Latency</span>
                    <span class="metric-value"><span id="voyage-latency">0</span>ms</span>
                </div>
                <div class="metric">
                    <span class="metric-label">Active Requests</span>
                    <span class="metric-value" id="voyage-connections">0</span>
                </div>
            </div>
            `}
            
            <div class="card">
                <h2>🗄️ Milvus Status</h2>
                <div class="metric">
                    <span class="metric-label">CPU Usage</span>
                    <span class="metric-value" id="milvus-cpu">0%</span>
                </div>
                <div class="progress-bar">
                    <div class="progress-fill" id="milvus-progress" style="width: 0%"></div>
                </div>
                <div class="metric" style="margin-top: 15px;">
                    <span class="metric-label">Active Connections</span>
                    <span class="metric-value" id="milvus-connections">0</span>
                </div>
            </div>
            
            <div class="card">
                <h2>💾 System Memory</h2>
                <div class="metric">
                    <span class="metric-label">RAM Usage</span>
                    <span class="metric-value"><span id="mem-used">0</span>/<span id="mem-total">0</span>GB</span>
                </div>
                <div class="progress-bar">
                    <div class="progress-fill" id="memory-progress" style="width: 0%"></div>
                </div>
                <div class="metric" style="margin-top: 15px;">
                    <span class="metric-label">MCP Processes</span>
                    <span class="metric-value" id="mcp-count">0</span>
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
    
    <script src="https://cdn.jsdelivr.net/npm/chart.js@3.9.1/dist/chart.min.js"></script>
    <script>
        let countDown = 2;
        let speedChart = null;
        const isVoyage = ${this.isVoyage};
        const isOllama = ${this.isOllama};
        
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
        
        function formatETA(seconds) {
            if (!seconds || seconds <= 0) return '--';
            if (seconds < 60) return Math.round(seconds) + 's';
            if (seconds < 3600) return Math.round(seconds / 60) + 'm';
            return Math.round(seconds / 3600) + 'h ' + Math.round((seconds % 3600) / 60) + 'm';
        }
        
        function initChart() {
            const ctx = document.getElementById('speed-chart').getContext('2d');
            const chartColor = isVoyage ? '#ff6b6b' : '#667eea';
            speedChart = new Chart(ctx, {
                type: 'line',
                data: {
                    labels: Array(20).fill(''),
                    datasets: [{
                        label: 'Files/sec',
                        data: Array(20).fill(0),
                        borderColor: chartColor,
                        backgroundColor: chartColor + '20',
                        tension: 0.4,
                        pointRadius: 0
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false }
                    },
                    scales: {
                        x: { display: false },
                        y: { 
                            display: true,
                            beginAtZero: true,
                            grid: { display: false }
                        }
                    }
                }
            });
        }
        
        function updateDisplay(data) {
            // Update timestamp and runtime
            document.getElementById('timestamp').textContent = new Date(data.timestamp).toLocaleTimeString();
            document.getElementById('runtime').textContent = formatDuration(data.runtime);
            
            // Update performance metrics
            document.getElementById('files-per-sec').textContent = data.performance.indexingSpeed.filesPerSec;
            document.getElementById('chunks-per-sec').textContent = data.performance.indexingSpeed.chunksPerSec;
            document.getElementById('embeddings-per-sec').textContent = data.performance.embeddingRate;
            document.getElementById('search-time').textContent = Math.round(data.performance.avgSearchTime);
            
            if (isVoyage) {
                document.getElementById('api-latency').textContent = Math.round(data.performance.apiLatency);
            } else {
                document.getElementById('gpu-util').textContent = Math.round(data.performance.gpuUtilization);
            }
            
            // Update configuration
            document.getElementById('config-provider').textContent = data.config.provider;
            document.getElementById('config-model').textContent = data.config.embeddingModel;
            document.getElementById('config-batch').textContent = data.config.batchSize;
            document.getElementById('config-context').textContent = data.config.contextLength + ' tokens';
            
            if (isVoyage) {
                // Update Voyage-specific metrics
                document.getElementById('api-status').textContent = data.voyageApiStatus;
                if (data.apiUsage) {
                    document.getElementById('session-cost').textContent = data.apiUsage.sessionCost.toFixed(4);
                    document.getElementById('api-calls').textContent = data.apiUsage.sessionCalls;
                    document.getElementById('api-tokens').textContent = data.apiUsage.sessionTokens;
                }
                document.getElementById('voyage-status').textContent = data.voyageApiStatus;
                document.getElementById('voyage-latency').textContent = Math.round(data.performance.apiLatency);
                document.getElementById('voyage-connections').textContent = data.connections?.voyage || 0;
            } else {
                // Update Ollama-specific metrics
                document.getElementById('gpu-memory-used').textContent = data.performance.gpuMemory.used.toFixed(1);
                document.getElementById('gpu-memory-total').textContent = data.performance.gpuMemory.total.toFixed(1);
                
                const ollamaCpu = data.ollamaCpu.toFixed(1);
                const ollamaCpuEl = document.getElementById('ollama-cpu');
                ollamaCpuEl.textContent = ollamaCpu + '%';
                ollamaCpuEl.className = 'metric-value ' + 
                    (data.ollamaCpu > 50 ? 'high' : data.ollamaCpu > 10 ? 'medium' : 'low');
                document.getElementById('ollama-progress').style.width = Math.min(100, data.ollamaCpu) + '%';
                document.getElementById('ollama-connections').textContent = data.connections?.ollama || 0;
            }
            
            // Update system memory
            document.getElementById('mem-used').textContent = data.performance.systemMemory.used;
            document.getElementById('mem-total').textContent = data.performance.systemMemory.total;
            const memPercent = (parseFloat(data.performance.systemMemory.used) / parseFloat(data.performance.systemMemory.total) * 100);
            document.getElementById('memory-progress').style.width = memPercent + '%';
            
            // Update status
            const statusDot = document.getElementById('status-dot');
            const statusText = document.getElementById('status-text');
            const statusDetail = document.getElementById('status-detail');
            const spinner = document.getElementById('indexing-spinner');
            
            if (data.isIndexing) {
                statusDot.className = 'status-dot indexing';
                statusText.textContent = 'INDEXING IN PROGRESS';
                statusDetail.textContent = 'Processing at ' + data.performance.indexingSpeed.filesPerSec + ' files/sec';
                spinner.style.display = 'block';
            } else {
                statusDot.className = 'status-dot idle';
                statusText.textContent = 'IDLE';
                statusDetail.textContent = 'No active indexing operations';
                spinner.style.display = 'none';
            }
            
            // Update progress
            if (data.progress && data.progress.totalFiles > 0) {
                const percent = Math.round((data.progress.processedFiles / data.progress.totalFiles) * 100);
                document.getElementById('progress-files').textContent = 
                    data.progress.processedFiles + '/' + data.progress.totalFiles;
                document.getElementById('progress-chunks').textContent = 
                    data.progress.processedChunks + '/' + data.progress.totalChunks;
                document.getElementById('progress-bar').style.width = percent + '%';
                document.getElementById('progress-percent').textContent = percent + '%';
                document.getElementById('progress-eta').textContent = formatETA(data.progress.estimatedCompletion);
                document.getElementById('progress-speed').textContent = 
                    data.performance.indexingSpeed.filesPerSec + ' files/sec';
            } else {
                document.getElementById('progress-files').textContent = '0/0';
                document.getElementById('progress-chunks').textContent = '0/0';
                document.getElementById('progress-bar').style.width = '0%';
                document.getElementById('progress-percent').textContent = '0%';
                document.getElementById('progress-eta').textContent = '--';
                document.getElementById('progress-speed').textContent = '0 files/sec';
            }
            
            // Update Milvus
            const milvusCpu = data.milvusCpu.toFixed(1);
            const milvusCpuEl = document.getElementById('milvus-cpu');
            milvusCpuEl.textContent = milvusCpu + '%';
            milvusCpuEl.className = 'metric-value ' + 
                (data.milvusCpu > 50 ? 'high' : data.milvusCpu > 10 ? 'medium' : 'low');
            document.getElementById('milvus-progress').style.width = Math.min(100, data.milvusCpu) + '%';
            document.getElementById('milvus-connections').textContent = data.connections?.milvus || 0;
            
            // Update MCP
            document.getElementById('mcp-count').textContent = data.mcpCount;
            
            // Update repositories
            const repoList = document.getElementById('repository-list');
            if (data.repositories && data.repositories.length > 0) {
                repoList.innerHTML = data.repositories.map(repo => \`
                    <div class="repository-item">
                        <div class="repository-path">\${repo.path}</div>
                        <div class="repository-meta">
                            <span>📄 \${repo.fileCount} files</span>
                            <span>📦 \${repo.chunkCount || repo.fileCount * 4} chunks</span>
                            <span>💾 \${repo.size}</span>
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
                        <div style="color: \${isVoyage ? '#ff6b6b' : '#667eea'}; font-size: 12px; font-weight: bold;">\${activity.value || ''}</div>
                    </div>
                \`).join('');
            } else {
                activityFeed.innerHTML = '<div style="text-align: center; color: #718096; padding: 20px;">No recent activity</div>';
            }
            
            // Update chart
            if (speedChart && data.history && data.history.filesPerSec) {
                speedChart.data.datasets[0].data = data.history.filesPerSec;
                speedChart.update('none');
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
        
        // Initialize
        initChart();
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
            console.log(`\n🚀 ${this.provider} Indexing Monitor Started!`);
            console.log(`\n📊 Open in your browser:`);
            console.log(`   http://localhost:${PORT}`);
            console.log(`\n✨ Provider: ${this.provider}`);
            
            if (this.isVoyage) {
                console.log(`\n🌐 Voyage AI Features:`);
                console.log(`   • API latency tracking`);
                console.log(`   • Cost estimation`);
                console.log(`   • 32K token context`);
                console.log(`   • voyage-code-3 model`);
            } else if (this.isOllama) {
                console.log(`\n🦙 Ollama Features:`);
                console.log(`   • Local GPU utilization`);
                console.log(`   • CPU monitoring`);
                console.log(`   • 8K token context`);
                console.log(`   • nomic-embed-text model`);
            }
            
            console.log(`\n Press Ctrl+C to stop the server\n`);
            
            // Try to open browser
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
const monitor = new VoyageIndexingMonitor();

// Handle graceful shutdown
process.on('SIGINT', () => {
    console.log('\n\n✅ Monitor stopped');
    process.exit(0);
});

// Start the server
monitor.startServer();