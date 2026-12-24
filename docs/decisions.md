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
| 2026-12-24 | Completing a task with unfinished subtasks asks whether to complete them too. Deleting a task deletes its subtasks, and one Undo restores all. | Plan was silent; owner approved. |
| 2026-12-24 | Until phase 4, Today is a list of tasks planned today plus overdue ones. | Owner approved; the timeline needs the calendar. |
| 2026-12-24 | Tasks are ordered by due date and time, undated last, then oldest first. | Plan was silent; owner approved. |
| 2026-12-24 | Calendar, Assistant and Settings show the phase they arrive in. Title search is in phase 1. | Keeps the shell complete without inventing screens. |
| 2026-12-24 | Undo restores only the fields that change altered, and asks first if they changed again. Undo itself is not logged and there is no redo. | Later edits to other fields are kept. |
| 2026-12-24 | Lists are soft-deleted (`deleted_at`), and the settings table holds only the timezone for now. | Needed for undo; the rest arrives with the Settings screen. |
| 2026-12-24 | The API applies Alembic migrations when it starts. The phase 0 spike and its chat UI are removed. | One command to run; the assistant is rebuilt in phase 3. |
| 2026-12-24 | shadcn/ui with Radix (`radix-nova`), Inter and Newsreader bundled locally. Controls are 44px below 768px. | Plan tokens and touch targets; no font CDN. |
| 2026-12-24 | Backend tests use a `lifeos_test` PostgreSQL database; browser tests use `lifeos_e2e` and the installed Google Chrome. | Tests the real migrations without a browser download. |
| 2026-12-24 | Deleting a task by hand asks for confirmation, and can still be undone. | Owner's choice. |
| 2026-12-24 | Working time defaults to every day, 09:00–21:00, stored in settings until the Settings screen arrives. | Owner's choice. |
| 2026-12-24 | Events are timed only, no all-day events. | Owner's choice; matches the plan's data model. |
| 2026-12-24 | Today lists an unfinished task planned for an earlier day, with no due date, together with the overdue ones. | Owner's choice. |
| 2026-12-24 | FullCalendar 7.2.0 through `@fullcalendar/react` (MIT parts only), with its classic theme set to the design tokens. Loaded only on the calendar page. | Version 7 replaced the separate plugin packages. Keeps the first load small. |
| 2026-12-24 | The API takes and returns event times as wall-clock times in the settings timezone and stores UTC. The grid is told all times are UTC, so it shows them unchanged. | Same form as task times, and correct whatever the browser's timezone is. |
| 2026-12-24 | An overlap is saved first, then the popover offers "Find another slot" (next free time from there, never in the past, within 14 days) or "Keep both". Away from the calendar grid the overlap is in the saved message. | Nothing is lost if the popover is ignored, and Undo still works. |
| 2026-12-24 | Finished tasks stay on the calendar, faded, and take no time. Overlapping blocks sit side by side. | Plan was silent; keeps a record of the day and keeps both readable. |
| 2026-12-24 | The unscheduled column holds unfinished main tasks without a start time. Subtasks can be timed from their own panel. Below 1200px it opens as a sheet, and each task has a Schedule button. | Keeps the column short, and gives every drag a tap alternative. |
| 2026-12-24 | `plan` orders by overdue, deadline, priority, then shortest first. A task is at risk when it ends after its deadline or finds no place before it. It has no button until phase 4. | Plan section 8; Plan my day belongs to phase 4. |
| 2026-12-24 | Phone and laptop browser tests run side by side on their own ports and databases. | Half the waiting time. |

## Open

- College timeline, presentation and report requirements: to be provided later.
- Demo location (local or hosted).
- Local fallback model.
- Gemini key: `403 The Gemini API free tier is not available for this project`. Rechecked 2026-12-24 at the start of phase 1 with both configured models: same 403. Google decides free-tier eligibility per project, so a new key in the same project will not help. Needed before phase 3; Ollama `qwen3.5:4b` is the fallback plan.
- CopilotKit's dependencies have `npm audit` warnings. Recheck when phase 3 uses it again.

## Versions (exact pins are in `backend/uv.lock` and `frontend/package-lock.json`)

Phase 2 added FullCalendar 7.2.0 and temporal-polyfill, which it requires.

Phase 1 added Alembic, TanStack Query 5, React Router 8, shadcn 4.24.1, radix-ui 1.9, Playwright.

Python 3.13, FastAPI 0.168.4, SQLAlchemy 2.1.10, LangChain 1.7.1, LangGraph 1.3.6, langchain-google-genai 4.6.1, ag-ui-langgraph 0.2.0, CopilotKit react-core 1.93.1, React 19.3, Vite 8, TypeScript 7.1, Tailwind 4.3.5.
