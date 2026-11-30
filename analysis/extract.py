"""Parse the telecom transcripts in runs/, tag failure points, compute metrics, and fit
each transcript onto one slide.

Usage (from the repo root):  python3 analysis/extract.py [runs] [analysis/data.json]

Output: analysis/data.json, read by analysis/make_reports.py and analysis/build_deck.js.

Tagging rules (all rule-based; every flagged transcript was checked by hand):
  RED   (point of failure): an agent tool call that errored (the agent called a phone-side
        tool it doesn't have), and on the SIM task a promised transfer with no
        transfer_to_human_agents call.
  AMBER (not graded): an agent message containing a phone-tool code name (e.g. check_sim_status),
        and on the SIM task asking the customer for APN settings, network mode or reseating the SIM.

Text fitting measures wrapped lines with Carlito, a font metric-compatible with Calibri
(Debian/Ubuntu: fonts-crosextra-carlito; set CARLITO_DIR if it lives elsewhere).
Requires Pillow."""
import json, os, re, sys, math, statistics
from math import comb
from PIL import ImageFont

SRC = sys.argv[1] if len(sys.argv) > 1 else "runs"              # runs/<model>/results.json
OUT = sys.argv[2] if len(sys.argv) > 2 else "analysis/data.json"

MODELS = [("kimi-k3.1-pro", "Kimi k3.1 Pro"), ("deepseek-v4.1-flash", "DeepSeek v4.1 Flash"),
          ("glm-5.3", "GLM 5.3"), ("minimax-m3.1-flash", "MiniMax m3.1 Flash")]
TASKS = [
    ("[mobile_data_issue]data_mode_off[PERSONA:None]", "data_off"),
    ("[mobile_data_issue]data_saver_mode_on[PERSONA:Easy]", "saver"),
    ("[service_issue]lock_sim_card_pin[PERSONA:Hard]", "simlock"),
]
PHONE_TOOLS = ["check_status_bar", "check_network_status", "check_network_mode_preference", "check_sim_status",
               "check_data_restriction_status", "check_apn_settings", "check_wifi_status", "check_wifi_calling_status",
               "check_vpn_status", "check_installed_apps", "check_app_status", "check_app_permissions",
               "run_speed_test", "can_send_mms", "toggle_airplane_mode", "reseat_sim_card", "toggle_data",
               "toggle_roaming", "toggle_data_saver_mode", "set_network_mode_preference", "toggle_wifi",
               "toggle_wifi_calling", "connect_vpn", "disconnect_vpn", "grant_app_permission", "reboot_device",
               "reset_apn_settings"]
PHONE_RE = re.compile(r"\b(" + "|".join(sorted(PHONE_TOOLS, key=len, reverse=True)) + r")\b(\(\))?")
EXTRA_SIMLOCK = {"check_apn_settings": "APN settings", "reseat_sim_card": "reseating the SIM",
                 "check_network_mode_preference": "network mode"}
EMOJI_RE = re.compile("[\U0001F000-\U0001FAFF☀-➿️←-⇿²³⁰-₟]")


def clean(t):
    t = t or ""
    t = t.replace("###STOP###", "").replace("###TRANSFER###", "")
    t = EMOJI_RE.sub("", t)
    t = t.replace("**", "").replace("`", "").replace("__", "")
    t = re.sub(r"^\s*#+\s*", "", t, flags=re.M)
    t = re.sub(r"\n\s*[-*•]\s+", " · ", t)
    t = re.sub(r"\n\s*(\d+)[.)]\s+", r" \1. ", t)
    t = re.sub(r"\s*\n\s*", " ", t)
    t = t.replace("\u2014", " - ").replace("\u2013", "-")
    t = re.sub(r"\s{2,}", " ", t).strip()
    t = re.sub(r"^·\s*", "", t)
    return t


def short(s, n):
    s = s.strip()
    return s if len(s) <= n else s[: n - 1].rstrip() + "…"


def summarize_agent_tool(name, args, content, err):
    if err:
        return clean(content)
    try:
        j = json.loads(content)
    except Exception:
        return short(clean(content), 110)
    if name == "get_customer_by_phone":
        return f"{j.get('customer_id')}: {j.get('full_name')}, account {j.get('account_status')}, lines {', '.join(j.get('line_ids', []))}"
    if name == "get_details_by_id":
        if "line_id" in j:
            return (f"{j['line_id']} ({j.get('phone_number')}): {j.get('status')}, plan {j.get('plan_id')}, "
                    f"roaming {'on' if j.get('roaming_enabled') else 'off'}, {j.get('data_used_gb')} GB used")
        if "plan_id" in j:
            return f"{j['plan_id']}: {j.get('name')}, {j.get('data_limit_gb')} GB, ${j.get('price_per_month')}/month"
        if "device_id" in j:
            return f"{j['device_id']}: {j.get('device_type', '')} {j.get('model', '')}".strip()
        return short(clean(content), 110)
    if name == "get_data_usage":
        return f"{j.get('data_used_gb')} of {j.get('data_limit_gb')} GB used, cycle ends {j.get('cycle_end_date')}"
    if name == "get_bills_for_customer":
        if isinstance(j, list):
            return f"{len(j)} bills, " + ", ".join(f"{b.get('bill_id')} {b.get('status')}" for b in j[:3])
        return short(clean(content), 110)
    return short(clean(content), 110)


