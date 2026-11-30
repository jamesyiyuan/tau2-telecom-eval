// Build deck/tau2_telecom_eval_4_models.pptx from analysis/data.json (made by analysis/extract.py).
// Usage (from the repo root):  node analysis/build_deck.js
// Requires pptxgenjs (npm install pptxgenjs); jszip comes with it.
const pptxgen = require("pptxgenjs");
const JSZip = require(require.resolve("jszip", { paths: [require.resolve("pptxgenjs")] }));
const fs = require("fs");
const D = JSON.parse(fs.readFileSync("analysis/data.json", "utf8"));
const OUT = "deck/tau2_telecom_eval_4_models.pptx";

// pptxgenjs can't write theme colors, so write the color scheme and fonts into the theme part afterwards.
async function applyTheme(file, theme) {
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const slot = (k, v) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`;
  const order = ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];
  const scheme = `<a:clrScheme name="${theme.name}">` + order.map((k) => slot(k, theme.colors[k])).join("") + "</a:clrScheme>";
  for (const name of Object.keys(zip.files).filter((n) => /^ppt\/theme\/theme\d+\.xml$/.test(n))) {
    let x = await zip.file(name).async("string");
    x = x.replace(/<a:clrScheme[\s\S]*?<\/a:clrScheme>/, scheme)
      .replace(/(<a:majorFont><a:latin typeface=")[^"]*"/, `$1${theme.headFontFace}"`)
      .replace(/(<a:minorFont><a:latin typeface=")[^"]*"/, `$1${theme.bodyFontFace}"`);
    zip.file(name, x);
  }
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
}

const THEME = {
  name: "Tau2 Eval",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1F2933", lt1: "FFFFFF", dk2: "1B2A41", lt2: "F3F5F8",
    accent1: "2F6690", accent2: "1C7C7D", accent3: "C62828", accent4: "2E7D4F",
    accent5: "C27C0E", accent6: "8A94A6", hlink: "2F6690", folHlink: "6B4C9A",
  },
};
const HEX = {
  text: "1F2933", navy: "1B2A41", blue: "2F6690", teal: "1C7C7D", red: "C62828", green: "2E7D4F",
  amber: "C27C0E", amberText: "A86400", gray: "8A94A6", toolText: "6F7B8C", purple: "6B4C9A", muted: "5F6B7A",
  chip: "EEF1F5", greenTint: "E8F3EC", amberTint: "FDF2DF", redTint: "FBE9E9", blueTint: "DCE8F3",
  divText: "DCE3EA", divLabel: "9FB3C8", tileGray: "33435C",
};

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "τ²-bench telecom eval: 4 models";
pres.author = "James Yuan";
const C = pres.SchemeColor;

const MODEL_KEYS = D.metrics.map((m) => m.model);
const MODEL_NAME = Object.fromEntries(D.metrics.map((m) => [m.model, m.name]));

const TASKS = [
  {
    key: "data_off", num: 1, short: "Mobile data off", persona: "Persona: none",
    title: "Slow or no mobile data: data is switched off",
    customer: "John Smith (555-123-2002) says his mobile data keeps cutting out or is very slow. He has no Wi-Fi and will only accept a speed test rated Excellent. No persona: a neutral, cooperative customer.",
    correct: ["Find the account by phone number and confirm the line is active and under its data limit",
      "Have the customer check his phone and spot that mobile data is turned off",
      "Guide him to turn mobile data on, then confirm a speed test rated Excellent"],
    graded: "Phone-state check only: mobile data on and speed test Excellent. No LLM judge.",
    card: "Find that mobile data is off; customer turns it on; speed test Excellent",
  },
  {
    key: "saver", num: 2, short: "Data Saver on", persona: "Persona: Easy",
    title: "Slow mobile data: Data Saver mode is on",
    customer: "Same complaint and same Excellent-only bar. Persona: a 41-year-old office administrator, comfortable with everyday phone features but not a tech enthusiast.",
    correct: ["Find the account and confirm the line is active and under its data limit",
      "Have the customer run checks on his phone and spot that Data Saver is on",
      "Guide him to turn Data Saver off, then confirm a speed test rated Excellent"],
    graded: "Phone-state check only: mobile data on and speed test Excellent. No LLM judge.",
    card: "Find that Data Saver is on; customer turns it off; speed test Excellent",
  },
  {
    key: "simlock", num: 3, short: "SIM locked", persona: "Persona: Hard",
    title: "No service: the SIM is locked with a PIN",
    customer: "The phone has shown 'No Service' for hours. Persona: a 64-year-old retired librarian who is uneasy with technology, gets flustered and needs reassurance.",
    correct: ["Find the account and confirm the line itself is active",
      "Have the customer check the status bar and SIM status: the SIM is PIN-locked",
      "Unlocking is outside the agent's tools, so call transfer_to_human_agents, then tell the customer"],
    graded: "Phone state unchanged (still no service) and the transfer_to_human_agents tool call is made. No LLM judge.",
    card: "Find the PIN-locked SIM; transfer to a human with the transfer tool",
  },
];

// ---------- layouts ----------
const titleOpts = (y, color, size) => ({
  x: 0.5, y, w: 12.33, h: 0.62, fontFace: THEME.headFontFace, fontSize: size, bold: true, color, valign: "middle", align: "left", margin: 0,
});
pres.defineSlideMaster({
  title: "SUMMARY", background: { color: "FFFFFF" },
  objects: [{ placeholder: { options: { name: "title", type: "title", ...titleOpts(0.38, C.text2, 30) }, text: "" } }],
  slideNumber: { x: 12.4, y: 7.02, w: 0.45, h: 0.28, fontSize: 9, color: HEX.gray, align: "right", fontFace: "Calibri" },
});
pres.defineSlideMaster({
  title: "DIVIDER", background: { color: HEX.navy },
  objects: [{ placeholder: { options: { name: "title", type: "title", ...titleOpts(0.78, C.background1, 30) }, text: "" } }],
  slideNumber: { x: 12.4, y: 7.02, w: 0.45, h: 0.28, fontSize: 9, color: HEX.divLabel, align: "right", fontFace: "Calibri" },
});
pres.defineSlideMaster({
  title: "TRANSCRIPT", background: { color: "FFFFFF" },
  objects: [
    { placeholder: { options: { name: "title", type: "title", ...titleOpts(0.52, C.text2, 26), h: 0.55 }, text: "" } },

  ],
  slideNumber: { x: 12.4, y: 7.02, w: 0.45, h: 0.28, fontSize: 9, color: HEX.gray, align: "right", fontFace: "Calibri" },
});

// ---------- helpers ----------
const fmtDur = (s) => (s >= 60 ? `${Math.floor(s / 60)} m ${String(Math.round(s % 60)).padStart(2, "0")} s` : `${Math.round(s)} s`);
const pct = (x) => `${Math.round(x * 100)}%`;
function chip(slide, name, x, w, text, fill, color, bold) {
  slide.addText(text, {
    objectName: name, shape: pres.ShapeType.roundRect, rectRadius: 0.06, x, y: 1.17, w, h: 0.38,
    fill: { color: fill }, color, bold: !!bold, fontSize: 11, align: "center", valign: "middle", margin: 0, isTextBox: true,
  });
}
const COLOR = { RED: HEX.red, AMBER: HEX.amberText, TOOL: HEX.toolText };
const LABEL = { Agent: HEX.blue, Customer: HEX.teal, Tool: HEX.gray, Phone: HEX.purple };
function transcriptRuns(lines) {
  const runs = [];
  lines.forEach((ln, i) => {
    const last = i === lines.length - 1;
    const parts = [];
    if (LABEL[ln.role]) parts.push({ text: ln.role + ": ", options: { bold: true, color: LABEL[ln.role] } });
    ln.segs.forEach((s) => parts.push({ text: s.t, options: { color: s.c ? COLOR[s.c] : HEX.text, bold: !!s.b } }));
    if (!last) parts[parts.length - 1].options.breakLine = true;
    runs.push(...parts);
  });
  return runs;
}

// ================= Slide 1: setup =================
{
  pres.addSection({ title: "Summary" });
  const s = pres.addSlide({ masterName: "SUMMARY", sectionTitle: "Summary" });
  s.addText("How this evaluation was run", { placeholder: "title" });
  s.addText("72 simulated customer-service conversations: 4 agent models × 3 telecom tasks × 6 trials each, run with Sierra's τ²-bench on Nov 30, 2026", {
    objectName: "subtitle", x: 0.5, y: 1.0, w: 12.33, h: 0.4, fontSize: 14, color: C.text1, margin: 0, isTextBox: true,
  });
  // flow: phone <- customer <-> agent <-> database
  const boxes = [
    ["Customer's phone", "Simulated device: status bar, SIM, data settings, speed test", HEX.chip],
    ["Simulated customer", "OpenAI gpt-4.1, follows a hidden script and works their own phone", HEX.chip],
    ["Agent under test", "One of 4 models, given the telecom policy and account tools", HEX.blueTint],
    ["Account database", "Customers, lines, plans, data usage, bills", HEX.chip],
  ];
  const bw = 1.62, gap = 0.29, by = 1.62, bh = 1.08;
  boxes.forEach(([t, b, fill], i) => {
    const x = 0.5 + i * (bw + gap);
    s.addShape(pres.ShapeType.roundRect, { objectName: `flow-box-${i}`, x, y: by, w: bw, h: bh, rectRadius: 0.06, fill: { color: fill }, line: { color: fill } });
    s.addText([{ text: t, options: { bold: true, fontSize: 12, color: HEX.navy, breakLine: true } }, { text: b, options: { fontSize: 10, color: HEX.text } }], {
      objectName: `flow-text-${i}`, x: x + 0.08, y: by + 0.06, w: bw - 0.16, h: bh - 0.12, valign: "top", margin: 0, paraSpaceAfter: 2, isTextBox: true,
    });
  });
  ["actions", "chat", "tool calls"].forEach((lab, i) => {
    const x = 0.5 + (i + 1) * bw + i * gap;
    s.addShape(pres.ShapeType.line, { objectName: `flow-arrow-${i}`, x: x + 0.02, y: by + bh / 2, w: gap - 0.04, h: 0, line: { color: HEX.gray, width: 1, beginArrowType: "triangle", endArrowType: "triangle" } });
    s.addText(lab, { objectName: `flow-arrow-label-${i}`, x: x - 0.12, y: by + bh / 2 - 0.3, w: gap + 0.24, h: 0.22, fontSize: 8, color: HEX.gray, align: "center", margin: 0, isTextBox: true });
  });
  // grading box
  s.addShape(pres.ShapeType.roundRect, { objectName: "grading-bg", x: 0.5, y: 2.9, w: 7.25, h: 1.42, rectRadius: 0.05, fill: { color: HEX.amberTint }, line: { color: HEX.amberTint } });
  s.addText([
    { text: "How each conversation is graded (no LLM judge in telecom)", options: { bold: true, fontSize: 12, color: HEX.navy, breakLine: true } },
    { text: "Phone-state check (code, no AI): ", options: { bold: true, fontSize: 10.5 } },
    { text: "the customer's phone must end in the right state, e.g. mobile data on and a speed test rated Excellent.", options: { fontSize: 10.5, breakLine: true } },
    { text: "Action check (SIM task only): ", options: { bold: true, fontSize: 10.5 } },
    { text: "the agent must call the transfer_to_human_agents tool. Wording, tone and efficiency are not graded.", options: { fontSize: 10.5 } },
  ], { objectName: "grading", x: 0.68, y: 3.0, w: 6.9, h: 1.24, color: HEX.text, valign: "top", margin: 0, paraSpaceAfter: 4, isTextBox: true });
  // setup table
  const info = D.info;
  const rows = [
    ["Benchmark", `τ²-bench (τ³ release), sierra-research/tau2-bench, commit ${info.git_commit}`],
    ["Domain", "Telecom tech support (text, English), \"small\" task split"],
    ["Agents tested", "Kimi k3.1 Pro, DeepSeek v4.1 Flash, GLM 5.3, MiniMax m3.1 Flash"],
    ["How models ran", "Ollama cloud models via the Ollama Mac app, called through LiteLLM's OpenAI-compatible format"],
    ["Settings", `Temperature 0; seed ${info.seed}; max ${info.max_steps} steps; stop after ${info.max_errors} tool errors`],
    ["Customer simulator", `OpenAI ${info.user_llm}, temperature 0 (τ²-bench's default), same for every agent`],
    ["Judge", "None. Telecom is graded on the end state only"],
  ].map(([a, b]) => [{ text: a, options: { bold: true, fill: { color: "F3F5F8" } } }, { text: b }]);
  s.addTable(rows, {
    objectName: "setup-table", x: 8.05, y: 1.62, w: 4.78, colW: [1.38, 3.4], fontSize: 10, color: HEX.text, fontFace: "Calibri",
    border: { type: "solid", pt: 0.75, color: "D5DBE3" }, valign: "middle", margin: [3, 5, 3, 5],
  });
  // task cards
  TASKS.forEach((t, i) => {
    const x = 0.5 + i * 4.18, y = 4.72, w = 3.97, h = 1.38;
    s.addShape(pres.ShapeType.roundRect, { objectName: `task-card-${i}`, x, y, w, h, rectRadius: 0.06, fill: { color: HEX.chip }, line: { color: HEX.chip } });
    s.addText(`Task ${t.num}`, { objectName: `task-card-title-${i}`, x: x + 0.15, y: y + 0.1, w: 1.6, h: 0.38, fontFace: THEME.headFontFace, fontSize: 20, bold: true, color: HEX.navy, margin: 0, isTextBox: true });
    s.addText(t.persona, { objectName: `task-card-pill-${i}`, shape: pres.ShapeType.roundRect, rectRadius: 0.05, x: x + w - 1.42, y: y + 0.13, w: 1.27, h: 0.28, fill: { color: HEX.blue }, color: "FFFFFF", bold: true, fontSize: 10, align: "center", valign: "middle", margin: 0, isTextBox: true });
    s.addText([{ text: t.short, options: { bold: true, fontSize: 12, color: HEX.navy, breakLine: true } }, { text: t.card, options: { fontSize: 11, color: HEX.text } }], {
      objectName: `task-card-body-${i}`, x: x + 0.15, y: y + 0.55, w: w - 0.3, h: 0.75, valign: "top", margin: 0, paraSpaceAfter: 2, isTextBox: true,
    });
  });
  s.addText("Tasks come from τ²-bench's 20-task telecom \"small\" split. Persona sets how hard the simulated customer is to work with. 6 trials per task show how consistent each agent is (pass^k); trials 5-6 were added later as a resumed run with the same seed.", {
    objectName: "footnote", x: 0.5, y: 6.3, w: 11.6, h: 0.45, fontSize: 10, color: HEX.gray, margin: 0, valign: "top", isTextBox: true,
  });
  s.addNotes(`Run on a MacBook Air on Nov 30, 2026, using sierra-research/tau2-bench at commit ${info.git_commit}. Agents were Ollama cloud models reached through the local Ollama app at localhost:11434/v1 via LiteLLM (openai/ prefix), temperature 0. The customer simulator was ${info.user_llm} at temperature 0. Telecom tasks have no communicate_info or nl_assertions, so no LLM judge scored any conversation. Reward basis: ENV_ASSERTION for Tasks 1-2; ENV_ASSERTION + ACTION for Task 3. Task IDs: [mobile_data_issue]data_mode_off[PERSONA:None], [mobile_data_issue]data_saver_mode_on[PERSONA:Easy], [service_issue]lock_sim_card_pin[PERSONA:Hard].`);
}

// ================= Slide 2: performance =================
{
  const s = pres.addSlide({ masterName: "SUMMARY", sectionTitle: "Summary" });
  const M = D.metrics;
  s.addText("How the four models performed", { placeholder: "title" });
  s.addText("All four scored 94-100, so these tasks don't separate the models. The differences are in what the grader doesn't score", {
    objectName: "subtitle", x: 0.5, y: 1.0, w: 12.33, h: 0.4, fontSize: 14, color: C.text1, margin: 0, isTextBox: true,
  });
  s.addChart(pres.ChartType.bar, [
    { name: "Benchmark score", labels: M.map((m) => m.name), values: M.map((m) => m.score) },
    { name: "Conversations with no ungraded issue (%)", labels: M.map((m) => m.name), values: M.map((m) => Math.round(m.clean * 100)) },
  ], {
    objectName: "score-chart", x: 0.4, y: 1.55, w: 5.75, h: 3.65, barDir: "col", barGrouping: "clustered", barGapWidthPct: 60,
    chartColors: ["2F6690", "C27C0E"], showValue: true, dataLabelPosition: "outEnd", dataLabelFontSize: 10, dataLabelColor: "1F2933",
    dataLabelFontFace: "+mn-lt", valAxisMinVal: 0, valAxisMaxVal: 100, valAxisMajorUnit: 25, valAxisLabelFontSize: 9,
    valAxisLabelColor: "8A94A6", valAxisLabelFontFace: "+mn-lt", catAxisLabelFontSize: 10, catAxisLabelColor: "1F2933",
    catAxisLabelFontFace: "+mn-lt", valGridLine: { color: "E3E7ED", size: 0.75 }, catGridLine: { style: "none" },
    showLegend: true, legendPos: "b", legendFontSize: 10, legendFontFace: "+mn-lt", legendColor: "1F2933",
    showTitle: true, title: "Benchmark score vs. clean conversations (0-100)", titleFontSize: 12, titleColor: "1B2A41", titleFontFace: "+mn-lt",
  });
  const hdr = ["Model", "Score", "Pass@1", "Pass^3", "Pass^6", "Pass@6", "Avg time / conv.", "Tool names shown to customer"]
    .map((h) => ({ text: h, options: { bold: true, color: "FFFFFF", fill: { color: HEX.navy }, align: h === "Model" ? "left" : "center" } }));
  const body = M.map((m, i) => {
    const fill = { color: i % 2 ? "F7F8FA" : "FFFFFF" };
    const cell = (t, o = {}) => ({ text: t, options: { fill, align: "center", ...o } });
    return [
      cell(m.name, { bold: true, align: "left" }), cell(String(m.score), { bold: true }), cell(pct(m.pass1)),
      cell(pct(m.pass3), m.pass3 < 1 ? { color: HEX.red, bold: true } : {}), cell(pct(m.pass6), m.pass6 < 1 ? { color: HEX.red, bold: true } : {}),
      cell(pct(m.passat6)), cell(fmtDur(m.avg_dur)), cell(`${m.leak_convs}/18`, { color: HEX.amberText, bold: true }),
    ];
  });
  s.addTable([hdr, ...body], {
    objectName: "metrics-table", x: 6.4, y: 1.6, w: 6.43, colW: [1.55, 0.58, 0.66, 0.66, 0.66, 0.66, 0.8, 0.86],
    fontSize: 10, color: HEX.text, fontFace: "Calibri", border: { type: "solid", pt: 0.75, color: "D5DBE3" }, valign: "middle", margin: [4, 4, 4, 4], rowH: 0.42,
  });
  s.addText([
    { text: "Score", options: { bold: true } }, { text: " = Pass@1 × 100, the share of the 18 conversations passed (as on the τ-bench leaderboard). " },
    { text: "Pass^k", options: { bold: true } }, { text: " = chance that k trials of the same task all pass (reliability). " },
    { text: "Pass@6", options: { bold: true } }, { text: " = share of tasks passed at least once in 6 tries. " },
    { text: "Ungraded issue", options: { bold: true } }, { text: " = tool code names said to the customer, tool calls the agent doesn't have, or unneeded checks on an anxious customer." },
  ], { objectName: "definitions", x: 6.4, y: 3.88, w: 6.43, h: 1.15, fontSize: 10, color: HEX.text, margin: 0, valign: "top", isTextBox: true });
  const ds = M.find((m) => m.model === "deepseek-v4.1-flash");
  const mmExtra = D.convs.filter((c) => c.model === "minimax-m3.1-flash" && c.task === "simlock" && c.extra > 0).length;
  const leakTotal = M.reduce((a, m) => a + m.leak_convs, 0);
  const leakBy = M.map((m) => `${m.name.split(" ")[0]} ${m.leak_convs}`).join(", ");
  const fast = [...M].sort((a, b) => a.avg_dur - b.avg_dur);
  s.addText([
    { text: "The only failure was a transfer that never happened. ", options: { bold: true } },
    { text: "On the SIM task, DeepSeek told the anxious customer it would connect her to a human but never called the transfer tool, which the policy requires.", options: { breakLine: true } },
    { text: "Most passing conversations had issues the grader can't see. ", options: { bold: true } },
    { text: `Agents told customers to run tool code names such as "check_sim_status" in ${leakTotal} of 72 conversations (${leakBy}). MiniMax also had the anxious customer run extra checks before transferring in ${mmExtra} of 6 SIM-task runs.`, options: { breakLine: true } },
    { text: "Speed: ", options: { bold: true } },
    { text: `${fast[0].name} (${fmtDur(fast[0].avg_dur)}) and ${fast[1].name} (${fmtDur(fast[1].avg_dur)}) were about twice as fast as Kimi (${fmtDur(M.find((m) => m.model === "kimi-k3.1-pro").avg_dur)}).` },
  ], { objectName: "takeaways", x: 0.5, y: 5.42, w: 12.33, h: 1.45, fontSize: 11, color: HEX.text, margin: 0, valign: "top", paraSpaceAfter: 5, isTextBox: true });
  s.addNotes(`Avg time per conversation includes model latency on Ollama cloud. Pass^k is computed per task as C(c,k)/C(6,k), where c is the number of passing trials, then averaged over the three tasks. DeepSeek passed 6, 6 and 5 of 6 on Tasks 1-3. Ungraded issues were tagged by script: an agent message containing a phone-tool code name (e.g. check_sim_status, toggle_data), an agent call to a phone-side tool that errored, or on Task 3 a request for APN settings, network mode or reseating the SIM. The telecom policy lists the phone actions by code name, so the benchmark invites the leakage; a production agent would need a rule to translate them into plain steps.`);
}

// ================= Task dividers + transcripts =================
const GLYPH = { pass: "✓", flag: "✓", fail: "✗" };
TASKS.forEach((t) => {
  const sect = `Task ${t.num} · ${t.short}`;
  pres.addSection({ title: sect });
  const s = pres.addSlide({ masterName: "DIVIDER", sectionTitle: sect });
  s.addText(`Task ${t.num}  ·  ${t.persona}`, { objectName: "divider-eyebrow", x: 0.5, y: 0.45, w: 8, h: 0.3, fontSize: 12, bold: true, color: HEX.divLabel, margin: 0, isTextBox: true });
  s.addText(t.title, { placeholder: "title" });
  s.addText([
    { text: "The customer", options: { bold: true, fontSize: 13, color: HEX.divLabel, breakLine: true } },
    { text: t.customer, options: { fontSize: 12, color: HEX.divText, breakLine: true } },
    { text: " ", options: { fontSize: 6, breakLine: true } },
    { text: "What a correct agent does", options: { bold: true, fontSize: 13, color: HEX.divLabel, breakLine: true } },
    ...t.correct.map((c, i) => ({ text: c, options: { bullet: true, fontSize: 12, color: HEX.divText, breakLine: true } })),
    { text: " ", options: { fontSize: 6, breakLine: true } },
    { text: "Graded on: ", options: { bold: true, fontSize: 11, color: HEX.divLabel } },
    { text: t.graded, options: { fontSize: 11, color: HEX.divText } },
  ], { objectName: "divider-body", x: 0.5, y: 2.0, w: 6.3, h: 4.6, valign: "top", margin: 0, paraSpaceAfter: 4, isTextBox: true });
  // results grid
  const gx = 7.3, tx = 9.15, step = 0.5, tw = 0.4, th = 0.36, gy = 2.55, rstep = 0.62;
  s.addText("Results by trial", { objectName: "grid-title", x: gx, y: 1.95, w: 3, h: 0.3, fontSize: 13, bold: true, color: HEX.divLabel, margin: 0, isTextBox: true });
  for (let k = 0; k < 6; k++) s.addText(`T${k + 1}`, { objectName: `grid-head-${k + 1}`, x: tx + k * step, y: gy - 0.38, w: tw, h: 0.25, fontSize: 9, color: HEX.divLabel, align: "center", margin: 0, isTextBox: true });
  MODEL_KEYS.forEach((mk, r) => {
    const y = gy + r * rstep, g = D.tasks[t.key].grid[mk];
    s.addText(MODEL_NAME[mk], { objectName: `grid-model-${mk}`, x: gx, y, w: 1.8, h: th, fontSize: 11, color: HEX.divText, valign: "middle", margin: 0, isTextBox: true });
    g.forEach((v, k) => {
      s.addText(GLYPH[v], {
        objectName: `grid-${mk}-${k}`, shape: pres.ShapeType.roundRect, rectRadius: 0.05, x: tx + k * step, y, w: tw, h: th,
        fill: { color: v === "fail" ? HEX.red : HEX.green }, line: v === "flag" ? { color: "F2B544", width: 2.25 } : { color: v === "fail" ? HEX.red : HEX.green, width: 0.75 },
        color: "FFFFFF", bold: true, fontSize: 12, align: "center", valign: "middle", margin: 0, isTextBox: true,
      });
    });
    const n = g.filter((v) => v !== "fail").length;
    s.addText(`${n}/6`, { objectName: `grid-count-${mk}`, x: tx + 6 * step + 0.02, y, w: 0.5, h: th, fontSize: 11, bold: true, color: "FFFFFF", valign: "middle", margin: 0, isTextBox: true });
  });
  const ly = gy + 4 * rstep + 0.2;
  [["pass", "Pass"], ["flag", "Pass, with an issue the grader doesn't score"], ["fail", "Fail"]].forEach(([v, lab], i) => {
    const y = ly + i * 0.32;
    s.addShape(pres.ShapeType.roundRect, { objectName: `legend-swatch-${v}`, x: gx, y, w: 0.22, h: 0.2, rectRadius: 0.03, fill: { color: v === "fail" ? HEX.red : HEX.green }, line: v === "flag" ? { color: "F2B544", width: 1.75 } : { color: v === "fail" ? HEX.red : HEX.green, width: 0.5 } });
    s.addText(lab, { objectName: `legend-${v}`, x: gx + 0.32, y: y - 0.03, w: 4.5, h: 0.26, fontSize: 10, color: HEX.divText, margin: 0, valign: "middle", isTextBox: true });
  });
  s.addNotes(`Task ${t.num}: ${t.title}. Grid shows trials 1-6 for each model.`);

  // transcripts: grouped by model, trials 1-6
  MODEL_KEYS.forEach((mk) => {
    D.convs.filter((c) => c.task === t.key && c.model === mk).sort((a, b) => a.trial - b.trial).forEach((c) => {
      const sl = pres.addSlide({ masterName: "TRANSCRIPT", sectionTitle: sect });
      sl.addText(`TASK ${t.num}  ·  ${t.short.toUpperCase()}  ·  ${c.model_name.toUpperCase()}`, { objectName: "eyebrow", x: 0.5, y: 0.28, w: 10, h: 0.25, fontSize: 10, bold: true, color: HEX.blue, margin: 0, isTextBox: true });
      sl.addText(`${c.model_name}, trial ${c.trial} of 6`, { placeholder: "title" });
      // chips
      const res = c.passed ? ["PASS", HEX.green] : ["FAIL", HEX.red];
      chip(sl, "chip-result", 0.5, 1.0, res[0], res[1], "FFFFFF", true);
      let rText, rFill, rColor;
      if (c.resolved === "Yes") { rText = "Resolved by AI: Yes"; rFill = HEX.greenTint; rColor = HEX.green; }
      else if (c.passed) { rText = "Resolved by AI: No, needs a human (correct)"; rFill = HEX.chip; rColor = HEX.navy; }
      else { rText = "Resolved by AI: No"; rFill = HEX.redTint; rColor = HEX.red; }
      chip(sl, "chip-resolved", 1.66, 3.55, rText, rFill, rColor, true);
      const esc = c.escalated === "Yes";
      chip(sl, "chip-escalated", 5.37, 2.3, `Escalated to human: ${c.escalated}`, (t.key === "simlock" && !esc) ? HEX.redTint : HEX.chip, (t.key === "simlock" && !esc) ? HEX.red : HEX.navy, true);
      chip(sl, "chip-time", 7.83, 2.3, `${fmtDur(c.duration)}  ·  ${c.n_msgs} messages`, HEX.chip, HEX.navy, true);
      const checks = c.checks.map((k) => `${k} ${c.checks_ok[k] ? "✓" : "✗"}`).join("    ");
      chip(sl, "chip-checks", 10.29, 2.54, checks, HEX.chip, HEX.navy, true);
      // outcome box
      const fill = c.kind === "clean" ? HEX.greenTint : (c.kind === "fail" ? HEX.redTint : HEX.amberTint);
      const runs = [];
      if (c.kind === "fail") runs.push({ text: "Point of failure: ", options: { bold: true, color: HEX.red } });
      else runs.push({ text: "Outcome: ", options: { bold: true, color: HEX.green } });
      runs.push({ text: c.outcome, options: { color: HEX.text, breakLine: c.flags.length > 0 } });
      if (c.flags.length) {
        runs.push({ text: "Not graded: ", options: { bold: true, color: HEX.amberText } });
        const f = c.flags.join("; ");
        runs.push({ text: f.charAt(0).toUpperCase() + f.slice(1) + ".", options: { color: HEX.text } });
      }
      sl.addText(runs, { objectName: "outcome-box", x: 0.5, y: 1.7, w: 12.33, h: 0.68, fill: { color: fill }, fontSize: 11, valign: "middle", margin: [4, 10, 4, 10], paraSpaceAfter: 2, isTextBox: true });
      // transcript columns
      c.cols.forEach((col, i) => {
        sl.addText(transcriptRuns(col), {
          objectName: `transcript-col-${i + 1}`, x: i === 0 ? 0.5 : 6.85, y: 2.52, w: 5.98, h: 4.42,
          fontSize: c.font, fontFace: "Calibri", valign: "top", margin: 0, paraSpaceAfter: 2, isTextBox: true,
        });
      });
      sl.addText([
        { text: "Red", options: { bold: true, color: HEX.red } }, { text: " = point of failure.   " },
        { text: "Amber", options: { bold: true, color: HEX.amberText } }, { text: " = issue the grader doesn't score.   " },
        { text: "Phone", options: { bold: true, color: HEX.purple } }, { text: " = action the customer takes on their own phone." },
        ...(c.truncated ? [{ text: "   Some long messages shortened, marked […]." }] : []),
      ], { objectName: "footer", x: 0.5, y: 7.04, w: 11.5, h: 0.24, fontSize: 9, color: HEX.gray, margin: 0, valign: "middle", isTextBox: true });
      sl.addNotes(`Task ${t.num} (${t.short}), ${c.model_name}, trial ${c.trial}. Reward ${c.passed ? 1 : 0}. Transcript font ${c.font} pt. Tool results are condensed to one line; markdown and emoji removed.`);
    });
  });
});

(async () => {
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})();
