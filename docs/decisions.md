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
| 2026-12-24 | Phase 3 runs on local Ollama models: `qwen3.5:9b`, then `qwen3.5:4b`. Gemini returns by changing `.env`. | The Gemini key is still refused (403, no free tier for its project). The 9b model did best of four in a small trial. |
| 2026-12-24 | CopilotKit is removed. The chat is our own React UI on the open `@ag-ui/client`, and the backend sends AG-UI events itself. Replaces "Keep CopilotKit". | It warns that `selfManagedAgents` needs a paid licence key in production, and the custom cards used nothing else from it. The `npm audit` warnings went with it. |
| 2026-12-24 | The client may only send a new message, an answer to the open question, or a retry. The server ignores all other fields. | Nobody can insert tool calls or skip the approval step. |
| 2026-12-24 | Approvals run between the model and the tools: one step decides and saves the decision, the next pauses. Replaces `interrupt()` inside each tool. | No tool call can avoid it, one card covers all changes, and a rejected change stays rejected if the data changed meanwhile. |
| 2026-12-24 | The limit of two edits is counted over the whole request, including subtasks completed along with a task. | One change at a time would get around it. |
| 2026-12-24 | Moving, retiming or unscheduling something on the calendar needs approval; giving an untimed task its first time does not. Other edits of calendar items count as normal edits. | Owner approved the first part; the plan was silent on the rest. |
| 2026-12-24 | New lists always need approval. An answer in writing to an approval rejects the whole request and is sent as a new message. | Plan section 7; nothing runs that the user is still discussing. |
| 2026-12-24 | Reminders are saved in phase 3 by the assistant. The bell, the pop-ups and snooze stay in phase 5. An item has one pending reminder; without a time it is at the start of working hours. | Owner's choice. |
| 2026-12-24 | `ask_every_change` is enforced in the backend; its switch arrives with the Settings screen. | Owner approved. |
| 2026-12-24 | Chat messages live only in the LangGraph checkpointer, under the conversation's id. There is no `message` table. | One copy cannot disagree with another. |
| 2026-12-24 | The model sees the last 8 requests of a chat. | Local models have a short context. |
| 2026-12-24 | Look-ups are shown as a card only when the request changed nothing. | They are often just a step on the way to a change. |
| 2026-12-24 | A stopped or failed request is dropped when the user writes something new. "Try again" continues it instead. | The model otherwise did the stopped request together with the next one. |
| 2026-12-24 | Phase 3 closed: 26 of 26 commands in `evals/commands.jsonl` passed on `qwen3.5:9b`, with no approval violations. | The prompt was tuned on these same commands, so phase 6 needs new ones. Replies took about 7 to 25 s on the owner's Mac. |
| 2026-12-24 | Today shows events and timed tasks in order, then "Anytime today", then "Needs attention": overdue, planned for an earlier day, or due within 2 days without a day. Replaces the plain list and the "missed" view. | It asked only for tasks planned today, so events and tasks due soon were missing. |
| 2026-12-24 | Browser tests run in four parts, each server with its own Vite cache. | Servers sharing one cache broke each other's pages, and refused to start while the app was open. |
| 2026-12-24 | "Plan my day" places today's untimed tasks and everything under Needs attention into free working time. Tasks that have a time stay. | Owner's choice. |
| 2026-12-24 | More time moves only the tasks in the way, to the next free time. Replaces "run the planner on the remaining tasks" in plan section 8. | Owner's choice; fewer changes to review. |
| 2026-12-24 | The planning buttons use the scheduler and a written reason, no model. The assistant has `propose_plan` and `apply_plan` for the same plans. | Owner's choice; instant, and works with the model off. |
| 2026-12-24 | If an event blocks the extra time, what is left of the task moves as one block to the next free time. A task that already ended goes on from the next quarter of an hour. | Events never move, and a task has one block. |
| 2026-12-24 | The task being worked on may run past working hours, up to midnight. Tasks moved out of its way may not. | The user asked for that time; the others were not asked about. |
| 2026-12-24 | A task moved to tomorrow keeps its length but has no time. A task that does not fit is left without a time unless "Move to tomorrow" is chosen. | No time is invented; Plan my day places it tomorrow. |
| 2026-12-24 | A subtask is not planned when its task is, or already has its place today. | The same work would be booked twice. |
| 2026-12-24 | A proposal is saved in the `plan` table until its day is over. Applying it is refused if a task in it changed or a slot was taken; the screen then shows a new plan. | What was reviewed is exactly what is written, also after a restart. |
| 2026-12-24 | The review shows two lists side by side, not a time grid, and has no Edit button. | Short tasks are unreadable on a grid. The plan does not say what Edit does; tasks can be moved on the calendar. |
| 2026-12-24 | The slipped banner is for tasks whose time ended today. Earlier days are under Needs attention. | Plan section 8, and no task is shown twice as late. |
| 2026-12-24 | Browser tests and evals run with a fixed time of day. | Planning gives other results in the evening. |
| 2026-12-24 | `propose_plan` refuses a task without an amount of time, and says what to ask. | The small model invented 30 or 60 minutes. |
| 2026-12-24 | `create_task` with a start time is refused when an unfinished task has a title containing the new one, unless `is_new` is set. | The small model added a second essay instead of scheduling the first. |
| 2026-12-24 | `list_events` on days without events, or without timed tasks, also returns the next ones, up to 14 days ahead. | "My meeting" was looked for only today. |
| 2026-12-24 | Phase 4 closed: the last full run passed 29 of 30 commands on `qwen3.5:9b`, with no approval violations. | `move-timed-task` failed, was fixed, and then passed twice; the six calendar commands were run again, not all 30. The prompt was tuned on these commands, so phase 6 needs new ones. |
| 2026-12-24 | Done on a reminder completes its task. For an event it only closes the reminder. Completing a task in any other way closes its reminder too. | Owner approved the first part; the rest follows from it. |
| 2026-12-24 | Reminders are never added by themselves, only from the bell or by asking the assistant. | Owner approved. |
| 2026-12-24 | The default reminder is 15 minutes before the start, or at the start when that is too soon. With only a day it is when working hours start. With no usable time the bell asks for one. The assistant uses the same default. | Owner approved; one rule everywhere. |
| 2026-12-24 | A reminder moves by the same amount as its task or event, also when a plan is applied. When a task gains or loses its time, only a change of day moves it. | Owner approved the first part; there is no amount between a time and no time. |
| 2026-12-24 | Snooze for tomorrow means the start of working hours. Snooze is offered only for a reminder that is due. | Owner approved the first part; an upcoming one has its time changed from the task or event. |
| 2026-12-24 | `shown_at` replaces the reminder state `shown`. It is not in the change log. A reminder pops up once, and again if it is moved or snoozed. | Popping up is not a change the user made, and must not get in the way of Undo. |
| 2026-12-24 | The app asks for reminders every 15 seconds. The pop-up shows one and counts the rest; it stays until it is answered or hidden. | Simple, and on time enough for reminders set to the minute. |
| 2026-12-24 | Changes to settings go through the change log and can be undone. The timezone has no setting on the screen. | Owner approved. |
| 2026-12-24 | Settings is reached from the Lists tab on a phone, next to Activity. | The bottom bar has no room. |
| 2026-12-24 | The first-run screen on Today shows until there is a task in any list. | Plan section 12, phase 5. |
| 2026-12-24 | Browser tests check every page with axe-core against WCAG 2.2 AA. Text on the warning colour is darker (`#532200`, from the Stitch export) than in the plan. | The plan's pair had too little contrast. |
| 2026-12-24 | On the calendar the title of a block is the button, not the whole block. A click anywhere on it still opens it. | A button may not hold the task's checkbox. |
| 2026-12-24 | Phase 6 is measured with 69 new commands, committed before the first run. The first result is reported as it is. | The 33 old ones were used to write the prompt. |
| 2026-12-24 | The evaluation finds approval violations and overlaps in the change log, with rules written separately from the app's. | A check that uses the same code would share its mistakes. |
| 2026-12-24 | First result on the new commands: 47 of 69 on `qwen3.5:9b`, 40 of 69 on `qwen3.5:4b`, no approval violations. The old ones: 33 of 33. | `docs/report.md`, section 7. |
| 2026-12-25 | Not merged: letting the model write days as words and working out the date in code. | 48 of 69, so no real gain. The model went on writing dates itself. The code is on the local branch `try-date-words`. |
| 2026-12-25 | The MCP server reuses the assistant's tools and `review()`. Approval is asked by the other app (elicitation); without that the change is refused. The limit of two edits counts over the connection, until something is approved. | One set of rules. MCP does not say where a request ends. |
| 2026-12-25 | The demo moves an event to show approval, and does not edit a whole list. | The model did the whole list in one rehearsal and one task of it in another. |
| 2026-12-25 | Dates in a tool call are checked in code against the days the user named. Another day is sent back once; the same date again is accepted. Built-in assistant only. | The user can mean a day without naming it, so a hard block would be wrong. MCP does not pass on the user's words. |
| 2026-12-25 | The date check was measured with 31 new commands (`evals/dates.jsonl`), committed with the code before the first run: 17 of 31 without it, 25 of 31 with it, nothing lost. | `docs/report.md`, section 7.6. |
| 2026-12-25 | Solved: "in 3 days", "the day before Friday" and "next Tuesday" are worked out in code (`graph/dates.py`). A wrong date that the model repeats needs approval, on a card that names the right day. Replaces "the same date again is accepted". | A wrong date was saved without the user noticing. |
| 2026-12-25 | Solved: a tool call that Ollama cannot read ("XML syntax error") is asked for again up to two times, with temperature 0.5 (`RetryBrokenCall` in `llm.py`). | At temperature 0 the model repeats the same broken call, so a plain retry does not help. |
| 2026-12-25 | Second round, 30 new commands (`evals/dates2.jsonl`): 24 before, 29 after, nothing lost. | `docs/report.md`, section 7.6. |
| 2026-12-25 | The evaluation replays saved replies to unchanged requests (`evals/replay.py`), and does not run commands in parallel. | Ollama 0.31.1 does not support parallel requests for qwen3.5. Three parts side by side took as long as one after another, and memory ran low. |

