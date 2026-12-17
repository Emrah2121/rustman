import { beforeEach, describe, expect, it, vi } from "vitest";

const checkMock = vi.fn();
vi.mock("@tauri-apps/plugin-updater", () => ({ check: () => checkMock() }));
vi.mock("../lib/ipc", () => ({ isTauri: () => true }));

const { useUpdater } = await import("./updater");

const fakeUpdate = (version: string) => ({ version, body: "notes", date: null, close: vi.fn() });

describe("updater", () => {
  beforeEach(() => {
    checkMock.mockReset();
    useUpdater.setState({ status: { state: "idle" }, dialogOpen: false });
  });

  it("pops the dialog up once per new version on background checks", async () => {
    checkMock.mockResolvedValue(fakeUpdate("9.0.0"));
    await useUpdater.getState().check(true);
    expect(useUpdater.getState().status).toMatchObject({ state: "available", version: "9.0.0" });
    expect(useUpdater.getState().dialogOpen).toBe(true);

    // "Later", then another background check: no second popup for the same version.
    useUpdater.getState().closeDialog();
    await useUpdater.getState().check(true);
    expect(useUpdater.getState().dialogOpen).toBe(false);
    expect(useUpdater.getState().status.state).toBe("available");
  });

  it("stays quiet when up to date or offline during background checks", async () => {
    checkMock.mockResolvedValue(null);
    await useUpdater.getState().check(true);
    expect(useUpdater.getState().status.state).toBe("idle");
    checkMock.mockRejectedValue(new Error("offline"));
    await useUpdater.getState().check(true);
    expect(useUpdater.getState().status.state).toBe("idle");
    expect(useUpdater.getState().dialogOpen).toBe(false);
  });

  it("reports the result of a manual check", async () => {
    checkMock.mockResolvedValue(null);
    await useUpdater.getState().check();
    expect(useUpdater.getState().status.state).toBe("upToDate");
  });
});
