# Decisions

| Date | Decision | Reason |
| --- | --- | --- |
| 2026-12-24 | Build the MVP in a few days, one week at most, full time. Replaces the 16-week estimate for the MVP. | Owner's availability now. |
| 2026-12-24 | Post-MVP scope and schedule are decided after the MVP is done. | Keep focus on the MVP. |
| 2026-12-24 | The assistant is model-agnostic. Start with Gemini API keys. | Avoid lock-in to one provider. |
| 2026-12-24 | Fallback order: primary model, then a fallback model or key, then a small local model. | Keep the assistant working through failures and rate limits. |
| 2026-12-24 | GitHub repository is public. | Owner's choice. |
| 2026-12-24 | Keep CopilotKit (v2 React UI). React connects straight to the FastAPI AG-UI endpoint through `selfManagedAgents`; no Node CopilotKit runtime. | Approval pause and resume worked in the browser without a second server. Fits a local single-user app; revisit if hosted. |
| 2026-12-24 | Approvals use `interrupt()` inside the tool, resumed through AG-UI `forwardedProps.command.resume`; only `{"approved": true}` writes. | Enforced in backend code; survives an API restart with the PostgreSQL checkpointer. |
| 2026-12-24 | Use LangChain `create_agent`, not Deep Agents (which the LangChain skill suggests by default). | The plan names `create_agent`; the tool set is small. |
| 2026-12-24 | Default model `gemini-helium`, fallback `gemini-3.5-flash-lite`, set by env vars. `fake:echo` works offline for tests. Local model not wired yet. | Model names taken from the installed Gemini skill; not yet tried with a real key. |
| 2026-12-24 | Colima provides the Docker engine. PostgreSQL 18. | No container engine was installed. |
| 2026-12-24 | `@ag-ui/client` pinned to 1.0.5, not the latest. | Must match the copy CopilotKit 1.93.1 depends on. |
| 2026-12-24 | shadcn/ui (4.24.1 current) is set up in phase 1 with the design tokens. FullCalendar is checked in phase 2. | Not needed for the trial. |
| 2026-12-24 | Use free-tier models and limits only. | Owner's budget. |
| 2026-12-24 | Default `gemini-3.5-flash-lite`, fallback `gemini-3.1-flash-lite` (replaces `gemini-helium` as default). | Both list a free tier; lite models are assumed to have the more generous limits (not verified). |
| 2026-12-24 | Local models are connected later. Phase 0 was verified once with Ollama `qwen3.5:4b`, loaded temporarily. | Gemini refused the current key's project. |
| 2026-12-24 | Phase 0 closed, with the Gemini check carried into the next phase. | Approval flow proven with a real model. |
| 2026-12-24 | A failed model run shows a message in the chat. | It failed silently before. |

## Open

- College timeline, presentation and report requirements: to be provided later.
- Demo location (local or hosted).
- Local fallback model.
- Gemini key: `403 The Gemini API free tier is not available for this project`. Needs a key from a project with a free tier, then one trial run.

## Versions (exact pins are in `backend/uv.lock` and `frontend/package-lock.json`)

Python 3.13, FastAPI 0.168.4, SQLAlchemy 2.1.10, LangChain 1.7.1, LangGraph 1.3.6, langchain-google-genai 4.6.1, ag-ui-langgraph 0.2.0, CopilotKit react-core 1.93.1, React 19.3, Vite 8, TypeScript 7.1, Tailwind 4.3.5.
