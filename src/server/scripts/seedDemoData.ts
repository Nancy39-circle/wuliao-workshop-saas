// M7 种子数据：可直接登录的演示账号 + 个人默认团队 + 示例草稿（未来大会 2026 · 18 人名单）。
// 取代 Open SaaS 模板的 seedMockUsers（50 个 faker 用户，对本产品无意义）。
// 运行方式：`wasp db seed`（dev）；Docker 演示栈里由 seed 服务跑 bundle/dbSeed.js。
// 幂等：user 按邮箱、authIdentity 按 (email, 邮箱) upsert，team/draft 按既有查找，重复执行不重复插入。
import type { PrismaClient } from "@prisma/client";

// 演示账号（README / scripts/demo.mjs / CI e2e 登录共用，改这里请同步三处）
export const DEMO_EMAIL = "demo@wuliao.local";
export const DEMO_PASSWORD = "Wuliao!Demo2026";

// argon2id 预哈希（@node-rs/argon2 默认参数 v=19 m=19456 t=2 p=1，与 Wasp 身份层格式一致），
// 明文即 DEMO_PASSWORD。种子运行环境没有身份层 API 可调，内嵌哈希保持确定性与幂等。
const DEMO_HASHED_PASSWORD =
  "$argon2id$v=19$m=19456,t=2,p=1$SAkQAb3fXMYBRopsdGF+jg$urnEEi7RbpU5nHKGPqLH5A7nT/DO1wIsJ+EJ32g39ho";

const DEMO_DRAFT = {
  title: "未来大会 2026",
  lastMaterialType: "badge",
  lastThemeKey: "minimal",
  editorStateJson: {
    sub: "FUTURE SUMMIT",
    date: "2026.12.18",
    type: "badge",
    cards: [
      { no: "001", org: "云杉科技", name: "林知远", seat: "A-01", title: "产品总监" },
      { no: "002", org: "云杉科技", name: "苏晓棠", seat: "A-02", title: "品牌负责人" },
      { no: "003", org: "星河资本", name: "陈牧之", seat: "A-03", title: "投资合伙人" },
      { no: "004", org: "未见设计", name: "周予安", seat: "A-04", title: "创始人" },
      { no: "005", org: "蓝湖数据", name: "许清和", seat: "A-05", title: "首席架构师" },
      { no: "006", org: "远山文创", name: "沈知行", seat: "B-01", title: "内容主理人" },
      { no: "007", org: "拾光传媒", name: "顾南乔", seat: "B-02", title: "市场总监" },
      { no: "008", org: "栖木建筑", name: "宋砚书", seat: "B-03", title: "主持建筑师" },
      { no: "009", org: "浮点智能", name: "叶星野", seat: "B-04", title: "算法专家" },
      { no: "010", org: "和风医疗", name: "温以宁", seat: "B-05", title: "运营总监" },
      { no: "011", org: "知微咨询", name: "裴叙白", seat: "C-01", title: "合伙人" },
      { no: "012", org: "青苔教育", name: "谢云舟", seat: "C-02", title: "课程负责人" },
      { no: "013", org: "南屿咖啡", name: "黎晚照", seat: "C-03", title: "品牌主理人" },
      { no: "014", org: "光年影业", name: "陆见川", seat: "C-04", title: "制片人" },
      { no: "015", org: "见字书店", name: "唐小满", seat: "C-05", title: "店长" },
      { no: "016", org: "风间工作室", name: "纪遥", seat: "D-01", title: "独立策展人" },
      { no: "017", org: "和光同尘", name: "邵一鸣", seat: "D-02", title: "设计负责人" },
      { no: "018", org: "青禾公益", name: "白露", seat: "D-03", title: "项目主管" },
    ],
    event: "未来大会 2026",
    theme: "minimal",
    accent: "#4f46e5",
    fields: ["姓名", "单位", "职位", "座位号"],
    showQR: true,
    showOrg: true,
    showSeat: true,
    showTitle: true,
    sourceText:
      "姓名\t单位\t职位\t座位\n" +
      "林知远\t云杉科技\t产品总监\tA-01\n" +
      "苏晓棠\t云杉科技\t品牌负责人\tA-02\n" +
      "陈牧之\t星河资本\t投资合伙人\tA-03\n" +
      "周予安\t未见设计\t创始人\tA-04\n" +
      "许清和\t蓝湖数据\t首席架构师\tA-05\n" +
      "沈知行\t远山文创\t内容主理人\tB-01\n" +
      "顾南乔\t拾光传媒\t市场总监\tB-02\n" +
      "宋砚书\t栖木建筑\t主持建筑师\tB-03\n" +
      "叶星野\t浮点智能\t算法专家\tB-04\n" +
      "温以宁\t和风医疗\t运营总监\tB-05\n" +
      "裴叙白\t知微咨询\t合伙人\tC-01\n" +
      "谢云舟\t青苔教育\t课程负责人\tC-02\n" +
      "黎晚照\t南屿咖啡\t品牌主理人\tC-03\n" +
      "陆见川\t光年影业\t制片人\tC-04\n" +
      "唐小满\t见字书店\t店长\tC-05\n" +
      "纪遥\t风间工作室\t独立策展人\tD-01\n" +
      "邵一鸣\t和光同尘\t设计负责人\tD-02\n" +
      "白露\t青禾公益\t项目主管\tD-03",
    accentCustom: false,
  },
};

export async function seedDemoData(prismaClient: PrismaClient) {
  const user = await prismaClient.user.upsert({
    where: { email: DEMO_EMAIL },
    update: {},
    create: { email: DEMO_EMAIL, username: DEMO_EMAIL, isAdmin: false },
  });

  const auth = await prismaClient.auth.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id },
  });

  await prismaClient.authIdentity.upsert({
    where: {
      providerName_providerUserId: {
        providerName: "email",
        providerUserId: DEMO_EMAIL,
      },
    },
    update: {},
    create: {
      providerName: "email",
      providerUserId: DEMO_EMAIL,
      providerData: JSON.stringify({
        hashedPassword: DEMO_HASHED_PASSWORD,
        isEmailVerified: true,
        passwordResetSentAt: null,
        emailVerificationSentAt: null,
      }),
      authId: auth.id,
    },
  });

  let team = await prismaClient.team.findFirst({ where: { ownerId: user.id } });
  if (!team) {
    team = await prismaClient.team.create({
      data: { name: "演示团队", ownerId: user.id },
    });
  }

  await prismaClient.membership.upsert({
    where: { userId_teamId: { userId: user.id, teamId: team.id } },
    update: { role: "owner" },
    create: { userId: user.id, teamId: team.id, role: "owner" },
  });

  const existingDraft = await prismaClient.studioDraft.findFirst({
    where: { teamId: team.id },
  });
  if (!existingDraft) {
    await prismaClient.studioDraft.create({
      data: {
        userId: user.id,
        teamId: team.id,
        title: DEMO_DRAFT.title,
        lastMaterialType: DEMO_DRAFT.lastMaterialType,
        lastThemeKey: DEMO_DRAFT.lastThemeKey,
        editorStateJson: DEMO_DRAFT.editorStateJson,
      },
    });
  }

  return { email: DEMO_EMAIL, teamId: team.id };
}
