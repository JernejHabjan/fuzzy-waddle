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

test("shows the Lamp Vault after the festival and updates its directions when Wick gives you the key", async ({
  page
}) => {
  await page.goto("/");
  const seed = async (room: string, entry: string, extraFlags: string[] = []) => {
    await page.evaluate(
      ({ room, entry, extraFlags }) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open("the-market-below-db", 1);
          open.onupgradeneeded = () => open.result.createObjectStore("game-saves");
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const transaction = db.transaction("game-saves", "readwrite");
            transaction.objectStore("game-saves").put(
              {
                version: 1,
                chapter: "festival",
                choices: { venue: "common" },
                flags: ["poster", "gate-open", "festival-first-delivery", ...extraFlags],
                safe: { room, entry },
                settings: { music: false, effects: false }
              },
              "autosave"
            );
            transaction.oncomplete = () => {
              db.close();
              resolve();
            };
            transaction.onerror = () => reject(transaction.error);
          };
        }),
      { room, entry, extraFlags }
    );
    await page.goto("/dungeon-crawler");
    await page.getByRole("button", { name: /^Continue/ }).click({ timeout: 20000 });
  };
  const offer = page.getByRole("button", { name: "Side quest available · Lamp Vault" });
  await seed("village", "common");
  await expect(page.getByText("Visit your neighbours or replay Bram’s drill")).toBeVisible();
  await offer.click();
  await expect(page.getByText("Descend the well and talk to Wick in the underground square.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Wishing Well/ })).toHaveAttribute("aria-pressed", "true");

  await seed("under-market", "guests");
  await page.keyboard.down("d");
  const wick = page.getByRole("button", { name: /Talk to Wick about the vault/ });
  try {
    await expect(wick).toBeVisible();
  } finally {
    await page.keyboard.up("d");
  }
  await wick.click();
  await page.getByRole("button", { name: /^Continue/ }).click();
  await page.getByRole("button", { name: /^Help relight the vault/ }).click();
  await page.getByRole("button", { name: /^Continue/ }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByText("Lamp Vault · Take the northwest stairs")).toBeVisible();
  await expect(offer).toBeHidden();

  await seed("under-market", "guests", ["vault-commission", "vault-heart", "vault-reward"]);
  await expect(offer).toBeHidden();
  await expect(page.locator(".market-vault-status")).toBeHidden();
});
