import { type App } from "@wasp.sh/spec";

export const head: App["head"] = [
  "<link rel='icon' href='/favicon.ico' />",

  "<meta name='description' content='物料工坊——面向活动主办方的物料生成器：粘贴名单，一键排版胸牌、座位卡与嘉宾证，导出可交付打印的 PDF / PNG。' />",
  "<meta name='author' content='物料工坊' />",
  "<meta name='keywords' content='胸牌, 座位卡, 嘉宾证, 活动物料, A4 排版, 打印' />",

  "<meta property='og:type' content='website' />",
  "<meta property='og:title' content='物料工坊' />",
  "<meta property='og:site_name' content='物料工坊' />",
  "<meta property='og:description' content='粘贴嘉宾名单，自动排版 A4，导出可打印的胸牌 / 座位卡 / 嘉宾证。' />",
];
