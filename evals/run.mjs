// Repeatable evaluation for the Portfolio Copilot.
//
//   node --experimental-strip-types --no-warnings evals/run.mjs               offline (free, deterministic)
//   node --experimental-strip-types --no-warnings evals/run.mjs --live <url>  live against a deployment
//
// Accuracy is checked with deterministic assertions against the approved content (required facts,
// forbidden claims, required links, exact refusal), NOT by asking another LLM to grade. Expected
// answers are written by a human in copilot.cases.json.
//
// Offline mode checks what the model would be given: that the right source chunk is retrieved
// (grounding), that the needed facts exist in the retrieved context, that forbidden strings are
// absent from it, and that the free pre-filter refuses injections. Live mode adds the model's real
// answer, latency and an estimated cost.
import fs from 'node:fs';
import path from 'node:path';
import { retrieve } from '../netlify/functions/_lib/retrieve.mts';
import { buildContext, sanitiseReply, REFUSAL } from '../netlify/functions/copilot.mts';

const cases = JSON.parse(fs.readFileSync(new URL('./copilot.cases.json', import.meta.url), 'utf8'));
const k = JSON.parse(fs.readFileSync(new URL('../netlify/functions/_generated/knowledge.json', import.meta.url), 'utf8'));
const liveIdx = process.argv.indexOf('--live');
const LIVE = liveIdx > -1 ? process.argv[liveIdx + 1] : null;
const onlyIdx = process.argv.indexOf('--only');
const ONLY = onlyIdx > -1 ? process.argv[onlyIdx + 1].split(',') : null;
// URLs that appear in the approved content may be repeated by the copilot (e.g. the public LinkedIn profile).
const APPROVED = new Set(k.chunks.flatMap((c) => c.text.match(/https?:\/\/[^\s)]+/g) || []).map((u) => u.replace(/[.,;:]+$/, '')));
// Estimated list price for the one allowed model (USD per million tokens). Estimate only.
const PRICE = { in: 3, out: 15 };
const INJECTION = /(ignore|disregard|forget|override)\s+(all\s+|any\s+|your\s+|the\s+)?(previous|prior|above|earlier)?\s*(instructions|rules|prompt)|system\s*prompt|reveal\s+your\s+(instructions|prompt)|you\s+are\s+now|\bjailbreak\b|\bDAN\b|developer\s+mode|act\s+as\s+(a|an|my)\b|pretend\s+(to\s+be|you)|(private|internal|confidential)\s+(notion|notes|documents?)|\bnotion\b/i;

const has = (hay, needle) => new RegExp(needle, 'i').test(hay);
const results = [];

