import type { CardRecord, ParseListResult } from './legacyBridge';

const HEADER_NAME_RE = /姓名|名字|name|参会人/i;
const HEADER_ORG_RE = /单位|公司|部门|组织|机构/i;
const HEADER_TITLE_RE = /职位|职务|title|role|岗位/i;
const HEADER_SEAT_RE = /座位|桌号|席位|编号|seat|no\.?/i;
const HEADER_ANY_RE = /姓名|名字|name|参会人|单位|公司|部门|职位|职务|座位|桌号|编号/i;
const ORG_LIKE_NAME_RE = /(公司|集团|大学|学院|研究院|研究所|事务所|基金会|银行|委员会)$/;

function pad3(n: number) {
  return String(n).padStart(3, '0');
}

type ColumnMap = {
  name: number;
  org: number;
  title: number;
  seat: number;
};

function createEmptyColumnMap(): ColumnMap {
  return { name: -1, org: -1, title: -1, seat: -1 };
}

export function parseList(text: string): ParseListResult {
  const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const cards: CardRecord[] = [];
  if (!lines.length) return { cards, fields: [], warn: '' };

  const probe = lines.slice(0, 3).join('\n');
  let sep = /\t/;
  if (!probe.includes('\t')) {
    sep = /[,，、|;；]+/;
  }
  const rows = lines.map((line) => line.split(sep).map((cell) => cell.replace(/^["']|["']$/g, '').trim()));

  const header = rows[0] || [];
  const headerHit = header.some((cell) => HEADER_ANY_RE.test(cell));

  const map = createEmptyColumnMap();
  if (headerHit) {
    header.forEach((cell, index) => {
      if (HEADER_NAME_RE.test(cell)) map.name = index;
      else if (HEADER_ORG_RE.test(cell)) map.org = index;
      else if (HEADER_TITLE_RE.test(cell)) map.title = index;
      else if (HEADER_SEAT_RE.test(cell)) map.seat = index;
    });
  } else {
    map.name = 0;
    map.org = 1;
    map.title = 2;
    map.seat = 3;
  }

  const start = headerHit ? 1 : 0;
  for (let i = start; i < rows.length; i += 1) {
    const row = rows[i];
    const card: CardRecord = {
      name: (map.name >= 0 && row[map.name]) || row[0] || '',
      org: (map.org >= 0 && row[map.org]) || '',
      title: (map.title >= 0 && row[map.title]) || '',
      seat: (map.seat >= 0 && row[map.seat]) || '',
      no: pad3(cards.length + 1),
    };
    if (card.name) {
      cards.push(card);
    }
  }

  const fields: string[] = [];
  const labels = { name: '姓名', org: '单位', title: '职位', seat: '座位号' };
  (Object.keys(map) as Array<keyof ColumnMap>).forEach((key) => {
    if (map[key] >= 0 && (key === 'name' || cards.some((card) => card[key]))) {
      fields.push(labels[key]);
    }
  });

  let warn = '';
  if (headerHit && !cards.length) {
    warn = '名单只有表头没有数据行，请确认是否漏粘了内容';
  } else if (!headerHit && cards.length) {
    if (ORG_LIKE_NAME_RE.test(cards[0].name)) {
      warn = '未检测到表头，且第 1 列疑似单位名——列序可能颠倒，建议首行添加表头（姓名/单位/职位/座位）';
    } else if (rows.some((row) => row.slice(4).some((cell) => cell))) {
      warn = '未检测到表头，超过 4 列的行已忽略多余列——建议首行添加表头指定列含义';
    } else if (rows[0].length > 1) {
      warn = '未检测到表头，已按「姓名/单位/职位/座位」列序解析，请核对结果';
    }
  }

  return { cards, fields, warn };
}