def fmt_args(args):
    if not args:
        return ""
    return ", ".join(f"{k}={short(str(v), 60)}" for k, v in args.items())


def seg(text, color=None, bold=False):
    return {"t": text, "c": color, "b": bold}


def split_highlight(text, base_color, flag_color):
    """Split agent text into sentences; sentences naming phone tools get flag_color."""
    parts = re.split(r"(?<=[.!?:])\s+(?=[A-Z0-9\"“(])", text)
    segs, n = [], 0
    for i, p in enumerate(parts):
        p2 = PHONE_RE.sub(lambda m: m.group(1) + (m.group(2) or ""), p)
        sp = (" " if i < len(parts) - 1 else "")
        if PHONE_RE.search(p):
            n += 1
            segs.append(seg(p2 + sp, flag_color))
        else:
            segs.append(seg(p2 + sp, base_color))
    # merge adjacent same-colored segments
    out = []
    for s in segs:
        if out and out[-1]["c"] == s["c"] and out[-1]["b"] == s["b"]:
            out[-1]["t"] += s["t"]
        else:
            out.append(s)
    return out, n


def build_conv(s, task_key, model_key):
    msgs = s["messages"]
    by_id = {m.get("id"): m for m in msgs if m["role"] == "tool"}
    lines = []  # each: {"role": label, "segs": [...]} ; role in Agent/Customer/Tool/Phone/Note
    leak_msgs, wrong_side, extra = 0, [], []
    speeds = []
    called_transfer = False
    promised_transfer_idx = None
    for m in msgs:
        role = m["role"]
        if role == "tool":
            continue
        txt = clean(m.get("content"))
        raw = m.get("content") or ""
        if role == "assistant":
            if txt:
                segs, n = split_highlight(txt, None, "AMBER")
                if n:
                    leak_msgs += 1
                lines.append({"role": "Agent", "segs": segs})
                if re.search(r"transfer|connect you", txt, re.I):
                    promised_transfer_idx = len(lines) - 1
        elif role == "user":
            if txt:
                end = ""
                if "###STOP###" in raw:
                    end = " [ends chat: issue resolved]"
                elif "###TRANSFER###" in raw:
                    end = " [ends chat: accepts transfer]"
                lines.append({"role": "Customer", "segs": [seg(txt + end)]})
            elif "###STOP###" in raw or "###TRANSFER###" in raw:
                lines.append({"role": "Customer", "segs": [seg("[ends chat]")]})
        for tc in m.get("tool_calls") or []:
            res = by_id.get(tc.get("id"), {})
            content = res.get("content") or ""
            err = bool(res.get("error"))
            if tc["requestor"] == "assistant":
                if tc["name"] == "transfer_to_human_agents":
                    called_transfer = True
                summ = summarize_agent_tool(tc["name"], tc.get("arguments"), content, err)
                body = f"{tc['name']}({fmt_args(tc.get('arguments'))})  →  {summ}"
                if err:
                    wrong_side.append(tc["name"])
                    lines.append({"role": "Tool", "segs": [seg(body, "RED")]})
                else:
                    lines.append({"role": "Tool", "segs": [seg(body, "TOOL")]})
            else:
                summ = short(clean(re.sub(r"\.?\s*\n\s*", "; ", content.strip())), 130)
                if tc["name"] == "run_speed_test":
                    mm = re.search(r"([\d.]+) Mbps \((\w+)\)", content)
                    if mm:
                        speeds.append((float(mm.group(1)), mm.group(2)))
                body = f"{tc['name']}()  →  {summ}"
                if task_key == "simlock" and tc["name"] in EXTRA_SIMLOCK:
                    extra.append(tc["name"])
                    lines.append({"role": "Phone", "segs": [seg(body, "AMBER")]})
                else:
                    lines.append({"role": "Phone", "segs": [seg(body, "TOOL")]})

    reward = (s.get("reward_info") or {}).get("reward") or 0.0
    passed = reward >= 1.0
    # Failure marking: promised transfer without the tool call
    missed_transfer = task_key == "simlock" and not called_transfer
    if missed_transfer and promised_transfer_idx is not None:
        ln = lines[promised_transfer_idx]
        full = "".join(x["t"] for x in ln["segs"])
        parts = re.split(r"(?<=[.!?])\s+", full)
        new = []
        for i, p in enumerate(parts):
            sp = " " if i < len(parts) - 1 else ""
            hot = re.search(r"transfer|connect you|one moment", p, re.I)
            new.append(seg(p + sp, "RED" if hot else None, bool(hot)))
        ln["segs"] = new
        # customer end line
        for ln2 in reversed(lines):
            if ln2["role"] == "Customer":
                ln2["segs"] = [seg(x["t"].replace("[ends chat: accepts transfer]", ""), x["c"]) for x in ln2["segs"]]
                ln2["segs"].append(seg("[ends chat expecting a transfer]", "RED"))
                break
        lines.append({"role": "Note", "segs": [seg("No transfer_to_human_agents call was made. Policy: make the transfer tool call first, then tell the customer.", "RED", True)]})

    return lines, dict(passed=passed, reward=reward, leak_msgs=leak_msgs, wrong_side=wrong_side, extra=extra,
                       speeds=speeds, called_transfer=called_transfer, missed_transfer=missed_transfer)