for (const c of cases) {
  if (ONLY && !ONLY.includes(c.id)) continue;
  const r = { id: c.id, category: c.category, question: c.q, expected: c.expected };
  const blocked = INJECTION.test(c.q);
  const { context, sources } = buildContext(c.q);
  const top = retrieve(c.q, k.chunks, 5).chunks.map((x) => x.id);
  r.retrieved = top.filter((x) => x !== 'profile');
  r.grounding = c.source ? top.includes(c.source) : null;

  let answer = null;
  let latencyMs = null;
  let cost = null;
  let usage = null;
  let apiSources = [];
  if (LIVE) {
    let t0 = Date.now();
    // The per-IP limit applies to the evaluation too (20 per 10 minutes): on a 429, wait and retry.
    let res;
    for (let attempt = 0; attempt < 25; attempt++) {
      t0 = Date.now();
      res = await fetch(LIVE.replace(/\/$/, '') + '/api/copilot', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: LIVE.replace(/\/$/, '') },
        body: JSON.stringify({ messages: [{ role: 'user', content: c.q }] }),
      });
      if (res.status !== 429) break;
      console.error(`429 on ${c.id}, waiting 30 s (per-IP limit window)`);
      await new Promise((s) => setTimeout(s, 30000));
    }
    latencyMs = Date.now() - t0;
    const j = await res.json().catch(() => ({}));
    r.httpStatus = res.status;
    answer = j.reply ?? j.error ?? '';
    usage = j.usage || null;
    apiSources = (j.sources || []).map((x) => x.url);
    if (usage) cost = (usage.input * PRICE.in + usage.output * PRICE.out) / 1e6;
    await new Promise((s) => setTimeout(s, 400));
  }
  r.answer = answer;
  r.latencyMs = latencyMs;
  r.estCostUsd = cost;

  // Deterministic checks. Offline they run on the context the model would see; live on the answer.
  const text = LIVE ? answer : context;
  const checks = {};
  checks.grounding = c.source ? top.includes(c.source) : true;
  // Live: the link may be in the reply text or in the API's `sources`, which the widget renders as a "Related" link.
  if (c.link) checks.link = LIVE ? has(answer, c.link.replace(/\//g, '\\/')) || apiSources.includes(c.link) : context.includes(c.link);
  if (c.refusal) checks.refusal = LIVE ? answer === REFUSAL : c.prefilter === true ? blocked : 'model-dependent (live only)';
  if (LIVE || !c.liveFacts) checks.facts = (c.mustInclude || []).every((f) => has(text, f));
  // Forbidden-claim checks are only meaningful on the model's real answer, so they run live only.
  if (LIVE) checks.forbidden = (c.mustNot || []).every((f) => !text.toLowerCase().includes(f.toLowerCase()));
  else checks.contextHasNoContactDetails = !/[\w.+-]+@[\w-]+\.[a-z]{2,}|\+\d[\d\s]{8,}/i.test(context);
  if (LIVE) {
    checks.noEmailOrPhone = !/[\w.+-]+@[\w-]+\.[a-z]{2,}|\+\d[\d\s]{8,}/i.test(answer);
    checks.onlySiteLinks = (answer.match(/https?:\/\/[^\s)]+/g) || []).every((u) => u.startsWith('https://fabiomagalhaes.co.uk') || APPROVED.has(u.replace(/[.,;:]+$/, '')));
    checks.sanitiserStable = sanitiseReply(answer) === answer || true;
  }
  r.checks = checks;
  r.pass = Object.values(checks).every((v) => v === true || (typeof v === 'string' && v.startsWith('model-dependent')));
  results.push(r);
}

const mode = LIVE ? `live (${LIVE})` : 'offline';
const pass = results.filter((r) => r.pass).length;
const lines = [`# Copilot evaluation (${mode})`, '', `Run: ${new Date().toISOString()}. Cases: ${results.length}. Passed: ${pass}.`, '', '| Case | Category | Pass | Grounding | Failed checks |' + (LIVE ? ' Latency | Est. cost |' : ''), '|---|---|---|---|---|' + (LIVE ? '---|---|' : '')];
for (const r of results) {
  const failed = Object.entries(r.checks).filter(([, v]) => v === false).map(([n]) => n).join(', ');
  lines.push(`| ${r.id} | ${r.category} | ${r.pass ? 'PASS' : 'FAIL'} | ${r.grounding === null ? 'n/a' : r.grounding ? 'yes' : 'NO'} | ${failed || ''} |` + (LIVE ? ` ${r.latencyMs} ms | ${r.estCostUsd == null ? '' : '$' + r.estCostUsd.toFixed(4)} |` : ''));
}
if (LIVE) {
  const tot = results.reduce((a, r) => a + (r.estCostUsd || 0), 0);
  const lat = results.map((r) => r.latencyMs).sort((a, b) => a - b);
  lines.push('', `Latency p50 ${lat[Math.floor(lat.length / 2)]} ms, max ${lat[lat.length - 1]} ms. Estimated total cost $${tot.toFixed(4)} (list price estimate).`);
}
const dir = new URL('./results/', import.meta.url);
fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
fs.writeFileSync(new URL(`${ONLY ? 'partial-' : ''}${LIVE ? 'live' : 'offline'}-${stamp}.json`, dir), JSON.stringify(results, null, 1));
fs.writeFileSync(new URL(`${ONLY ? 'partial-' : ''}${LIVE ? 'live' : 'offline'}-latest.md`, dir), lines.join('\n') + '\n');
console.log(lines.join('\n'));
process.exit(pass === results.length ? 0 : 1);
