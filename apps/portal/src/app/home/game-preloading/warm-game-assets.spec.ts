import { warmGameAssets } from "./warm-game-assets";

const base = "https://example.test/games/";
const cached = new Set<string>();
const load = jest.fn();
const cacheMatch = jest.fn(async (url: string) => (cached.has(url) ? {} : undefined));
const manifest = (...urls: string[]) => ({
  ok: true,
  json: async () => ({ assetGroups: [{ name: "game-assets", urls }] })
});

beforeEach(() => {
  cached.clear();
  load.mockReset();
  cacheMatch.mockClear();
  Object.defineProperty(globalThis, "fetch", { configurable: true, value: load });
  Object.defineProperty(globalThis, "caches", { configurable: true, value: { match: cacheMatch } });
});

it("keeps the deployment base path and counts each confirmed cached asset once", async () => {
  const first = `${base}assets/first.png`;
  const second = `${base}assets/second.png`;
  cached.add(first);
  load.mockResolvedValueOnce(manifest(first, first, second, "https://elsewhere.test/skip.png"));
  load.mockResolvedValueOnce({
    ok: true,
    arrayBuffer: async () => {
      cached.add(second);
    }
  });
  const progress = jest.fn();
  const signal = new AbortController().signal;

  await warmGameAssets(base, signal, progress);

  expect(load.mock.calls.map(([url]) => url.toString())).toEqual([`${base}ngsw.json`, second]);
  expect(progress.mock.calls.flat()).toEqual([0, 50, 100]);
});

it("keeps a failed asset out of the completed percentage and continues warming", async () => {
  const second = `${base}assets/second.png`;
  load.mockResolvedValueOnce(manifest(`${base}assets/first.png`, second));
  load.mockResolvedValueOnce({ ok: false });
  load.mockResolvedValueOnce({
    ok: true,
    arrayBuffer: async () => {
      cached.add(second);
    }
  });
  const progress = jest.fn();

  await warmGameAssets(base, new AbortController().signal, progress);

  expect(progress.mock.calls.flat()).toEqual([0, 50]);
});

it("aborts further work when the viewer leaves the portal home", async () => {
  const cancel = new AbortController();
  load.mockResolvedValueOnce(
    manifest(`${base}assets/first.png`, `${base}assets/second.png`, `${base}assets/third.png`)
  );
  load.mockImplementation(async () => {
    cancel.abort();
    throw new Error("navigation");
  });

  await warmGameAssets(base, cancel.signal, jest.fn());

  expect(load.mock.calls.map(([url]) => url.toString())).not.toContain(`${base}assets/third.png`);
});
