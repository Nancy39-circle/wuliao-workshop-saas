// M6 前端团队上下文 hook：团队列表 + 当前团队选择（localStorage 记忆，跨页面一致）。
import { useEffect, useMemo, useState } from "react";
import { listMyTeams, useQuery } from "wasp/client/operations";

import { type TeamPlanTier } from "./quota";

const CURRENT_TEAM_KEY = "wuliao.currentTeamId";

export type CurrentTeam = {
  teamId: string;
  name: string;
  role: string;
  isOwner: boolean;
  quota: {
    planTier: TeamPlanTier;
    limits: { seats: number; drafts: number; monthlyExports: number };
    usage: { seats: number; drafts: number; monthlyExports: number };
  };
};

export type ProductTeamContext = {
  teams: CurrentTeam[];
  currentTeam: CurrentTeam | null;
  setCurrentTeam: (teamId: string) => void;
  isTeamLoading: boolean;
  isTeamError: boolean;
  refetchTeams: () => Promise<unknown>;
};

export function useCurrentTeam() {
  const { data: teams, isFetching, isError, refetch } = useQuery(listMyTeams);
  const [storedTeamId, setStoredTeamId] = useState<string | null>(() => {
    if (typeof window === "undefined") {
      return null;
    }
    return window.localStorage.getItem(CURRENT_TEAM_KEY);
  });

  const teamsList = (teams ?? []) as CurrentTeam[];

  const currentTeam = useMemo(() => {
    if (!teamsList.length) {
      return null;
    }
    return teamsList.find((team) => team.teamId === storedTeamId) ?? teamsList[0];
  }, [teamsList, storedTeamId]);

  // 记忆「实际生效」的团队（含 localStorage 里存的团队已失效时的回退）
  useEffect(() => {
    if (currentTeam && typeof window !== "undefined") {
      window.localStorage.setItem(CURRENT_TEAM_KEY, currentTeam.teamId);
    }
  }, [currentTeam]);

  function setCurrentTeam(teamId: string) {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CURRENT_TEAM_KEY, teamId);
    }
    setStoredTeamId(teamId);
  }

  return {
    teams: teamsList,
    currentTeam,
    setCurrentTeam,
    isLoading: isFetching && !teams,
    isError: isError && !teams,
    refetch,
  };
}
