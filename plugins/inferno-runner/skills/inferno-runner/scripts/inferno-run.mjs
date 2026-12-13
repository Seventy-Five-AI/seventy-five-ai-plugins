#!/usr/bin/env node
// Drive a local Inferno test kit through its JSON API: create a session, run groups,
// poll until done, then write a results summary grouped by test group and requirement.
// Zero dependencies; Node 18+ (global fetch).

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const USAGE = `Usage: node inferno-run.mjs <command> [flags]

Commands:
  suites                              List the test suites and their suite options
  groups  (--suite ID | --session ID) Print the group tree: short id, id, run-as-group, inputs
  run     (--suite ID | --session ID) Run groups (default: the whole suite) and summarize
  summary --session ID                Summarize the session's current results

Flags:
  --base URL        Inferno base URL (default $INFERNO_BASE_URL or http://localhost)
  --option k=v      Suite option for a new session (repeatable), e.g. smart_app_launch_version=smart_app_launch_2
  --group G         Group to run: short id (2.1), full id, or id suffix (repeatable)
  --failed          Re-run only the groups whose tests failed or errored in this session
  --input k=v       Test input (repeatable). Overrides --inputs and saved session inputs
  --inputs FILE     JSON object of inputs { "url": "...", "patient_ids": "85,355" }
  --out DIR         Where to write inferno-summary.md and inferno-results.json (default ./inferno-results)
  --timeout SEC     Give up waiting for one run after SEC seconds (default 1800)
  --interval SEC    Poll interval (default 5)

Exit codes: 0 no failures, 1 failures or errors, 2 usage, API or timeout problem.`;

export function parseArgs(argv) {
  const repeatable = new Set(['option', 'group', 'input']);
  const args = { _: [], option: [], group: [], input: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { args._.push(a); continue; }
    const key = a.slice(2);
    if (key === 'failed' || key === 'help') { args[key] = true; continue; }
    const val = argv[++i];
    if (val === undefined) throw new Error(`--${key} needs a value`);
    if (repeatable.has(key)) args[key].push(val); else args[key] = val;
  }
  return args;
}

function splitKv(s) {
  const i = s.indexOf('=');
  if (i < 1) throw new Error(`expected key=value, got "${s}"`);
  return [s.slice(0, i), s.slice(i + 1)];
}

