import type { StudioDraftData } from "./legacyBridge";
import { parseList } from "./parse";
import { THEMES } from "./themes";

// 复用原版 demo 的公开示例名单；不从其他团队读取示例数据。
export const SAMPLE_LIST = `姓名\t单位\t职位\t座位
林知远\t云杉科技\t产品总监\tA-01
苏晓棠\t云杉科技\t品牌负责人\tA-02
陈牧之\t星河资本\t投资合伙人\tA-03
周予安\t未见设计\t创始人\tA-04
许清和\t蓝湖数据\t首席架构师\tA-05
沈知行\t远山文创\t内容主理人\tB-01
顾南乔\t拾光传媒\t市场总监\tB-02
宋砚书\t栖木建筑\t主持建筑师\tB-03
叶星野\t浮点智能\t算法专家\tB-04
温以宁\t和风医疗\t运营总监\tB-05
裴叙白\t知微咨询\t合伙人\tC-01
谢云舟\t青苔教育\t课程负责人\tC-02
黎晚照\t南屿咖啡\t品牌主理人\tC-03
陆见川\t光年影业\t制片人\tC-04
唐小满\t见字书店\t店长\tC-05
纪遥\t风间工作室\t独立策展人\tD-01
邵一鸣\t和光同尘\t设计负责人\tD-02
白露\t青禾公益\t项目主管\tD-03`;

export function createSampleDraft(): StudioDraftData {
  const { cards, fields } = parseList(SAMPLE_LIST);
  return {
    type: "badge",
    theme: "minimal",
    accent: THEMES.minimal.accent,
    accentCustom: false,
    event: "未来大会 2026",
    sub: "FUTURE SUMMIT",
    date: "2026.12.18",
    showOrg: true,
    showTitle: true,
    showSeat: true,
    showQR: true,
    sourceText: SAMPLE_LIST,
    cards,
    fields,
  };
}
