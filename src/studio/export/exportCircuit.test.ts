import { afterEach, expect, it, vi } from 'vitest';
import { ExportCircuit } from './exportCircuit';
import { JobTimeoutError } from './withTimeout';

afterEach(() => vi.useRealTimers());

it('第三次连续失败后跳过渲染，冷却后只准一个探测，成功即恢复', async () => {
  vi.useFakeTimers();
  const circuit = new ExportCircuit();
  const render = vi.fn().mockRejectedValue(new JobTimeoutError('导出超时'));
  for (let i = 0; i < 3; i++) {
    await expect(circuit.run(render)).rejects.toBeInstanceOf(JobTimeoutError);
  }
  await expect(circuit.run(render)).rejects.toThrow('已暂时暂停');
  expect(render).toHaveBeenCalledTimes(3);
  vi.advanceTimersByTime(60_000);
  const probe = circuit.run(async () => '恢复');
  await expect(circuit.run(render)).rejects.toThrow('已暂时暂停');
  await expect(probe).resolves.toBe('恢复');
  await expect(circuit.run(render)).rejects.toBeInstanceOf(JobTimeoutError);
});

it('成功会重置连续失败计数；探测失败会再次冷却', async () => {
  vi.useFakeTimers();
  const circuit = new ExportCircuit();
  const fail = () => Promise.reject(new Error('浏览器不可用'));
  await expect(circuit.run(fail)).rejects.toThrow('浏览器不可用');
  await expect(circuit.run(async () => 'ok')).resolves.toBe('ok');
  for (let i = 0; i < 3; i++) {
    await expect(circuit.run(fail)).rejects.toThrow('浏览器不可用');
  }
  vi.advanceTimersByTime(60_000);
  await expect(circuit.run(fail)).rejects.toThrow('浏览器不可用');
  await expect(circuit.run(fail)).rejects.toThrow('已暂时暂停');
});
