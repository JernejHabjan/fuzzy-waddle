export async function warmGameAssets(baseUri: string, signal: AbortSignal, onProgress: (percentage: number) => void) {
  const manifestUrl = new URL("ngsw.json", baseUri);
  const response = await fetch(manifestUrl, { signal, cache: "no-cache" });
  if (!response.ok) return;
  const manifest = (await response.json()) as { assetGroups?: { name: string; urls: string[] }[] };
  const group = manifest.assetGroups?.find(({ name }) => name === "game-assets");
  if (!group?.urls.length) return;
  const urls = [...new Set(group.urls.map((path) => new URL(path, baseUri).href))].filter(
    (url) => new URL(url).origin === manifestUrl.origin
  );
  if (!urls.length) return;

  let next = 0;
  let cached = 0;
  onProgress(0);
  const warmNext = async () => {
    while (!signal.aborted) {
      const url = urls[next++];
      if (!url) return;
      try {
        await warmAsset(url, signal);
        if (!signal.aborted) onProgress(Math.floor((++cached / urls.length) * 100));
      } catch {
        // A missing file or full cache should not block other downloads or interrupt navigation.
      }
    }
  };
  await Promise.all([warmNext(), warmNext()]);
}

async function warmAsset(url: string, signal: AbortSignal): Promise<void> {
  if (await caches.match(url)) return;
  const response = await fetch(url, { signal, priority: "low" });
  if (response.ok) await response.arrayBuffer();
  if (!response.ok || !(await caches.match(url))) throw new Error("Asset could not be cached");
}
