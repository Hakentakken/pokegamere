# CrewAI Multiple Agents with API Keys (OpenAI or Other Providers)

This project uses CrewAI with API-based models. You can paste your API keys in the `.env` file below.

## Configuration (.env)

Update `.env` with your API keys. Here's the structure for planner/admin and worker agents:

### OpenAI API Key
```
CREWAI_API_KEY=sk-your-openai-api-key-here
CREWAI_MODEL=gpt-4o-mini
```

### Agent Configuration
```
# Enable admin/planner agent
CREWAI_ADMIN_AGENT_ENABLED=true

# Admin agent model
CREWAI_ADMIN_MODEL=gpt-4o-mini

# Number of worker agents (excluding admin)
CREWAI_WORKER_COUNT=3

# Worker models (one per worker, or repeat same model)
CREWAI_WORKER_MODELS=gpt-4o-mini,gpt-4o-mini,gpt-4o-mini

# Worker roles (planner, code-reviewer, content-writer, etc.)
CREWAI_WORKER_ROLES=planner,code-reviewer,content-writer
```

## Agent Roles Setup

### 1. Admin/Planner Agent
- **Role**: Oversees code, distributes tasks, gets reports
- **Model**: `CREWAI_ADMIN_MODEL` (defaults to `gpt-4o-mini`)
- **Enabled**: `CREWAI_ADMIN_AGENT_ENABLED=true`

### 2. Worker Agents (3 workers example)
- **Worker 1**: `planner` role - helps with task planning and coordination
- **Worker 2**: `code-reviewer` role - reviews code quality
- **Worker 3**: `content-writer` role - generates content and reports

Each worker uses its corresponding model from `CREWAI_WORKER_MODELS`.

## Task Distribution

The admin agent distributes tasks using configurable strategies:
- `strategy-round-robin`: Tasks rotate between workers
- `strategy-priority`: Tasks go to highest-priority worker
- `strategy-skill-based`: Tasks go to worker with matching skill

Set `CREWAI_TASK_DISTRIBUTION=strategy-round-robin` (default).

## Report Generation

- Reports are automatically generated: `CREWAI_GENERATE_REPORTS=true`
- Format: `CREWAI_REPORT_FORMAT=markdown` (or `json`, `html`)

## Example .env Setup

```env
# OpenAI API Key
CREWAI_API_KEY=sk-proj-your-actual-openai-key-here
CREWAI_MODEL=gpt-4o-mini

# Agent Configuration
CREWAI_ADMIN_AGENT_ENABLED=true
CREWAI_ADMIN_MODEL=gpt-4o-mini
CREWAI_WORKER_COUNT=3
CREWAI_WORKER_MODELS=gpt-4o-mini,gpt-4o-mini,gpt-4o-mini
CREWAI_WORKER_ROLES=planner,code-reviewer,content-writer

# Task Distribution
CREWAI_TASK_DISTRIBUTION=strategy-round-robin

# Reports
CREWAI_GENERATE_REPORTS=true
CREWAI_REPORT_FORMAT=markdown
```

## Alternative API Providers

### OpenRouter
```
CREWAI_API_KEY=your-openrouter-key
CREWAI_BASE_URL=https://openrouter.ai/api/v1
CREWAI_MODEL=anthropic/claude-3-haiku
```

### Google Gemini
```
CREWAI_API_KEY=your-gemini-key
CREWAI_MODEL=gemini-1.5-flash
```

### Anthropic
```
CREWAI_API_KEY=your-anthropic-key
CREWAI_MODEL=claude-3-haiku-20240307
```

## How It Works

1. **Admin Agent**: Reads `.env`, initializes with `CREWAI_ADMIN_MODEL`
2. **Worker Agents**: Initialized with models from `CREWAI_WORKER_MODELS`
3. **Task Distribution**: Admin assigns tasks based on `CREWAI_TASK_DISTRIBUTION`
4. **Reporting**: After tasks complete, admin generates reports in `CREWAI_REPORT_FORMAT`

## No Core Code Changes

All configuration is via `.env` - the existing PokéGame code remains untouched. CrewAI reads these environment variables at runtime to configure agent behavior.

## Getting Started

1. Get your API key from: https://platform.openai.com/account/api-keys
2. Paste it in `.env` as `CREWAI_API_KEY=sk-...`
3. Adjust agent counts and roles as needed
4. Run your project - CrewAI will auto-configure the agents