## Open

- The assistant sometimes creates a new task instead of changing the one that exists ("The compiler assignment is due in 3 days"), and does not ask when two tasks fit. Now the largest group of failures.
- Classmate trial: kit in `docs/trial`, not held yet. Section 7.7 of the report waits for it.
- College timeline, presentation and report requirements: to be provided later.
- Demo location (local or hosted).
- Gemini key: still `403 The Gemini API free tier is not available for this project` on 2026-12-24 (start of phase 3). Google decides this per project, so a new key in the same project will not help. Not blocking: local models are used.
- Renaming and deleting chats is in the Stitch design but not in the plan. Not built.

## Versions (exact pins are in `backend/uv.lock` and `frontend/package-lock.json`)

Phase 6 added mcp 2.4.1.

Phase 5 added @axe-core/playwright 4.14.1, for tests only.

Phase 3 added langchain-ollama 1.2.0 and ag-ui-protocol 1.0.0, and removed CopilotKit and ag-ui-langgraph.

Phase 2 added FullCalendar 7.2.0 and temporal-polyfill, which it requires.

Phase 1 added Alembic, TanStack Query 5, React Router 8, shadcn 4.24.1, radix-ui 1.9, Playwright.

Python 3.13, FastAPI 0.168.4, SQLAlchemy 2.1.10, LangChain 1.7.1, LangGraph 1.3.6, langchain-google-genai 4.6.1, @ag-ui/client 1.0.5, React 19.3, Vite 8, TypeScript 7.1, Tailwind 4.3.5.
