#!/usr/bin/env node

/**
 * Check MCP state discrepancy between snapshot and actual data
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SNAPSHOT_PATH = path.join(process.env.HOME, '.context', 'mcp-codebase-snapshot.json');
const MERKLE_DIR = path.join(process.env.HOME, '.context', 'merkle');

console.log('🔍 MCP State Checker\n');

// Check snapshot
console.log('📄 Snapshot File:');
console.log(`   Path: ${SNAPSHOT_PATH}`);

if (fs.existsSync(SNAPSHOT_PATH)) {
    try {
        const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
        console.log(`   Status: ✅ Exists`);
        console.log(`   Indexed: ${snapshot.indexedCodebases?.length || 0} codebases`);
        console.log(`   Indexing: ${snapshot.indexingCodebases?.length || 0} codebases`);
        
        if (snapshot.indexedCodebases?.length > 0) {
            console.log('\n   Codebases in snapshot:');
            snapshot.indexedCodebases.forEach(cb => {
                console.log(`     • ${cb}`);
            });
        }
    } catch (e) {
        console.log(`   Status: ⚠️  Corrupted`);
        console.log(`   Error: ${e.message}`);
    }
} else {
    console.log(`   Status: ❌ Not found`);
}

// Check merkle directory
console.log('\n📂 Merkle Directory:');
console.log(`   Path: ${MERKLE_DIR}`);

if (fs.existsSync(MERKLE_DIR)) {
    const files = fs.readdirSync(MERKLE_DIR);
    const indexFiles = files.filter(f => f.endsWith('.json') && f !== '.path_mapping.json');
    
    console.log(`   Status: ✅ Exists`);
    console.log(`   Index files: ${indexFiles.length}`);
    
    if (indexFiles.length > 0) {
        console.log('\n   Index files found:');
        
        // Try to resolve paths
        let pathMapping = {};
        const mappingFile = path.join(MERKLE_DIR, '.path_mapping.json');
        if (fs.existsSync(mappingFile)) {
            try {
                pathMapping = JSON.parse(fs.readFileSync(mappingFile, 'utf8'));
            } catch (e) {}
        }
        
        indexFiles.forEach(file => {
            const hash = file.replace('.json', '');
            const shortHash = hash.substring(0, 12);
            let repoPath = pathMapping[hash] || 'Unknown';
            
            // Try common paths
            if (repoPath === 'Unknown') {
                const testPaths = [
                    '/Users/xinzhuventures.com/projects/adhoc/claude-context',
                    '/Users/xinzhuventures.com/projects/salestech-be',
                    process.cwd()
                ];
                
                for (const testPath of testPaths) {
                    if (crypto.createHash('md5').update(testPath).digest('hex') === hash) {
                        repoPath = testPath;
                        break;
                    }
                }
            }
            
            const stats = fs.statSync(path.join(MERKLE_DIR, file));
            const size = (stats.size / 1024).toFixed(1);
            
            console.log(`     • ${shortHash}... (${size}KB) → ${repoPath}`);
        });
    }
} else {
    console.log(`   Status: ❌ Not found`);
}

// Check for discrepancy
console.log('\n📊 Discrepancy Check:');

let hasDiscrepancy = false;

if (!fs.existsSync(SNAPSHOT_PATH) && fs.existsSync(MERKLE_DIR)) {
    const indexFiles = fs.readdirSync(MERKLE_DIR).filter(f => f.endsWith('.json') && f !== '.path_mapping.json');
    if (indexFiles.length > 0) {
        console.log('   ⚠️  Merkle data exists but snapshot is missing!');
        console.log('   This will cause "codebase not indexed" errors.');
        hasDiscrepancy = true;
    }
}

if (fs.existsSync(SNAPSHOT_PATH)) {
    try {
        const snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
        if (snapshot.indexedCodebases?.length === 0 && fs.existsSync(MERKLE_DIR)) {
            const indexFiles = fs.readdirSync(MERKLE_DIR).filter(f => f.endsWith('.json') && f !== '.path_mapping.json');
            if (indexFiles.length > 0) {
                console.log('   ⚠️  Snapshot is empty but merkle data exists!');
                console.log('   This will cause "codebase not indexed" errors.');
                hasDiscrepancy = true;
            }
        }
    } catch (e) {}
}

if (!hasDiscrepancy) {
    console.log('   ✅ No obvious discrepancies detected');
}

console.log('\n💡 Actions:');
if (hasDiscrepancy) {
    console.log('   Run: node fix-mcp-snapshot.js');
    console.log('   This will sync the snapshot with actual indexed data');
} else {
    console.log('   Everything looks good!');
    console.log('   If still having issues, try: node fix-mcp-snapshot.js');
}