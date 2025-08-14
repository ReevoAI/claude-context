# MCP Lifecycle Investigation Context

## Objective
Investigate how Claude Code manages MCP servers, specifically the claude-context MCP lifecycle to determine:
- Does the MCP server run as a child process of Claude Code?
- What happens to MCP processes when Claude Code exits?
- Are there any persistent MCP server processes?

## Investigation Plan
1. Check current running MCP processes using ps/pgrep commands
2. Look at how MCP is configured in Claude Code settings (check ~/.claude/ or similar config locations)
3. Understand if MCP runs as a subprocess of Claude Code or independently
4. Check if there are any daemon/background processes for MCP

## Findings
[To be populated as investigation progresses]

## Key Questions to Answer
- Process hierarchy: Parent-child relationships
- Process persistence: What happens when Claude Code exits
- Configuration management: How MCP servers are configured and started
- Resource management: How processes are managed and cleaned up

## Investigation Status
- [ ] Check current running processes
- [ ] Examine Claude Code configuration
- [ ] Analyze process relationships
- [ ] Test process persistence scenarios