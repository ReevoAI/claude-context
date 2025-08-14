#!/bin/bash

# Claude Context MCP Setup with Voyage AI
# This script configures claude-context to use Voyage AI for superior code embeddings

set -e

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color
BOLD='\033[1m'

echo -e "${BOLD}${BLUE}🚀 Claude Context - Voyage AI Setup${NC}"
echo "======================================"
echo ""

# Check if Milvus is running
echo -e "${YELLOW}Checking Milvus status...${NC}"
if docker ps | grep -q milvus-standalone; then
    echo -e "${GREEN}✅ Milvus is running${NC}"
else
    echo -e "${YELLOW}⚠️  Milvus is not running. Starting it now...${NC}"
    make start-milvus 2>/dev/null || docker-compose -f milvus-local/docker-compose.yml up -d
    sleep 5
fi

# Prompt for API key
echo ""
echo -e "${YELLOW}Enter your Voyage AI API key:${NC}"
echo -e "${BLUE}(Get one at https://www.voyageai.com/)${NC}"
read -s VOYAGE_API_KEY
echo ""

if [ -z "$VOYAGE_API_KEY" ]; then
    echo -e "${RED}❌ API key cannot be empty${NC}"
    exit 1
fi

# Remove existing MCP configuration
echo -e "${YELLOW}Removing any existing claude-context MCP...${NC}"
claude mcp remove claude-context 2>/dev/null || true

# Add MCP with Voyage configuration
echo -e "${YELLOW}Adding claude-context MCP with Voyage AI...${NC}"
claude mcp add claude-context \
  -e EMBEDDING_PROVIDER=VoyageAI \
  -e VOYAGE_API_KEY="$VOYAGE_API_KEY" \
  -e VOYAGE_MODEL=voyage-code-3 \
  -e MILVUS_ADDRESS=127.0.0.1:19530 \
  -e EMBEDDING_BATCH_SIZE=50 \
  -e SPLITTER_TYPE=ast \
  -- npx @zilliz/claude-context-mcp@latest

if [ $? -eq 0 ]; then
    echo -e "${GREEN}✅ MCP configured successfully!${NC}"
else
    echo -e "${RED}❌ Failed to configure MCP${NC}"
    exit 1
fi

# Create a test script
cat > /tmp/test-voyage-mcp.js << 'EOF'
const https = require('https');

const apiKey = process.env.VOYAGE_API_KEY || process.argv[2];
const testPayload = JSON.stringify({
    input: "function hello() { return 'world'; }",
    model: "voyage-code-3",
    input_type: "document"
});

const options = {
    hostname: 'api.voyageai.com',
    port: 443,
    path: '/v1/embeddings',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
        'Content-Length': testPayload.length
    }
};

const req = https.request(options, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
        try {
            const response = JSON.parse(data);
            if (response.data && response.data[0] && response.data[0].embedding) {
                console.log('✅ Voyage AI API working!');
                console.log(`  Model: ${response.model}`);
                console.log(`  Dimensions: ${response.data[0].embedding.length}`);
            } else if (response.error) {
                console.log('❌ API Error:', response.error.message);
                process.exit(1);
            }
        } catch (e) {
            console.log('❌ Parse Error:', e.message);
            process.exit(1);
        }
    });
});

req.on('error', e => {
    console.log('❌ Connection Error:', e.message);
    process.exit(1);
});

req.write(testPayload);
req.end();
EOF

# Test the API connection
echo ""
echo -e "${YELLOW}Testing Voyage AI connection...${NC}"
node /tmp/test-voyage-mcp.js "$VOYAGE_API_KEY"

if [ $? -eq 0 ]; then
    echo ""
    echo -e "${GREEN}${BOLD}✨ Setup Complete!${NC}"
    echo ""
    echo -e "${BLUE}Configuration Summary:${NC}"
    echo "  • Provider: VoyageAI"
    echo "  • Model: voyage-code-3 (best for code)"
    echo "  • Context: 32K tokens (4x Ollama)"
    echo "  • Batch Size: 50 (optimized)"
    echo "  • Vector DB: Local Milvus"
    echo ""
    echo -e "${YELLOW}Performance Improvements:${NC}"
    echo "  • +13-17% better code search accuracy"
    echo "  • Specialized for 300+ programming languages"
    echo "  • Superior context understanding"
    echo ""
    echo -e "${BLUE}Next Steps:${NC}"
    echo "  1. Restart Claude Code for changes to take effect"
    echo "  2. In your project, ask: \"Index this codebase\""
    echo "  3. Search with: \"Find functions that...\""
    echo ""
    echo -e "${GREEN}Note: The ~/.context/.env file is no longer needed.${NC}"
    echo -e "${GREEN}MCP configuration is stored directly in Claude.${NC}"
else
    echo -e "${RED}❌ API test failed. Please check your API key.${NC}"
    exit 1
fi

# Cleanup
rm -f /tmp/test-voyage-mcp.js