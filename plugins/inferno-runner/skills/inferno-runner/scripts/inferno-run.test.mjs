// Tests against a mock Inferno API serving synthetic responses shaped like Inferno 1.5/1.6.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSummary, failingGroups, indexSuite, main, parseArgs, resolveGroup } from './inferno-run.mjs';

const t = (id, short_id, title, extra = {}) => ({ id, short_id, title, user_runnable: false, ...extra });
const suite = {
  id: 'demo_suite',
  title: 'Demo Server Suite',
  inputs: [{ name: 'url' }, { name: 'patient_ids' }],
  test_groups: [
    {
      id: 'demo-api', short_id: '1', title: 'FHIR API', user_runnable: true, run_as_group: false, test_count: 3,
      tests: [],
      test_groups: [
        { id: 'demo-api-capability', short_id: '1.1', title: 'Capability Statement', user_runnable: true, run_as_group: true, test_count: 2, test_groups: [],
          tests: [t('demo-api-capability-tls', '1.1.01', 'Server supports TLS'), t('demo-api-capability-read', '1.1.02', 'Server returns a CapabilityStatement')] },
        { id: 'demo-api-patient', short_id: '1.2', title: 'Patient Tests', user_runnable: true, run_as_group: true, test_count: 1, test_groups: [],
          tests: [t('demo-api-patient-read', '1.2.01', 'Server returns Patient read', { verifies_requirements: ['demo_ig@3'] })] },
      ],
    },
  ],
};
const session = { id: 'SESSION1', test_suite_id: 'demo_suite', test_suite: suite };
const results = [
  { test_id: 'demo-api-capability-tls', result: 'fail', result_message: 'Server did not support any allowed TLS versions.', requests: [] },
  { test_id: 'demo-api-capability-read', result: 'pass', requests: [] },
  { test_id: 'demo-api-patient-read', result: 'error', result_message: 'Unexpected response status: expected 200, but received 404',
    messages: [{ type: 'error', message: 'Patient/HTEST-0001 not found' }],
    requests: [{ verb: 'get', url: 'http://localhost:8080/fhir/Patient/HTEST-0001', status: 404 }] },
  { test_group_id: 'demo-api-patient', result: 'error' },
];

test('parseArgs keeps repeatable flags and booleans', () => {
  const a = parseArgs(['run', '--group', '1.1', '--group', '1.2', '--failed', '--input', 'url=http://x']);
  assert.deepEqual(a.group, ['1.1', '1.2']);
  assert.equal(a.failed, true);
  assert.deepEqual(a.input, ['url=http://x']);
});

test('resolveGroup matches short id, suffix, and refuses tests inside run-as-group groups', () => {
  const idx = indexSuite(suite);
  assert.equal(resolveGroup(idx, '1.2').id, 'demo-api-patient');
  assert.equal(resolveGroup(idx, 'capability').id, 'demo-api-capability');
  assert.throws(() => resolveGroup(idx, 'nope'), /no group matches/);
});

test('failingGroups picks the smallest runnable group per failure', () => {
  const groups = failingGroups(indexSuite(suite), results).map((g) => g.short_id).sort();
  assert.deepEqual(groups, ['1.1', '1.2']);
});

test('buildSummary groups failures, maps requirements and flags TLS on plain HTTP', () => {
  const s = buildSummary({ session, results, requirements: [{ id: 'demo_ig@3', requirement: 'SHALL support read' }], inputs: { url: 'http://localhost:8080/fhir' } });
  assert.deepEqual(s.counts, { fail: 1, pass: 1, error: 1 });
  assert.equal(s.failures.length, 2);
  assert.match(s.markdown, /### 1\.1 Capability Statement/);
  assert.match(s.markdown, /expected on a plain-HTTP local run/);
  assert.match(s.markdown, /`GET http:\/\/localhost:8080\/fhir\/Patient\/HTEST-0001 -> 404`/);
  assert.match(s.markdown, /\| demo_ig@3 \| 1\.2\.01 \| SHALL support read \|/);
  assert.match(s.markdown, /groups 1\.1, 1\.2/);
  const https = buildSummary({ session, results, inputs: { url: 'https://example.test/fhir' } });
  assert.doesNotMatch(https.markdown, /plain-HTTP/);
});

test('run drives create session, run group, poll, results against a mock API', async () => {
  const calls = [];
  let polls = 0;
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    calls.push(`${req.method} ${req.url.split('?')[0]}`);
    const send = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    if (req.method === 'POST' && req.url === '/api/test_sessions') {
      assert.deepEqual(JSON.parse(body), { test_suite_id: 'demo_suite', suite_options: [{ id: 'ver', value: '2' }] });
      return send(session);
    }
    if (req.method === 'POST' && req.url === '/api/test_runs') {
      const b = JSON.parse(body);
      assert.equal(b.test_group_id, 'demo-api-patient');
      assert.deepEqual(b.inputs, [{ name: 'url', value: 'http://localhost:8080/fhir' }, { name: 'patient_ids', value: 'HTEST-0001' }]);
      return send({ id: 'RUN1', status: 'queued' });
    }
    if (req.url.startsWith('/api/test_runs/RUN1')) return send({ id: 'RUN1', status: ++polls < 2 ? 'running' : 'done', results: [] });
    if (req.url === '/api/test_sessions/SESSION1/results') return send(results);
    if (req.url.startsWith('/api/test_suites/demo_suite/requirements')) return send([]);
    res.statusCode = 404; res.end('{}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const out = mkdtempSync(join(tmpdir(), 'inferno-run-'));
  try {
    const code = await main(['run', '--base', `http://127.0.0.1:${server.address().port}`, '--suite', 'demo_suite', '--option', 'ver=2',
      '--group', '1.2', '--input', 'url=http://localhost:8080/fhir', '--input', 'patient_ids=HTEST-0001', '--interval', '0', '--out', out]);
    assert.equal(code, 1);
  } finally {
    server.close();
  }
  assert.deepEqual(calls.slice(0, 2), ['POST /api/test_sessions', 'POST /api/test_runs']);
  assert.ok(calls.includes('GET /api/test_sessions/SESSION1/results'));
  assert.match(readFileSync(join(out, 'inferno-summary.md'), 'utf8'), /Patient Tests/);
  assert.equal(JSON.parse(readFileSync(join(out, 'inferno-results.json'), 'utf8')).session_id, 'SESSION1');
});
