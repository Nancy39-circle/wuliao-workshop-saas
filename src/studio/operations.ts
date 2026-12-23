import { HttpError } from "wasp/server";
import type { StudioDraft } from "wasp/entities";
import type {
  GetMyLatestStudioDraft,
  UpsertMyStudioDraft,
} from "wasp/server/operations";
import * as z from "zod";
import { ensureArgsSchemaOrThrowHttpError } from "../server/validation";
import {
  getTeamPlanTier,
  getTeamUsage,
  requireTeamPermission,
} from "../teams/guards";
import { assertWithinLimits } from "../teams/quota";

export const studioDraftDataSchema = z.object({
  type: z.enum(["badge", "seat", "pass"]),
  theme: z.string().min(1),
  accent: z.string().min(1),
  accentCustom: z.boolean(),
  event: z.string(),
  sub: z.string(),
  date: z.string(),
  showOrg: z.boolean(),
  showTitle: z.boolean(),
  showSeat: z.boolean(),
  showQR: z.boolean(),
  sourceText: z.string(),
  fields: z.array(z.string()),
  cards: z.array(
    z.object({
      name: z.string(),
      org: z.string(),
      title: z.string(),
      seat: z.string(),
      no: z.string(),
    }),
  ),
});

const teamIdSchema = z.string().min(1);

const getMyLatestStudioDraftInputSchema = z.object({
  teamId: teamIdSchema,
});

const upsertStudioDraftInputSchema = z.object({
  teamId: teamIdSchema,
  data: studioDraftDataSchema,
});

type StudioDraftData = z.infer<typeof studioDraftDataSchema>;
type GetMyLatestStudioDraftInput = z.infer<typeof getMyLatestStudioDraftInputSchema>;
type UpsertStudioDraftInput = z.infer<typeof upsertStudioDraftInputSchema>;

type StudioDraftPayload = {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  lastMaterialType: string;
  lastThemeKey: string;
  data: StudioDraftData;
};

type StudioDraftRecord = Pick<
  StudioDraft,
  | "id"
  | "createdAt"
  | "updatedAt"
  | "title"
  | "lastMaterialType"
  | "lastThemeKey"
  | "editorStateJson"
>;

function toStudioDraftPayload(draft: StudioDraftRecord): StudioDraftPayload {
  return {
    id: draft.id,
    createdAt: draft.createdAt.toISOString(),
    updatedAt: draft.updatedAt.toISOString(),
    title: draft.title,
    lastMaterialType: draft.lastMaterialType,
    lastThemeKey: draft.lastThemeKey,
    data: studioDraftDataSchema.parse(draft.editorStateJson),
  };
}

export const getMyLatestStudioDraft: GetMyLatestStudioDraft<
  GetMyLatestStudioDraftInput,
  StudioDraftPayload | null
> = async (rawArgs, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const { teamId } = ensureArgsSchemaOrThrowHttpError(
    getMyLatestStudioDraftInputSchema,
    rawArgs,
  );

  // 任意团队成员可查看（viewer 也包含在内）
  await requireTeamPermission(
    context.entities.Membership,
    context.user.id,
    teamId,
    "view",
  );

  const draft = await context.entities.StudioDraft.findFirst({
    where: { teamId },
    orderBy: { updatedAt: "desc" },
  });

  if (!draft) {
    return null;
  }

  return toStudioDraftPayload(draft);
};

export const upsertMyStudioDraft: UpsertMyStudioDraft<
  UpsertStudioDraftInput,
  StudioDraftPayload
> = async (rawArgs, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const { teamId, data } = ensureArgsSchemaOrThrowHttpError(
    upsertStudioDraftInputSchema,
    rawArgs,
  );

  await requireTeamPermission(
    context.entities.Membership,
    context.user.id,
    teamId,
    "editDraft",
  );

  const title = data.event.trim() || "未命名活动";

  const existingDraft = await context.entities.StudioDraft.findFirst({
    where: { teamId },
    orderBy: { updatedAt: "desc" },
  });

  // 草稿配额（D20）：仅在新建时检查；当前模型每团队首个草稿由现有数据复用
  if (!existingDraft) {
    const planTier = await getTeamPlanTier(context.entities, teamId);
    const usage = await getTeamUsage(context.entities, teamId);
    const draftCheck = assertWithinLimits("drafts", usage.drafts + 1, planTier);
    if (!draftCheck.ok) {
      throw new HttpError(403, draftCheck.message);
    }
  }

  const draft = existingDraft
    ? await context.entities.StudioDraft.update({
        where: { id: existingDraft.id },
        data: {
          title,
          lastMaterialType: data.type,
          lastThemeKey: data.theme,
          editorStateJson: data,
        },
      })
    : await context.entities.StudioDraft.create({
        data: {
          user: { connect: { id: context.user.id } },
          team: { connect: { id: teamId } },
          title,
          lastMaterialType: data.type,
          lastThemeKey: data.theme,
          editorStateJson: data,
        },
      });

  return toStudioDraftPayload(draft);
};
