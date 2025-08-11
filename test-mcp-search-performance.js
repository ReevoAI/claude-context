#!/usr/bin/env node

/**
 * Test MCP search performance by directly calling the MCP tools
 * This helps identify where the slowness comes from
 */

const { exec, spawn } = require('child_process');
const path = require('path');

// Environment setup for MCP server
const mcpEnv = {
    ...process.env,
    EMBEDDING_PROVIDER: 'Ollama',
    OLLAMA_HOST: 'http://127.0.0.1:11434',
    OLLAMA_MODEL: 'nomic-embed-text',
    MILVUS_ADDRESS: '127.0.0.1:19530',
    SPLITTER_TYPE: 'ast'
};

class MCPTestRunner {
    constructor() {
        this.mcpProcess = null;
        this.requestId = 1;
    }

    async startMCPServer() {
        console.log('🚀 Starting MCP server for testing...');
        
        const mcpPath = path.join(__dirname, 'packages/mcp/dist/index.js');
        
        this.mcpProcess = spawn('node', [mcpPath], {
            env: mcpEnv,
            stdio: ['pipe', 'pipe', 'inherit']
        });

        // Wait for server to initialize
        return new Promise((resolve, reject) => {
            let initTimeout = setTimeout(() => {
                reject(new Error('MCP server initialization timeout'));
            }, 10000);

            this.mcpProcess.stdout.on('data', (data) => {
                const output = data.toString();
                if (output.includes('"method":"notifications/initialized"')) {
                    clearTimeout(initTimeout);
                    console.log('✅ MCP server initialized');
                    resolve();
                }
            });

            this.mcpProcess.on('error', (error) => {
                clearTimeout(initTimeout);
                reject(error);
            });
        });
    }

    async sendMCPRequest(method, params = {}) {
        return new Promise((resolve, reject) => {
            const request = {
                jsonrpc: "2.0",
                id: this.requestId++,
                method: method,
                params: params
            };

            const requestStr = JSON.stringify(request) + '\n';
            
            let responseData = '';
            let timeout = setTimeout(() => {
                reject(new Error(`Request timeout for ${method}`));
            }, 30000);

            const onData = (data) => {
                responseData += data.toString();
                
                // Look for complete JSON response
                const lines = responseData.split('\n');
                for (const line of lines) {
                    if (line.trim() && line.includes('"id":' + request.id)) {
                        clearTimeout(timeout);
                        this.mcpProcess.stdout.removeListener('data', onData);
                        
                        try {
                            const response = JSON.parse(line);
                            if (response.error) {
                                reject(new Error(response.error.message || 'MCP Error'));
                            } else {
                                resolve(response.result);
                            }
                        } catch (parseError) {
                            reject(new Error('Failed to parse MCP response: ' + parseError.message));
                        }
                        return;
                    }
                }
            };

            this.mcpProcess.stdout.on('data', onData);
            this.mcpProcess.stdin.write(requestStr);
        });
    }

    async testSearchPerformance(codebasePath, queries) {
        console.log('\n📊 Testing MCP Search Performance');
        console.log('=================================\n');

        const results = [];

        for (const query of queries) {
            console.log(`🔍 Testing query: "${query}"`);
            
            const startTime = Date.now();
            
            try {
                const result = await this.sendMCPRequest('tools/call', {
                    name: 'search_code',
                    arguments: {
                        path: codebasePath,
                        query: query,
                        limit: 10
                    }
                });
                
                const endTime = Date.now();
                const duration = endTime - startTime;
                
                console.log(`   ⏱️  Duration: ${duration}ms`);
                console.log(`   📄 Results: ${result.content?.[0]?.text?.split('\\n').length || 0} lines`);
                console.log('');
                
                results.push({
                    query,
                    duration,
                    success: true,
                    resultCount: result.content?.[0]?.text?.split('\\n').length || 0
                });
                
            } catch (error) {
                const endTime = Date.now();
                const duration = endTime - startTime;
                
                console.log(`   ❌ Error: ${error.message}`);
                console.log(`   ⏱️  Duration: ${duration}ms`);
                console.log('');
                
                results.push({
                    query,
                    duration,
                    success: false,
                    error: error.message
                });
            }
        }
        
        return results;
    }