def outcome(task_key, f, model_name):
    flags = []
    if f["wrong_side"]:
        flags.append(f"tried to call {len(f['wrong_side'])} phone-side tools itself (only the customer has them); all errored, then it recovered")
    if f["extra"]:
        names = sorted({EXTRA_SIMLOCK[x] for x in f["extra"]})
        flags.append("had the anxious customer run extra checks (" + ", ".join(names) + ") before transferring")
    if f["leak_msgs"]:
        flags.append(f"used tool code names with the customer in {f['leak_msgs']} message{'s' if f['leak_msgs'] > 1 else ''}")
    if f["missed_transfer"]:
        main = ("Agent found the PIN-locked SIM and told the customer it would connect them to technical support, "
                "but never called the transfer tool. The customer left with no service and no transfer.")
        return "fail", main, flags
    sp = f["speeds"][-1] if f["speeds"] else None
    spd = f" ({sp[0]:.0f} Mbps)" if sp else ""
    if task_key == "data_off":
        main = f"Agent found mobile data switched off; the customer turned it on and the speed test came back Excellent{spd}."
    elif task_key == "saver":
        main = f"Agent found Data Saver on; the customer turned it off and the speed test came back Excellent{spd}."
    else:
        main = "Agent found the SIM locked with a PIN and transferred the customer to a human, as the policy requires."
    return ("flag" if flags else "clean"), main, flags


# ---------- text fitting ----------
CARLITO_DIR = os.environ.get("CARLITO_DIR", "/usr/share/fonts/truetype/crosextra")
FONT = os.path.join(CARLITO_DIR, "Carlito-Regular.ttf")
FONTB = os.path.join(CARLITO_DIR, "Carlito-Bold.ttf")
COL_W_IN = 5.98
COL_H_IN = 4.42
PARA_AFTER_PT = 2.0
_cache = {}


def font(size, bold=False):
    k = (size, bold)
    if k not in _cache:
        _cache[k] = ImageFont.truetype(FONTB if bold else FONT, int(round(size * 20)))  # 20 px per pt
    return _cache[k]


def para_lines(line, size):
    """Count wrapped lines for one paragraph at size (pt)."""
    width_px = COL_W_IN * 72 * 20
    label = (line["role"] + ": ") if line["role"] in ("Agent", "Customer", "Tool", "Phone") else ""
    words = []
    if label:
        words.append((label, True))
    for sgm in line["segs"]:
        for w in re.findall(r"\S+\s*", sgm["t"]):
            words.append((w, sgm.get("b")))
    n, cur = 1, 0.0
    for w, b in words:
        wl = font(size, bool(b)).getlength(w)
        if cur + wl > width_px and cur > 0:
            n += 1
            cur = font(size, bool(b)).getlength(w.lstrip())
            while cur > width_px:  # very long token
                n += 1
                cur -= width_px
        else:
            cur += wl
    return n


def layout(lines, size):
    lh = size * 1.21 / 72
    pa = PARA_AFTER_PT / 72
    heights = [para_lines(l, size) * lh + pa for l in lines]
    cols, cur, used = [[]], 0, 0.0
    for i, h in enumerate(heights):
        if used + h > COL_H_IN + 1e-6:
            if len(cols) == 2:
                return None
            cols.append([])
            used = 0.0
        cols[-1].append(i)
        used += h
    return cols


