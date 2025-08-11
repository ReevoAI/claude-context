# 📚 Index Update Guide for Claude Context

## When to Update Your Index

### Automatic Detection (What claude-context handles)
claude-context uses **Merkle trees** to detect changes efficiently:
- ✅ Modified files are automatically detected
- ✅ Only changed files are re-indexed (incremental updates)
- ✅ New files are added to the index
- ✅ Deleted files are removed from the index

## Update Strategies

### 1. **Incremental Update (Recommended)** 🚀
**When:** After regular code changes (daily/weekly)
**How:** Just re-run the index command in Claude

```bash
# In your project directory
claude

# Then ask Claude:
"Update the index for this codebase"
# or
"Re-index this project"
```

**What happens:**
- Merkle tree compares file hashes
- Only changed files get new embeddings
- Much faster than full re-index
- Preserves unchanged embeddings

### 2. **Full Re-index** 🔄
**When:** Major refactoring, switching embedding providers, or index corruption
**How:** Clear the index first, then re-index

```bash
# Clear the specific project's index
rm ~/.context/merkle/[your-project-hash].json

# Or clear ALL indexes (nuclear option)
make clean-index

# Then in Claude:
"Index this codebase from scratch"
```

### 3. **Automatic Updates with Git Hooks** 🎯
Set up a git hook to remind you to update the index:

```bash
# Create .git/hooks/post-commit
cat > .git/hooks/post-commit << 'EOF'
#!/bin/bash
echo "🔔 Reminder: Update claude-context index if you changed many files"
echo "   Run: claude -> 'Update the index'"
EOF

chmod +x .git/hooks/post-commit
```

### 4. **Scheduled Updates** ⏰
For active projects, update regularly:

```bash
# Add to your daily routine or crontab
# Create update script
cat > ~/update-claude-index.sh << 'EOF'
#!/bin/bash
cd /path/to/your/project
echo "Update the index" | claude
EOF

chmod +x ~/update-claude-index.sh
```

## Best Practices by Scenario

### Small Changes (< 10 files)
- ✅ Just re-run: `"Update the index"`
- Takes: ~10-30 seconds with Voyage
- Cost: Minimal ($0.001-$0.01)

### Medium Changes (10-100 files)
- ✅ Run: `"Update the index for recent changes"`
- Takes: 1-5 minutes with Voyage
- Cost: ~$0.01-$0.10

### Large Refactoring (100+ files)
- ⚠️ Consider: Full re-index for consistency
- Takes: 5-30 minutes with Voyage
- Cost: ~$0.10-$1.00

### Branch Switching
```bash
# After switching branches with major differences
git checkout feature-branch
claude
# "Re-index this codebase for the current branch"
```

## Monitoring Update Progress

### Track the update in real-time:
```bash
# Terminal 1: Start the update
claude
# "Update the index"

# Terminal 2: Monitor progress
make monitor-progress
```

## Index Management Commands

### Check Current Index Status
```bash
# See all indexed repositories
make status-index

# Check index age
ls -la ~/.context/merkle/*.json
```

### Selective Updates
In Claude, you can be specific:
- `"Update the index for src/ directory"`
- `"Re-index only TypeScript files"`
- `"Update index for files changed in the last commit"`

## Optimization Tips

### 1. **Batch Updates**
Instead of updating after every commit:
- Accumulate changes
- Update once daily/weekly
- Saves API calls and costs

### 2. **Use .gitignore**
claude-context respects .gitignore:
- Ensure build outputs are ignored
- Exclude node_modules, dist, etc.
- Reduces unnecessary indexing

### 3. **Project-Specific Patterns**
Create `.indexignore` for claude-context specific exclusions:
```bash
# .indexignore
*.test.js
*.spec.ts
__tests__/
coverage/
*.min.js
```

### 4. **Hybrid Approach for Large Codebases**
- Use Ollama for frequent updates (fast, free)
- Use Voyage for important searches (accurate)

```bash
# Quick update with Ollama
claude mcp remove claude-context
claude mcp add claude-context -e EMBEDDING_PROVIDER=Ollama ...

# Later, switch back to Voyage for important work
claude mcp remove claude-context
claude mcp add claude-context -e EMBEDDING_PROVIDER=VoyageAI ...
```

## Cost Considerations (Voyage)

| Update Type | Files | API Calls | Est. Cost |
|------------|-------|-----------|-----------|
| Tiny | 1-5 | ~10 | < $0.001 |
| Small | 5-20 | ~50 | ~$0.005 |
| Medium | 20-100 | ~200 | ~$0.02 |
| Large | 100-500 | ~1000 | ~$0.10 |
| Full Re-index | 1000+ | ~5000 | ~$0.50 |

## Troubleshooting Updates

### Index not updating?
1. Check if MCP is running: `claude mcp list`
2. Clear file cache: `rm ~/.context/merkle/.cache`
3. Force full re-index: `make clean-index`

### Updates too slow?
1. Increase batch size in MCP config
2. Switch to Ollama temporarily
3. Index during off-peak hours

### Inconsistent search results?
1. Full re-index recommended
2. Check for corrupted index files
3. Ensure consistent provider (don't mix Ollama/Voyage indexes)

## Quick Reference

```bash
# Most common commands
make status-index      # Check what's indexed
make monitor-progress  # Watch update progress
make clean-index      # Clear all indexes

# In Claude
"Update the index"              # Incremental update
"Re-index this codebase"        # Full re-index
"Update index for src/"         # Selective update
"Show indexing status"          # Check current state
```

## Pro Tip: Smart Update Strategy

1. **Daily Development**: Incremental updates
2. **Weekly**: Full re-index of active projects  
3. **Before Important Searches**: Ensure index is current
4. **After Git Pull/Merge**: Update for team changes
5. **Branch Switch**: Re-index if significantly different

Remember: Incremental updates are usually sufficient and much faster!