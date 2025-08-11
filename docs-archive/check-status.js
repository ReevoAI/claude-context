#!/usr/bin/env node

// Comprehensive status checker for claude-context local setup
// Shows: Ollama status, Milvus status, indexed repositories, and current activity

const http = require('http');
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
    gray: '\x1b[90m'
};

function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

async function checkOllamaStatus() {
    console.log(`\n${colors.bright}🦙 Ollama Status${colors.reset}`);
    console.log('═══════════════════════════════════════');
    
    return new Promise((resolve) => {
        // Check if Ollama is running
        const options = {
            hostname: '127.0.0.1',
            port: 11434,
            path: '/api/tags',
            method: 'GET'
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                if (res.statusCode === 200) {
                    console.log(`${colors.green}✅ Status: Running${colors.reset}`);
                    console.log(`📍 Endpoint: http://127.0.0.1:11434`);
                    
                    try {
                        const response = JSON.parse(data);
                        const models = response.models || [];
                        
                        console.log(`\n📦 Installed Models (${models.length}):`);
                        
                        const embeddingModels = ['nomic-embed-text', 'mxbai-embed-large', 'all-minilm'];
                        models.forEach(model => {
                            const isEmbedding = embeddingModels.some(em => model.name.includes(em));
                            if (isEmbedding) {
                                const size = formatBytes(model.size);
                                console.log(`   ${colors.green}●${colors.reset} ${model.name} (${size}) - ${colors.cyan}Embedding Model${colors.reset}`);
                                if (model.name.includes('nomic-embed-text')) {
                                    console.log(`     ${colors.gray}└─ Currently configured for claude-context${colors.reset}`);
                                }
                            }
                        });
                        
                        // Show other models if any
                        const otherModels = models.filter(m => !embeddingModels.some(em => m.name.includes(em)));
                        if (otherModels.length > 0) {
                            console.log(`\n   Other models:`);
                            otherModels.forEach(model => {
                                const size = formatBytes(model.size);
                                console.log(`   ○ ${model.name} (${size})`);
                            });
                        }
                    } catch (e) {
                        console.log(`${colors.yellow}⚠️  Could not parse model list${colors.reset}`);
                    }
                    resolve(true);
                } else {
                    console.log(`${colors.red}❌ Status: Not responding${colors.reset}`);
                    resolve(false);
                }
            });
        });

        req.on('error', () => {
            console.log(`${colors.red}❌ Status: Not Running${colors.reset}`);
            console.log(`${colors.gray}   Run: make start-ollama${colors.reset}`);
            resolve(false);
        });

        req.end();
    });
}

async function checkMilvusStatus() {
    console.log(`\n${colors.bright}🗄️  Milvus Status${colors.reset}`);
    console.log('═══════════════════════════════════════');
    
    return new Promise((resolve) => {
        const options = {
            hostname: 'localhost',
            port: 9091,
            path: '/healthz',
            method: 'GET'
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => { data += chunk; });
            res.on('end', () => {
                if (res.statusCode === 200 && data.trim() === 'OK') {
                    console.log(`${colors.green}✅ Status: Healthy${colors.reset}`);
                    console.log(`📍 Endpoint: 127.0.0.1:19530`);
                    console.log(`🔍 Health Check: http://localhost:9091/healthz`);
                    console.log(`📊 MinIO Console: http://localhost:9001 (minioadmin/minioadmin)`);
                    
                    // Check Docker containers
                    exec('docker compose -f milvus-local/docker-compose.yml ps --format json 2>/dev/null', (error, stdout) => {
                        if (!error && stdout) {
                            console.log(`\n📦 Containers:`);
                            const lines = stdout.trim().split('\n');
                            lines.forEach(line => {
                                try {
                                    const container = JSON.parse(line);
                                    const status = container.State === 'running' ? `${colors.green}●${colors.reset}` : `${colors.red}○${colors.reset}`;
                                    console.log(`   ${status} ${container.Service}: ${container.Status || container.State}`);
                                } catch (e) {
                                    // Fallback to simple output
                                }
                            });
                        }
                        resolve(true);
                    });
                } else {
                    console.log(`${colors.red}❌ Status: Not Healthy${colors.reset}`);
                    console.log(`${colors.gray}   Run: make start-milvus${colors.reset}`);
                    resolve(false);
                }
            });
        });

        req.on('error', () => {
            console.log(`${colors.red}❌ Status: Not Running${colors.reset}`);
            console.log(`${colors.gray}   Run: make start-milvus${colors.reset}`);
            resolve(false);
        });

        req.end();
    });
}

