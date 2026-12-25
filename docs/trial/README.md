# Classmate trial

A 20-minute session with each of 3 to 5 classmates, one at a time, on your laptop. It shows where people get stuck, which the automatic tests cannot. With this few people the numbers are only a hint, so what they say and where they hesitate matters most.

## Before each person

1. Run it between 11:00 and 18:00, so the sample day has room before and after now.
2. Start the sample data afresh. It is made up, and your own data is not touched.

   ```bash
   cd backend && uv run python -m app.demo
   ```

   ```bash
   cd frontend && npm run dev
   ```

3. Open http://localhost:5173 and ask the assistant "What is on tomorrow?" once, so the model is loaded. Then choose **New chat**.
4. Give the person a number (P1, P2 and so on). Do not write down names.

## Say this first

> This is LifeOS, a planner for students with an assistant. I am testing the app, not you. All the data is made up. Please say what you are thinking as you go. I will not help unless you are stuck for two minutes. You can stop at any time. I will note what happens under a number, not your name, and use it in my project report. Is that all right?

Go on only if they agree.

## Tasks

Read one task at a time. Do not say which button to use.

| | Task | Finished when |
| --- | --- | --- |
| 1 | "Look at this page and tell me what your day looks like." | They mention the running task, or the one that slipped |
| 2 | "Add a task to print your certificate, due in three days." | The task exists with that due date |
| 3 | "You did not finish *Revise binary trees*. You need one more hour. Sort it out." | The new plan is applied |
| 4 | "Ask the assistant to add a class tomorrow at 4 pm, and to remind you before it." | The event and its reminder exist |
| 5 | "Ask the assistant to delete the groceries task. When it asks, change your mind." | The change is rejected and the task is still there |
| 6 | "Take back the change you made to your day in task 3." | The change is undone |

For each task note in [results.csv](results.csv): `yes` (alone), `help` (after a hint) or `no`, the time in seconds, and one short remark. Write down their words where you can.

## Afterwards

Hand over the [feedback form](feedback-form.md). Copy the answers to `results.csv`, on the rows named `form`.

## In the report

Report how many finished each task alone, the middle time, the scores as counts ("4 of 5 agreed") and the two or three problems that came up most. Say how many people took part and that they are classmates.
