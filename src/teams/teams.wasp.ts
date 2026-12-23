import { action, page, query, route, type Spec } from "@wasp.sh/spec";

import { TeamPage } from "./TeamPage" with { type: "ref" };
import {
  addTeamMember,
  getTeamMembers,
  leaveTeam,
  listMyTeams,
  removeTeamMember,
  updateTeamMemberRole,
} from "./operations" with { type: "ref" };

export const teamsSpec: Spec = [
  route("TeamRoute", "/team", page(TeamPage, { authRequired: true })),
  query(listMyTeams, {
    entities: ["User", "Team", "Membership", "StudioDraft", "ExportJob"],
  }),
  query(getTeamMembers, { entities: ["User", "Team", "Membership"] }),
  action(addTeamMember, {
    entities: ["User", "Team", "Membership", "StudioDraft", "ExportJob"],
  }),
  action(updateTeamMemberRole, { entities: ["User", "Team", "Membership"] }),
  action(removeTeamMember, { entities: ["User", "Team", "Membership"] }),
  action(leaveTeam, { entities: ["User", "Team", "Membership"] }),
];
