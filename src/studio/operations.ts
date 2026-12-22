import { HttpError } from "wasp/server";
import type { StudioDraft } from "wasp/entities";
import type {
  GetMyLatestStudioDraft,
  UpsertMyStudioDraft,
} from "wasp/server/operations";
import * as z from "zod";
import { ensureArgsSchemaOrThrowHttpError } from "../server/validation";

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

const upsertStudioDraftInputSchema = z.object({
  data: studioDraftDataSchema,
});

type StudioDraftData = z.infer<typeof studioDraftDataSchema>;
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
  void,
  StudioDraftPayload | null
> = async (_args, context) => {
  if (!context.user) {
    throw new HttpError(401);
  }

  const draft = await context.entities.StudioDraft.findFirst({
    where: { userId: context.user.id },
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

  const { data } = ensureArgsSchemaOrThrowHttpError(
    upsertStudioDraftInputSchema,
    rawArgs,
  );

  const title = data.event.trim() || "未命名活动";

  const existingDraft = await context.entities.StudioDraft.findFirst({
    where: { userId: context.user.id },
    orderBy: { updatedAt: "desc" },
  });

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
          title,
          lastMaterialType: data.type,
          lastThemeKey: data.theme,
          editorStateJson: data,
        },
      });

  return toStudioDraftPayload(draft);
};
