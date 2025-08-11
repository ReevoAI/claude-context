# Fixing "Unknown" Repository Paths

## The Problem

When you index a repository with claude-context, it creates a merkle tree file named with the MD5 hash of the repository path. However:
- The original path is NOT stored in the merkle file
- If indexed from a different location or with relative paths, the hash won't match expected paths
- This results in "Unknown" repositories in status displays

## Understanding the Hash System

### How Hashes are Created
```python
import hashlib
repo_path = "/full/path/to/repository"
hash = hashlib.md5(repo_path.encode()).hexdigest()
# Result: "fe40780ed50a98be5ca685bb290e3191"
```

### File Storage
```
~/.context/merkle/
├── fe40780ed50a98be5ca685bb290e3191.json  # claude-context repo
├── fceb5b15c990589750118cdf76440937.json  # Unknown repo
└── .path_mapping.json                      # Path resolution mapping
```

## Solutions

### 1. Quick Fix - Clean Unknown Indexes
```bash
# Remove all unknown/orphaned indexes
make clean-unknown-index

# Or remove ALL indexes and start fresh
make clean-index
```

### 2. Identify Unknown Repositories
```bash
# Run the repository fixer tool
make fix-unknown-repos
```

This will:
- List all indexed repositories
- Show which ones are unknown
- Display sample files to help identify them
- Allow manual path entry

### 3. Manual Path Mapping

Edit `~/.context/merkle/.path_mapping.json`:
```json
{
  "fe40780ed50a98be5ca685bb290e3191": "/Users/name/projects/my-repo",
  "fceb5b15c990589750118cdf76440937": "/Users/name/projects/another-repo"
}
```

### 4. Find Repository by Hash

To find what path creates a specific hash:
```bash
# Check a specific path
echo -n "/path/to/check" | md5

# Search for a hash
python3 -c "
import hashlib
target = 'fceb5b15c990589750118cdf76440937'
path = '/your/repo/path'
hash = hashlib.md5(path.encode()).hexdigest()
if hash == target:
    print('Match found!')
"
```

## Prevention

### Always Index from Absolute Paths

**Good:**
```bash
cd /Users/name/projects/my-repo
claude
# "Index this codebase"
```

**Bad:**
```bash
cd ~/projects
claude
# Navigate to subdirectory
# "Index ./my-repo"  <- Creates unknown hash
```

### Re-index After Moving Repositories

If you move a repository:
1. Clear the old index: `make clean-index`
2. Re-index from the new location

## Troubleshooting Commands

### Check Current Indexes
```bash
# See all indexed repositories with paths
make status-index

# Check with web monitor
make monitor-indexing-full
# Open http://localhost:3456
```

### Identify Unknown Repository Contents
```bash
# Look at files in unknown index
cat ~/.context/merkle/[hash].json | python3 -c "
import json, sys
data = json.load(sys.stdin)
files = data.get('fileHashes', [])[:10]
for f in files:
    print(f[0] if isinstance(f, list) else f)
"
```

### Clean Specific Index
```bash
# Remove a specific index by hash
rm ~/.context/merkle/fceb5b15c990589750118cdf76440937.json
```

## Common Scenarios

### Scenario 1: "Unknown repository" in monitor
**Cause**: Repository was indexed from a different path or using relative paths

**Fix**:
1. Run `make fix-unknown-repos` to identify it
2. Either map the path or remove it
3. Re-index if needed

### Scenario 2: Multiple indexes for same repository
**Cause**: Repository indexed from different locations

**Fix**:
1. `make clean-index` to remove all
2. Re-index from consistent location

### Scenario 3: Old indexes from deleted repositories
**Cause**: Repository was deleted but index remains

**Fix**:
1. `make clean-unknown-index` to remove orphaned indexes
2. Or `make clean-index` to start fresh

## Best Practices

1. **Always use absolute paths** when indexing
2. **Start Claude Code from the repository root**
3. **Check indexes regularly** with `make status-index`
4. **Clean old indexes** periodically
5. **Use path mapping** for frequently used repositories

## Path Mapping File Structure

Location: `~/.context/merkle/.path_mapping.json`

```json
{
  "hash1": "/absolute/path/to/repo1",
  "hash2": "/absolute/path/to/repo2",
  "hash3": "Description for unknown repo"
}
```

This file:
- Maps MD5 hashes to repository paths
- Persists across sessions
- Used by all monitoring tools
- Can be manually edited

## Summary

The "Unknown" repository issue occurs because:
- ✅ **Fixed**: Merkle files don't store original paths
- ✅ **Fixed**: We now use a mapping file to resolve paths
- ✅ **Fixed**: Monitoring tools check multiple locations
- ✅ **Fixed**: Manual tools help identify and fix unknowns

Use these commands to manage:
```bash
make fix-unknown-repos     # Identify and fix
make clean-unknown-index   # Remove unknowns
make clean-index          # Start fresh
make status-index         # Check current state
```