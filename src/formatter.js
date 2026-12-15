// Tidenote Core Formatter & Field Redactor — 100% Deterministic, Zero-LLM, Audit-Safe

const DEFAULT_REDACT_PATTERNS = [
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,     // Emails
  /\b(?:sk|pk|ghp|xoxb|api)[_-][A-Za-z0-9_-]{12,}\b/g, // API tokens
  /\b\d{1,3}(?:\.\d{1,3}){3}\b/g,                     // IPv4 addresses
  /\[INTERNAL\][^\n]*/gi                               // Explicit internal notes
];

export function redactText(text, extraRegexes = []) {
  let out = String(text || '');
  for (const re of [...DEFAULT_REDACT_PATTERNS, ...extraRegexes]) {
    out = out.replace(re, '[REDACTED]');
  }
  return out.trim();
}

export function categorizeIssues(issues, config = {}) {
  const excludeLabels = new Set((config.excludeLabels || ['internal', 'no-release-note', 'security-private']).map(s => s.toLowerCase()));
  const buckets = { features: [], fixes: [], improvements: [], other: [] };
  let excludedCount = 0;

  for (const raw of issues || []) {
    const labels = (raw.labels || []).map(l => String(l).toLowerCase());
    if (labels.some(l => excludeLabels.has(l))) {
      excludedCount++;
      continue;
    }
    const item = {
      key: raw.key || 'PROJ-0',
      summary: redactText(raw.summary),
      type: String(raw.issueType || 'Task'),
      component: raw.component || 'Core',
      epic: raw.epic || ''
    };
    const t = item.type.toLowerCase();
    if (t.includes('bug') || t.includes('defect')) buckets.fixes.push(item);
    else if (t.includes('story') || t.includes('feature')) buckets.features.push(item);
    else if (t.includes('improvement') || t.includes('enhancement')) buckets.improvements.push(item);
    else buckets.other.push(item);
  }
  return { buckets, excludedCount, includedCount: buckets.features.length + buckets.fixes.length + buckets.improvements.length + buckets.other.length };
}

function escHtml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function renderReleaseDigest(versionMeta, issues, options = {}) {
  const audience = options.audience || 'executive'; // 'executive' | 'customer' | 'developer'
  const { buckets, includedCount, excludedCount } = categorizeIssues(issues, options);
  const title = `${versionMeta.projectKey || 'REL'} ${versionMeta.name} — Release Digest (${versionMeta.releaseDate || new Date().toISOString().slice(0, 10)})`;

  const sectionHtml = (heading, arr) => {
    if (!arr.length) return '';
    const lis = arr.map(i =>
      audience === 'developer'
        ? `<li><strong>${escHtml(i.key)}</strong> [${escHtml(i.component)}] — ${escHtml(i.summary)}</li>`
        : `<li><strong>${escHtml(i.component)}:</strong> ${escHtml(i.summary)}${audience === 'executive' ? ` <em>(${escHtml(i.key)})</em>` : ''}</li>`
    ).join('');
    return `<h3>${escHtml(heading)} (${arr.length})</h3><ul>${lis}</ul>`;
  };

  const confluenceXhtml = [
    `<h1>${escHtml(title)}</h1>`,
    `<p><strong>Audience:</strong> ${escHtml(audience)} · <strong>Included items:</strong> ${includedCount} · <strong>Internal redacted/excluded:</strong> ${excludedCount}</p>`,
    sectionHtml('New Features', buckets.features),
    sectionHtml('Improvements', buckets.improvements),
    sectionHtml('Bug Fixes', buckets.fixes),
    audience === 'developer' ? sectionHtml('Technical Tasks', buckets.other) : '',
    `<p><em>Generated deterministically by Tidenote (Runs on Atlassian Forge · Zero external LLM egress).</em></p>`
  ].filter(Boolean).join('\n');

  const slackBlocks = [
    { type: 'header', text: { type: 'plain_text', text: title.slice(0, 145) } },
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*Features:* ${buckets.features.length} | *Improvements:* ${buckets.improvements.length} | *Fixes:* ${buckets.fixes.length} | *Excluded internal:* ${excludedCount}`
      }
    },
    ...['features', 'improvements', 'fixes'].filter(k => buckets[k].length).map(k => ({
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*${k.toUpperCase()}*\n` + buckets[k].slice(0, 10).map(i => `• ${audience === 'customer' ? i.summary : `${i.key}: ${i.summary}`}`).join('\n')
      }
    }))
  ];

  return { title, audience, includedCount, excludedCount, buckets, confluenceXhtml, slackPayload: { text: title, blocks: slackBlocks } };
}