async function checkIndexedRepositories() {
    console.log(`\n${colors.bright}📚 Indexed Repositories${colors.reset}`);
    console.log('═══════════════════════════════════════');
    
    const merkleDir = path.join(process.env.HOME, '.context', 'merkle');
    
    if (!fs.existsSync(merkleDir)) {
        console.log(`${colors.gray}No repositories indexed yet${colors.reset}`);
        return;
    }
    
    // Helper to find repository path from hash
    const findRepoPath = (hash) => {
        // Try to find the path that generates this hash
        const crypto = require('crypto');
        
        // Common locations to check
        const possiblePaths = [
            process.cwd(),
            path.join(process.env.HOME, 'projects'),
            path.join(process.env.HOME, 'Documents'),
            path.join(process.env.HOME, 'repos'),
            '/Users/xinzhuventures.com/projects/adhoc/claude-context' // Current known path
        ];
        
        // Check if current directory matches
        const currentHash = crypto.createHash('md5').update(process.cwd()).digest('hex');
        if (currentHash === hash) {
            return process.cwd();
        }
        
        // Check known path
        for (const basePath of possiblePaths) {
            if (fs.existsSync(basePath)) {
                const testHash = crypto.createHash('md5').update(basePath).digest('hex');
                if (testHash === hash) {
                    return basePath;
                }
            }
        }
        
        return null;
    };
    
    try {
        const files = fs.readdirSync(merkleDir);
        const jsonFiles = files.filter(f => f.endsWith('.json'));
        
        if (jsonFiles.length === 0) {
            console.log(`${colors.gray}No repositories indexed yet${colors.reset}`);
            return;
        }
        
        console.log(`Found ${colors.cyan}${jsonFiles.length}${colors.reset} indexed repository(ies):\n`);
        
        jsonFiles.forEach((file, index) => {
            const filePath = path.join(merkleDir, file);
            try {
                const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                const stats = fs.statSync(filePath);
                const hash = file.replace('.json', '');
                
                // Try to determine the repository path
                let repoPath = data.rootPath || findRepoPath(hash);
                if (!repoPath) {
                    // If we still can't find it, check if the current project matches
                    const crypto = require('crypto');
                    const testPath = '/Users/xinzhuventures.com/projects/adhoc/claude-context';
                    const testHash = crypto.createHash('md5').update(testPath).digest('hex');
                    if (testHash === hash) {
                        repoPath = testPath;
                    } else {
                        repoPath = `Unknown (hash: ${hash.substring(0, 8)}...)`;
                    }
                }
                
                // Count files from fileHashes array
                let fileCount = 0;
                if (data.fileHashes && Array.isArray(data.fileHashes)) {
                    fileCount = data.fileHashes.length;
                } else if (data.fileCount) {
                    fileCount = data.fileCount;
                }
                
                console.log(`${index + 1}. ${colors.bright}${repoPath}${colors.reset}`);
                console.log(`   📁 Hash: ${colors.gray}${hash.substring(0, 12)}...${colors.reset}`);
                console.log(`   📊 Files: ${colors.cyan}${fileCount}${colors.reset}`);
                console.log(`   🔄 Last indexed: ${colors.gray}${stats.mtime.toLocaleString()}${colors.reset}`);
                
                // Show some indexed file examples if available
                if (data.fileHashes && Array.isArray(data.fileHashes)) {
                    const exampleFiles = data.fileHashes.slice(0, 3);
                    if (exampleFiles.length > 0) {
                        console.log(`   📄 Example files:`);
                        exampleFiles.forEach(f => {
                            // Handle both array format [path, hash] and object format {path: ..., hash: ...}
                            const fileName = Array.isArray(f) ? f[0] : (f.path || f);
                            console.log(`      ${colors.gray}• ${fileName}${colors.reset}`);
                        });
                        if (data.fileHashes.length > 3) {
                            console.log(`      ${colors.gray}• ... and ${data.fileHashes.length - 3} more${colors.reset}`);
                        }
                    }
                }
                console.log('');
            } catch (e) {
                console.log(`   ${colors.red}⚠️  Error reading index file: ${file}${colors.reset}`);
            }
        });
        
        console.log(`${colors.gray}Tip: To clear all indexes, run: make clean-index${colors.reset}`);
        
    } catch (e) {
        console.log(`${colors.red}Error reading index directory${colors.reset}`);
    }
}

