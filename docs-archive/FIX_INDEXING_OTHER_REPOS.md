# How to Fix Claude Code Indexing Wrong Repository

## The Problem
When you ask Claude Code to "index codebase" while in a different repository, it may still index the current claude-context project instead of your target repository.

## Solutions

### Solution 1: Open Claude Code in the Target Repository (Recommended)
1. **Close current Claude Code session**
2. **Navigate to your target repository**:
   ```bash
   cd /path/to/your/other/repository
   ```
3. **Start Claude Code there**:
   ```bash
   claude
   ```
4. **Now index**: "Index this codebase"

### Solution 2: Use Explicit Path in Command
When asking Claude Code to index, be very specific with the path:

Instead of:
> "Index the codebase"

Use:
> "Index the codebase at /Users/username/projects/my-other-project"

Or:
> "Index the repository located at ~/projects/my-other-project"

### Solution 3: Create a Global MCP Command Alias
Add this to your shell profile (`~/.zshrc` or `~/.bash_profile`):

```bash
# Function to index any directory with claude-context
index-codebase() {
    local target_dir="${1:-$(pwd)}"
    echo "Indexing codebase at: $target_dir"
    
    # Set environment variables for local setup
    export EMBEDDING_PROVIDER=Ollama
    export OLLAMA_HOST=http://127.0.0.1:11434
    export OLLAMA_MODEL=nomic-embed-text
    export MILVUS_ADDRESS=127.0.0.1:19530
    export SPLITTER_TYPE=ast
    
    # Run the indexing directly
    npx @zilliz/claude-context-mcp@latest index "$target_dir"
}

# Function to search any indexed codebase
search-codebase() {
    local target_dir="${1:-$(pwd)}"
    local query="$2"
    
    export EMBEDDING_PROVIDER=Ollama
    export OLLAMA_HOST=http://127.0.0.1:11434
    export OLLAMA_MODEL=nomic-embed-text
    export MILVUS_ADDRESS=127.0.0.1:19530
    
    npx @zilliz/claude-context-mcp@latest search "$target_dir" "$query"
}
```

Then use:
```bash
index-codebase /path/to/any/repository
search-codebase /path/to/any/repository "authentication logic"
```

### Solution 4: Use MCP Tools Directly
The MCP server exposes these tools that accept path parameters:

1. **index_codebase** - Takes a `path` parameter
2. **search_code** - Takes `path` and `query` parameters
3. **clear_index** - Takes a `path` parameter

In Claude Code, try being explicit:
> "Use the index_codebase tool with path='/Users/username/projects/other-repo'"

### Solution 5: Create Project-Specific Makefile
Copy the Makefile to your other projects and add:

```makefile
.PHONY: index
index: ## Index this repository
	@echo "Indexing $(shell pwd)..."
	@EMBEDDING_PROVIDER=Ollama \
	 OLLAMA_HOST=http://127.0.0.1:11434 \
	 OLLAMA_MODEL=nomic-embed-text \
	 MILVUS_ADDRESS=127.0.0.1:19530 \
	 npx @zilliz/claude-context-mcp@latest index "$(shell pwd)"

.PHONY: search
search: ## Search indexed codebase
	@read -p "Search query: " query; \
	 EMBEDDING_PROVIDER=Ollama \
	 OLLAMA_HOST=http://127.0.0.1:11434 \
	 OLLAMA_MODEL=nomic-embed-text \
	 MILVUS_ADDRESS=127.0.0.1:19530 \
	 npx @zilliz/claude-context-mcp@latest search "$(shell pwd)" "$$query"
```

## Why This Happens

Claude Code's working directory is set when you start the session. The MCP server may default to using the current working directory if no explicit path is provided. This is a safety feature to prevent Claude from accessing files outside the intended scope.

## Best Practice

**Always start Claude Code from the repository you want to work with:**

```bash
cd /path/to/your/project
claude
```

This ensures:
- Claude Code has the correct working directory
- File operations are scoped correctly
- MCP tools default to the right location
- Security boundaries are maintained

## Quick Test

To verify which directory will be indexed:
1. In Claude Code, ask: "What is the current working directory?"
2. Or ask: "Show me the path that will be indexed"
3. Claude should respond with the current directory

## Alternative: Multiple Claude Sessions

You can run multiple Claude Code sessions for different projects:

**Terminal 1:**
```bash
cd ~/projects/project-a
claude
```

**Terminal 2:**
```bash
cd ~/projects/project-b
claude
```

Each session will be scoped to its respective directory.