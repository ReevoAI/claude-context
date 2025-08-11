# MCP Implementation Analysis Context

## Investigation Summary

This document analyzes the actual MCP (Model Context Protocol) implementation for claude-context to understand the indexing and search mechanisms, and identify potential discrepancies between indexing state management and search verification.

## Key Findings

### 1. MCP Architecture Overview

The MCP implementation is located in `/packages/mcp/` and consists of several key components:

- **`index.ts`**: Main MCP server entry point
- **`handlers.ts`**: Tool handlers for index_codebase, search_code, clear_index, get_indexing_status
- **`snapshot.ts`**: Local state management for indexed/indexing codebases
- **`config.ts`**: Configuration management
- **`sync.ts`**: Background sync management

The core functionality is provided by `/packages/core/src/context.ts` which handles actual indexing and searching.

### 2. State Management Mechanism

The MCP uses a **dual-state system**:

#### Local State (SnapshotManager)
- **File**: `~/.context/mcp-codebase-snapshot.json`
- **Purpose**: Tracks which codebases are indexed/indexing locally
- **Structure**:
  ```json
  {
    "indexedCodebases": ["path1", "path2"],
    "indexingCodebases": {"path3": 45.5}, // path -> progress%
    "lastUpdated": "2025-01-01T12:00:00.000Z"
  }
  ```

#### Cloud State (Milvus Collections)
- **Location**: Zilliz Cloud / Milvus vector database
- **Purpose**: Actual vector collections containing indexed data
- **Collection naming**: `hybrid_code_chunks_<hash8>` or `code_chunks_<hash8>`

### 3. Indexing Process Flow

When `index_codebase` is called:

1. **Sync Step**: `syncIndexedCodebasesFromCloud()` - syncs local snapshot with cloud collections
2. **Validation**: Checks if codebase path exists and is valid
3. **State Check**: Verifies not already indexing/indexed (unless force=true)
4. **Collection Pre-check**: Creates/drops dummy collection to validate limits
5. **Background Indexing**: 
   - Adds to `indexingCodebases` in snapshot
   - Saves snapshot immediately
   - Starts background indexing process
   - On completion: moves from `indexingCodebases` to `indexedCodebases`

### 4. Search Process Flow

When `search_code` is called:

1. **Sync Step**: `syncIndexedCodebasesFromCloud()` - syncs local snapshot with cloud collections
2. **State Check**: Verifies codebase is in `indexedCodebases` OR `indexingCodebases`
3. **Collection Check**: `context.hasIndex()` → `vectorDatabase.hasCollection()`
4. **Search Execution**: Uses Milvus client to search the collection

### 5. Critical Discovery: The hasIndex vs Snapshot Discrepancy

Found in `handlers.ts:203-205`:
```typescript
//Check if the snapshot and cloud index are in sync
if (this.snapshotManager.getIndexedCodebases().includes(absolutePath) !== await this.context.hasIndex(absolutePath)) {
    console.warn(`[INDEX-VALIDATION] ❌ Snapshot and cloud index mismatch: ${absolutePath}`);
}
```

**This is a validation check that detects the exact issue!** The code already knows there can be mismatches between:
- **Local snapshot state** (`snapshotManager.getIndexedCodebases()`)
- **Cloud collection state** (`context.hasIndex()` → `vectorDatabase.hasCollection()`)

### 6. Root Cause Analysis

#### Cloud Sync Logic Issues

The `syncIndexedCodebasesFromCloud()` method has asymmetric behavior:

```typescript
// Remove local codebases that don't exist in cloud
for (const localCodebase of localCodebases) {
    if (!cloudCodebases.has(localCodebase)) {
        this.snapshotManager.removeIndexedCodebase(localCodebase);
        hasChanges = true;
        console.log(`[SYNC-CLOUD] ➖ Removed local codebase (not in cloud): ${localCodebase}`);
    }
}

// Note: We don't add cloud codebases that are missing locally (as per user requirement)
console.log(`[SYNC-CLOUD] ℹ️  Skipping addition of cloud codebases not present locally (per sync policy)`);
```

**Problem**: If a collection exists in the cloud but not in the local snapshot, it's ignored during sync, but `hasCollection()` will still return true.

#### Possible Scenarios Leading to Discrepancy

1. **Manual collection creation**: Collections created outside MCP
2. **Failed snapshot saves**: Indexing completed but snapshot not saved
3. **Concurrent MCP instances**: Multiple MCP servers modifying same cloud
4. **Snapshot file corruption/deletion**: Local state lost but cloud collections remain
5. **Collection limit errors**: Collection creation fails but snapshot updated

### 7. Search Error Logic

In `handleSearchCode()`:
```typescript
const isIndexed = this.snapshotManager.getIndexedCodebases().includes(absolutePath);
const isIndexing = this.snapshotManager.getIndexingCodebases().includes(absolutePath);

if (!isIndexed && !isIndexing) {
    return {
        content: [{
            type: "text",
            text: `Error: Codebase '${absolutePath}' is not indexed. Please index it first using the index_codebase tool.`
        }],
        isError: true
    };
}
```

**The search only checks the local snapshot, not the actual cloud collections!**

This is why you get "not indexed" errors even when collections exist in the cloud.

### 8. Potential Solutions

#### Quick Fix: Check Both States
Modify search logic to check both local snapshot AND cloud collections:

```typescript
const isIndexed = this.snapshotManager.getIndexedCodebases().includes(absolutePath);
const isIndexing = this.snapshotManager.getIndexingCodebases().includes(absolutePath);
const hasCloudCollection = await this.context.hasIndex(absolutePath);

if (!isIndexed && !isIndexing && !hasCloudCollection) {
    // Return error
}

if (hasCloudCollection && !isIndexed) {
    // Add to local snapshot and continue search
    this.snapshotManager.addIndexedCodebase(absolutePath);
    this.snapshotManager.saveCodebaseSnapshot();
}
```

#### Better Fix: Improved Sync Strategy
Change the asymmetric sync policy to also add missing local references for existing cloud collections.

## Conclusion

The discrepancy occurs because:
1. **Search verification** only checks local snapshot state
2. **Actual indexing** creates cloud collections 
3. **Sync logic** is asymmetric - doesn't add cloud collections to local state
4. **State validation** already detects this mismatch but only logs a warning

The MCP code already has infrastructure to detect this issue but the search logic doesn't handle the case where cloud collections exist but aren't in the local snapshot.