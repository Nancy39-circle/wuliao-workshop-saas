import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ExternalLink,
  FileImage,
  FileText,
  LoaderCircle,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  getMyLatestStudioDraft,
  requestExport,
  upsertMyStudioDraft,
  useAction,
  useQuery,
} from "wasp/client/operations";
import { routes } from "wasp/client/router";

import { getLegacyStudioBridge, type StudioDraftData } from "./legacyBridge";
import { TeamRole } from "../teams/roles";
import { useCurrentTeam } from "../teams/useCurrentTeam";

import { Alert, AlertDescription } from "../client/components/ui/alert";
import { Button } from "../client/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../client/components/ui/card";
import { Separator } from "../client/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../client/components/ui/select";

const LEGACY_STUDIO_PATH = "/legacy/index.html";
const LEGACY_ORIGIN = typeof window === "undefined" ? "" : window.location.origin;
const SAVE_DEBOUNCE_MS = 800;

type StudioDraftPayload = {
  id: string;
  createdAt: string;
  updatedAt: string;
  title: string;
  lastMaterialType: string;
  lastThemeKey: string;
  data: StudioDraftData;
};

type LegacyReadyMessage = { type: "legacy-ready" };
type LegacyDraftChangedMessage = {
  type: "legacy-draft-changed";
  payload: StudioDraftData;
};

type LegacyMessage = LegacyReadyMessage | LegacyDraftChangedMessage;

