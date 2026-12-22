import { describe, expect, it } from 'vitest';

import { parseList } from './parse';

describe('parseList', () => {
  it('parses header rows by semantic columns', () => {
    const result = parseList('姓名\t单位\t职位\t座位\n张三\t云杉科技\t产品经理\tA-01');

    expect(result.cards).toEqual([
      { name: '张三', org: '云杉科技', title: '产品经理', seat: 'A-01', no: '001' },
    ]);
    expect(result.fields).toEqual(['姓名', '单位', '职位', '座位号']);
    expect(result.warn).toBe('');
  });

  it('keeps empty tab cells aligned', () => {
    const result = parseList('姓名\t单位\t职位\t座位\n张三\t\t产品经理\tA-01');

    expect(result.cards[0]).toEqual({ name: '张三', org: '', title: '产品经理', seat: 'A-01', no: '001' });
  });

  it('falls back to default column order without header', () => {
    const result = parseList('张三,云杉科技,产品经理,A-01');

    expect(result.cards[0]).toEqual({ name: '张三', org: '云杉科技', title: '产品经理', seat: 'A-01', no: '001' });
    expect(result.warn).toBe('未检测到表头，已按「姓名/单位/职位/座位」列序解析，请核对结果');
  });

  it('warns when only header exists', () => {
    const result = parseList('姓名\t单位\t职位\t座位');

    expect(result.cards).toEqual([]);
    expect(result.warn).toBe('名单只有表头没有数据行，请确认是否漏粘了内容');
  });
});
