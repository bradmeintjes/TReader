// Settings are written to IndexedDB a moment after a tap. A test that reloads must wait for
// the write, or it reads back the old value (a real person can't reload that fast).
import { expect, type Page } from "@playwright/test";

export async function settingSaved(page: Page, key: string, want: unknown) {
  const read = () =>
    page.evaluate(
      (k) =>
        new Promise((resolve) => {
          const req = indexedDB.open("treader");
          req.onsuccess = () => {
            const get = req.result
              .transaction("settings")
              .objectStore("settings")
              .get(k);
            get.onsuccess = () => {
              resolve(get.result ?? null);
              req.result.close();
            };
          };
        }),
      key,
    );
  if (want && typeof want === "object")
    await expect.poll(read).toMatchObject(want as Record<string, unknown>);
  else await expect.poll(read).toEqual(want);
}
