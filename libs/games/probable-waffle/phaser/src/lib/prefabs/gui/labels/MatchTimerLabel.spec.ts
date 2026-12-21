import { resolveMatchTimerViewModel } from "./MatchTimerLabel";

describe("resolveMatchTimerViewModel", () => {
  it("hides timer when time limit is unlimited or in campaign", () => {
    expect(resolveMatchTimerViewModel(undefined, 1200, false).visible).toBe(false);
    expect(resolveMatchTimerViewModel(0, 1200, false).visible).toBe(false);
    expect(resolveMatchTimerViewModel(30, 1200, true).visible).toBe(false);
  });

  it("formats remaining time deterministically from 20 Hz simulation ticks", () => {
    // 30 minutes = 1800s; 200 ticks = 10s elapsed => 1790s = 29:50
    const view = resolveMatchTimerViewModel(30, 200, false);
    expect(view).toEqual({
      visible: true,
      text: "29:50",
      remainingSeconds: 1790,
      severity: "normal"
    });
  });

  it("transitions to warning at <= 5:00 and critical at <= 1:00", () => {
    // 10m limit = 600s; 300s elapsed (6000 ticks) => 05:00 warning
    expect(resolveMatchTimerViewModel(10, 6000, false)).toEqual({
      visible: true,
      text: "05:00",
      remainingSeconds: 300,
      severity: "warning"
    });

    // 10m limit = 600s; 540s elapsed (10800 ticks) => 01:00 critical
    expect(resolveMatchTimerViewModel(10, 10800, false)).toEqual({
      visible: true,
      text: "01:00",
      remainingSeconds: 60,
      severity: "critical"
    });

    // Clamps at 00:00 once time expires
    expect(resolveMatchTimerViewModel(10, 15000, false)).toEqual({
      visible: true,
      text: "00:00",
      remainingSeconds: 0,
      severity: "critical"
    });
  });
});
