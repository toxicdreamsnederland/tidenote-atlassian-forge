import assert from 'node:assert/strict';
import { renderReleaseDigest, redactText } from '../src/formatter.js';

assert.equal(redactText('Contact dev@acme.io at 192.168.1.10 [INTERNAL] secret'), 'Contact [REDACTED] at [REDACTED] [REDACTED]');
const out = renderReleaseDigest(
  { projectKey: 'CORE', name: 'v3.1.0', releaseDate: '2026-12-15' },
  [
    { key: 'CORE-10', summary: 'Added CSV export', issueType: 'Story', labels: [], component: 'Export' },
    { key: 'CORE-11', summary: 'Internal token sk_live_1234567890abcdef', issueType: 'Bug', labels: [], component: 'Auth' },
    { key: 'CORE-12', summary: 'Skip me', issueType: 'Task', labels: ['no-release-note'], component: 'Ops' }
  ],
  { audience: 'customer' }
);
assert.equal(out.includedCount, 2);
assert.equal(out.excludedCount, 1);
assert.ok(!out.confluenceXhtml.includes('sk_live_1234567890abcdef'));
assert.ok(out.slackPayload.blocks.length >= 2);
console.log('TIDENOTE_UNIT_TESTS_PASS');
