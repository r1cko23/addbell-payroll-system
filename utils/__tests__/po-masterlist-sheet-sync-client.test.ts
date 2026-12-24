import { afterEach, describe, expect, it, vi } from "vitest";
import { pullPoMasterlistSheet } from "@/lib/hooks/usePoMasterlistJobs";

const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });

describe("starting a Google Sheets sync from the page", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("runs one sync when the page and the button ask at the same time", async () => {
    const fetchMock = vi.fn(async () => reply(200, { inserted: 2, rowsRead: 9 }));
    vi.stubGlobal("fetch", fetchMock);
    const [auto, button] = await Promise.all([pullPoMasterlistSheet(), pullPoMasterlistSheet()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(button).toEqual(auto);
    expect(button.inserted).toBe(2);
  });

  it("can sync again after one finishes or fails", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply(500, { error: "Sheet not reachable" }))
      .mockResolvedValueOnce(reply(200, { rowsRead: 9 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(pullPoMasterlistSheet()).rejects.toThrow("Sheet not reachable");
    expect((await pullPoMasterlistSheet()).rowsRead).toBe(9);
  });
});
