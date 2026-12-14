const INBOX = 'share-inbox';

/** Reads and clears whatever public/sw.js stored from an Android share (PWA share_target). */
export async function takeSharedItems(): Promise<{ file?: File; text?: string }> {
  if (!('caches' in window)) return {};
  const cache = await caches.open(INBOX);
  const out: { file?: File; text?: string } = {};
  const fileRes = await cache.match('/shared/file');
  if (fileRes) {
    const blob = await fileRes.blob();
    const name = decodeURIComponent(fileRes.headers.get('X-File-Name') ?? 'shared');
    out.file = new File([blob], name, { type: blob.type });
  }
  const textRes = await cache.match('/shared/text');
  if (textRes) out.text = await textRes.text();
  await Promise.all([cache.delete('/shared/file'), cache.delete('/shared/text')]);
  return out;
}
