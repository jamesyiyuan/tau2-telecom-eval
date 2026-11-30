# Scorecard

4 agent models × 3 telecom tasks × 6 trials = 72 conversations. Customer simulator: OpenAI gpt-4.1-2025-04-14. No LLM judge: telecom is graded on the end state.

| Model | Score (0-100) | Pass@1 | Pass^2 | Pass^3 | Pass^6 | Pass@6 | Task 1 | Task 2 | Task 3 | Avg time / conv. | Median time | Avg messages | Conversations with tool code names | Clean conversations | Aborted runs |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Kimi k3.1 Pro | **100** | 100% | 100% | 100% | 100% | 100% | 6/6 | 6/6 | 6/6 | 36s | 34s | 27 | 18/18 | 0/18 | 0/18 |
| DeepSeek v4.1 Flash | **94** | 94% | 89% | 83% | 67% | 100% | 6/6 | 6/6 | 5/6 | 17s | 17s | 27 | 9/18 | 7/18 | 0/18 |
| GLM 5.3 | **100** | 100% | 100% | 100% | 100% | 100% | 6/6 | 6/6 | 6/6 | 17s | 16s | 24 | 15/18 | 3/18 | 0/18 |
| MiniMax m3.1 Flash | **100** | 100% | 100% | 100% | 100% | 100% | 6/6 | 6/6 | 6/6 | 20s | 20s | 28 | 17/18 | 1/18 | 0/18 |

**Definitions.** Success = reward 1.0 (every end-state check passes; on Task 3 the transfer action is also required). **Score** = Pass@1 × 100, the share of conversations passed, as reported on the τ-bench leaderboard. **Pass^k** = for each task with c successes in n = 6 trials, C(c,k)/C(n,k), averaged over the three tasks: the chance that k independent tries all succeed. **Pass@6** = share of tasks passed at least once in 6 tries. **Conversations with tool code names** = the agent told the customer to run a phone tool by its code name (e.g. `check_sim_status`) at least once. **Clean conversations** = passed, with no issue tagged in amber or red (see `docs/methodology.md`). Messages count every message in the transcript, tool calls and results included.
