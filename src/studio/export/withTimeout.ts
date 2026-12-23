// M7：导出任务级超时护栏（D20 遗留项的机制层）。
// 用 Promise.race 给慢/卡死操作加 deadline：到点抛 JobTimeoutError；
// 败者（原任务 promise）的后续 settle 由 race 内部 handler 消化，
// 不会产生 unhandled rejection。单测见 withTimeout.test.ts。
export class JobTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JobTimeoutError";
  }
}

export async function withTimeout<T>(
  ms: number,
  label: string,
  fn: () => Promise<T>,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new JobTimeoutError(`${label}超时（${Math.ceil(ms / 1000)}s）`)),
      ms,
    );
  });
  try {
    return await Promise.race([fn(), timeout]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}
