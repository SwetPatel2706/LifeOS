# Demo script

About 8 minutes. It shows the three things the project must demonstrate: natural-language actions, approval of significant changes, and replanning a slipped day.

## Before

Do it between 10:00 and 15:00. The sample day then has room before and after now, and the project meeting is well before 17:00.

1. Start the database (`colima start`, then `docker compose up -d --wait`).
2. Start the sample data, which begins afresh each time:

   ```bash
   cd backend && uv run python -m app.demo
   ```

   ```bash
   cd frontend && npm run dev
   ```

3. Open http://localhost:5173, ask the assistant "What is on tomorrow?" so the model is loaded, then choose **New chat** and go back to Today.
4. A reminder pops up two minutes after the start. Hide it, or use it in step 6.

## Script

| | Time | Do | Say |
| --- | --- | --- | --- |
| 1 | 0:00 | Show **Today** | One page: events, tasks with a time, what needs attention. Everything here also works without AI. |
| 2 | 1:00 | Open the assistant (Ctrl+K): "Add a DBMS quiz tomorrow at 4 pm and remind me an hour before" | One sentence, two actions. Creating is not significant, so it runs at once and shows Undo. |
| 3 | 2:30 | **New chat**: "Delete the groceries task", then **Cancel** | A delete always waits. The rule is in the backend, not in the prompt, so the model cannot skip it. |
| 4 | 3:30 | **New chat**: "Move the project meeting to 5 pm", then **Approve** | Moving something on the calendar also waits. The card shows the old and the new time. |
| 5 | 4:45 | On Today, in "Your plan slipped", choose **Need more time** for *Revise binary trees*, then **1 hour** | The app never assumes how much. The scheduler makes the plan, not the model. Events stay fixed. Compare the two sides and **Apply**. |
| 6 | 6:00 | **Undo** the plan from Activity | The whole plan is one change with one Undo. |
| 7 | 7:00 | Show the results table in the report | Approval violations and overlapping blocks are measured in the database. |

Use these sentences as they are, and a new chat for each. Every step was rehearsed three times in a row with `qwen3.5:9b` on 25 December 2026, and each reply took about 13 to 24 seconds. Talk about the rule while you wait.

Do not show "Set all tasks in College to high priority". In one rehearsal the model changed only one task and said that all were done.

## If the model fails

- The assistant shows what is wrong and a **Try again** button. Go on with steps 1, 5 and 6: planning, approval of a plan and undo use no model.
- To rehearse this on purpose, start the API with a model that does not exist:

  ```bash
  cd backend && MODEL=ollama:none FALLBACK_MODEL= uv run python -m app.demo
  ```

- If nothing starts, show the screenshots in the report.

## Likely questions

- **Can the model get around the approval?** No. The check runs between the model and the tools, and the browser cannot insert tool calls either. The evaluation reads the change log to confirm it.
- **What if it does the wrong small thing?** The result is on a card with Undo, and Activity keeps it.
- **Why not let the model plan the day?** Placing blocks has a right answer. Plain code finds it every time, and can be tested.
- **Why a local model?** No free cloud tier was available to the project, and the data stays on the laptop. Another model is one line in `.env`.
