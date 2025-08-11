# Claude Context - Local Setup Management (Cleaned Version)
# Run 'make help' to see all available commands

.PHONY: help
help: ## Show this help message
	@echo "Claude Context - Local Setup Management"
	@echo "======================================="
	@echo ""
	@echo "Essential Commands:"
	@echo "  make start           - Start all services"
	@echo "  make stop            - Stop all services"
	@echo "  make status          - Check service status"
	@echo "  make monitor         - Live monitoring (terminal)"
	@echo "  make monitor-web     - Live monitoring (web browser)"
	@echo ""
	@echo "All available commands:"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-20s\033[0m %s\n", $$1, $$2}'

# ==================== SETUP ====================

.PHONY: setup
setup: install-deps start ## Complete initial setup
	@echo "✅ Setup complete! Run 'make monitor' to watch indexing"

.PHONY: install-deps
install-deps: ## Install dependencies (Ollama, Milvus, models)
	@echo "📦 Installing dependencies..."
	@which ollama >/dev/null 2>&1 || brew install ollama
	@mkdir -p milvus-local
	@[ -f milvus-local/docker-compose.yml ] || \
		curl -L https://github.com/milvus-io/milvus/releases/download/v2.4.17/milvus-standalone-docker-compose.yml \
		-o milvus-local/docker-compose.yml
	@ollama pull nomic-embed-text 2>/dev/null || true
	@mkdir -p ~/.context
	@[ -f ~/.context/.env ] || echo "EMBEDDING_PROVIDER=Ollama\nOLLAMA_HOST=http://127.0.0.1:11434\nOLLAMA_MODEL=nomic-embed-text\nMILVUS_ADDRESS=127.0.0.1:19530\nSPLITTER_TYPE=ast" > ~/.context/.env
	@echo "✅ Dependencies installed"

# ==================== SERVICE MANAGEMENT ====================

.PHONY: start
start: ## Start all services (Ollama + Milvus)
	@echo "🚀 Starting services..."
	@brew services start ollama 2>/dev/null || ollama serve > /dev/null 2>&1 &
	@sleep 2
	@cd milvus-local && docker compose up -d
	@sleep 3
	@echo "✅ Services started"

.PHONY: start-milvus
start-milvus: ## Start only Milvus (without Ollama)
	@echo "🚀 Starting Milvus..."
	@cd milvus-local && docker compose up -d
	@sleep 3
	@echo "✅ Milvus started"

.PHONY: stop
stop: ## Stop all services
	@echo "🛑 Stopping services..."
	@cd milvus-local && docker compose down
	@brew services stop ollama 2>/dev/null || pkill ollama 2>/dev/null || true
	@echo "✅ Services stopped"

.PHONY: restart
restart: stop start ## Restart all services
	@echo "✅ Services restarted"

# ==================== MONITORING ====================

.PHONY: status
status: ## Quick status check
	@echo "📊 Service Status"
	@echo "=================="
	@echo ""
	@echo "Ollama:"
	@curl -s http://127.0.0.1:11434/api/tags >/dev/null 2>&1 && \
		echo "  ✅ Running" || echo "  ❌ Not running"
	@echo ""
	@echo "Milvus:"
	@curl -sf http://localhost:9091/healthz >/dev/null 2>&1 && \
		echo "  ✅ Running" || echo "  ❌ Not running"

.PHONY: monitor
monitor: ## Live monitoring (terminal, no flicker)
	@node monitor-indexing-simple.js

.PHONY: monitor-web
monitor-web: ## Live monitoring (web dashboard)
	@node monitor-indexing-web.js

.PHONY: monitor-enhanced
monitor-enhanced: ## Enhanced performance monitoring dashboard
	@node monitor-indexing-enhanced.js

.PHONY: monitor-voyage
monitor-voyage: ## Monitoring dashboard with Voyage AI support
	@node monitor-indexing-voyage.js

.PHONY: monitor-progress
monitor-progress: ## Accurate indexing progress tracker
	@node monitor-indexing-progress.js

.PHONY: monitor-auto
monitor-auto: ## Auto-detect provider and start appropriate monitor
	@echo "🔍 Detecting embedding provider..."
	@if ps aux | grep "claude-context-mcp" | grep -v grep | head -1 | xargs -I {} sh -c 'ps eww {} 2>/dev/null' | grep -q "VOYAGE"; then \
		echo "🌐 Detected Voyage AI configuration from MCP"; \
		node monitor-indexing-voyage.js; \
	elif grep -q "VoyageAI" ~/.context/.env 2>/dev/null; then \
		echo "🌐 Detected Voyage AI configuration from .env"; \
		node monitor-indexing-voyage.js; \
	else \
		echo "🦙 Using Ollama configuration (default)"; \
		node monitor-indexing-voyage.js; \
	fi

.PHONY: status-index
status-index: ## Show indexed repositories
	@echo "📚 Indexed Repositories"
	@echo "======================="
	@node -e " \
		const fs = require('fs'); \
		const path = require('path'); \
		const crypto = require('crypto'); \
		const merkleDir = path.join(process.env.HOME, '.context', 'merkle'); \
		if (!fs.existsSync(merkleDir)) { \
			console.log('No repositories indexed yet'); \
			process.exit(0); \
		} \
		let mappingFile = path.join(merkleDir, '.path_mapping.json'); \
		let mapping = {}; \
		if (fs.existsSync(mappingFile)) { \
			try { mapping = JSON.parse(fs.readFileSync(mappingFile, 'utf8')); } catch(e) {} \
		} \
		const files = fs.readdirSync(merkleDir) \
			.filter(f => f.endsWith('.json') && f !== '.path_mapping.json'); \
		if (files.length === 0) { \
			console.log('No repositories indexed yet'); \
		} else { \
			files.forEach(f => { \
				const fullPath = path.join(merkleDir, f); \
				const hash = f.replace('.json', ''); \
				let repoPath = mapping[hash] || 'Unknown'; \
				if (repoPath === 'Unknown') { \
					const testPath = '/Users/xinzhuventures.com/projects/adhoc/claude-context'; \
					if (crypto.createHash('md5').update(testPath).digest('hex') === hash) { \
						repoPath = testPath; \
					} \
				} \
				try { \
					const data = JSON.parse(fs.readFileSync(fullPath, 'utf8')); \
					const fileCount = data.fileHashes ? data.fileHashes.length : 0; \
					console.log(''); \
					console.log('Repository: ' + repoPath); \
					console.log('  Files: ' + fileCount); \
					console.log('  Hash: ' + hash.substring(0, 12) + '...'); \
				} catch(e) { \
					console.log(''); \
					console.log('Repository: ' + repoPath); \
					console.log('  Hash: ' + hash.substring(0, 12) + '...'); \
					console.log('  (Unable to read file data)'); \
				} \
			}); \
		} \
	"

.PHONY: logs
logs: ## Show service logs
	@echo "📜 Recent logs:"
	@cd milvus-local && docker compose logs --tail 20

# ==================== DATA MANAGEMENT ====================

.PHONY: clean-index
clean-index: ## Clear all indexed data
	@echo "🧹 Clearing all indexes..."
	@rm -rf ~/.context/merkle/*.json
	@echo "✅ All indexes cleared"

.PHONY: clean
clean: stop clean-index ## Stop services and clear indexes
	@echo "✅ Cleanup complete"

# ==================== TROUBLESHOOTING ====================

.PHONY: doctor
doctor: ## Diagnose common issues
	@echo "🏥 Running diagnostics..."
	@echo ""
	@echo "1. Dependencies:"
	@which node >/dev/null 2>&1 && echo "   ✅ Node.js" || echo "   ❌ Node.js missing"
	@which docker >/dev/null 2>&1 && echo "   ✅ Docker" || echo "   ❌ Docker missing"
	@which ollama >/dev/null 2>&1 && echo "   ✅ Ollama" || echo "   ❌ Ollama missing"
	@echo ""
	@echo "2. Services:"
	@curl -s http://127.0.0.1:11434/api/tags >/dev/null 2>&1 && \
		echo "   ✅ Ollama responding" || echo "   ❌ Ollama not responding"
	@curl -sf http://localhost:9091/healthz >/dev/null 2>&1 && \
		echo "   ✅ Milvus healthy" || echo "   ❌ Milvus not healthy"
	@echo ""
	@echo "3. Configuration:"
	@[ -f ~/.context/.env ] && echo "   ✅ Config exists" || echo "   ❌ Config missing"
	@echo ""
	@echo "Run 'make fix' to attempt fixes"

.PHONY: fix
fix: ## Try to fix common issues
	@echo "🔧 Attempting fixes..."
	@make install-deps
	@make restart
	@echo "✅ Fixes applied. Run 'make doctor' to verify"

.PHONY: test
test: ## Test the setup
	@node test-local-setup.js

# ==================== MCP INTEGRATION ====================

.PHONY: add-to-claude
add-to-claude: ## Add to Claude Code with local config
	@echo "🔗 Adding to Claude Code..."
	@claude mcp add claude-context \
		-e EMBEDDING_PROVIDER=Ollama \
		-e OLLAMA_HOST=http://127.0.0.1:11434 \
		-e OLLAMA_MODEL=nomic-embed-text \
		-e MILVUS_ADDRESS=127.0.0.1:19530 \
		-e SPLITTER_TYPE=ast \
		-- npx @zilliz/claude-context-mcp@latest
	@echo "✅ Added to Claude Code"

.PHONY: test-mcp
test-mcp: ## Test MCP configuration
	@node test-mcp-local.js

.PHONY: check-mcp
check-mcp: ## Check MCP state for discrepancies
	@node check-mcp-state.js

.PHONY: fix-mcp
fix-mcp: ## Fix MCP snapshot discrepancies
	@node fix-mcp-snapshot.js

# ==================== INFO ====================

.PHONY: info
info: ## Show configuration
	@echo "📋 Configuration"
	@echo "================"
	@grep -E "^[A-Z]" ~/.context/.env 2>/dev/null | sed 's/^/  /' || echo "  No config found"
	@echo ""
	@echo "Service URLs:"
	@echo "  Ollama: http://127.0.0.1:11434"
	@echo "  Milvus: 127.0.0.1:19530"
	@echo "  Web Monitor: http://localhost:3456"

.DEFAULT_GOAL := help