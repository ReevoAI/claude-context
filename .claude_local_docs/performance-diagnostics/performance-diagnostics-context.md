# Claude-Context Performance Diagnostics Context

## Task Overview
Diagnosing slow indexing and search performance in claude-context system.

## Investigation Areas
1. Ollama configuration and model performance
2. Current Ollama model (nomic-embed-text)
3. Batch size settings
4. GPU acceleration status
5. Resource usage and bottlenecks
6. Network latency between services
7. Milvus performance settings

## Findings

### System Configuration
- **CPU**: Apple M3 Max (14 cores: 10 performance, 4 efficiency)
- **Memory**: 96 GB
- **GPU**: Metal 3 support available
- **Load Average**: 6.02, 7.26, 7.32 (system under high load)

### Ollama Performance
- **Version**: 0.11.3
- **Model**: nomic-embed-text:latest (274MB, 137M parameters, F16 quantization)
- **GPU Usage**: 100% GPU utilization (confirmed via `ollama ps`)
- **Model Loaded**: Model is loaded and warm
- **Single embedding**: ~335ms response time
- **Batch embeddings**: ~67ms for 5 items (much faster)

### Milvus Status
- **Docker containers**: All healthy and running
- **Resource usage**: 
  - milvus-standalone: 3.16% CPU, 583.7MB RAM
  - milvus-minio: 0% CPU, 156.7MB RAM  
  - milvus-etcd: 0.42% CPU, 41MB RAM

### Configuration Analysis
- **EMBEDDING_BATCH_SIZE**: 100 (configured in .env)
- **Hybrid Search**: Enabled (default)
- **MCP Configuration**: ✅ Correctly configured for local setup
- **Connection Status**: ✅ MCP server healthy and connected

### Performance Bottlenecks Identified
1. **High system load**: Load average >6 indicates system resource contention
2. **Single vs batch processing**: 5x performance difference between single and batch
3. **Batch size**: Current 100 may be too large for optimal performance
4. **Network latency**: Minimal (local services)

## Performance Test Results

### Ollama Embedding Benchmarks
- **Batch size 1**: 18 embeddings/sec, 56ms per embedding
- **Batch size 5**: 44 embeddings/sec, 23ms per embedding
- **Batch size 10**: 66 embeddings/sec, 15ms per embedding
- **Batch size 20**: 72 embeddings/sec, 14ms per embedding
- **Batch size 50**: 122 embeddings/sec, 8ms per embedding
- **Batch size 100**: 142 embeddings/sec, 7ms per embedding (OPTIMAL)

### Actual Indexing Performance Test
- **Files processed**: 10 JavaScript files
- **Chunks generated**: 40 chunks
- **Total time**: 1.88 seconds
- **Indexing rate**: 5.32 files/sec, 21.29 chunks/sec
- **Performance rating**: ✅ Excellent
- **Search speed**: 21ms (✅ Excellent)

### Root Cause Analysis
The performance issues were primarily due to:
1. **Hybrid search misconfiguration**: Sparse vector indexing was failing
2. **Optimal configuration not used**: System was configured correctly but hybrid mode had bugs

## Recommendations

### Immediate Actions
1. **Disable hybrid mode** (already done): `HYBRID_MODE=false` in ~/.context/.env
2. **Keep batch size at 100**: Optimal performance confirmed at current setting
3. **Monitor system load**: Current load average >5 may impact performance during heavy workloads

### Performance Optimizations
1. **GPU acceleration confirmed working**: Ollama shows 100% GPU utilization
2. **Batch processing is optimal**: 5x improvement over single embeddings
3. **Local setup is performant**: 21ms search times, 5+ files/sec indexing

### Long-term Improvements
1. **Fix hybrid search implementation**: The sparse vector indexing needs proper configuration
2. **Consider system load balancing**: Reduce background processes during indexing
3. **Monitor Milvus memory usage**: Currently using 583MB RAM, scaling well

### Estimated Performance for Large Projects
- **1000 files**: ~3.1 minutes indexing time
- **10,000 files**: ~31 minutes indexing time
- **Search performance**: Consistently under 100ms

### Configuration Validation
- ✅ MCP configured correctly for local setup
- ✅ Ollama using GPU acceleration
- ✅ Milvus containers healthy
- ✅ Optimal batch size (100) confirmed
- ✅ Network latency minimal (local services)

## Commands to Run
- Check Ollama model details
- Review ~/.context/.env configuration
- Check system resources
- Verify GPU availability
- Test embedding generation speed

## Next Steps
- Start with system configuration review