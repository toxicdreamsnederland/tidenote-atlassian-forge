// Tidenote Atlassian Forge Runtime Entrypoint (Node 22, Zero External Storage)
import { renderReleaseDigest } from './formatter.js';

export async function onVersionReleased(event) {
  const api = (await import('@forge/api')).default;
  const { route, storage } = await import('@forge/api');
  const versionId = event?.version?.id;
  const projectKey = event?.version?.projectId || 'PROJ';
  const cfg = (await storage.get('tidenote_config')) || { audience: 'executive', confluenceSpaceId: '', webhookUrl: '' };

  const searchRes = await api.asApp().requestJira(
    route`/rest/api/3/search/jql?jql=${`fixVersion=${versionId}`}&fields=summary,issuetype,labels,components&maxResults=100`
  );
  const data = await searchRes.json();
  const issues = (data.issues || []).map(i => ({
    key: i.key,
    summary: i.fields?.summary || '',
    issueType: i.fields?.issuetype?.name || 'Task',
    labels: i.fields?.labels || [],
    component: i.fields?.components?.[0]?.name || 'Core'
  }));

  const digest = renderReleaseDigest(
    { projectKey, name: event?.version?.name || 'Release', releaseDate: event?.version?.releaseDate },
    issues,
    cfg
  );

  if (cfg.confluenceSpaceId) {
    await api.asApp().requestConfluence(route`/wiki/api/v2/pages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        spaceId: cfg.confluenceSpaceId,
        status: 'current',
        title: digest.title,
        body: { representation: 'storage', value: digest.confluenceXhtml }
      })
    });
  }
  return { ok: true, title: digest.title, includedCount: digest.includedCount };
}
