# Claude Context - Makefile Quick Reference

## 🚀 Most Common Commands

### Daily Usage
```bash
make start          # Start Ollama + Milvus
make stop           # Stop all services
make status         # Check if services are running
make restart        # Restart all services
```

### First Time Setup
```bash
make setup          # Complete initial setup (one-time)
make test           # Verify everything works
```

### Troubleshooting
```bash
make doctor         # Diagnose issues
make fix-common     # Auto-fix common problems
make logs           # View service logs
make logs-follow    # Stream logs (Ctrl+C to stop)
```

## 📋 Complete Command Reference

### Setup & Installation
| Command | Description |
|---------|-------------|
| `make setup` | Complete initial setup (installs everything) |
| `make check-deps` | Verify Node.js, Docker, pnpm installed |
| `make install-ollama` | Install Ollama if missing |
| `make install-milvus` | Download Milvus Docker config |
| `make config-env` | Create/update config files |
| `make pull-models` | Download nomic-embed-text model |
| `make pull-models-all` | Download all embedding models |

### Service Management
| Command | Description |
|---------|-------------|
| `make start` | Start both Ollama and Milvus |
| `make stop` | Stop both services |
| `make restart` | Stop then start all services |
| `make start-ollama` | Start only Ollama |
| `make stop-ollama` | Stop only Ollama |
| `make start-milvus` | Start only Milvus |
| `make stop-milvus` | Stop only Milvus |

### Status & Monitoring
| Command | Description |
|---------|-------------|
| `make status` | Show service status |
| `make doctor` | Run diagnostics |
| `make info` | Show configuration |
| `make version` | Show version info |
| `make logs` | Show recent logs |
| `make logs-follow` | Stream live logs |

### Testing
| Command | Description |
|---------|-------------|
| `make test` | Run setup verification |
| `make test-example` | Run basic example |
| `make test-embedding` | Test Ollama embeddings |

### Data Management
| Command | Description |
|---------|-------------|
| `make clean-index` | Clear indexed data only |
| `make clean-milvus` | Reset Milvus (deletes vectors!) |
| `make backup-config` | Backup config files |
| `make clean` | Stop services & clear indexes |
| `make clean-all` | Complete cleanup with volumes |

### Claude Code Integration
| Command | Description |
|---------|-------------|
| `make add-to-claude` | Add to Claude Code |
| `make remove-from-claude` | Remove from Claude Code |

### Development
| Command | Description |
|---------|-------------|
| `make build` | Build the project |
| `make dev` | Run in dev mode |
| `make lint` | Run linter |
| `make typecheck` | Check TypeScript types |

### Help & Info
| Command | Description |
|---------|-------------|
| `make help` | Show all commands |
| `make info` | Show configuration |
| `make version` | Show versions |

## 💡 Pro Tips

### Quick Health Check
```bash
make doctor         # Full diagnostic
make status         # Just service status
```

### Reset Everything
```bash
make clean-all      # Nuclear option - deletes everything
make setup          # Then reinstall from scratch
```

### Debug Issues
```bash
make doctor         # See what's wrong
make fix-common     # Try auto-fix
make logs-follow    # Watch logs for errors
```

### Daily Workflow
```bash
# Morning
make start          # Start services

# During work
make status         # Check if running
make test           # Verify setup

# End of day
make stop           # Stop services
```

### If Something's Wrong
```bash
make doctor         # Diagnose
make restart        # Try restart
make fix-common     # Apply fixes
make clean && make start  # Reset and restart
```

## 🎯 One-Liners

```bash
# Full setup from scratch
make setup && make test

# Daily startup
make start && make status

# Complete reset
make clean-all && make setup

# Quick troubleshoot
make doctor && make fix-common
```

## 📝 Notes

- All commands are idempotent (safe to run multiple times)
- Services persist data between restarts
- Use `make clean-all` only when you want to delete everything
- Ollama models are preserved even with `make uninstall`
- Config backups are stored in `backups/` directory