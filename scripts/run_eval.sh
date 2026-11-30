#!/usr/bin/env bash
# Reproduce the 72-conversation run (3 telecom tasks x 6 trials x 4 agent models).
#
# Run from inside a clone of https://github.com/sierra-research/tau2-bench (tested at commit 768f3d8),
# after `uv sync`. Requires:
#   - the Ollama desktop app running and signed in (serves cloud models at localhost:11434)
#   - OPENAI_API_KEY set: the customer simulator is OpenAI gpt-4.1-2025-04-14 (tau2's default)
#
# Agents are called through LiteLLM's OpenAI-compatible route: the `openai/` prefix selects the
# request format, and api_base points it at the local Ollama server. The only calls to OpenAI are
# the customer simulator's. Telecom has no LLM judge.
#
# Two gotchas hit while setting this up:
#   - `--task-set-name telecom_small` crashes at 768f3d8 (get_tasks_small() takes no task_split_name).
#     Use the "small" split of the default telecom task set instead: `--task-split-name small`.
#   - In zsh (the macOS default), `$m:cloud` is read as a history modifier on $m and becomes "...loud".
#     Write `${MODEL}:cloud`.
set -euo pipefail

OLLAMA='{"temperature":0,"api_base":"http://localhost:11434/v1","api_key":"ollama"}'
CUSTOMER="gpt-4.1-2025-04-14"   # held constant so every agent faces the same customer
TRIALS="${TRIALS:-6}"

for MODEL in kimi-k3.1-pro deepseek-v4.1-flash minimax-m3.1-flash glm-5.3; do
  uv run tau2 run --domain telecom --task-split-name small \
    --task-ids '[mobile_data_issue]data_mode_off[PERSONA:None]' \
               '[mobile_data_issue]data_saver_mode_on[PERSONA:Easy]' \
               '[service_issue]lock_sim_card_pin[PERSONA:Hard]' \
    --agent-llm "openai/${MODEL}:cloud" --agent-llm-args "$OLLAMA" \
    --user-llm "$CUSTOMER" --user-llm-args '{"temperature":0}' \
    --num-trials "$TRIALS" --max-concurrency 2 \
    --save-to "telecom-${MODEL}" \
    --auto-resume
done
# Results land in data/simulations/telecom-<model>/results.json; copy them to runs/<model>/ in this repo.
#
# How the original run was done: first with TRIALS=4, then the same command with TRIALS=6.
# With the same seed (default 300), the per-trial seeds for trials 1-4 are unchanged, so tau2's
# resume skips them and runs only trials 5-6, appending to the same results.json.
