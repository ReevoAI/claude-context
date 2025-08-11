#!/usr/bin/env node

/**
 * Simple script to test MCP search performance without complex server management
 */

const { exec } = require('child_process');
const path = require('path');

function runMCPTool(toolName, args) {
    return new Promise((resolve, reject) => {
        const env = {
            ...process.env,
            EMBEDDING_PROVIDER: 'Ollama',
            OLLAMA_HOST: 'http://127.0.0.1:11434',
            OLLAMA_MODEL: 'nomic-embed-text',
            MILVUS_ADDRESS: '127.0.0.1:19530',
            SPLITTER_TYPE: 'ast'
        };

        const mcpPath = path.join(__dirname, 'packages/mcp/dist/index.js');
        const argsString = JSON.stringify(args);
        
        // Use echo to pipe JSON to the MCP server
        const cmd = `echo '{"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "${toolName}", "arguments": ${argsString}}}' | timeout 30 node ${mcpPath}`;
        
        console.log(`🔧 Running: ${toolName} with args:`, args);
        const startTime = Date.now();
        
        exec(cmd, { env, timeout: 30000 }, (error, stdout, stderr) => {
            const duration = Date.now() - startTime;
            
            if (error) {
                if (error.code === 'TIMEOUT') {
                    console.log(`❌ ${toolName} timed out after ${duration}ms`);
                    reject(new Error(`Tool ${toolName} timed out`));
                } else {
                    console.log(`❌ ${toolName} failed after ${duration}ms: ${error.message}`);
                    reject(error);
                }
                return;
            }
            
            console.log(`✅ ${toolName} completed in ${duration}ms`);
            console.log('📄 Output length:', stdout.length, 'characters');
            console.log('🔍 Stderr:', stderr.substring(0, 200) + (stderr.length > 200 ? '...' : ''));
            console.log('---');
            
            resolve({ stdout, stderr, duration });
        });
    });
}

async function testClearIndex(codebasePath) {
    console.log('\n🧹 Testing clear_index tool...');
    try {
        const result = await runMCPTool('clear_index', { path: codebasePath });
        return true;
    } catch (error) {
        console.log('Clear index failed:', error.message);
        return false;
    }
}

async function testIndexStatus(codebasePath) {
    console.log('\n📋 Testing get_indexing_status tool...');
    try {
        const result = await runMCPTool('get_indexing_status', { path: codebasePath });
        return true;
    } catch (error) {
        console.log('Status check failed:', error.message);
        return false;
    }
}

async function testIndexCodebase(codebasePath) {
    console.log('\n🔄 Testing index_codebase tool...');
    try {
        const result = await runMCPTool('index_codebase', { 
            path: codebasePath, 
            force: true,
            splitter: 'ast'
        });
        return true;
    } catch (error) {
        console.log('Index codebase failed:', error.message);
        return false;
    }
}

async function testSearchCode(codebasePath) {
    console.log('\n🔍 Testing search_code tool...');
    
    const queries = [
        'search functionality',
        'error handling', 
        'configuration'
    ];
    
    const results = [];
    
    for (const query of queries) {
        try {
            console.log(`   Testing query: "${query}"`);
            const result = await runMCPTool('search_code', { 
                path: codebasePath, 
                query: query,
                limit: 5
            });
            results.push({ query, success: true, duration: result.duration });
        } catch (error) {
            console.log(`   Query failed: ${error.message}`);
            results.push({ query, success: false, error: error.message });
        }
    }
    
    return results;
}

async function main() {
    const codebasePath = process.argv[2] || process.cwd();
    
    console.log('🧪 Simple MCP Tools Test');
    console.log('==========================');
    console.log(`Testing codebase: ${codebasePath}\n`);
    
    try {
        // Test tools in sequence
        await testIndexStatus(codebasePath);
        await testClearIndex(codebasePath);  // Clear problematic index first
        await testIndexStatus(codebasePath);
        await testIndexCodebase(codebasePath);  // Re-index with proper exclusions
        await testIndexStatus(codebasePath);
        const searchResults = await testSearchCode(codebasePath);
        
        console.log('\n📊 Search Performance Summary:');
        const successful = searchResults.filter(r => r.success);
        if (successful.length > 0) {
            const avgDuration = successful.reduce((sum, r) => sum + r.duration, 0) / successful.length;
            console.log(`✅ ${successful.length}/${searchResults.length} searches successful`);
            console.log(`⏱️  Average search time: ${Math.round(avgDuration)}ms`);
            
            if (avgDuration < 2000) {
                console.log('🎉 Search performance is good!');
            } else {
                console.log('⚠️  Search performance could be improved');
            }
        } else {
            console.log('❌ No successful searches');
        }
        
    } catch (error) {
        console.error('❌ Test failed:', error.message);
        process.exit(1);
    }
}

main().catch(console.error);