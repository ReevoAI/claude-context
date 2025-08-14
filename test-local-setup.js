#!/usr/bin/env node

// Test script for local claude-context setup
// This tests Ollama + Local Milvus configuration

const http = require('http');

async function testOllama() {
    console.log('🧪 Testing Ollama...');
    
    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 11434,
            path: '/api/embeddings',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => {
                data += chunk;
            });
            res.on('end', () => {
                if (res.statusCode === 200) {
                    const response = JSON.parse(data);
                    console.log('✅ Ollama is working!');
                    console.log(`   Model: nomic-embed-text`);
                    console.log(`   Embedding dimensions: ${response.embedding ? response.embedding.length : 'N/A'}`);
                    resolve(true);
                } else {
                    console.log('❌ Ollama test failed:', res.statusCode);
                    resolve(false);
                }
            });
        });

        req.on('error', (e) => {
            console.log('❌ Cannot connect to Ollama:', e.message);
            console.log('   Make sure Ollama is running: brew services start ollama');
            resolve(false);
        });

        const postData = JSON.stringify({
            model: 'nomic-embed-text',
            prompt: 'test embedding'
        });

        req.write(postData);
        req.end();
    });
}

async function testMilvus() {
    console.log('\n🧪 Testing Milvus...');
    
    return new Promise((resolve) => {
        const options = {
            hostname: 'localhost',
            port: 9091,
            path: '/healthz',
            method: 'GET'
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => {
                data += chunk;
            });
            res.on('end', () => {
                if (res.statusCode === 200 && data.trim() === 'OK') {
                    console.log('✅ Milvus is healthy!');
                    console.log(`   Address: 127.0.0.1:19530`);
                    console.log(`   Health endpoint: http://localhost:9091/healthz`);
                    resolve(true);
                } else {
                    console.log('❌ Milvus health check failed');
                    resolve(false);
                }
            });
        });

        req.on('error', (e) => {
            console.log('❌ Cannot connect to Milvus:', e.message);
            console.log('   Make sure Milvus is running: docker compose up -d');
            resolve(false);
        });

        req.end();
    });
}

async function checkEnvConfig() {
    console.log('\n🔧 Environment Configuration:');
    
    // Check local .env.local
    const fs = require('fs');
    const path = require('path');
    
    const localEnvPath = path.join(__dirname, '.env.local');
    const globalEnvPath = path.join(process.env.HOME, '.context', '.env');
    
    if (fs.existsSync(localEnvPath)) {
        console.log('✅ Local .env.local file found');
        const content = fs.readFileSync(localEnvPath, 'utf8');
        if (content.includes('EMBEDDING_PROVIDER=Ollama')) {
            console.log('   ✓ Configured for Ollama');
        }
        if (content.includes('MILVUS_ADDRESS=127.0.0.1:19530')) {
            console.log('   ✓ Configured for local Milvus');
        }
    } else {
        console.log('⚠️  No local .env.local file found');
    }
    
    if (fs.existsSync(globalEnvPath)) {
        console.log('✅ Global ~/.context/.env file found');
    } else {
        console.log('ℹ️  No global config file (optional)');
    }
}

async function main() {
    console.log('🚀 Claude Context Local Setup Test');
    console.log('===================================\n');
    
    const ollamaOk = await testOllama();
    const milvusOk = await testMilvus();
    await checkEnvConfig();
    
    console.log('\n📊 Summary:');
    if (ollamaOk && milvusOk) {
        console.log('✅ All services are running correctly!');
        console.log('\n🎉 Your local setup is ready to use!');
        console.log('\nNext steps:');
        console.log('1. Run the example: pnpm example:basic');
        console.log('2. Or integrate with Claude Code (see instructions below)');
    } else {
        console.log('⚠️  Some services need attention');
        if (!ollamaOk) {
            console.log('\nTo fix Ollama:');
            console.log('  brew services start ollama');
            console.log('  ollama pull nomic-embed-text');
        }
        if (!milvusOk) {
            console.log('\nTo fix Milvus:');
            console.log('  cd milvus-local');
            console.log('  docker compose up -d');
        }
    }
}

main().catch(console.error);