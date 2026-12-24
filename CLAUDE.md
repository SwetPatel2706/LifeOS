# LifeOS

- Read `plan/plan.md` (source of truth) and `docs/decisions.md` before writing code. Decisions override the plan where they differ.
- Work one phase at a time. Propose the phase's task list first, stop at its end and wait for approval.
- Status: phase 0 is complete. Next is phase 1, tasks and lists.
- Free-tier models only. Use `MODEL=fake:echo FALLBACK_MODEL=` for offline work.
- Never commit `.env`. The repository is public.
- Run steps and checks are in `README.md`. On macOS start Docker with `colima start`.
- The phase 0 `spike` code and `spike_note` table are throwaway; phase 1 replaces them.
