#!/usr/bin/env node

/**
 * Performance test script for claude-context indexing and search
 * Tests different batch sizes and measures embedding generation speed
 */

const http = require('http');

async function testOllamaPerformance() {
    console.log('🧪 Testing Ollama Embedding Performance\n');
    
    const testText = "This is a test sentence for measuring embedding performance with various batch sizes.";
    const batchSizes = [1, 5, 10, 20, 50, 100];
    const results = [];
    
    for (const batchSize of batchSizes) {
        console.log(`📊 Testing batch size: ${batchSize}`);
        
        // Prepare batch data
        const inputs = Array(batchSize).fill(0).map((_, i) => `${testText} Item ${i + 1}`);
        
        const startTime = Date.now();
        
        try {
            const response = await makeOllamaRequest({
                model: 'nomic-embed-text',
                input: inputs
            });
            
            const endTime = Date.now();
            const duration = endTime - startTime;
            const tokensPerSecond = Math.round((batchSize * 20) / (duration / 1000)); // Rough estimation
            const embeddingsPerSecond = Math.round(batchSize / (duration / 1000));
            
            console.log(`   ⏱️  Duration: ${duration}ms`);
            console.log(`   🚀 Embeddings/sec: ${embeddingsPerSecond}`);
            console.log(`   📈 Est. tokens/sec: ${tokensPerSecond}\n`);
            
            results.push({
                batchSize,
                duration,
                embeddingsPerSecond,
                tokensPerSecond,
                avgTimePerEmbedding: duration / batchSize
            });
            
        } catch (error) {
            console.log(`   ❌ Error: ${error.message}\n`);
            results.push({
                batchSize,
                duration: null,
                embeddingsPerSecond: 0,
                tokensPerSecond: 0,
                error: error.message
            });
        }
        
        // Brief delay between tests
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    return results;
}

async function makeOllamaRequest(data) {
    return new Promise((resolve, reject) => {
        const postData = JSON.stringify(data);
        
        const options = {
            hostname: '127.0.0.1',
            port: 11434,
            path: '/api/embed',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        };
        
        const req = http.request(options, (res) => {
            let responseData = '';
            
            res.on('data', (chunk) => {
                responseData += chunk;
            });
            
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(responseData);
                    if (parsed.error) {
                        reject(new Error(parsed.error));
                    } else {
                        resolve(parsed);
                    }
                } catch (error) {
                    reject(new Error(`Failed to parse response: ${error.message}`));
                }
            });
        });
        
        req.on('error', (error) => {
            reject(error);
        });
        
        req.setTimeout(30000, () => {
            req.abort();
            reject(new Error('Request timeout'));
        });
        
        req.write(postData);
        req.end();
    });
}

async function analyzeResults(results) {
    console.log('📊 Performance Analysis\n');
    console.log('Batch Size | Duration | Embeddings/sec | Avg per embedding');
    console.log('-----------|----------|---------------|------------------');
    
    let bestPerformance = { batchSize: 0, embeddingsPerSecond: 0 };
    let bestEfficiency = { batchSize: 0, avgTimePerEmbedding: Infinity };
    
    results.forEach(result => {
        if (result.error) {
            console.log(`${result.batchSize.toString().padStart(10)} | ERROR    | ${result.error}`);
            return;
        }
        
        const duration = `${result.duration}ms`.padStart(8);
        const embedsPerSec = result.embeddingsPerSecond.toString().padStart(13);
        const avgTime = `${Math.round(result.avgTimePerEmbedding)}ms`.padStart(16);
        
        console.log(`${result.batchSize.toString().padStart(10)} | ${duration} | ${embedsPerSec} | ${avgTime}`);
        
        // Track best performance
        if (result.embeddingsPerSecond > bestPerformance.embeddingsPerSecond) {
            bestPerformance = result;
        }
        
        if (result.avgTimePerEmbedding < bestEfficiency.avgTimePerEmbedding) {
            bestEfficiency = result;
        }
    });
    
    console.log('\n🏆 Recommendations:');
    console.log(`   Best throughput: Batch size ${bestPerformance.batchSize} (${bestPerformance.embeddingsPerSecond} embeddings/sec)`);
    console.log(`   Best efficiency: Batch size ${bestEfficiency.batchSize} (${Math.round(bestEfficiency.avgTimePerEmbedding)}ms per embedding)`);
    
    // Recommend optimal batch size
    const optimalBatchSize = findOptimalBatchSize(results);
    console.log(`   Recommended batch size: ${optimalBatchSize}`);
    
    return { bestPerformance, bestEfficiency, optimalBatchSize };
}

function findOptimalBatchSize(results) {
    // Find the batch size with the best balance of throughput and efficiency
    let bestScore = 0;
    let optimalSize = 1;
    
    results.forEach(result => {
        if (result.error) return;
        
        // Score based on throughput with penalty for too high latency
        const throughputScore = result.embeddingsPerSecond;
        const latencyPenalty = Math.max(0, (result.avgTimePerEmbedding - 100) / 10); // Penalty for >100ms per embedding
        const score = throughputScore - latencyPenalty;
        
        if (score > bestScore) {
            bestScore = score;
            optimalSize = result.batchSize;
        }
    });
    
    return optimalSize;
}

async function checkSystemLoad() {
    console.log('🖥️  System Load Analysis\n');
    
    const { exec } = require('child_process');
    
    return new Promise((resolve) => {
        exec('uptime', (error, stdout, stderr) => {
            if (error) {
                console.log('Unable to check system load');
                resolve();
                return;
            }
            
            const loadMatch = stdout.match(/load averages?: ([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);
            if (loadMatch) {
                const [, load1, load5, load15] = loadMatch;
                console.log(`Load averages: ${load1} (1min), ${load5} (5min), ${load15} (15min)`);
                
                const load1Num = parseFloat(load1);
                if (load1Num > 8) {
                    console.log('⚠️  High system load detected - this may impact performance');
                    console.log('   Consider closing other applications or waiting for lower load');
                } else if (load1Num > 4) {
                    console.log('⚠️  Moderate system load - may cause some performance impact');
                } else {
                    console.log('✅ System load looks good for performance testing');
                }
            }
            
            console.log();
            resolve();
        });
    });
}

async function main() {
    console.log('🚀 Claude Context Performance Diagnostic Tool');
    console.log('==============================================\n');
    
    await checkSystemLoad();
    
    console.log('This test will measure Ollama embedding performance with different batch sizes.');
    console.log('The results will help optimize EMBEDDING_BATCH_SIZE for your system.\n');
    
    const results = await testOllamaPerformance();
    const analysis = await analyzeResults(results);
    
    console.log('\n💡 Performance Tuning Tips:');
    console.log('   1. Update ~/.context/.env with optimal EMBEDDING_BATCH_SIZE');
    console.log('   2. Monitor system load during indexing');
    console.log('   3. Consider using a smaller model if speed is more important than accuracy');
    console.log('   4. Ensure Ollama is using GPU acceleration (check with `ollama ps`)');
    
    console.log('\n🔧 Environment Configuration:');
    console.log(`   Current batch size: ${process.env.EMBEDDING_BATCH_SIZE || '100 (default)'}`);
    console.log(`   Recommended: ${analysis.optimalBatchSize}`);
    
    if (analysis.optimalBatchSize !== parseInt(process.env.EMBEDDING_BATCH_SIZE || '100')) {
        console.log('\n   To update:');
        console.log(`   echo "EMBEDDING_BATCH_SIZE=${analysis.optimalBatchSize}" >> ~/.context/.env`);
    }
}

main().catch(console.error);