import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, FileUp, Save } from "lucide-react";
import { Link, useOutletContext } from "react-router";
import { getMyLatestStudioDraft, requestExport, upsertMyStudioDraft, useAction, useQuery } from "wasp/client/operations";
import { routes } from "wasp/client/router";

import { TeamRole } from "../teams/roles";
import type { CurrentTeam, ProductTeamContext } from "../teams/useCurrentTeam";
import { A4_SIZE, computeLayoutForType, getTotalPages, MATERIAL_TYPES } from "./layout";
import type { MaterialType, StudioDraftData } from "./legacyBridge";
import { parseList } from "./parse";
import { paintSheet } from "./renderer";
import { createSampleDraft, SAMPLE_LIST } from "./studioSample";
import { getThemeForDraft, THEMES } from "./themes";
import {
  downloadAllZip,
  downloadCurrentPagePng,
  printSheetPages,
  printSpecSheets,
} from "./clientExports";
import "./StudioPage.css";

const MATERIAL_KEYS: MaterialType[] = ["badge", "seat", "pass"];
const TEXT_FIELDS = [
  { key: "event", label: "活动名称" },
  { key: "sub", label: "英文副标", disabledHint: "仅嘉宾证显示" },
  { key: "date", label: "日期", disabledHint: "座位卡不显示" },
] as const;
const CONTENT_OPTIONS = [
  { key: "showOrg", label: "单位 / 部门" },
  { key: "showTitle", label: "职位", disabledHint: "座位卡不显示" },
  { key: "showSeat", label: "座位号", disabledHint: "嘉宾证不显示" },
  { key: "showQR", label: "签到二维码", disabledHint: "仅嘉宾证显示" },
] as const;
const PREVIEW_SCALE = 4;

export function StudioPage() {
  const { currentTeam, isTeamLoading, isTeamError, refetchTeams } = useOutletContext<ProductTeamContext>();
  if (isTeamLoading) {
    return <p className="wl-studio-status" role="status">正在加载工作台…</p>;
  }
  if (isTeamError) {
    return <div className="wl-studio-status" role="alert">暂时无法读取团队。<button type="button" onClick={() => void refetchTeams()}>重试</button></div>;
  }
  return currentTeam ? <TeamStudio key={currentTeam.teamId} team={currentTeam} /> : (
    <p className="wl-studio-status">暂无可用团队。<Link to={routes.TeamRoute.to}>前往团队页</Link></p>
  );
}

function TeamStudio({ team }: { team: CurrentTeam }) {
  const { data, isLoading, isError, refetch } = useQuery(getMyLatestStudioDraft, {
    teamId: team.teamId,
  });

  if (isLoading) {
    return <p className="wl-studio-status" role="status">正在读取当前团队的草稿…</p>;
  }
  if (isError) {
    return (
      <div className="wl-studio-status" role="alert">
        暂时无法加载草稿，请重试。 <button type="button" onClick={() => void refetch()}>重试</button>
      </div>
    );
  }

  return (
    <StudioWorkspace
      initialDraft={data?.data}
      initialVersion={data}
      teamId={team.teamId}
      readOnly={team.role === TeamRole.Viewer}
      source={data ? "当前团队草稿" : "当前团队暂无草稿，可导入名单或载入示例"}
    />
  );
}

function StudioStep({ no, title, hint, children }: {
  no: string;
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className="wl-studio-step" aria-labelledby={id}>
      <div className="wl-studio-step-heading">
        <span aria-hidden="true">{no}</span>
        <h2 id={id}>{title}</h2>
        {hint && <small>{hint}</small>}
      </div>
      {children}
    </section>
  );
}

type DraftVersion = { id: string; updatedAt: string };