export function client(base) {
  const root = base.replace(/\/+$/, '');
  async function call(method, path, body) {
    const res = await fetch(root + path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path} -> HTTP ${res.status}: ${text.slice(0, 500)}`);
    return text ? JSON.parse(text) : null;
  }
  return {
    get: (p) => call('GET', p),
    post: (p, b) => call('POST', p, b),
  };
}

// Flatten the suite tree into lookups: groups by id, tests by id, each with its ancestor chain.
export function indexSuite(suite) {
  const groups = new Map();
  const tests = new Map();
  const walk = (group, chain) => {
    const node = { ...group, chain };
    groups.set(group.id, node);
    const nextChain = [...chain, node];
    for (const t of group.tests || []) tests.set(t.id, { ...t, chain: nextChain });
    for (const g of group.test_groups || []) walk(g, nextChain);
  };
  for (const g of suite.test_groups || []) walk(g, []);
  return { groups, tests };
}

export function resolveGroup(index, ref) {
  const all = [...index.groups.values()];
  const hit = all.find((g) => g.id === ref) || all.find((g) => g.short_id === ref)
    || all.filter((g) => g.id.endsWith(`-${ref}`)).sort((a, b) => a.id.length - b.id.length)[0];
  if (!hit) throw new Error(`no group matches "${ref}"; run the groups command to list them`);
  if (hit.user_runnable === false) {
    const parent = [...hit.chain].reverse().find((g) => g.run_as_group);
    throw new Error(`group ${hit.short_id} runs only as part of ${parent ? parent.short_id : 'its parent'}; run that instead`);
  }
  return hit;
}

const FAILED = new Set(['fail', 'error']);

// The smallest runnable group that contains each failing test, without duplicates or nesting.
export function failingGroups(index, results) {
  const picked = new Map();
  for (const r of results) {
    if (!r.test_id || !FAILED.has(r.result)) continue;
    const test = index.tests.get(r.test_id);
    if (!test) continue;
    const runnable = [...test.chain].reverse().find((g) => g.user_runnable !== false);
    if (runnable) picked.set(runnable.id, runnable);
  }
  const ids = new Set(picked.keys());
  return [...picked.values()].filter((g) => !g.chain.some((a) => ids.has(a.id)));
}

const isTlsTest = (test, r) => /(^|[-_])tls/i.test(r.test_id || '') || /\bTLS\b/.test(test?.title || '');

export function buildSummary({ session, results, requirements = [], inputs = {} }) {
  const index = indexSuite(session.test_suite);
  const reqText = new Map(requirements.map((q) => [q.id, q.requirement]));
  const counts = {};
  const failures = [];
  for (const r of results) {
    if (!r.test_id) continue;
    counts[r.result] = (counts[r.result] || 0) + 1;
    if (!FAILED.has(r.result)) continue;
    const test = index.tests.get(r.test_id);
    const group = test?.chain.at(-1);
    const badRequest = (r.requests || []).find((q) => q.status === null || q.status === undefined || q.status >= 400)
      || (r.requests || []).at(-1);
    failures.push({
      result: r.result,
      test_id: r.test_id,
      short_id: test?.short_id || '?',
      title: test?.title || r.test_id,
      group: group ? `${group.short_id} ${group.title}` : '(unknown group)',
      message: r.result_message || '',
      errors: (r.messages || []).filter((m) => m.type === 'error').map((m) => m.message).slice(0, 3),
      request: badRequest ? `${(badRequest.verb || '').toUpperCase()} ${badRequest.url} -> ${badRequest.status ?? 'no response'}` : '',
      requirements: test?.verifies_requirements || [],
      tls: isTlsTest(test, r),
    });
  }

  const plainHttp = /^http:\/\//i.test(inputs.url || inputs.bulk_server_url || '');
  const lines = [];
  lines.push(`# Inferno results: ${session.test_suite.title}`, '');
  lines.push(`Session \`${session.id}\` (suite \`${session.test_suite_id}\`)`, '');
  lines.push(`| Result | Tests |`, `| --- | --- |`);
  for (const k of ['pass', 'fail', 'error', 'skip', 'omit', 'wait', 'cancel']) if (counts[k]) lines.push(`| ${k} | ${counts[k]} |`);
  lines.push('');

  if (!failures.length) {
    lines.push('No failing or erroring tests.');
  } else {
    lines.push(`## Failures by group (${failures.length})`, '');
    for (const [group, list] of groupBy(failures, (f) => f.group)) {
      lines.push(`### ${group}`, '');
      for (const f of list) {
        lines.push(`- **${f.short_id} ${f.title}** (${f.result}): ${f.message.split('\n')[0] || 'no message'}`);
        for (const e of f.errors) lines.push(`  - ${e.split('\n')[0].slice(0, 300)}`);
        if (f.request) lines.push(`  - request: \`${f.request}\``);
        if (f.requirements.length) lines.push(`  - requirements: ${f.requirements.join(', ')}`);
        if (f.tls && plainHttp) lines.push('  - expected on a plain-HTTP local run: the TLS test needs HTTPS (see the skill on INFERNO_DISABLE_TLS_TEST)');
      }
      lines.push('');
    }
    const byReq = new Map();
    for (const f of failures) for (const q of f.requirements) byReq.set(q, [...(byReq.get(q) || []), f.short_id]);
    if (byReq.size) {
      lines.push('## Failures by requirement', '', '| Requirement | Failing tests | Text |', '| --- | --- | --- |');
      for (const [q, ids] of [...byReq].sort((a, b) => b[1].length - a[1].length)) {
        const text = (reqText.get(q) || '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').slice(0, 160);
        lines.push(`| ${q} | ${ids.join(', ')} | ${text} |`);
      }
      lines.push('');
    }
    const rerun = failingGroups(index, results).map((g) => g.short_id);
    lines.push(`Re-run only these: \`--session ${session.id} --failed\` (groups ${rerun.join(', ')})`);
  }
  return { markdown: lines.join('\n') + '\n', counts, failures };
}

function groupBy(list, key) {
  const m = new Map();
  for (const x of list) m.set(key(x), [...(m.get(key(x)) || []), x]);
  return m;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitForRun(api, runId, { timeoutSec = 1800, intervalSec = 5, log = console.error } = {}) {
  const deadline = Date.now() + timeoutSec * 1000;
  let toldWaiting = false;
  for (;;) {
    const run = await api.get(`/api/test_runs/${runId}?include_results=${toldWaiting ? 'false' : 'true'}`);
    if (run.status === 'done') return run;
    if (run.status === 'waiting' && !toldWaiting) {
      const w = (run.results || []).find((r) => r.result === 'wait');
      log(`Run ${runId} is waiting for you: ${w?.result_message || 'finish the step in the Inferno UI'}`);
      toldWaiting = true;
    }
    if (run.status !== 'waiting') toldWaiting = false;
    if (Date.now() > deadline) throw new Error(`run ${runId} still ${run.status} after ${timeoutSec}s; it is left running in Inferno`);
    await sleep(intervalSec * 1000);
  }
}

function collectInputs(args, saved) {
  const inputs = {};
  for (const d of saved || []) if (d.value !== null && d.value !== undefined) inputs[d.name] = d.value;
  if (args.inputs) Object.assign(inputs, JSON.parse(readFileSync(args.inputs, 'utf8')));
  for (const kv of args.input) { const [k, v] = splitKv(kv); inputs[k] = v; }
  for (const [k, v] of Object.entries(inputs)) if (typeof v === 'object' && v !== null) inputs[k] = JSON.stringify(v);
  return inputs;
}

async function openSession(api, args) {
  if (args.session) return api.get(`/api/test_sessions/${args.session}`);
  if (!args.suite) throw new Error('give --suite ID (new session) or --session ID');
  const suite_options = args.option.map((kv) => { const [id, value] = splitKv(kv); return { id, value }; });
  return api.post('/api/test_sessions', { test_suite_id: args.suite, suite_options });
}

async function summarize(api, session, args, inputs) {
  const results = await api.get(`/api/test_sessions/${session.id}/results`);
  let requirements = [];
  try { requirements = await api.get(`/api/test_suites/${session.test_suite_id}/requirements?session_id=${session.id}`); } catch { /* older Inferno */ }
  const summary = buildSummary({ session, results, requirements, inputs });
  const out = args.out || 'inferno-results';
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'inferno-summary.md'), summary.markdown);
  writeFileSync(join(out, 'inferno-results.json'), JSON.stringify({ session_id: session.id, test_suite_id: session.test_suite_id, results }, null, 2));
  process.stdout.write(summary.markdown);
  console.error(`Wrote ${join(out, 'inferno-summary.md')} and inferno-results.json`);
  return summary.failures.length ? 1 : 0;
}

