# LifeOS

AI-assisted personal life manager for a student. The build plan is in [plan/plan.md](plan/plan.md), decisions in [docs/decisions.md](docs/decisions.md).

Status: phases 1 (tasks and lists), 2 (calendar), 3 (assistant), 4 (daily planning) and 5 (reminders and polish) are complete: lists, tasks, subtasks, smart views, search, an activity log with undo, events, week and day views, scheduling by drag or tap, overlap warnings, an assistant that acts on all of these and asks before significant changes, a Today screen that plans the day and replans it when a task slips, reminders that pop up and can be snoozed, and settings. Reminders show only while the app is open.

## Requirements

[Ollama](https://ollama.com) for the assistant, Node 25, [uv](https://docs.astral.sh/uv/) and a Docker engine with Compose (on macOS: `colima start`).

## Run

```bash
cp .env.example .env
ollama pull qwen3.5:9b && ollama pull qwen3.5:4b    # about 10 GB
docker compose up -d --wait
```

```bash
cd backend && uv run uvicorn app.main:app --reload --port 8000
```

```bash
cd frontend && npm install && npm run dev
```

Open http://localhost:5173. The API creates and updates the database tables when it starts.

Everything except the assistant works without a model. `.env.example` shows how to use Gemini instead.

There is no sign-in, so keep it on your own machine. To try the phone layout, use your browser's device toolbar.

## Sample data

To show LifeOS with made-up tasks and events, start the API like this instead. It uses a database of its own (`lifeos_demo`), so your own data stays as it is. Each start begins afresh; add `--keep` to go on with the last demo.

```bash
cd backend && uv run python -m app.demo
```

## Check

```bash
cd backend && uv run ruff check . && uv run pytest
```

```bash
cd frontend && npm run lint && npm test && npm run build
```

Browser tests at phone and laptop widths. They need Google Chrome and free ports 8010 to 8013 and 5183 to 5186. They run in four parts at the same time, each with its own database. The app may stay open. List new test files in `frontend/e2e/run.sh`.

```bash
cd frontend && npm run e2e
```

The assistant against the real model, in its own database (a few minutes). Add `--only id,id` for some cases, `--delay 10` for a rate-limited model:

```bash
cd backend && uv run python ../evals/run.py
```

The tests need the database container running. They use their own databases and leave yours alone.
