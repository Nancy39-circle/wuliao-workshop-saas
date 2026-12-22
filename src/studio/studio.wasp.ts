import { action, page, query, route, type Spec } from "@wasp.sh/spec";

import { StudioPage } from "./StudioPage" with { type: "ref" };
import {
  getMyLatestStudioDraft,
  upsertMyStudioDraft,
} from "./operations" with { type: "ref" };

export const studioSpec: Spec = [
  route("StudioRoute", "/studio", page(StudioPage, { authRequired: true })),
  query(getMyLatestStudioDraft, { entities: ["User", "StudioDraft"] }),
  action(upsertMyStudioDraft, { entities: ["User", "StudioDraft"] }),
];