async function checkCurrentActivity() {
    console.log(`\n${colors.bright}📊 System Activity${colors.reset}`);
    console.log('═══════════════════════════════════════');
    
    // Check Ollama activity
    const checkOllamaActivity = () => {
        return new Promise((resolve) => {
            exec('ps aux | grep ollama | grep -v grep', (error, stdout) => {
                if (!error && stdout) {
                    const lines = stdout.trim().split('\n');
                    const ollamaProcesses = lines.filter(line => line.includes('ollama'));
                    if (ollamaProcesses.length > 0) {
                        console.log(`\n${colors.cyan}Ollama Processes:${colors.reset}`);
                        // Check CPU usage
                        exec("ps aux | grep 'ollama serve' | grep -v grep | awk '{print $3}'", (err, cpu) => {
                            if (!err && cpu) {
                                const cpuUsage = parseFloat(cpu.trim());
                                if (cpuUsage > 5) {
                                    console.log(`   ${colors.yellow}● Active${colors.reset} - CPU: ${cpuUsage.toFixed(1)}%`);
                                } else {
                                    console.log(`   ${colors.green}● Idle${colors.reset} - CPU: ${cpuUsage.toFixed(1)}%`);
                                }
                            }
                            resolve();
                        });
                    } else {
                        console.log(`\n${colors.gray}Ollama: No processes found${colors.reset}`);
                        resolve();
                    }
                } else {
                    resolve();
                }
            });
        });
    };
    
    // Check Docker/Milvus activity
    const checkMilvusActivity = () => {
        return new Promise((resolve) => {
            exec('docker stats --no-stream --format "table {{.Container}}\t{{.CPUPerc}}\t{{.MemUsage}}" 2>/dev/null | grep milvus', 
                (error, stdout) => {
                if (!error && stdout) {
                    console.log(`\n${colors.cyan}Milvus Containers:${colors.reset}`);
                    const lines = stdout.trim().split('\n');
                    lines.forEach(line => {
                        if (line.includes('milvus')) {
                            const parts = line.split(/\s+/);
                            const name = parts[0];
                            const cpu = parts[1];
                            const mem = parts[2] + ' ' + (parts[3] || '');
                            console.log(`   ${colors.green}●${colors.reset} ${name}: CPU ${cpu}, Mem ${mem}`);
                        }
                    });
                } else {
                    console.log(`\n${colors.gray}Milvus: No activity data available${colors.reset}`);
                }
                resolve();
            });
        });
    };
    
    await checkOllamaActivity();
    await checkMilvusActivity();
    
    // Check disk usage
    const contextDir = path.join(process.env.HOME, '.context');
    if (fs.existsSync(contextDir)) {
        exec(`du -sh ${contextDir} 2>/dev/null`, (error, stdout) => {
            if (!error && stdout) {
                const size = stdout.split('\t')[0];
                console.log(`\n${colors.cyan}Storage Usage:${colors.reset}`);
                console.log(`   ~/.context: ${size}`);
            }
        });
    }
}

async function checkEnvironmentConfig() {
    console.log(`\n${colors.bright}⚙️  Environment Configuration${colors.reset}`);
    console.log('═══════════════════════════════════════');
    
    // Check global config
    const globalConfigPath = path.join(process.env.HOME, '.context', '.env');
    if (fs.existsSync(globalConfigPath)) {
        console.log(`${colors.green}✅ Global config found${colors.reset}: ~/.context/.env`);
        const config = fs.readFileSync(globalConfigPath, 'utf8');
        const lines = config.split('\n').filter(l => l && !l.startsWith('#'));
        lines.slice(0, 5).forEach(line => {
            const [key, value] = line.split('=');
            if (key && value) {
                console.log(`   ${colors.gray}${key}=${value}${colors.reset}`);
            }
        });
    } else {
        console.log(`${colors.yellow}⚠️  No global config found${colors.reset}`);
    }
    
    // Check local config
    const localConfigPath = path.join(process.cwd(), '.env.local');
    if (fs.existsSync(localConfigPath)) {
        console.log(`\n${colors.green}✅ Local config found${colors.reset}: .env.local`);
    }
}

async function main() {
    console.log(`${colors.bright}${colors.blue}╔══════════════════════════════════════════════╗${colors.reset}`);
    console.log(`${colors.bright}${colors.blue}║     Claude Context - System Status Check      ║${colors.reset}`);
    console.log(`${colors.bright}${colors.blue}╚══════════════════════════════════════════════╝${colors.reset}`);
    
    const ollamaOk = await checkOllamaStatus();
    const milvusOk = await checkMilvusStatus();
    await checkIndexedRepositories();
    await checkCurrentActivity();
    await checkEnvironmentConfig();
    
    // Summary
    console.log(`\n${colors.bright}📈 Overall Status${colors.reset}`);
    console.log('═══════════════════════════════════════');
    
    if (ollamaOk && milvusOk) {
        console.log(`${colors.green}✅ All systems operational${colors.reset}`);
        console.log(`\n${colors.gray}Quick commands:${colors.reset}`);
        console.log(`  make status     - Quick status check`);
        console.log(`  make logs       - View recent logs`);
        console.log(`  make test-mcp   - Test MCP connection`);
    } else {
        console.log(`${colors.yellow}⚠️  Some services need attention${colors.reset}`);
        console.log(`\n${colors.gray}To fix:${colors.reset}`);
        if (!ollamaOk) console.log(`  make start-ollama   - Start Ollama`);
        if (!milvusOk) console.log(`  make start-milvus   - Start Milvus`);
        console.log(`  make doctor         - Run diagnostics`);
    }
    
    console.log(`\n${colors.gray}Timestamp: ${new Date().toLocaleString()}${colors.reset}`);
}

// Run with interval if --watch flag is provided
if (process.argv.includes('--watch')) {
    console.clear();
    main().then(() => {
        setInterval(() => {
            console.clear();
            main();
        }, 5000); // Refresh every 5 seconds
    });
} else {
    main().catch(console.error);
}