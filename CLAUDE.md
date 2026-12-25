# LifeOS

- Read `plan/plan.md` (source of truth) and `docs/decisions.md` before writing code. Decisions override the plan where they differ.
- Work one phase at a time. Propose the phase's task list first, stop at its end and wait for approval.
- Status: phases 0 to 6 are built. Open: the classmate trial (`docs/trial`), its section in `docs/report.md`, and the college format. Designs are in `docs/design/`.
- Every write goes through `backend/app/services` and `changes.Writer`, so it can be undone.
- Assistant tools are `Action`s in `backend/app/agent/tools`. Every write needs a `preview`, which the approval rules in `backend/app/agent/graph/approval.py` use.
- Free-tier or local models only. Use `MODEL=fake:echo FALLBACK_MODEL=` for offline work.
- Never commit `.env`. The repository is public.
- Run steps and checks are in `README.md`. On macOS start Docker with `colima start`.
