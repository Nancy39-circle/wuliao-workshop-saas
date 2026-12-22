import { useCallback, useEffect, useMemo, useRef } from "react";
import { ExternalLink, LoaderCircle, Printer, ShieldCheck } from "lucide-react";
import { getMyLatestStudioDraft, upsertMyStudioDraft, useAction, useQuery } from "wasp/client/operations";
import { routes } from "wasp/client/router";

import { getLegacyStudioBridge, type StudioDraftData } from "./legacyBridge";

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

  const saveDraft = useAction(upsertMyStudioDraft);
  const {
    data: latestDraft,
    isLoading: isDraftLoading,
    refetch: refetchDraft,
  } = useQuery(getMyLatestStudioDraft);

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

    const draft = pendingDraftRef.current;
    const signature = JSON.stringify(draft);
    if (signature === lastSavedSignatureRef.current) {
      pendingDraftRef.current = null;
      return;
    }

    pendingDraftRef.current = null;
    await saveDraft({ data: draft });
    lastSavedSignatureRef.current = signature;
    await refetchDraft();
  }, [refetchDraft, saveDraft]);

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
  }, [flushPendingDraft, latestDraft?.data, postDraftToLegacy]);

  useEffect(() => {
    postDraftToLegacy(latestDraft?.data ?? null);
  }, [latestDraft?.data, postDraftToLegacy]);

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
                当前阶段仅验证 SaaS 壳子已接住既有 demo：登录后进入工具，保留熟悉的粘贴名单、切主题、导出与打印路径。
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <a href={LEGACY_STUDIO_PATH} target="_blank" rel="noreferrer">
                <ExternalLink className="mr-2 h-4 w-4" />
                新标签打开工具
              </a>
            </Button>
            <Button asChild>
              <a href={routes.AccountRoute.to}>
                <Printer className="mr-2 h-4 w-4" />
                账户设置
              </a>
            </Button>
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
              M4 当前已完成首步边界拆分：legacy 渲染内核已通过 iframe bridge 暴露 `parse / layout / renderer` 能力，供后续服务端导出复用。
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
