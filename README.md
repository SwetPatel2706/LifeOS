# LifeOS

AI-assisted personal life manager for a student. The build plan is in [plan/plan.md](plan/plan.md), decisions in [docs/decisions.md](docs/decisions.md).

Status: phase 0 (setup and approval trial) complete; phase 1 (tasks and lists) is next. The only feature is a chat that saves a note after you approve it.

## Requirements

Node 25, [uv](https://docs.astral.sh/uv/) and a Docker engine with Compose (on macOS: `colima start`).

## Run

```bash
cp .env.example .env    # then set GOOGLE_API_KEY, or set MODEL=fake:echo and clear FALLBACK_MODEL
docker compose up -d --wait
```

```bash
cd backend && uv run uvicorn app.main:app --reload --port 8000
```

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:5173.

## Check

```bash
cd backend && uv run ruff check . && uv run pytest
```

```bash
cd frontend && npm run lint && npm test && npm run build
```
