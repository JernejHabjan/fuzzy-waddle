import { HttpErrorResponse } from "@angular/common/http";
import { BackedOffSyncRunner } from "./backed-off-sync-runner";

interface QueuedItem {
  id: string;
  revision: number;
}

describe("BackedOffSyncRunner", () => {
  it("collapses concurrent runs and skips work while disabled or backing off", async () => {
    let now = 1_000;
    let enabled = false;
    let resolveOperation!: () => void;
    const operation = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveOperation = resolve;
        })
    );
    const runner = new BackedOffSyncRunner({
      backoff: { baseDelayMs: 5_000, now: () => now },
      canRun: () => enabled
    });

    await runner.run(operation);
    expect(operation).not.toHaveBeenCalled();

    enabled = true;
    const first = runner.run(operation);
    const second = runner.run(operation);
    expect(operation).toHaveBeenCalledTimes(1);
    resolveOperation();
    await Promise.all([first, second]);

    // Outer failure records backoff and suppresses retries until cooldown elapses.
    await runner.run(async () => {
      throw new HttpErrorResponse({ status: 0 });
    });
    expect(runner.failureCount).toBe(1);

    const skipped = jest.fn(async () => undefined);
    now += 4_999;
    await runner.run(skipped);
    expect(skipped).not.toHaveBeenCalled();

    now += 1;
    await runner.run(skipped);
    expect(skipped).toHaveBeenCalledTimes(1);
    expect(runner.failureCount).toBe(0);
  });

  it("aborts remaining batch items on the first transient outage and backs off", async () => {
    let now = 5_000;
    const runner = new BackedOffSyncRunner({
      backoff: { baseDelayMs: 5_000, maxDelayMs: 60_000, now: () => now }
    });
    const process = jest.fn(async () => {
      throw new HttpErrorResponse({ status: 0 });
    });
    const onFailure = jest.fn();

    await runner.run(async (context) => {
      const completed = await context.runBatch(
        [
          { id: "a", revision: 1 },
          { id: "b", revision: 1 }
        ],
        {
          getItemKey: (item) => item.id,
          getItemRevision: (item) => item.revision,
          process,
          onFailure
        }
      );
      expect(completed).toBe(false);
    });

    expect(process).toHaveBeenCalledTimes(1);
    expect(onFailure).toHaveBeenCalledWith({ id: "a", revision: 1 }, expect.any(HttpErrorResponse), true);
    expect(runner.failureCount).toBe(1);

    // Explicit backoff reset allows an immediate retry.
    runner.resetBackoff();
    expect(runner.failureCount).toBe(0);
    now += 10;
    const retried = jest.fn(async () => undefined);
    await runner.run(retried);
    expect(retried).toHaveBeenCalledTimes(1);
  });

  it("skips unchanged permanently rejected items while continuing valid items until revision advances", async () => {
    const runner = new BackedOffSyncRunner();
    const items: QueuedItem[] = [
      { id: "bad", revision: 1 },
      { id: "good", revision: 1 }
    ];
    const process = jest.fn(async (item: QueuedItem) => {
      if (item.id === "bad" && item.revision === 1) {
        throw new HttpErrorResponse({ status: 400 });
      }
    });
    const onSuccess = jest.fn();
    const onFailure = jest.fn();

    const runPass = (batch: QueuedItem[]) =>
      runner.run(async (context) => {
        const completed = await context.runBatch(batch, {
          getItemKey: (item) => item.id,
          getItemRevision: (item) => item.revision,
          process,
          onSuccess,
          onFailure
        });
        expect(completed).toBe(true);
      });

    await runPass(items);
    expect(process).toHaveBeenCalledTimes(2);
    expect(onFailure).toHaveBeenCalledWith({ id: "bad", revision: 1 }, expect.any(HttpErrorResponse), false);
    expect(onSuccess).toHaveBeenCalledWith({ id: "good", revision: 1 });
    expect(runner.failureCount).toBe(0);

    // Same rejected revision is skipped without another remote call.
    await runPass([{ id: "bad", revision: 1 }]);
    expect(process).toHaveBeenCalledTimes(2);

    // Advancing the revision makes the item eligible again.
    await runPass([{ id: "bad", revision: 2 }]);
    expect(process).toHaveBeenCalledTimes(3);
    expect(onSuccess).toHaveBeenCalledWith({ id: "bad", revision: 2 });
  });
});
