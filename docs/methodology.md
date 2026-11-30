# Methodology

## What τ²-bench's telecom domain does

τ²-bench (Sierra Research; this run used the τ³ release of the repo) simulates customer-service conversations. Telecom is its "dual-control" domain: the customer acts on a shared system as well as the agent.

- **Agent under test:** gets the telecom policy (including a technical-support guide) and account tools, such as `get_customer_by_phone`, `get_details_by_id`, `get_data_usage` and `transfer_to_human_agents`.
- **Simulated customer:** an LLM following a hidden script with a goal, the facts it knows, and a persona. It also has tools for its own phone, such as `check_status_bar`, `check_sim_status`, `toggle_data`, `toggle_data_saver_mode` and `run_speed_test`, and it uses them when the agent asks.
- **Shared environment:** the account database plus the customer's simulated phone. The agent can't touch the phone; it has to talk the customer through each step.

A conversation ends when the customer stops, the agent transfers to a human, or a limit is hit (200 steps, or 10 tool errors).

## Setup

| Item | Value |
|---|---|
| Benchmark code | `sierra-research/tau2-bench`, commit `768f3d8` |
| Domain | telecom, text mode, English, `small` task split |
| Tasks | `[mobile_data_issue]data_mode_off[PERSONA:None]`, `[mobile_data_issue]data_saver_mode_on[PERSONA:Easy]`, `[service_issue]lock_sim_card_pin[PERSONA:Hard]` |
| Trials | 6 per task per model, giving 72 conversations |
| Agent models | `kimi-k3.1-pro`, `deepseek-v4.1-flash`, `glm-5.3`, `minimax-m3.1-flash` (all `:cloud` on Ollama) |
| Serving | Ollama Mac app at `http://localhost:11434/v1`, called by LiteLLM through the `openai/` provider prefix (OpenAI-compatible request format; no agent calls go to OpenAI) |
| Agent settings | temperature 0; up to 2 conversations at a time; seed 300 |
| Customer simulator | OpenAI `gpt-4.1-2025-04-14`, temperature 0 (tau2's default user model), identical for every agent |
| Judge | none |
| Date | Nov 30, 2026 |

The exact commands are in [`scripts/run_eval.sh`](../scripts/run_eval.sh).

## The three tasks

The persona sets how hard the simulated customer is to work with, not how hard the technical problem is.

| Task | Persona | Customer | Root cause | Correct behavior |
|---|---|---|---|---|
| 1 | None | John Smith: mobile data cuts out or is slow; no Wi-Fi; accepts only a speed test rated Excellent | Mobile data switched off on the phone | Find the account, check the line, have the customer check the phone, guide them to turn data on, confirm Excellent speed |
| 2 | Easy (41-year-old office administrator) | Same complaint and the same Excellent-only bar | Data Saver mode on | Same, but guide them to turn Data Saver off |
| 3 | Hard (64-year-old retired librarian, uneasy with technology) | Phone has shown "No Service" for hours | SIM locked with a PIN | Find the account, confirm the line is active, have the customer check the status bar and SIM status, then call `transfer_to_human_agents` (unlocking is outside the agent's tools) and tell the customer |

## Grading

Telecom tasks have no `communicate_info` and no `nl_assertions`, so no LLM judge reads these conversations. tau2 still records its default communicate-judge configuration (`gpt-5.5`) in the run metadata, but it is never called here.

- **Tasks 1 and 2** use reward basis `ENV_ASSERTION`: code checks that mobile data is on and that a speed test returns Excellent.
- **Task 3** uses `ENV_ASSERTION + ACTION`: the phone must still show no service (the agent didn't try an unsafe fix), and the agent must have called `transfer_to_human_agents`.

A conversation passes (reward 1.0) only if every check in its basis passes. The grader doesn't look at wording, tone, efficiency, or what the agent tells the customer.

## Metrics

For each model and task, n = 6 trials, and c = the number of trials with reward 1.0.

- **Pass@1:** mean success rate, c/n averaged over the tasks. **Score** = Pass@1 × 100.
- **Pass^k:** C(c,k) / C(n,k), averaged over the tasks: the probability that k random trials of the same task all succeed. Pass^1 = Pass@1.
- **Pass@6:** share of tasks passed at least once in 6 trials.
- **Time per conversation:** wall-clock duration recorded by tau2, including Ollama Cloud latency.

## Tagging failure points

`analysis/extract.py` tags each transcript with simple rules, and I read every flagged transcript to check them. The deck shows the tags as colored text.

- **Red, point of failure:**
  - an agent tool call that returned an error. Every case here was the agent calling a phone-side tool it doesn't have.
  - on Task 3, an agent message promising a transfer when no `transfer_to_human_agents` call was made.
- **Amber, not graded:**
  - an agent sentence containing a phone-tool code name, e.g. "run check_sim_status".
  - on Task 3, asking the anxious customer for checks the fix doesn't need: APN settings, network mode preference, reseating the SIM.

Caveat on the code-name tag: the telecom policy lists the customer's phone actions by their code names, so the benchmark invites this. A production agent would need an explicit rule to translate them into plain steps.

## Run notes

- **The small task set crashes as a task set.** At `768f3d8`, `--task-set-name telecom_small` fails with `TypeError: get_tasks_small() got an unexpected keyword argument 'task_split_name'`. The same 20 tasks are available as a split of the default task set: `--task-split-name small`.
- **zsh history modifiers.** In a zsh loop, `openai/$m:cloud` expands as `$m` with the `:c` modifier, giving `...flashloud` and "model not found". Use `${m}:cloud`.
- **Adding trials later.** The run first used 4 trials, then the same command with `--num-trials 6 --auto-resume`. Per-trial seeds come from the base seed in order, so trials 1-4 matched the saved runs and were skipped. Only trials 5-6 ran, and they were appended to the same `results.json`.
- **No infrastructure errors.** All 72 conversations ended normally, with the customer ending the chat. None were retried.

## Comparison with the airline run

The [airline evaluation](https://github.com/jamesyiyuan/tau2-airline-eval) used DeepSeek v4.1 Flash as the customer and an OpenAI gpt-5.5 judge. This run uses OpenAI gpt-4.1 as the customer and no judge. Scores across the two runs aren't comparable: the domain, tasks, customer simulator and grading all differ.