export function StudioPage() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pendingDraftRef = useRef<StudioDraftData | null>(null);
  const lastSavedSignatureRef = useRef<string>("");

  const { teams, currentTeam, setCurrentTeam } = useCurrentTeam();
  const isViewer = currentTeam?.role === TeamRole.Viewer;

  const saveDraft = useAction(upsertMyStudioDraft);
  const requestExportAction = useAction(requestExport);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const handleServerExport = useCallback(
    async (format: "png" | "pdf") => {
      if (isExporting || isViewer || !currentTeam) {
        return;
      }
      setIsExporting(true);
      setExportError("");
      try {
        await requestExportAction({ teamId: currentTeam.teamId, format });
        window.location.href = routes.StudioExportsRoute.to;
      } catch (err) {
        const message =
          err && typeof err === "object" && "message" in err
            ? String((err as { message: unknown }).message)
            : "导出请求失败，请稍后重试";
        setExportError(message);
      } finally {
        setIsExporting(false);
      }
    },
    [isExporting, isViewer, currentTeam, requestExportAction],
  );
  const {
    data: latestDraft,
    isLoading: isDraftLoading,
    refetch: refetchDraft,
  } = useQuery(
    getMyLatestStudioDraft,
    currentTeam ? { teamId: currentTeam.teamId } : undefined,
  );

  const latestDraftSignature = useMemo(
    () => (latestDraft ? JSON.stringify(latestDraft.data) : ""),
    [latestDraft],
  );

  useEffect(() => {
    lastSavedSignatureRef.current = latestDraftSignature;
  }, [latestDraftSignature]);

  const postDraftToLegacy = useCallback((draft: StudioDraftData | null) => {
    const frameWindow = iframeRef.current?.contentWindow;
    if (!frameWindow || !draft) {
      return;
    }

    frameWindow.postMessage(
      {
        type: "studio-hydrate-draft",
        payload: draft,
      },
      LEGACY_ORIGIN || "*",
    );
  }, []);

  // D23：viewer 禁用 legacy 客户端导出（防止绕过服务端导出配额）
  const postExportPermissionToLegacy = useCallback((allowed: boolean) => {
    const frameWindow = iframeRef.current?.contentWindow;
    if (!frameWindow) {
      return;
    }

    frameWindow.postMessage(
      { type: "studio-set-export-allowed", payload: { allowed } },
      LEGACY_ORIGIN || "*",
    );
  }, []);

  const getLegacyBridge = useCallback(() => {
    const frameWindow = iframeRef.current?.contentWindow;
    if (!frameWindow) {
      return null;
    }

    return getLegacyStudioBridge(frameWindow);
  }, []);

  const flushPendingDraft = useCallback(async () => {
    if (!pendingDraftRef.current) {
      return;
    }

    // 只读成员：不保存（服务端也会拒绝，这里前置避免无效请求）
    if (isViewer || !currentTeam) {
      pendingDraftRef.current = null;
      return;
    }

    const draft = pendingDraftRef.current;
    const signature = JSON.stringify(draft);
    if (signature === lastSavedSignatureRef.current) {
      pendingDraftRef.current = null;
      return;
    }

    pendingDraftRef.current = null;
    await saveDraft({ teamId: currentTeam.teamId, data: draft });
    lastSavedSignatureRef.current = signature;
    await refetchDraft();
  }, [refetchDraft, saveDraft, isViewer, currentTeam]);

  // 切换团队时丢弃未保存的旧团队草稿，避免跨团队串写
  useEffect(() => {
    pendingDraftRef.current = null;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
  }, [currentTeam?.teamId]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    function handleLegacyMessage(event: MessageEvent<LegacyMessage>) {
      if (event.origin !== LEGACY_ORIGIN) {
        return;
      }

      const message = event.data;
      if (!message || typeof message !== "object" || !("type" in message)) {
        return;
      }

      if (message.type === "legacy-ready") {
        postDraftToLegacy(latestDraft?.data ?? null);
        postExportPermissionToLegacy(!isViewer);
        return;
      }

      if (message.type === "legacy-draft-changed") {
        pendingDraftRef.current = message.payload;
        if (saveTimerRef.current) {
          window.clearTimeout(saveTimerRef.current);
        }
        saveTimerRef.current = window.setTimeout(() => {
          void flushPendingDraft();
        }, SAVE_DEBOUNCE_MS);
      }
    }

    window.addEventListener("message", handleLegacyMessage);
    return () => window.removeEventListener("message", handleLegacyMessage);
  }, [flushPendingDraft, latestDraft?.data, postDraftToLegacy, postExportPermissionToLegacy, isViewer]);

  useEffect(() => {
    postDraftToLegacy(latestDraft?.data ?? null);
  }, [latestDraft?.data, postDraftToLegacy]);

  // 团队切换导致角色变化时同步导出权限（legacy 已在运行的场景）
  useEffect(() => {
    postExportPermissionToLegacy(!isViewer);
  }, [isViewer, postExportPermissionToLegacy]);

  return (
    <div className="py-10 lg:mt-10">
      <div className="mx-auto max-w-7xl space-y-6 px-6 lg:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <div className="text-primary flex items-center gap-2 text-sm font-medium">
              <ShieldCheck className="h-4 w-4" />
              登录后工作台
            </div>
            <div>
              <h1 className="text-foreground text-4xl font-bold tracking-tight sm:text-5xl">
                物料工坊 Studio
              </h1>
              <p className="text-muted-foreground mt-3 max-w-3xl text-base leading-7 sm:text-lg">
                粘贴名单、切主题、导出与打印。数据按团队隔离：草稿与导出历史仅当前团队成员可见。
              </p>
            </div>
            {currentTeam && (
              <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
                <Users className="h-4 w-4" />
                <span>
                  团队：<span className="text-foreground font-medium">{currentTeam.name}</span>
                </span>
                <span className="text-border">·</span>
                <span>你的角色：{currentTeam.role === TeamRole.Owner ? "所有者" : currentTeam.role === TeamRole.Editor ? "编辑者" : "只读成员"}</span>
                {teams.length > 1 && (
                  <Select value={currentTeam.teamId} onValueChange={setCurrentTeam}>
                    <SelectTrigger className="h-8 w-auto min-w-36">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {teams.map((team) => (
                        <SelectItem key={team.teamId} value={team.teamId}>
                          {team.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button asChild size="sm" variant="outline">
                  <a href={routes.TeamRoute.to}>团队管理</a>
                </Button>
              </div>
            )}
          </div>
          <div className="flex flex-col items-start gap-2">
            {isViewer && (
              <Alert>
                <AlertDescription>
                  你是该团队的只读成员：可查看草稿、导出历史并下载产物，但修改不会保存，也无法发起导出。
                </AlertDescription>
              </Alert>
            )}
            {exportError && (
              <Alert variant="destructive">
                <AlertDescription>{exportError}</AlertDescription>
              </Alert>
            )}
            <div className="flex flex-wrap gap-3">
              <Button
                variant="outline"
                disabled={isExporting || isViewer}
                title={isViewer ? "只读成员不能导出" : undefined}
                onClick={() => void handleServerExport("png")}
              >
                <FileImage className="mr-2 h-4 w-4" />
                服务端导出 PNG
              </Button>
              <Button
                disabled={isExporting || isViewer}
                title={isViewer ? "只读成员不能导出" : undefined}
                onClick={() => void handleServerExport("pdf")}
              >
                {isExporting ? (
                  <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="mr-2 h-4 w-4" />
                )}
                服务端导出 PDF
              </Button>
              <Button asChild variant="outline">
                <a href={LEGACY_STUDIO_PATH} target="_blank" rel="noreferrer">
                  <ExternalLink className="mr-2 h-4 w-4" />
                  新标签打开工具
                </a>
              </Button>
            </div>
          </div>
        </div>

        <Card className="border-border/70 bg-card/80 overflow-hidden shadow-lg backdrop-blur">
          <CardHeader className="pb-4">
            <CardTitle>演示闭环</CardTitle>
            <CardDescription>
              验收路径：未登录拦截 /studio；登录后进入本页，通过下方 iframe 使用 legacy demo 完成导出与打印。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isDraftLoading ? (
              <Alert>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                <AlertDescription>正在加载最近一次草稿…</AlertDescription>
              </Alert>
            ) : latestDraft ? (
              <Alert>
                <AlertDescription>
                  已恢复最近草稿：{latestDraft.title} · 最近主题 {latestDraft.lastThemeKey}
                </AlertDescription>
              </Alert>
            ) : (
              <Alert>
                <AlertDescription>当前账号还没有已保存草稿，将继续使用示例名单启动。</AlertDescription>
              </Alert>
            )}
            <div className="text-muted-foreground grid gap-3 text-sm md:grid-cols-3">
              <div className="rounded-lg border px-4 py-3">
                1. 粘贴嘉宾名单，确认卡片即时生成
              </div>
              <div className="rounded-lg border px-4 py-3">
                2. 切换 3 类物料与 3 套主题
              </div>
              <div className="rounded-lg border px-4 py-3">
                3. 导出 PNG、打印 PDF、打开交付单
              </div>
            </div>
            <div className="text-muted-foreground rounded-xl border border-dashed px-4 py-3 text-sm">
              M5 服务端导出已接入：点上方「服务端导出」后任务进入队列，由服务端统一出图（PDF 分页 A4 / PNG 多页打包 ZIP），在导出历史页下载与重试。渲染内核与预览同源（src/studio/renderer）。
            </div>
            <Separator />
            <div className="bg-background rounded-xl border p-2 shadow-inner">
              <iframe
                ref={iframeRef}
                title="物料工坊 legacy studio"
                src={LEGACY_STUDIO_PATH}
                className="h-[calc(100vh-15rem)] min-h-[900px] w-full rounded-lg border-0 bg-white"
                onLoad={() => {
                  const bridge = getLegacyBridge();
                  if (!bridge) {
                    return;
                  }

                  const latest = latestDraft?.data ?? null;
                  if (latest) {
                    bridge.applyDraft(latest);
                  }
                }}
              />
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
