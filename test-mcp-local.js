#!/usr/bin/env node

// Test script to verify MCP is using local configuration
// This checks that the MCP server environment variables are properly set

const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

async function checkMCPConfig() {
    console.log('🔍 Checking MCP Configuration in Claude...\n');
    
    const claudeConfigPath = path.join(process.env.HOME, '.claude.json');
    
    if (!fs.existsSync(claudeConfigPath)) {
        console.log('❌ Claude config file not found at ~/.claude.json');
        return false;
    }
    
    try {
        const config = JSON.parse(fs.readFileSync(claudeConfigPath, 'utf8'));
        // Check both possible locations for MCP servers
        const mcpServers = config.mcpServers || config.globalMcpServers || {};
        
        if (!mcpServers['claude-context']) {
            console.log('❌ claude-context MCP server not found in configuration');
            console.log('   Run: make add-to-claude');
            return false;
        }
        
        const contextConfig = mcpServers['claude-context'];
        const env = contextConfig.env || {};
        
        console.log('📋 MCP Server Configuration:');
        console.log('   Command:', contextConfig.command, contextConfig.args?.join(' '));
        console.log('\n🔧 Environment Variables:');
        
        // Check for local configuration
        const expectedVars = {
            'EMBEDDING_PROVIDER': 'Ollama',
            'OLLAMA_HOST': 'http://127.0.0.1:11434',
            'OLLAMA_MODEL': 'nomic-embed-text',
            'MILVUS_ADDRESS': '127.0.0.1:19530',
            'SPLITTER_TYPE': 'ast'
        };
        
        let allCorrect = true;
        
        for (const [key, expectedValue] of Object.entries(expectedVars)) {
            const actualValue = env[key];
            if (actualValue === expectedValue) {
                console.log(`   ✅ ${key}: ${actualValue}`);
            } else if (actualValue) {
                console.log(`   ⚠️  ${key}: ${actualValue} (expected: ${expectedValue})`);
                allCorrect = false;
            } else {
                console.log(`   ❌ ${key}: not set (expected: ${expectedValue})`);
                allCorrect = false;
            }
        }
        
        // Check for any cloud-related variables that shouldn't be there
        if (env['OPENAI_API_KEY']) {
            console.log(`   ⚠️  OPENAI_API_KEY is set (not needed for local setup)`);
        }
        if (env['MILVUS_TOKEN']) {
            console.log(`   ℹ️  MILVUS_TOKEN is set: ${env['MILVUS_TOKEN']}`);
        }
        
        console.log('\n📊 Summary:');
        if (allCorrect) {
            console.log('✅ MCP is correctly configured for local setup!');
            console.log('   - Using Ollama for embeddings (no OpenAI needed)');
            console.log('   - Using local Milvus (no Zilliz Cloud needed)');
            return true;
        } else {
            console.log('⚠️  MCP configuration needs updating');
            console.log('\nTo fix, run:');
            console.log('   make reconfigure-claude');
            return false;
        }
        
    } catch (error) {
        console.log('❌ Error reading Claude config:', error.message);
        return false;
    }
}

async function testMCPConnection() {
    console.log('\n🧪 Testing MCP Server Connection...\n');
    
    return new Promise((resolve) => {
        exec('claude mcp list', (error, stdout, stderr) => {
            if (error) {
                console.log('❌ Failed to check MCP servers:', error.message);
                resolve(false);
                return;
            }
            
            if (stdout.includes('claude-context') && stdout.includes('✓ Connected')) {
                console.log('✅ MCP server is connected and healthy');
                resolve(true);
            } else if (stdout.includes('claude-context')) {
                console.log('⚠️  MCP server is configured but not connected');
                console.log('   Try restarting Claude Code');
                resolve(false);
            } else {
                console.log('❌ MCP server not found');
                console.log('   Run: make add-to-claude');
                resolve(false);
            }
        });
    });
}

async function main() {
    console.log('🚀 Claude Context MCP Local Configuration Test');
    console.log('==============================================\n');
    
    const configOk = await checkMCPConfig();
    const connectionOk = await testMCPConnection();
    
    console.log('\n🎯 Final Result:');
    if (configOk && connectionOk) {
        console.log('✅ MCP is properly configured for local setup and connected!');
        console.log('\nYou can now use Claude Code with:');
        console.log('  - Local Ollama embeddings (no API keys needed)');
        console.log('  - Local Milvus database (no cloud services)');
        console.log('\nTry these commands in Claude Code:');
        console.log('  - "Index this codebase"');
        console.log('  - "Search for [your query]"');
    } else {
        console.log('⚠️  MCP needs configuration or reconnection');
        console.log('\nQuick fixes:');
        console.log('  1. Run: make reconfigure-claude');
        console.log('  2. Restart Claude Code');
        console.log('  3. Run: make test-mcp');
    }
}

main().catch(console.error);