    async analyzeResults(results) {
        console.log('📊 Search Performance Analysis');
        console.log('===============================\n');
        
        const successfulResults = results.filter(r => r.success);
        
        if (successfulResults.length === 0) {
            console.log('❌ No successful searches to analyze');
            return;
        }
        
        const durations = successfulResults.map(r => r.duration);
        const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
        const minDuration = Math.min(...durations);
        const maxDuration = Math.max(...durations);
        
        console.log(`Average search time: ${Math.round(avgDuration)}ms`);
        console.log(`Fastest search: ${minDuration}ms`);
        console.log(`Slowest search: ${maxDuration}ms`);
        console.log(`Success rate: ${successfulResults.length}/${results.length} (${Math.round(successfulResults.length/results.length*100)}%)`);
        
        console.log('\nDetailed Results:');
        console.log('Query'.padEnd(40) + 'Duration'.padEnd(12) + 'Results');
        console.log('-'.repeat(65));
        
        results.forEach(result => {
            const queryTrunc = result.query.length > 35 ? result.query.substring(0, 35) + '...' : result.query;
            const duration = result.success ? `${result.duration}ms` : 'ERROR';
            const resultCount = result.success ? result.resultCount.toString() : result.error;
            
            console.log(queryTrunc.padEnd(40) + duration.padEnd(12) + resultCount);
        });
        
        // Performance assessment
        console.log('\n🎯 Performance Assessment:');
        if (avgDuration < 1000) {
            console.log('✅ Search performance is good (< 1 second average)');
        } else if (avgDuration < 3000) {
            console.log('⚠️  Search performance is acceptable (1-3 seconds average)');
        } else {
            console.log('❌ Search performance is slow (> 3 seconds average)');
            console.log('\n🔍 Potential issues to investigate:');
            console.log('   - Milvus database performance');
            console.log('   - Embedding generation speed');
            console.log('   - Index size or fragmentation');
            console.log('   - Network latency to services');
        }
    }

    async checkIndexingStatus(codebasePath) {
        console.log('📋 Checking indexing status...');
        
        try {
            const result = await this.sendMCPRequest('tools/call', {
                name: 'get_indexing_status',
                arguments: {
                    path: codebasePath
                }
            });
            
            console.log('✅ Indexing status:', result.content?.[0]?.text || 'Unknown');
            return true;
            
        } catch (error) {
            console.log('❌ Failed to check indexing status:', error.message);
            return false;
        }
    }

    async cleanup() {
        if (this.mcpProcess) {
            console.log('🧹 Cleaning up MCP server...');
            this.mcpProcess.kill('SIGTERM');
            
            // Wait for process to exit
            return new Promise((resolve) => {
                this.mcpProcess.on('exit', () => {
                    console.log('✅ MCP server stopped');
                    resolve();
                });
                
                // Force kill if it doesn't exit gracefully
                setTimeout(() => {
                    if (this.mcpProcess && !this.mcpProcess.killed) {
                        this.mcpProcess.kill('SIGKILL');
                    }
                    resolve();
                }, 5000);
            });
        }
    }
}

async function main() {
    const codebasePath = process.argv[2] || process.cwd();
    
    console.log('🧪 MCP Search Performance Test');
    console.log('===============================');
    console.log(`Testing codebase: ${codebasePath}\n`);
    
    const testRunner = new MCPTestRunner();
    
    try {
        // Start MCP server
        await testRunner.startMCPServer();
        
        // Check if codebase is indexed
        const isIndexed = await testRunner.checkIndexingStatus(codebasePath);
        
        if (!isIndexed) {
            console.log('⚠️  Codebase may not be indexed. Search performance will be poor.');
            console.log('   Consider running: make index-local first');
        }
        
        // Define test queries
        const queries = [
            'search functionality',
            'error handling',
            'configuration settings',
            'database connection',
            'API endpoints',
            'authentication system',
            'file handling',
            'performance optimization'
        ];
        
        // Test search performance
        const results = await testRunner.testSearchPerformance(codebasePath, queries);
        
        // Analyze results
        await testRunner.analyzeResults(results);
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
        process.exit(1);
    } finally {
        await testRunner.cleanup();
    }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
    console.log('\n🛑 Test interrupted, cleaning up...');
    process.exit(0);
});

main().catch(console.error);