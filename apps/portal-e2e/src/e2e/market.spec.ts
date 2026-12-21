import { expect, test, type Page } from "@playwright/test";

const legacyKey = "fuzzy-waddle.the-market-below";
const legacy = {
  version: 1,
  chapter: "dispatch",
  safe: { room: "village", entry: "square" },
  choices: { snack: "pepper-toast", charm: "dodge" },
  flags: ["poster", "gate-open"],
  settings: { music: false }
};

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

test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    ({ key, save }) => {
      if (!sessionStorage.getItem("legacy-seeded")) {
        localStorage.setItem(key, JSON.stringify(save));
        sessionStorage.setItem("legacy-seeded", "true");
      }
    },
    { key: legacyKey, save: legacy }
  );
});

test("migrates the delivery and keeps new preferences across reloads", async ({ page }) => {
  await page.goto("/dungeon-crawler");
  const game = page.locator(".market-ui");
  const resume = game.getByRole("button", { name: /^Continue/ });
  await expect(resume).toBeVisible({ timeout: 20000 });
  expect(await checkpoint(page)).toMatchObject({ ...legacy, settings: { music: false, difficulty: "normal" } });
  expect(await page.evaluate((key) => localStorage.getItem(key), legacyKey)).toBeNull();
  await resume.click();
  await page.keyboard.press("Escape");
  await game.getByRole("button", { name: /^Settings/ }).click();
  await game.getByRole("button", { name: /^Sound effects/ }).click();
  await game.getByRole("button", { name: "Hard", exact: true }).click();
  const updated = { ...legacy, settings: { music: false, effects: false, difficulty: "hard" } };
  await expect.poll(() => checkpoint(page)).toMatchObject(updated);
  await page.evaluate(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), {
    key: legacyKey,
    save: legacy
  });
  await page.reload();
  await expect(resume).toBeVisible({ timeout: 20000 });
  await resume.click();
  await page.keyboard.press("Escape");
  await game.getByRole("button", { name: /^Settings/ }).click();
  await expect(game.getByRole("button", { name: /^Sound effects/ })).toHaveAttribute("aria-pressed", "false");
  await expect(game.getByRole("button", { name: "Hard", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(await checkpoint(page)).toMatchObject(updated);
});

test("keeps the original checkpoint when IndexedDB is unavailable", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await page.goto("/dungeon-crawler");
  await expect(page.locator(".market-ui")).toContainText("Storage unavailable", { timeout: 20000 });
  await page.getByRole("button", { name: /^Continue/ }).click();
  expect(await page.evaluate((key) => localStorage.getItem(key), legacyKey)).toBe(JSON.stringify(legacy));
});
