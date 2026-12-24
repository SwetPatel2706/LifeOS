# LifeOS

AI-assisted personal life manager for a student. The build plan is in [plan/plan.md](plan/plan.md), decisions in [docs/decisions.md](docs/decisions.md).

Status: phases 1 (tasks and lists) and 2 (calendar) are complete: lists, tasks, subtasks, smart views, search, an activity log with undo, events, week and day views, scheduling by drag or tap, and overlap warnings. The assistant (phase 3) is not built yet, so no model key is needed.

## Requirements

Node 25, [uv](https://docs.astral.sh/uv/) and a Docker engine with Compose (on macOS: `colima start`).

## Run

```bash
cp .env.example .env    # model keys are not used until phase 3
docker compose up -d --wait
```

```bash
cd backend && uv run uvicorn app.main:app --reload --port 8000
```

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:5173. The API creates and updates the database tables when it starts.

There is no sign-in, so keep it on your own machine. To try the phone layout, use your browser's device toolbar.

## Check

```bash
cd backend && uv run ruff check . && uv run pytest
```

```bash
cd frontend && npm run lint && npm test && npm run build
```

Browser tests at phone and laptop widths. They need Google Chrome and free ports 8010, 8011, 5183 and 5184. Both widths run at the same time, each with its own database.

```bash
cd frontend && npm run e2e
```

The tests need the database container running. They use their own databases and leave yours alone.
