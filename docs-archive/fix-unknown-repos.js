#!/usr/bin/env node

// Utility to fix "Unknown" repository paths in claude-context indexes
// This script helps identify and map repository hashes to their actual paths

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');

const merkleDir = path.join(process.env.HOME, '.context', 'merkle');
const mappingFile = path.join(merkleDir, '.path_mapping.json');

console.log('🔍 Claude Context - Repository Path Fixer');
console.log('=========================================\n');

// Load existing mapping
let pathMapping = {};
if (fs.existsSync(mappingFile)) {
    pathMapping = JSON.parse(fs.readFileSync(mappingFile, 'utf8'));
    console.log(`✅ Loaded existing mapping with ${Object.keys(pathMapping).length} entries\n`);
} else {
    console.log('📝 Creating new path mapping file\n');
}

// Find all merkle files
const merkleFiles = fs.readdirSync(merkleDir)
    .filter(f => f.endsWith('.json') && !f.startsWith('.'));

console.log(`Found ${merkleFiles.length} indexed repositories:\n`);

// Check each merkle file
merkleFiles.forEach((file, index) => {
    const hash = file.replace('.json', '');
    const filePath = path.join(merkleDir, file);
    const stats = fs.statSync(filePath);
    
    console.log(`${index + 1}. Hash: ${hash}`);
    
    // Check if we already know this path
    if (pathMapping[hash]) {
        console.log(`   ✅ Path: ${pathMapping[hash]}`);
    } else {
        console.log(`   ❓ Path: Unknown`);
        
        // Try to find the path
        const foundPath = findRepositoryPath(hash);
        if (foundPath) {
            console.log(`   ✨ Found: ${foundPath}`);
            pathMapping[hash] = foundPath;
        } else {
            // Try to get hints from the merkle file
            try {
                const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
                const fileCount = data.fileHashes ? data.fileHashes.length : 0;
                console.log(`   📊 Contains ${fileCount} files`);
                console.log(`   🕐 Last modified: ${stats.mtime.toLocaleString()}`);
                
                // Show sample files to help identify
                if (data.fileHashes && data.fileHashes.length > 0) {
                    console.log('   📄 Sample files:');
                    data.fileHashes.slice(0, 5).forEach(f => {
                        const fileName = Array.isArray(f) ? f[0] : (f.path || f);
                        console.log(`      • ${fileName}`);
                    });
                }
            } catch (e) {}
        }
    }
    console.log('');
});

// Save updated mapping
fs.writeFileSync(mappingFile, JSON.stringify(pathMapping, null, 2));
console.log(`\n💾 Saved mapping to ${mappingFile}`);

// Function to search for repository path
function findRepositoryPath(hash) {
    const homeDir = process.env.HOME;
    const searchPaths = [
        // Common project locations
        path.join(homeDir, 'projects'),
        path.join(homeDir, 'Documents'),
        path.join(homeDir, 'Desktop'),
        path.join(homeDir, 'Downloads'),
        path.join(homeDir, 'repos'),
        path.join(homeDir, 'workspace'),
        path.join(homeDir, 'dev'),
        path.join(homeDir, 'code'),
        path.join(homeDir, 'src'),
        path.join(homeDir, 'github'),
        path.join(homeDir, 'gitlab'),
        // Specific known locations
        '/Users/xinzhuventures.com/projects',
        '/Users/xinzhuventures.com/projects/adhoc',
        '/Users/xinzhuventures.com/projects/salestech-be',
        // Current directory
        process.cwd()
    ];
    
    for (const searchPath of searchPaths) {
        if (!fs.existsSync(searchPath)) continue;
        
        // Check if this path itself matches
        const pathHash = crypto.createHash('md5').update(searchPath).digest('hex');
        if (pathHash === hash) {
            return searchPath;
        }
        
        // Check subdirectories (one level deep)
        try {
            if (fs.statSync(searchPath).isDirectory()) {
                const entries = fs.readdirSync(searchPath, { withFileTypes: true });
                for (const entry of entries) {
                    if (entry.isDirectory()) {
                        const fullPath = path.join(searchPath, entry.name);
                        const subHash = crypto.createHash('md5').update(fullPath).digest('hex');
                        if (subHash === hash) {
                            return fullPath;
                        }
                    }
                }
            }
        } catch (e) {
            // Permission denied or other errors - skip
        }
    }
    
    return null;
}

// Interactive mode to manually specify paths
console.log('\n📝 Manual Path Entry');
console.log('--------------------');
console.log('If you know the path for any "Unknown" repositories above,');
console.log('you can manually add them to the mapping.\n');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function askForPath() {
    rl.question('Enter a repository hash (or "done" to finish): ', (inputHash) => {
        if (inputHash.toLowerCase() === 'done' || inputHash === '') {
            rl.close();
            saveAndExit();
            return;
        }
        
        // Check if this hash exists
        const fullHash = merkleFiles.find(f => f.startsWith(inputHash));
        if (!fullHash) {
            console.log('❌ Hash not found. Please enter a valid hash.\n');
            askForPath();
            return;
        }
        
        const hash = fullHash.replace('.json', '');
        
        rl.question(`Enter the full path for ${hash}: `, (inputPath) => {
            if (inputPath && fs.existsSync(inputPath)) {
                // Verify this is the correct path
                const testHash = crypto.createHash('md5').update(inputPath).digest('hex');
                if (testHash === hash) {
                    pathMapping[hash] = inputPath;
                    console.log(`✅ Verified and saved: ${inputPath}\n`);
                } else {
                    console.log(`⚠️  Warning: Path doesn't match hash.`);
                    console.log(`   Expected: ${hash}`);
                    console.log(`   Got: ${testHash}`);
                    console.log(`   Saving anyway as user-specified path.\n`);
                    pathMapping[hash] = inputPath;
                }
            } else {
                console.log('❌ Path does not exist. Skipping.\n');
            }
            askForPath();
        });
    });
}

function saveAndExit() {
    fs.writeFileSync(mappingFile, JSON.stringify(pathMapping, null, 2));
    console.log(`\n✅ Mapping saved with ${Object.keys(pathMapping).length} entries`);
    console.log('📍 Path mapping file: ~/.context/merkle/.path_mapping.json');
    console.log('\nRepositories will now show correct paths in the monitor!');
    process.exit(0);
}

// Start interactive mode
console.log('Press Enter to skip manual entry, or enter a hash to map it.\n');
askForPath();