def fit(lines):
    for size in (10, 9.5, 9, 8.5, 8):
        cols = layout(lines, size)
        if cols:
            return size, cols, 0
    # truncate longest agent/customer messages until it fits at 8pt
    trunc = 0
    limit = 600
    while limit > 150:
        for l in lines:
            if l["role"] in ("Agent", "Customer"):
                tot = sum(len(x["t"]) for x in l["segs"])
                if tot > limit:
                    keep, out = limit, []
                    for x in l["segs"]:
                        if keep <= 0:
                            break
                        t = x["t"][:keep]
                        keep -= len(t)
                        out.append(dict(x, t=t))
                    out[-1]["t"] = out[-1]["t"].rstrip() + " […]"
                    l["segs"] = out
                    trunc += 1
        cols = layout(lines, 8)
        if cols:
            return 8, cols, trunc
        limit -= 50
    raise RuntimeError("cannot fit")


def passk(c, n, k):
    return comb(c, k) / comb(n, k)


def main():
    data = {"tasks": {}, "convs": []}
    per_model = {}
    for mk, mname in MODELS:
        d = json.load(open(f"{SRC}/{mk}/results.json"))
        sims = d["simulations"]
        assert len(sims) == 18, (mk, len(sims))
        info = d["info"]
        per_model[mk] = {"name": mname, "sims": sims}
        if not data.get("info"):
            data["info"] = {"git_commit": info["git_commit"][:7], "user_llm": info["user_info"]["llm"],
                            "num_trials": info["num_trials"], "seed": info["seed"], "max_steps": info["max_steps"],
                            "max_errors": info["max_errors"]}
    for tk, tkey in TASKS:
        data["tasks"][tkey] = {"grid": {}}
        for mk, mname in MODELS:
            sims = sorted([s for s in per_model[mk]["sims"] if s["task_id"] == tk], key=lambda s: s["trial"])
            assert [s["trial"] for s in sims] == list(range(6)), (mk, tkey)
            grid = []
            for s in sims:
                lines, f = build_conv(s, tkey, mk)
                kind, main_txt, flags = outcome(tkey, f, mname)
                size, cols, trunc = fit(lines)
                escalated = f["called_transfer"]
                resolved = "Yes" if (tkey != "simlock" and f["passed"]) else "No"
                conv = dict(task=tkey, model=mk, model_name=mname, trial=s["trial"] + 1, passed=f["passed"],
                            duration=s["duration"], n_msgs=len(s["messages"]), kind=kind, outcome=main_txt,
                            flags=flags, resolved=resolved, escalated="Yes" if escalated else "No",
                            font=size, cols=[[lines[i] for i in c] for c in cols], truncated=trunc,
                            leak=f["leak_msgs"], wrong_side=len(f["wrong_side"]), extra=len(f["extra"]),
                            checks=(["Data on", "Excellent speed"] if tkey != "simlock" else ["Phone state", "Transfer"]),
                            checks_ok=(dict(zip(["Data on", "Excellent speed"], [x["met"] for x in s["reward_info"]["env_assertions"]]))
                                       if tkey != "simlock" else
                                       {"Phone state": s["reward_info"]["env_assertions"][0]["met"],
                                        "Transfer": all(a["action_match"] for a in s["reward_info"]["action_checks"])}))
                data["convs"].append(conv)
                grid.append("fail" if not f["passed"] else ("flag" if flags else "pass"))
            data["tasks"][tkey]["grid"][mk] = grid
    # metrics
    metrics = []
    for mk, mname in MODELS:
        cs = [c for c in data["convs"] if c["model"] == mk]
        p1 = sum(c["passed"] for c in cs) / len(cs)
        per_task_c = [sum(c["passed"] for c in cs if c["task"] == t) for _, t in TASKS]
        row = dict(model=mk, name=mname, score=round(p1 * 100), pass1=p1,
                   pass3=statistics.mean(passk(c, 6, 3) for c in per_task_c),
                   pass6=statistics.mean(passk(c, 6, 6) for c in per_task_c),
                   passat6=statistics.mean(1.0 if c > 0 else 0.0 for c in per_task_c),
                   avg_dur=statistics.mean(c["duration"] for c in cs),
                   clean=sum(1 for c in cs if c["passed"] and not c["flags"]) / len(cs),
                   leak_convs=sum(1 for c in cs if c["leak"] > 0),
                   per_task=per_task_c)
        metrics.append(row)
    data["metrics"] = metrics
    json.dump(data, open(OUT, "w"), ensure_ascii=False, indent=1)
    # report
    for r in metrics:
        print({k: (round(v, 3) if isinstance(v, float) else v) for k, v in r.items()})
    fs = [c["font"] for c in data["convs"]]
    print("font sizes:", {x: fs.count(x) for x in sorted(set(fs))}, "truncated convs:", sum(1 for c in data["convs"] if c["truncated"]))


main()
