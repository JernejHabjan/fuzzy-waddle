import { expect, test, type Page } from "@playwright/test";

async function checkpoint(page: Page) {
  return page.evaluate(
    () =>
      new Promise<unknown>((resolve, reject) => {
        const open = indexedDB.open("the-market-below-db");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const read = db.transaction("game-saves").objectStore("game-saves").get("autosave");
          read.onsuccess = () => resolve(read.result);
          read.onerror = () => reject(read.error);
          db.close();
        };
      })
  );
}

test("persists a new delivery and preferences in IndexedDB across reloads", async ({ page }) => {
  await page.goto("/dungeon-crawler");
  const game = page.locator(".market-ui");
  const resume = game.getByRole("button", { name: /^Continue/ });
  const start = game.getByRole("button", { name: /^Start delivery/ });
  await expect(start).toBeVisible({ timeout: 20000 });
  expect(await checkpoint(page)).toBeUndefined();
  await start.click();
  await page.keyboard.press("Escape");
  await game.getByRole("button", { name: /^Settings/ }).click();
  await game.getByRole("button", { name: /^Sound effects/ }).click();
  await game.getByRole("button", { name: "Hard", exact: true }).click();
  const updated = {
    chapter: "breakfast",
    safe: { room: "inn", entry: "bed" },
    settings: { effects: false, difficulty: "hard" }
  };
  await expect.poll(() => checkpoint(page)).toMatchObject(updated);
  await page.reload();
  await expect(resume).toBeVisible({ timeout: 20000 });
  await resume.click();
  await page.keyboard.press("Escape");
  await game.getByRole("button", { name: /^Settings/ }).click();
  await expect(game.getByRole("button", { name: /^Sound effects/ })).toHaveAttribute("aria-pressed", "false");
  await expect(game.getByRole("button", { name: "Hard", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await checkpoint(page)).toMatchObject(updated);
});

test("allows session-only play when IndexedDB is unavailable", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await page.goto("/dungeon-crawler");
  await expect(page.locator(".market-ui")).toContainText("Storage unavailable", { timeout: 20000 });
  await page.getByRole("button", { name: /^Start delivery/ }).click();
  await expect(page.locator(".market-use")).toContainText("Rest at the inn");
});
