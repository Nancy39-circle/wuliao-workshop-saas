const FAILURE_LIMIT = 3;
const COOLDOWN_MS = 60_000;

export class ExportCircuit {
  private failures = 0;
  private retryAt = 0;
  private probing = false;

  async run<T>(render: () => Promise<T>): Promise<T> {
    if (this.probing || Date.now() < this.retryAt) {
      throw new Error('导出服务连续失败，已暂时暂停，请稍后重试');
    }
    this.probing = this.retryAt !== 0;
    try {
      const result = await render();
      this.failures = 0;
      this.retryAt = 0;
      return result;
    } catch (error) {
      if (++this.failures >= FAILURE_LIMIT) {
        this.retryAt = Date.now() + COOLDOWN_MS;
      }
      throw error;
    } finally {
      this.probing = false;
    }
  }
}
