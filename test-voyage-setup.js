#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);

// Color codes for output
const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m'
};

async function testVoyageSetup() {
    console.log(`${colors.bright}${colors.blue}🚀 Voyage AI Configuration Test${colors.reset}`);
    console.log('='.repeat(50));
    console.log();

    // Check configuration file
    console.log(`${colors.cyan}📋 Checking Configuration...${colors.reset}`);
    const configPath = path.join(process.env.HOME, '.context', '.env');
    
    if (!fs.existsSync(configPath)) {
        console.log(`${colors.red}❌ Configuration file not found at ${configPath}${colors.reset}`);
        console.log(`${colors.yellow}Please create ~/.context/.env with your Voyage API configuration${colors.reset}`);
        return;
    }

    const config = fs.readFileSync(configPath, 'utf8');
    const lines = config.split('\n');
    
    let provider = '';
    let apiKey = '';
    let model = '';
    let batchSize = 100;
    
    lines.forEach(line => {
        if (line.includes('EMBEDDING_PROVIDER=')) {
            provider = line.split('=')[1].trim();
        }
        if (line.includes('VOYAGE_API_KEY=')) {
            apiKey = line.split('=')[1].trim();
        }
        if (line.includes('VOYAGE_MODEL=')) {
            model = line.split('=')[1].trim();
        }
        if (line.includes('EMBEDDING_BATCH_SIZE=')) {
            batchSize = parseInt(line.split('=')[1].trim()) || 100;
        }
    });

    console.log(`  Provider: ${colors.bright}${provider}${colors.reset}`);
    console.log(`  Model: ${colors.bright}${model || 'voyage-code-3 (default)'}${colors.reset}`);
    console.log(`  Batch Size: ${colors.bright}${batchSize}${colors.reset}`);
    console.log(`  API Key: ${apiKey ? colors.green + '✅ Configured' : colors.red + '❌ Not configured'}${colors.reset}`);
    console.log();

    if (provider !== 'VoyageAI') {
        console.log(`${colors.red}❌ Provider is not set to VoyageAI (current: ${provider})${colors.reset}`);
        console.log(`${colors.yellow}To switch to Voyage AI:${colors.reset}`);
        console.log(`  1. Edit ~/.context/.env`);
        console.log(`  2. Set EMBEDDING_PROVIDER=VoyageAI`);
        console.log(`  3. Add VOYAGE_API_KEY=your-api-key`);
        console.log(`  4. Add VOYAGE_MODEL=voyage-code-3`);
        console.log();
        console.log(`${colors.cyan}Or copy the prepared config:${colors.reset}`);
        console.log(`  cp ~/.context/.env.voyage ~/.context/.env`);
        return;
    }

    if (!apiKey || apiKey === 'your-voyage-api-key-here') {
        console.log(`${colors.red}❌ Valid Voyage API key not configured${colors.reset}`);
        console.log(`${colors.yellow}Please add your actual API key to ~/.context/.env${colors.reset}`);
        return;
    }

    // Test API connection
    console.log(`${colors.cyan}🔌 Testing Voyage AI API Connection...${colors.reset}`);
    
    // Create a simple test script to verify the API
    const testScript = `
const https = require('https');

const testPayload = JSON.stringify({
    input: "function hello() { return 'world'; }",
    model: "${model || 'voyage-code-3'}",
    input_type: "document"
});

const options = {
    hostname: 'api.voyageai.com',
    port: 443,
    path: '/v1/embeddings',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ${apiKey}',
        'Content-Length': testPayload.length
    }
};

const req = https.request(options, (res) => {
    let data = '';
    
    res.on('data', (chunk) => {
        data += chunk;
    });
    
    res.on('end', () => {
        try {
            const response = JSON.parse(data);
            if (response.data && response.data[0] && response.data[0].embedding) {
                console.log('SUCCESS');
                console.log('Model: ' + response.model);
                console.log('Dimensions: ' + response.data[0].embedding.length);
                console.log('Usage tokens: ' + response.usage.total_tokens);
            } else if (response.error) {
                console.log('ERROR: ' + response.error.message);
            } else {
                console.log('ERROR: Invalid response structure');
            }
        } catch (e) {
            console.log('ERROR: ' + e.message);
        }
    });
});

req.on('error', (e) => {
    console.log('ERROR: ' + e.message);
});

req.write(testPayload);
req.end();
`;

    fs.writeFileSync('/tmp/test-voyage.js', testScript);
    
    try {
        const { stdout } = await execPromise('node /tmp/test-voyage.js');
        const lines = stdout.trim().split('\n');
        
        if (lines[0] === 'SUCCESS') {
            console.log(`${colors.green}✅ Voyage AI API connection successful!${colors.reset}`);
            console.log(`  Model: ${colors.bright}${lines[1].split(': ')[1]}${colors.reset}`);
            console.log(`  Embedding dimensions: ${colors.bright}${lines[2].split(': ')[1]}${colors.reset}`);
            console.log(`  Tokens used: ${colors.bright}${lines[3].split(': ')[1]}${colors.reset}`);
        } else {
            console.log(`${colors.red}❌ API Error: ${lines.join(' ')}${colors.reset}`);
        }
    } catch (error) {
        console.log(`${colors.red}❌ Failed to connect to Voyage AI API${colors.reset}`);
        console.log(`  Error: ${error.message}`);
    }
    
    console.log();

    // Check MCP configuration
    console.log(`${colors.cyan}🔧 Checking MCP Configuration...${colors.reset}`);
    
    try {
        const { stdout } = await execPromise('claude mcp list 2>/dev/null | grep claude-context');
        if (stdout.includes('claude-context')) {
            console.log(`${colors.green}✅ claude-context MCP server is configured${colors.reset}`);
            
            // Check if it's using Voyage
            if (stdout.includes('VoyageAI') || stdout.includes('VOYAGE')) {
                console.log(`${colors.green}✅ MCP is configured to use Voyage AI${colors.reset}`);
            } else {
                console.log(`${colors.yellow}⚠️  MCP might still be using Ollama${colors.reset}`);
                console.log(`${colors.cyan}To update MCP to use Voyage:${colors.reset}`);
                console.log(`  claude mcp remove claude-context`);
                console.log(`  claude mcp add claude-context \\`);
                console.log(`    -e EMBEDDING_PROVIDER=VoyageAI \\`);
                console.log(`    -e VOYAGE_API_KEY=your-api-key \\`);
                console.log(`    -e VOYAGE_MODEL=voyage-code-3 \\`);
                console.log(`    -e MILVUS_ADDRESS=127.0.0.1:19530 \\`);
                console.log(`    -- npx @zilliz/claude-context-mcp@latest`);
            }
        } else {
            console.log(`${colors.yellow}⚠️  claude-context MCP server not found${colors.reset}`);
        }
    } catch (error) {
        console.log(`${colors.yellow}⚠️  Could not check MCP configuration${colors.reset}`);
    }
    
    console.log();

    // Performance comparison
    console.log(`${colors.cyan}📊 Expected Performance Improvements:${colors.reset}`);
    console.log(`  ${colors.green}✅${colors.reset} Code search accuracy: +13-17% vs OpenAI`);
    console.log(`  ${colors.green}✅${colors.reset} Context length: 32K tokens (4x nomic-embed-text)`);
    console.log(`  ${colors.green}✅${colors.reset} Specialized for 300+ programming languages`);
    console.log(`  ${colors.yellow}⚠️${colors.reset}  API latency: ~100-200ms per request`);
    console.log(`  ${colors.yellow}⚠️${colors.reset}  Cost: Pay-per-use API pricing`);
    
    console.log();
    console.log(`${colors.bright}${colors.green}✨ Voyage Setup Test Complete!${colors.reset}`);
    
    // Cleanup
    try {
        fs.unlinkSync('/tmp/test-voyage.js');
    } catch (e) {}
}

// Run the test
testVoyageSetup().catch(console.error);