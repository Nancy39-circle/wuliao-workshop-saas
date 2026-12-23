import { describe, expect, it } from "vitest";

import { JobTimeoutError, withTimeout } from "./withTimeout";

describe("withTimeout", () => {
  it("任务先完成：返回结果，不抛超时", async () => {
    const result = await withTimeout(1000, "导出", async () => "done");
    expect(result).toBe("done");
  });

  it("任务卡死：到点抛 JobTimeoutError，文案含标签与秒数", async () => {
    await expect(
      withTimeout(20, "导出", () => new Promise<string>(() => {})),
    ).rejects.toBeInstanceOf(JobTimeoutError);
  });

  it("超时文案格式：`<label>超时（<n>s）`", async () => {
    const promise = withTimeout(10, "导出", () => new Promise(() => {}));
    await expect(promise).rejects.toThrow("导出超时（1s）");
  });

  it("超时会通知正在执行的操作取消", async () => {
    let reason: unknown;
    await expect(withTimeout(10, "导出", signal => new Promise(() => {
      signal.addEventListener("abort", () => { reason = signal.reason; });
    }))).rejects.toBeInstanceOf(JobTimeoutError);
    expect(reason).toBeInstanceOf(JobTimeoutError);
  });

  it("任务自身先失败：透传原始错误（非超时）", async () => {
    await expect(
      withTimeout(1000, "导出", async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
  });
});