export async function main(argv) {
  const args = parseArgs(argv);
  const cmd = args._[0];
  if (!cmd || args.help) { console.log(USAGE); return cmd ? 0 : 2; }
  const api = client(args.base || process.env.INFERNO_BASE_URL || 'http://localhost');

  if (cmd === 'suites') {
    for (const s of await api.get('/api/test_suites')) {
      const opts = (s.suite_options || []).map((o) => `${o.id}=${(o.list_options || []).map((l) => l.value).join('|')}`);
      console.log(`${s.id}\t${s.title}${opts.length ? `\t${opts.join(' ')}` : ''}`);
    }
    return 0;
  }

  const session = await openSession(api, args);
  console.error(`Session ${session.id} (${session.test_suite_id})`);
  const index = indexSuite(session.test_suite);

  if (cmd === 'groups') {
    const show = (g, depth) => {
      const flags = [g.run_as_group && 'run-as-group', g.user_runnable === false && 'not-runnable-alone', g.optional && 'optional'].filter(Boolean);
      console.log(`${'  '.repeat(depth)}${g.short_id}  ${g.title}  [${g.test_count} tests${flags.length ? `, ${flags.join(', ')}` : ''}]  ${g.id}`);
      if (depth === 0 || !g.run_as_group) for (const c of g.test_groups || []) show(c, depth + 1);
    };
    for (const g of session.test_suite.test_groups) show(g, 0);
    console.log(`\nSuite inputs: ${(session.test_suite.inputs || []).map((i) => `${i.name}${i.optional ? '?' : ''}`).join(', ')}`);
    return 0;
  }

  const saved = args.session ? await api.get(`/api/test_sessions/${session.id}/session_data`) : [];
  const inputs = collectInputs(args, saved);

  if (cmd === 'summary') return summarize(api, session, args, inputs);
  if (cmd !== 'run') { console.error(USAGE); return 2; }

  let targets;
  if (args.failed) {
    if (!args.session) throw new Error('--failed needs --session ID of an earlier run');
    targets = failingGroups(index, await api.get(`/api/test_sessions/${session.id}/results`));
    if (!targets.length) { console.error('No failing groups in this session.'); return summarize(api, session, args, inputs); }
  } else {
    targets = args.group.map((ref) => resolveGroup(index, ref));
  }
  const inputList = Object.entries(inputs).map(([name, value]) => ({ name, value }));
  const runs = targets.length ? targets.map((g) => ({ test_group_id: g.id, label: `${g.short_id} ${g.title}` }))
    : [{ test_suite_id: session.test_suite_id, label: 'whole suite' }];

  for (const { label, ...target } of runs) {
    console.error(`Running ${label} ...`);
    const run = await api.post('/api/test_runs', { test_session_id: session.id, ...target, inputs: inputList });
    await waitForRun(api, run.id, { timeoutSec: Number(args.timeout || 1800), intervalSec: Number(args.interval || 5) });
  }
  return summarize(api, session, args, inputs);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (err) => {
    console.error(`inferno-run: ${err.message}`);
    process.exitCode = 2;
  });
}
