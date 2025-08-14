#!/usr/bin/env node

/**
 * Test actual indexing speed with claude-context
 */

const path = require('path');

async function testIndexingSpeed() {
    console.log('🚀 Testing Claude Context Indexing Speed\n');
    
    const testDir = path.join(__dirname, 'test-indexing-perf');
    console.log(`Test directory: ${testDir}\n`);
    
    try {
        // Import and create context instance
        const { Context } = require('./packages/core/dist/index.js');
        const { MilvusVectorDatabase } = require('./packages/core/dist/index.js');
        const { OllamaEmbedding } = require('./packages/core/dist/index.js');
        
        // Create instances
        console.log('🔧 Creating embedding and vector database instances...');
        const embedding = new OllamaEmbedding({
            model: 'nomic-embed-text',
            host: 'http://127.0.0.1:11434'
        });
        
        const vectorDb = new MilvusVectorDatabase({
            address: '127.0.0.1:19530'
        });
        
        const context = new Context({
            embedding,
            vectorDatabase: vectorDb
        });
        
        console.log('✅ Instances created successfully\n');
        
        // Clear any existing index first
        console.log('🧹 Clearing any existing index...');
        try {
            await context.clearIndex(testDir);
        } catch (error) {
            // Index might not exist, which is fine
            console.log('   No existing index found');
        }
        
        // Test indexing with progress tracking
        console.log('⏱️  Starting indexing test...\n');
        const startTime = Date.now();
        
        let lastProgress = { percentage: 0, phase: '' };
        const result = await context.indexCodebase(testDir, (progress) => {
            if (progress.percentage !== lastProgress.percentage || progress.phase !== lastProgress.phase) {
                console.log(`   ${progress.phase}: ${progress.percentage}% (${progress.current}/${progress.total})`);
                lastProgress = progress;
            }
        });
        
        const endTime = Date.now();
        const duration = endTime - startTime;
        
        console.log('\n📊 Indexing Results:');
        console.log(`   Duration: ${duration}ms (${(duration/1000).toFixed(2)}s)`);
        console.log(`   Files indexed: ${result.indexedFiles}`);
        console.log(`   Chunks created: ${result.totalChunks}`);
        console.log(`   Status: ${result.status}`);
        
        if (result.indexedFiles > 0) {
            const avgTimePerFile = duration / result.indexedFiles;
            const avgTimePerChunk = duration / result.totalChunks;
            console.log(`   Avg time per file: ${avgTimePerFile.toFixed(2)}ms`);
            console.log(`   Avg time per chunk: ${avgTimePerChunk.toFixed(2)}ms`);
        }
        
        // Test search speed
        console.log('\n🔍 Testing search speed...');
        const searchStartTime = Date.now();
        const searchResults = await context.semanticSearch(testDir, 'test function process data', 5);
        const searchEndTime = Date.now();
        const searchDuration = searchEndTime - searchStartTime;
        
        console.log(`   Search duration: ${searchDuration}ms`);
        console.log(`   Results found: ${searchResults.length}`);
        
        if (searchResults.length > 0) {
            console.log(`   Top result score: ${searchResults[0].score?.toFixed(4) || 'N/A'}`);
            console.log(`   Top result file: ${searchResults[0].relativePath}`);
        }
        
        // Clean up
        console.log('\n🧹 Cleaning up test index...');
        await context.clearIndex(testDir);
        
        return {
            indexingDuration: duration,
            filesIndexed: result.indexedFiles,
            chunksCreated: result.totalChunks,
            searchDuration,
            searchResults: searchResults.length
        };
        
    } catch (error) {
        console.error('❌ Error during indexing test:', error.message);
        console.error('Stack trace:', error.stack);
        return null;
    }
}

async function analyzePerformance(result) {
    if (!result) {
        console.log('\n❌ No performance data to analyze');
        return;
    }
    
    console.log('\n📈 Performance Analysis:');
    
    const { indexingDuration, filesIndexed, chunksCreated, searchDuration, searchResults } = result;
    
    // Indexing performance
    if (filesIndexed > 0) {
        const filesPerSecond = (filesIndexed / (indexingDuration / 1000)).toFixed(2);
        const chunksPerSecond = (chunksCreated / (indexingDuration / 1000)).toFixed(2);
        
        console.log(`   Indexing rate: ${filesPerSecond} files/sec, ${chunksPerSecond} chunks/sec`);
        
        // Performance categories
        if (parseFloat(filesPerSecond) > 5) {
            console.log('   ✅ Excellent indexing performance');
        } else if (parseFloat(filesPerSecond) > 2) {
            console.log('   👍 Good indexing performance');
        } else if (parseFloat(filesPerSecond) > 0.5) {
            console.log('   ⚠️  Moderate indexing performance');
        } else {
            console.log('   ❌ Slow indexing performance - investigate bottlenecks');
        }
    }
    
    // Search performance
    if (searchDuration < 100) {
        console.log('   ✅ Excellent search performance');
    } else if (searchDuration < 500) {
        console.log('   👍 Good search performance');
    } else if (searchDuration < 1000) {
        console.log('   ⚠️  Moderate search performance');
    } else {
        console.log('   ❌ Slow search performance - investigate bottlenecks');
    }
    
    console.log('\n💡 Recommendations:');
    
    if (indexingDuration / filesIndexed > 2000) {
        console.log('   - Consider reducing EMBEDDING_BATCH_SIZE for faster feedback');
        console.log('   - Check if system load is too high');
        console.log('   - Verify Ollama is using GPU acceleration');
    }
    
    if (searchDuration > 500) {
        console.log('   - Check Milvus configuration and indexing parameters');
        console.log('   - Verify network connectivity to Milvus');
    }
    
    const estimatedLargeProjectTime = (indexingDuration / filesIndexed) * 1000 / 1000 / 60; // minutes for 1000 files
    console.log(`   - Estimated time for 1000 files: ~${estimatedLargeProjectTime.toFixed(1)} minutes`);
}

async function main() {
    console.log('🚀 Claude Context Indexing Performance Test');
    console.log('==========================================\n');
    
    const result = await testIndexingSpeed();
    await analyzePerformance(result);
    
    console.log('\n🔧 Tips for optimization:');
    console.log('   1. Monitor `ollama ps` to ensure GPU usage');
    console.log('   2. Check system load with `top` during indexing');
    console.log('   3. Adjust EMBEDDING_BATCH_SIZE in ~/.context/.env');
    console.log('   4. Consider using a smaller/faster model for development');
    console.log('   5. Close unnecessary applications to reduce system load');
}

main().catch(console.error);