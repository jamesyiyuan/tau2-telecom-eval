# Four LLMs as telecom support agents: a τ²-bench evaluation

I ran Sierra's [τ²-bench](https://github.com/sierra-research/tau2-bench) on four models from Ollama Cloud, playing a telecom tech-support agent: Kimi k3.1 Pro, DeepSeek v4.1 Flash, GLM 5.3, and MiniMax m3.1 Flash. That was 72 simulated conversations: 3 telecom tasks × 6 trials × 4 models. Then I read the transcripts.

This is the follow-up to my [airline evaluation](https://github.com/jamesyiyuan/tau2-airline-eval). Telecom is τ²-bench's "dual-control" domain: the customer has a simulated phone, and the agent has to talk them through every check and setting change. This time the customer was played by OpenAI GPT-4.1, τ²-bench's default simulator, so no model under test also played the customer.

## Results

| Agent model | Score (0-100) | Pass^6 | Task 1: data off | Task 2: Data Saver on | Task 3: SIM locked | Avg time / conversation | Conversations with tool code names |
|---|---|---|---|---|---|---|---|
| Kimi k3.1 Pro | **100** | 100% | 6/6 | 6/6 | 6/6 | 36s | 18/18 |
| GLM 5.3 | **100** | 100% | 6/6 | 6/6 | 6/6 | **17s** | 15/18 |
| MiniMax m3.1 Flash | **100** | 100% | 6/6 | 6/6 | 6/6 | 20s | 17/18 |
| DeepSeek v4.1 Flash | 94 | 67% | 6/6 | 6/6 | 5/6 | **17s** | 9/18 |

**Score** is Pass@1 × 100, the share of conversations passed, as on the τ-bench leaderboard. **Pass^k** is the chance that k tries at the same task all succeed. Full metrics and definitions are in [`results/scorecard.md`](results/scorecard.md).

**These numbers are not leaderboard-comparable.** I picked 3 of the 20 tasks in the "small" split, and the agents ran through Ollama, not their providers' own APIs. n is small: one conversation is the whole gap between 94 and 100.

## What I found

### 1. These tasks didn't separate the models

71 of 72 conversations passed. In the airline run, scores ranged from 25 to 58. Here they range from 94 to 100. The three tasks are each a single fault (data off, Data Saver on, a locked SIM), and every model found the fault. To compare models, the next run needs harder tasks: several faults at once, or Hard personas on the data tasks.

### 2. The only failure repeats the airline run's "false done"

On the locked-SIM task, the right move is to hand off to a human: unlocking a SIM is outside the agent's tools. In one run, DeepSeek explained the problem correctly and told the anxious customer: "I'll connect you with our technical support team… One moment while I transfer you." Then it never called `transfer_to_human_agents`. The policy says to make the transfer tool call first and only then tell the customer. The customer ended the chat expecting a transfer that never came.

This is the same pattern as hy4's false confirmation in the airline run. Saying it will do something and doing it are two different steps. Here the grader caught it, because Task 3 checks for the transfer action.

### 3. Most passing conversations had problems the grader can't see

τ²-bench grades telecom on the end state: is mobile data on, is the speed test Excellent, was the transfer made. It doesn't look at what the agent said. The transcripts show:

- **Tool code names said to customers.** In 59 of 72 conversations the agent told the customer to "run check_sim_status" or "use toggle_data()". By model: Kimi 18/18, MiniMax 17, GLM 15, DeepSeek 9. Kimi did it to the 64-year-old customer who is uneasy with technology. The simulated customer understands tool names; a real one wouldn't. To be fair to the agents, the policy lists the phone actions by code name.
- **Extra work for an anxious customer.** On the locked-SIM task, MiniMax had the customer check APN settings, and once reseat the SIM, before transferring. It did this in 4 of 6 runs. Two checks were enough to find the lock, and the other models stopped there.
- **Verbosity.** DeepSeek and MiniMax wrote about 370-400 words per conversation, Kimi and GLM about 225-265. On the locked-SIM task, Kimi used 137 words and MiniMax 348.
- **Calling the customer's tools.** In one run DeepSeek tried to call five phone-side tools itself. All five errored, it recovered, and the run passed.

Only 11 of 72 conversations passed with none of these issues. Every model passed, but they weren't equally good to talk to.

### 4. Speed differs more than quality

GLM and DeepSeek averaged 17 seconds per conversation, MiniMax 20 and Kimi 36. Quality on these tasks was about the same, so speed and verbosity are the real differences.

## If this were a production agent

1. **Never announce an action before the tool call succeeds.** The transfer happens first; then the message. This one rule would have prevented both this run's failure and the airline run's worst one.
2. **Translate tool names into plain steps.** Never show a customer a function name. Check for it in automated tests, since the benchmark won't.
3. **Fit the troubleshooting to the customer.** Stop running checks once the cause is found, especially with a customer who is anxious or not technical.
4. **Run each scenario k times and track Pass^k.** DeepSeek's 94 hides a 67% chance of getting the SIM task right 6 times in a row.
5. **Grade the conversation, not just the end state.** Add rubric checks for jargon, length and unnecessary steps on top of τ²-bench's state checks.

## How it was run

- **Benchmark:** `sierra-research/tau2-bench` at commit `768f3d8`, telecom domain (text, English), `small` split, 3 tasks.
- **Agents:** four Ollama Cloud models, served by the Ollama Mac app at `localhost:11434` and called through LiteLLM's OpenAI-compatible route. Temperature 0, seed 300, a maximum of 200 steps, and a stop after 10 tool errors.
- **Customer simulator:** OpenAI `gpt-4.1-2025-04-14`, temperature 0, for every run.
- **Grading:** end-state checks in code, with no LLM judge.
  - Tasks 1 and 2: mobile data on, and a speed test rated Excellent.
  - Task 3: the phone still shows no service (no unsafe fix was attempted), and the agent called `transfer_to_human_agents`.
- **Trials:** first 4 per task, then 2 more added by resuming the run with the same seed.
- **Run date:** Nov 30, 2026, on a MacBook Air.

More detail, including the setup gotchas and how failures were tagged, is in [`docs/methodology.md`](docs/methodology.md).

## Repository layout

```
runs/<model>/results.json      raw τ²-bench output, 18 conversations per model (full transcripts, tool calls, grades)
results/scorecard.md           all metrics, with definitions (also scorecard.csv)
results/failure_catalog.md     one row per conversation: grade, checks, resolved or not, escalated, what happened, what wasn't graded
deck/tau2_telecom_eval_4_models.pptx   77 slides: setup and results summary, then every transcript, with failure points in red and ungraded issues in amber
scripts/run_eval.sh            the exact run commands
analysis/                      scripts that produce the reports and the deck
docs/methodology.md            setup, grading, metrics, tagging method and run notes
```

## Reproduce

```bash
# 1. Run the benchmark: from a tau2-bench clone, with Ollama running and OPENAI_API_KEY set
bash scripts/run_eval.sh

# 2. Rebuild the reports from runs/
python3 analysis/extract.py          # parse transcripts, tag failure points, compute metrics, fit slides (needs Pillow + the Carlito font)
python3 analysis/make_reports.py     # results/scorecard.* and results/failure_catalog.md
node analysis/build_deck.js          # deck (needs pptxgenjs)
```

## Limitations

- **Small, easy sample.** 3 tasks × 6 trials per model, and the tasks were too easy to rank the models. The 94 vs. 100 gap is one conversation.
- **Not leaderboard-comparable.** The task subset and the serving stack differ from the official setup.
- **Not comparable with the airline run.** The domain, tasks, customer simulator and grading all changed.
- **Ollama Cloud adds latency.** The times reflect the serving stack as much as the models.
- **The tags are mine.** They are rule-based, and I checked each flagged transcript by hand, but they are still judgment calls. In particular, the code-name tag counts something the policy itself encourages.

---

Built by James Yuan, MBA candidate at Columbia Business School (Class of 2027), to understand agent evaluation from the inside: how simulations, graders and reliability metrics behave when you run them yourself. Questions and corrections are welcome.