function StudioWorkspace({ initialDraft, initialVersion, teamId, readOnly = false, source }: {
  initialDraft?: StudioDraftData;
  initialVersion?: DraftVersion | null;
  teamId?: string;
  readOnly?: boolean;
  source: string;
}) {
  const [localDraft, setLocalDraft] = useState<StudioDraftData | null>(null);
  const [sample] = useState(() => {
    const demo = createSampleDraft();
    return teamId ? { ...demo, sourceText: "", cards: [], fields: [] } : demo;
  });
  const [warning, setWarning] = useState("");
  const [isSample, setIsSample] = useState(false);
  const [page, setPage] = useState(0);
  const [renderFailed, setRenderFailed] = useState(false);
  const [importing, setImporting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [importMessage, setImportMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const saveDraft = useAction(upsertMyStudioDraft);
  const submitExport = useAction(requestExport);
  const saveInFlight = useRef<{ snapshot: StudioDraftData; result: Promise<DraftVersion | null> } | null>(null);
  const savedVersion = useRef<{ snapshot: StudioDraftData; version: DraftVersion } | null>(null);
  const exportInFlight = useRef(false);
  const mounted = useRef(false);
  const [exportPhase, setExportPhase] = useState<"saving" | "submitting" | null>(null);
  const [exportMessage, setExportMessage] = useState<{ error?: string } | null>(null);
  const [clientBusy, setClientBusy] = useState(false);
  const [clientMessage, setClientMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedDraft, setSavedDraft] = useState<StudioDraftData | null>(null);
  const [failedDraft, setFailedDraft] = useState<StudioDraftData | null>(null);
  const canSave = Boolean(teamId && !readOnly);
  const needsSave = Boolean(localDraft && localDraft !== savedDraft);
  const draft = (!readOnly && localDraft) || initialDraft || sample;
  const layout = computeLayoutForType(draft.type);
  const pageCount = getTotalPages(draft.cards.length, layout.perPage);
  const currentPage = Math.min(page, pageCount - 1);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const availabilityId = useId();
  const listId = useId();
  const listHelpId = useId();
  const theme = getThemeForDraft(draft);
  const editDisabled = readOnly || exportPhase !== null;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    try {
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) {
        setRenderFailed(true);
        return;
      }
      paintSheet({
        ctx,
        scale: PREVIEW_SCALE,
        pageIdx: currentPage,
        cards: draft.cards,
        materialType: draft.type,
        theme: getThemeForDraft(draft),
        state: draft,
      });
      setRenderFailed(false);
    } catch {
      setRenderFailed(true);
    }
  }, [currentPage, draft]);

  const persistDraft = useCallback((snapshot: StudioDraftData) => {
    if (!teamId || readOnly) return Promise.resolve(null);
    if (saveInFlight.current) return saveInFlight.current.result;
    setSaving(true);
    setFailedDraft(null);
    const result = saveDraft({ teamId, data: snapshot }).then(({ id, updatedAt }) => {
      const version = { id, updatedAt };
      savedVersion.current = { snapshot, version };
      setSavedDraft(snapshot);
      return version;
    }, () => {
      setFailedDraft(snapshot);
      return null;
    }).finally(() => {
      saveInFlight.current = null;
      setSaving(false);
    });
    saveInFlight.current = { snapshot, result };
    return result;
  }, [readOnly, saveDraft, teamId]);

  useEffect(() => {
    if (!canSave || !localDraft || !needsSave || saving || exportPhase || failedDraft === localDraft) return;
    const timer = window.setTimeout(() => {
      if (!exportInFlight.current) void persistDraft(localDraft);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [canSave, localDraft, needsSave, saving, exportPhase, failedDraft, persistDraft]);

  async function exportFromServer(format: "pdf" | "png") {
    if (!teamId || readOnly || !draft.cards.length || importing || exportInFlight.current) return;
    exportInFlight.current = true;
    setExportMessage(null);
    setExportPhase("saving");
    try {
      const pending = saveInFlight.current;
      const pendingVersion = pending ? await pending.result : null;
      if (!mounted.current) return;
      const version = pending?.snapshot === draft
        ? pendingVersion
        : localDraft
          ? savedVersion.current?.snapshot === draft
            ? savedVersion.current.version
            : await persistDraft(draft)
          : initialVersion;
      if (!mounted.current) return;
      if (!version) {
        setExportMessage({ error: "草稿未保存，暂未发起导出，请重试" });
        return;
      }
      setExportPhase("submitting");
      await submitExport({ teamId, format, draftVersion: { id: version.id, updatedAt: version.updatedAt } });
      setExportMessage({});
    } catch (error) {
      const status = error && typeof error === "object" && "statusCode" in error ? error.statusCode : undefined;
      const message = status === 402 && error instanceof Error
        ? error.message
        : status === 409
          ? "团队草稿已有更新，暂未发起导出。请刷新后重试。"
          : "暂时无法发起导出，请稍后重试。";
      setExportMessage({ error: message });
    } finally {
      exportInFlight.current = false;
      setExportPhase(null);
    }
  }

  function updateDraft(changes: Partial<StudioDraftData>) {
    if (editDisabled || exportInFlight.current) return;
    setExportMessage(null);
    setLocalDraft((previous) => ({ ...(previous ?? draft), ...changes }));
  }

  async function runClientExport(action: () => void | Promise<void>, busyLabel: string) {
    if (readOnly || !draft.cards.length || clientBusy || importing) {
      if (!draft.cards.length) setClientMessage({ text: "请先输入名单再导出。", error: true });
      return;
    }
    setClientBusy(true);
    setClientMessage({ text: busyLabel });
    try {
      await action();
      if (mounted.current) setClientMessage(null);
    } catch (error) {
      console.error(error);
      if (mounted.current) setClientMessage({ text: "本地导出失败，请重试。", error: true });
    } finally {
      if (mounted.current) setClientBusy(false);
    }
  }

  function updateList(sourceText: string, fromSample = false) {
    const { cards, fields, warn } = parseList(sourceText);
    updateDraft({ sourceText, cards, fields });
    setWarning(warn);
    setIsSample(fromSample);
    setPage(0);
  }

  async function importFile(file: File) {
    if (editDisabled || importing) return;
    if (!/\.(xlsx|csv|txt)$/i.test(file.name)) {
      setImportMessage({ text: "请选择 XLSX、CSV 或 TXT 文件。", error: true });
      return;
    }
    setImporting(true);
    setImportMessage(null);
    try {
      let text: string;
      let sheetName: string | undefined;
      if (/\.xlsx$/i.test(file.name)) {
        const { default: xlsx } = await import("./sheetjs-mini.js");
        const book = xlsx.read(await file.arrayBuffer(), { type: "array" });
        sheetName = book.SheetNames[0];
        const sheet = book.Sheets[sheetName];
        text = sheet ? xlsx.utils.sheet_to_csv(sheet, { FS: "\t", blankrows: false }) : "";
      } else {
        text = await file.text();
      }
      const { cards } = parseList(text);
      if (!cards.length) {
        setImportMessage({ text: "文件没有可识别的名单，当前名单未替换。", error: true });
        return;
      }
      updateList(text);
      setImportMessage({ text: `已导入 ${cards.length} 人${sheetName ? `（工作表：${sheetName}）` : ""}。` });
    } catch {
      setImportMessage({ text: "无法读取文件，当前名单未替换。请检查文件后重试。", error: true });
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="wl-studio" aria-label="物料工作台">
      <aside className="wl-studio-panel" aria-label="排版设置">
        <StudioStep no="01" title="名单数据" hint={`${draft.cards.length} 条`}>
          <label className="wl-studio-visually-hidden" htmlFor={listId}>参会人名单</label>
          <textarea
            id={listId}
            aria-describedby={listHelpId}
            spellCheck={false}
            placeholder="每行一位参会人：姓名、单位、职位、座位"
            value={draft.sourceText}
            readOnly={editDisabled || importing}
            onChange={(event) => { setImportMessage(null); updateList(event.target.value); }}
          />
          <div
            className="wl-studio-list-actions"
            data-dragging={dragging || undefined}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes("Files")) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = editDisabled || importing ? "none" : "copy";
              if (!editDisabled && !importing) setDragging(true);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              const files = event.dataTransfer.files;
              if (editDisabled || importing || !files.length) return;
              if (files.length > 1) {
                setImportMessage({ text: "每次只能导入一个名单文件。", error: true });
                return;
              }
              void importFile(files[0]);
            }}
          >
            <button type="button" disabled={editDisabled || importing} onClick={() => { setImportMessage(null); updateList(SAMPLE_LIST, true); }}>
              载入示例名单
            </button>
            <button type="button" disabled={editDisabled || importing} aria-describedby={listHelpId} onClick={() => fileInput.current?.click()}>
              <FileUp aria-hidden="true" size={14} /> {importing ? "正在读取…" : "导入文件"}
            </button>
            <input ref={fileInput} type="file" accept=".xlsx,.csv,.txt" aria-label="选择名单文件" hidden disabled={editDisabled || importing} onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void importFile(file);
            }} />
            <p id={listHelpId} className="wl-studio-hint">
              {readOnly ? "仅可查看当前名单。" : "可粘贴 Excel 表格，或选择、拖入 XLSX、CSV、TXT 文件。"}
            </p>
          </div>
          {importMessage && <p className={importMessage.error ? "wl-studio-warning" : "wl-studio-hint"} role={importMessage.error ? "alert" : "status"}>{importMessage.text}</p>}
          {draft.fields.length > 0 && (
            <ul className="wl-studio-chips" aria-label="识别到的字段">
              {draft.fields.map((field, index) => <li key={`${field}-${index}`}>{field}</li>)}
            </ul>
          )}
          {!readOnly && warning && <p className="wl-studio-warning" role="status">{warning}</p>}
        </StudioStep>

        <StudioStep no="02" title="物料类型" hint="成品规格">
          <div className="wl-studio-options" role="group" aria-label="物料类型">
            {MATERIAL_KEYS.map((type) => {
              const spec = MATERIAL_TYPES[type];
              return (
                <button
                  className="wl-studio-material"
                  key={type}
                  type="button"
                  disabled={editDisabled}
                  aria-pressed={draft.type === type}
                  title={spec.note}
                  onClick={() => { updateDraft({ type }); setPage(0); }}
                >
                  <strong>{spec.name}</strong>
                  <small>{spec.w} × {spec.h} mm</small>
                </button>
              );
            })}
          </div>
        </StudioStep>

        <StudioStep no="03" title="视觉模板">
          <div className="wl-studio-options" role="group" aria-label="视觉模板">
            {Object.values(THEMES).map((option) => (
              <button
                className="wl-studio-swatch"
                key={option.id}
                type="button"
                disabled={editDisabled}
                aria-pressed={theme.id === option.id}
                onClick={() => updateDraft({
                  theme: option.id,
                  accent: draft.accentCustom ? draft.accent : option.accent,
                })}
              >
                <span aria-hidden="true" style={{ background: option.swatch, color: option.swatchInk }} />
                {option.name}
              </button>
            ))}
          </div>
          <div className="wl-studio-fields">
            <label>
              主色
              <input
                type="color"
                disabled={editDisabled}
                value={/^#[\da-f]{6}$/i.test(theme.accent) ? theme.accent : THEMES[theme.id].accent}
                onChange={(event) => updateDraft({ accent: event.target.value, accentCustom: true })}
              />
            </label>
            {TEXT_FIELDS.map(({ key, label, ...field }) => {
              const disabled = (key === "sub" && draft.type !== "pass") || (key === "date" && draft.type === "seat");
              return (
                <label key={key}>
                  <span>{label}{disabled && "disabledHint" in field && <small> · {field.disabledHint}</small>}</span>
                  <input
                    type="text"
                    disabled={disabled}
                    readOnly={editDisabled}
                    value={draft[key]}
                    onChange={(event) => updateDraft({ [key]: event.target.value })}
                  />
                </label>
              );
            })}
          </div>
        </StudioStep>

        <StudioStep no="04" title="显示内容" hint={readOnly ? "只读" : "实时预览"}>
          <div className="wl-studio-checks">
            {CONTENT_OPTIONS.map(({ key, label, ...option }) => {
              const disabled =
                (key === "showQR" && draft.type !== "pass") ||
                (key === "showTitle" && draft.type === "seat") ||
                (key === "showSeat" && draft.type === "pass");
              return (
                <label key={key}>
                  <input
                    type="checkbox"
                    checked={!disabled && draft[key]}
                    disabled={editDisabled || disabled}
                    onChange={(event) => updateDraft({ [key]: event.target.checked })}
                  />
                  <span>
                    {label}
                    {disabled && "disabledHint" in option && <small>{option.disabledHint}</small>}
                    {key === "showQR" && !disabled && <small>仅预览，未接入签到</small>}
                  </span>
                </label>
              );
            })}
          </div>
        </StudioStep>
      </aside>

      <section className="wl-studio-stage" aria-label="A4 预览">
        <div className="wl-studio-toolbar">
          <div className="wl-studio-pager" role="group" aria-label="预览翻页">
            <button type="button" aria-label="上一页" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
              <ChevronLeft aria-hidden="true" size={17} />
            </button>
            <span aria-live="polite">{currentPage + 1} / {pageCount}</span>
            <button type="button" aria-label="下一页" disabled={currentPage === pageCount - 1} onClick={() => setPage(currentPage + 1)}>
              <ChevronRight aria-hidden="true" size={17} />
            </button>
          </div>
          <span className="wl-studio-meta">A4 预览 <span aria-hidden="true">·</span> {layout.spec.name} <span aria-hidden="true">·</span> {layout.perPage} 张 / 页</span>
          <div className="wl-studio-toolbar-actions">
            <button type="button" disabled={!canSave || !needsSave || saving || importing || !!exportPhase} aria-describedby={availabilityId} onClick={() => { if (localDraft) void persistDraft(localDraft); }}>
              <Save aria-hidden="true" size={14} /> {failedDraft === localDraft && failedDraft ? "重试保存" : "保存草稿"}
            </button>
            <button type="button" className="wl-primary" disabled={!canSave || !draft.cards.length || importing || !!exportPhase} aria-describedby={availabilityId} title="由服务器生成 PDF" onClick={() => void exportFromServer("pdf")}>导出 PDF</button>
            <button type="button" disabled={!canSave || !draft.cards.length || importing || !!exportPhase} aria-describedby={availabilityId} title="由服务器生成 PNG" onClick={() => void exportFromServer("png")}>导出 PNG</button>
          </div>
        </div>
        <div className="wl-studio-toolbar wl-studio-clientbar" aria-label="本地导出">
          <span className="wl-studio-meta">本地导出 · 不经过服务器</span>
          <div className="wl-studio-toolbar-actions">
            <button type="button" disabled={readOnly || !draft.cards.length || clientBusy || importing} aria-describedby={availabilityId} title={readOnly ? "只读成员不能本地导出" : "下载当前页 PNG"} onClick={() => void runClientExport(() => downloadCurrentPagePng(draft, theme, currentPage), "正在生成本页 PNG…")}>本页 PNG</button>
            <button type="button" disabled={readOnly || !draft.cards.length || clientBusy || importing} aria-describedby={availabilityId} title={readOnly ? "只读成员不能本地导出" : "全部页 PNG 打包 ZIP"} onClick={() => void runClientExport(() => downloadAllZip(draft, theme), "正在生成全部页面…")}>全部 ZIP</button>
            <button type="button" disabled={readOnly || !draft.cards.length || clientBusy || importing} aria-describedby={availabilityId} title={readOnly ? "只读成员不能打印" : "调起浏览器打印，可另存为 PDF"} onClick={() => void runClientExport(() => printSheetPages(draft, theme), "正在准备打印…")}>浏览器打印 PDF</button>
            <button type="button" disabled={readOnly || !draft.cards.length || clientBusy || importing} aria-describedby={availabilityId} title={readOnly ? "只读成员不能打印" : "打印生产交付单（含完整名单核对）"} onClick={() => void runClientExport(() => printSpecSheets(draft, theme), "正在准备交付单…")}>打印交付单</button>
          </div>
        </div>
        <p id={availabilityId} className="wl-studio-availability">
          {readOnly ? "你是该团队的只读成员，可查看和翻页。" : canSave ? "编辑会自动保存到当前团队，主导出由服务器生成。" : "未选择团队，仅可本地预览。"}
        </p>
        {exportPhase && <p className="wl-studio-availability" role="status">{exportPhase === "saving" ? "正在确认最新草稿已保存…" : "正在提交导出任务…"}</p>}
        {clientBusy && clientMessage?.text && <p className="wl-studio-availability" role="status">{clientMessage.text}</p>}
        {!clientBusy && clientMessage && <p className={clientMessage.error ? "wl-studio-warning" : "wl-studio-availability"} role={clientMessage.error ? "alert" : "status"}>{clientMessage.text}</p>}
        {exportMessage && (exportMessage.error
          ? <p className="wl-studio-warning" role="alert">{exportMessage.error}</p>
          : <p className="wl-studio-availability" role="status">导出任务已提交。<Link to={routes.StudioExportsRoute.to}>查看导出历史</Link></p>)}
        {!draft.cards.length && <p className="wl-studio-availability">{readOnly ? "当前团队没有可预览的名单。" : "粘贴或导入名单，也可载入示例，开始预览。"}</p>}
        {canSave && failedDraft && <p className="wl-studio-warning" role="alert">草稿保存失败，当前编辑已保留，请重试。</p>}
        <figure className="wl-studio-preview">
          <div className="wl-studio-stage-head">
            <span role="status">
              {readOnly || !localDraft ? source : `${isSample ? "示例名单" : "当前预览"} · ${!canSave ? "未保存" : saving ? "保存中…" : needsSave ? "尚未保存" : "已保存"}`}
            </span>
            <span>210 × 297 mm</span>
          </div>
          <div className="wl-studio-paper">
            <canvas
              ref={canvasRef}
              hidden={renderFailed}
              width={A4_SIZE.w * PREVIEW_SCALE}
              height={A4_SIZE.h * PREVIEW_SCALE}
              role="img"
              aria-label={`${layout.spec.name} A4 排版，第 ${currentPage + 1} 页，共 ${pageCount} 页`}
            >浏览器不支持 Canvas 预览。</canvas>
            {renderFailed && <p role="alert">无法绘制预览，请刷新页面重试。</p>}
          </div>
          <figcaption className="wl-studio-stage-caption">A4 实时排版 · 含裁切线</figcaption>
        </figure>
      </section>
    </div>
  );
}
