#!/usr/bin/env node

/**
 * Fix MCP snapshot discrepancy by syncing with actual Milvus collections
 * This resolves the "codebase not indexed" error when data actually exists
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Paths
const SNAPSHOT_PATH = path.join(process.env.HOME, '.context', 'mcp-codebase-snapshot.json');
const MERKLE_DIR = path.join(process.env.HOME, '.context', 'merkle');

console.log('🔧 MCP Snapshot Fixer\n');
console.log(`Snapshot file: ${SNAPSHOT_PATH}`);
console.log(`Merkle directory: ${MERKLE_DIR}\n`);

// Step 1: Check current snapshot
let snapshot = { indexedCodebases: [], indexingCodebases: [] };
if (fs.existsSync(SNAPSHOT_PATH)) {
    try {
        snapshot = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
        console.log('📄 Current snapshot:');
        console.log(`  - Indexed: ${snapshot.indexedCodebases.length} codebases`);
        console.log(`  - Indexing: ${snapshot.indexingCodebases.length} codebases`);
        
        if (snapshot.indexedCodebases.length > 0) {
            console.log('\n  Indexed codebases:');
            snapshot.indexedCodebases.forEach(cb => console.log(`    • ${cb}`));
        }
    } catch (e) {
        console.log('⚠️  Snapshot file exists but is corrupted');
    }
} else {
    console.log('❌ No snapshot file found');
}

// Step 2: Check actual indexed data in merkle directory
console.log('\n📂 Checking actual indexed data...');
const actualIndexed = [];

if (fs.existsSync(MERKLE_DIR)) {
    const files = fs.readdirSync(MERKLE_DIR).filter(f => f.endsWith('.json') && f !== '.path_mapping.json');
    
    // Load path mapping if exists
    let pathMapping = {};
    const mappingFile = path.join(MERKLE_DIR, '.path_mapping.json');
    if (fs.existsSync(mappingFile)) {
        try {
            pathMapping = JSON.parse(fs.readFileSync(mappingFile, 'utf8'));
        } catch (e) {}
    }
    
    // Process each merkle file
    files.forEach(file => {
        const hash = file.replace('.json', '');
        let repoPath = pathMapping[hash];
        
        // Try to determine path if not in mapping
        if (!repoPath) {
            // Common paths to check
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
        
        if (repoPath) {
            actualIndexed.push(repoPath);
            console.log(`  ✓ Found indexed: ${repoPath}`);
        } else {
            console.log(`  ? Found indexed: Unknown (hash: ${hash.substring(0, 12)}...)`);
        }
    });
}

console.log(`\n📊 Summary:`);
console.log(`  - Snapshot says: ${snapshot.indexedCodebases.length} indexed`);
console.log(`  - Actually found: ${actualIndexed.length} indexed`);

// Step 3: Fix discrepancies
const missing = actualIndexed.filter(p => !snapshot.indexedCodebases.includes(p));
const extra = snapshot.indexedCodebases.filter(p => !actualIndexed.includes(p));

if (missing.length > 0) {
    console.log(`\n⚠️  Missing from snapshot (will add):`);
    missing.forEach(p => console.log(`    + ${p}`));
}

if (extra.length > 0) {
    console.log(`\n⚠️  Extra in snapshot (will remove):`);
    extra.forEach(p => console.log(`    - ${p}`));
}

// Step 4: Apply fixes
if (missing.length > 0 || extra.length > 0) {
    console.log('\n🔧 Applying fixes...');
    
    // Update snapshot
    snapshot.indexedCodebases = actualIndexed;
    snapshot.indexingCodebases = []; // Clear any stuck indexing states
    
    // Backup old snapshot
    if (fs.existsSync(SNAPSHOT_PATH)) {
        const backupPath = SNAPSHOT_PATH + '.backup-' + Date.now();
        fs.copyFileSync(SNAPSHOT_PATH, backupPath);
        console.log(`  📋 Backed up old snapshot to: ${backupPath}`);
    }
    
    // Write new snapshot
    fs.mkdirSync(path.dirname(SNAPSHOT_PATH), { recursive: true });
    fs.writeFileSync(SNAPSHOT_PATH, JSON.stringify(snapshot, null, 2));
    console.log(`  ✅ Updated snapshot file`);
    
    console.log('\n✨ Snapshot fixed! MCP search should now work correctly.');
} else {
    console.log('\n✅ No discrepancies found - snapshot is already correct');
}

// Step 5: Show final state
console.log('\n📄 Final snapshot state:');
console.log(`  - Indexed: ${snapshot.indexedCodebases.length} codebases`);
console.log(`  - Indexing: ${snapshot.indexingCodebases.length} codebases`);

if (snapshot.indexedCodebases.length > 0) {
    console.log('\n  Indexed codebases:');
    snapshot.indexedCodebases.forEach(cb => console.log(`    • ${cb}`));
}

console.log('\n💡 Tips:');
console.log('  - Run "make test-mcp" to test MCP search');
console.log('  - Restart Claude Code if MCP was already running');
console.log('  - The backup file can be restored if needed');