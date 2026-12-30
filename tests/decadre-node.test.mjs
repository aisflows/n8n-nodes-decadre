import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
const { normalizeBaseUrl, normalizeRestPayload } = require('../dist/nodes/DeCadre/apiClient.js');
const { DeCadre } = require('../dist/nodes/DeCadre/DeCadre.node.js');
const { DeCadreApi } = require('../dist/credentials/DeCadreApi.credentials.js');

test('package.json satisfies n8n Verified Community Node contract', () => {
  assert.equal(pkg.name, 'n8n-nodes-decadre');
  assert.deepEqual(pkg.dependencies, {}, 'dependencies must be strictly empty for n8n Cloud verification');
  assert.ok(pkg.keywords.includes('n8n-community-node-package'));
  assert.equal(pkg.n8n.n8nNodesApiVersion, 1);
  assert.ok(fs.existsSync(path.resolve(pkg.n8n.nodes[0])));
  assert.ok(fs.existsSync(path.resolve(pkg.n8n.credentials[0])));
  assert.ok(fs.existsSync(path.resolve('dist/nodes/DeCadre/decadre.svg')));
  assert.ok(fs.existsSync(path.resolve('dist/nodes/DeCadre/decadre.dark.svg')));
});

test('DeCadre node declares usableAsTool, themed icons, and REST credential test', () => {
  const node = new DeCadre();
  assert.equal(node.description.name, 'deCadre');
  assert.equal(node.description.usableAsTool, true);
  assert.equal(node.description.credentials[0].name, 'deCadreApi');
  assert.equal(typeof node.description.icon, 'object');

  const cred = new DeCadreApi();
  assert.equal(cred.name, 'deCadreApi');
  assert.equal(cred.test.request.method, 'GET');
  assert.match(cred.test.request.url, /\/capabilities$/);
});

test('normalizeBaseUrl and normalizeRestPayload handle JSON and Markdown cleanly', () => {
  assert.equal(normalizeBaseUrl('https://aisflows.com/api/decadre///'), 'https://aisflows.com/api/decadre');
  assert.throws(() => normalizeBaseUrl('http://insecure.example.com'));

  const md = normalizeRestPayload('# Film Brief\nShot 1', true);
  assert.equal(md.content, '# Film Brief\nShot 1');

  const obj = normalizeRestPayload('{"ok":true,"job_id":"job-123"}', false);
  assert.equal(obj.job_id, 'job-123');
});

test('DeCadre.execute runs pure REST analyzeAndWait end-to-end (POST /analyze -> GET /jobs/:id -> GET /jobs/:id/result)', async () => {
  const node = new DeCadre();
  const calls = [];
  const params = {
    resource: 'analysis',
    operation: 'analyzeAndWait',
    sourceUrl: 'https://example.com/demo.mp4',
    preset: 'pro',
    language: 'ru',
    additionalOptions: { idempotencyKey: 'test-key-0001', maxTotalWaitSec: 30, pollIntervalSec: 3 },
  };

  const fakeCtx = {
    getInputData: () => [{ json: {} }],
    getNode: () => ({ name: 'DeCadre', type: 'n8n-nodes-decadre.deCadre', typeVersion: 1 }),
    getCredentials: async () => ({ apiToken: 'decadre_mcp_test_token_1234567890', baseUrl: 'https://aisflows.com/api/decadre' }),
    getNodeParameter: (name, _idx, fallback) => (name in params ? params[name] : fallback),
    continueOnFail: () => false,
    helpers: {
      httpRequestWithAuthentication: async function (_credName, reqOptions) {
        calls.push(reqOptions);
        if (reqOptions.method === 'POST' && reqOptions.url.endsWith('/analyze')) {
          return { ok: true, job_id: 'job-demo-1', status: 'COMPLETED' };
        }
        if (reqOptions.method === 'GET' && reqOptions.url.endsWith('/jobs/job-demo-1/result')) {
          return { ok: true, job_id: 'job-demo-1', status: 'COMPLETED', scenes: 6 };
        }
        throw new Error(`Unexpected request: ${reqOptions.method} ${reqOptions.url}`);
      },
    },
  };

  const [out] = await node.execute.call(fakeCtx);
  assert.equal(out.length, 1);
  assert.equal(out[0].json.job_id, 'job-demo-1');
  assert.equal(out[0].json.scenes, 6);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].headers['Idempotency-Key'], 'test-key-0001');
  assert.equal(calls[0].body.preset, 'pro');
  assert.equal(calls[0].body.whole_video, false);
});

test('DeCadre.execute reads text artifact via GET /jobs/:id/artifacts/:name', async () => {
  const node = new DeCadre();
  const params = { resource: 'artifact', operation: 'read', jobId: 'job-demo-1', artifact: 'film_brief.md' };
  const fakeCtx = {
    getInputData: () => [{ json: {} }],
    getNode: () => ({ name: 'DeCadre', type: 'n8n-nodes-decadre.deCadre', typeVersion: 1 }),
    getCredentials: async () => ({ apiToken: 'decadre_mcp_test_token_1234567890', baseUrl: 'https://aisflows.com/api/decadre' }),
    getNodeParameter: (name, _idx, fallback) => (name in params ? params[name] : fallback),
    continueOnFail: () => false,
    helpers: {
      httpRequestWithAuthentication: async function (_credName, reqOptions) {
        assert.equal(reqOptions.url, 'https://aisflows.com/api/decadre/jobs/job-demo-1/artifacts/film_brief.md');
        return '# Film Brief\nB01 Opening';
      },
    },
  };
  const [out] = await node.execute.call(fakeCtx);
  assert.equal(out[0].json.artifact, 'film_brief.md');
  assert.match(out[0].json.text, /^# Film Brief/);
});

test('All 3 workflow JSON templates parse cleanly and reference n8n-nodes-decadre', () => {
  const dir = path.resolve('templates');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  assert.equal(files.length, 3);
  for (const f of files) {
    const doc = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    assert.ok(doc.name && Array.isArray(doc.nodes) && doc.nodes.length >= 3, `Invalid template: ${f}`);
    assert.ok(
      doc.nodes.some((n) => String(n.type || '').startsWith('n8n-nodes-decadre.')),
      `Template ${f} must use n8n-nodes-decadre`,
    );
  }
});
