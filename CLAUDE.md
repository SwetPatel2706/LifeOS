# LifeOS

- Read `plan/plan.md` (source of truth) and `docs/decisions.md` before writing code. Decisions override the plan where they differ.
- Work one phase at a time. Propose the phase's task list first, stop at its end and wait for approval.
- Status: phases 0, 1 and 2 are complete. Next is phase 3, assistant (needs a working model: see Open in the decisions). Designs are in `docs/design/`.
- Every write goes through `backend/app/services` and `changes.Writer`, so it can be undone.
- Free-tier models only. Use `MODEL=fake:echo FALLBACK_MODEL=` for offline work.
- Never commit `.env`. The repository is public.
- Run steps and checks are in `README.md`. On macOS start Docker with `colima start`.
