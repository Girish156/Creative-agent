"use client";

import "@openuidev/react-ui/components.css";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { AgentAnswer, AgentInputRequest } from "@fal-ai/client";
import {
  Button,
  Buttons,
  Card,
  CardHeader,
  CheckBoxGroup,
  CheckBoxItem,
  FormControl,
  Input,
  Label,
  RadioGroup,
  RadioItem,
  Tag,
} from "@openuidev/react-ui";
import type { Snapshot } from "@/lib/fal";
import {
  DEFAULT_EDIT_IMAGE_MODEL,
  DEFAULT_MODEL,
  DEFAULT_VIDEO_MODEL,
  IMAGE_MODELS,
  VIDEO_MODELS,
  modelSupportsEdit,
} from "@/lib/models";
import {
  BUILTIN_AGENT_SKILLS,
  BUILTIN_IMAGE_TEMPLATES,
  IMAGE_SKILL_CATEGORIES,
  IMAGE_TEMPLATE_CATEGORIES,
  VIDEO_SKILL_CATEGORIES,
  VIDEO_TEMPLATE_CATEGORIES,
  extractMentionHandles,
  type AgentSkill,
  type AgentTemplate,
  type MediaScope,
  type ProjectAsset,
  type WorkflowRunRecord,
  type WorkflowStepRecord,
  type WorkflowStreamEvent,
} from "@/lib/templates-types";
import { RenderTemplateIcon, SparklesIcon, Spinner } from "@/app/components/TemplateIcons";
import { Tilt3DPanel, Tilt3DPresetCard } from "@/app/components/Tilt3DCard";
import { SkillDetailsModal } from "@/app/components/SkillDetailsModal";
import { SkillPickerModal } from "@/app/components/SkillPickerModal";
import { TemplateLibraryModal } from "@/app/components/TemplateLibraryModal";
import { TemplateVariablesBar } from "@/app/components/TemplateVariablesBar";
import { MentionAutocomplete } from "@/app/components/MentionAutocomplete";
import { ProjectAssetsDrawer } from "@/app/components/ProjectAssetsDrawer";
import { WorkflowStepTracker } from "@/app/components/WorkflowStepTracker";
import { AuthModal } from "@/app/components/AuthModal";
import { BeforeAfter } from "@/app/components/BeforeAfter";
import { BuyCreditsModal, CreditGemIcon } from "@/app/components/BuyCreditsModal";
import { StudioToastStack, type StudioToastItem } from "@/app/components/StudioToast";
import { UserMediaModal } from "@/app/components/UserMediaModal";
import {
  OpenUIAgentMessage,
  OpenUICallout,
  OpenUIScope,
} from "@/app/components/OpenUITheme";
import type { AuthUser } from "@/lib/auth";
import {
  estimateGenerationCredits,
  formatCredits,
  resolveModelCreditRate,
} from "@/lib/pricing";
import {
  clearRecentsState,
  getRecentsServerSnapshot,
  getRecentsSnapshot,
  getActiveChatIdServerSnapshot,
  getActiveChatIdSnapshot,
  loadFromSupabase,
  removeRecent,
  setStoredActiveChatId,
  subscribeActiveChatId,
  subscribeRecents,
  upsertRecent,
  type AttachmentItem,
  type RecentChat,
  type StoredTurn,
} from "@/lib/catalog";

type Turn = StoredTurn;
type RemoteConversation = { id: string; conversationId: string; title: string };
type AgentBody =
  | {
    kind: "message";
    projectId: string;
    turnKey: string;
    message: string;
    prompt: string;
    conversationId?: string;
    skillId?: string | null;
    templateId?: string | null;
    templateVariables?: Record<string, string>;
    mentionedAssetIds?: string[];
    reviseStepId?: string;
    existingRunId?: string;
    clarificationAnswers?: Record<string, string>;
    imageUrl?: string;
    attachment?: AttachmentItem;
    model?: string;
    videoModel?: string;
  }
  | {
    kind: "answer";
    responseId: string;
    inputRequestId: string;
    answer: AgentAnswer;
    projectId?: string;
    turnKey?: string;
    runId?: string;
    model?: string;
    videoModel?: string;
  }
  | { kind: "resume"; responseId: string; projectId?: string; turnKey?: string; runId?: string; model?: string; videoModel?: string };

const isStopped = (s?: Snapshot) => !!s && (s.phase === "finished" || s.phase === "waiting_for_input");

const PROMPT_HINTS = [
  "Paint a scene with words, attach an image to remix, or choose a template below…",
  "Turn a brief into a studio portrait, product hero shot, brand logo, poster, or anime art…",
  "Paste a reference URL or type @ to reuse saved characters and products across images…",
] as const;

const PRESET_HUES = [
  "linear-gradient(145deg, rgba(79, 70, 229, 0.14), rgba(148, 163, 184, 0.10), var(--surface-strong))",
  "linear-gradient(145deg, rgba(51, 65, 85, 0.14), rgba(99, 102, 241, 0.10), var(--surface-strong))",
  "linear-gradient(145deg, rgba(99, 102, 241, 0.12), rgba(71, 85, 105, 0.10), var(--surface-strong))",
  "linear-gradient(145deg, rgba(100, 116, 139, 0.14), rgba(79, 70, 229, 0.08), var(--surface-strong))",
] as const;

const EMPTY_TURNS: Turn[] = [];

export default function Home() {
  const activeChatId = useSyncExternalStore(
    subscribeActiveChatId,
    getActiveChatIdSnapshot,
    getActiveChatIdServerSnapshot,
  );
  const recents = useSyncExternalStore(
    subscribeRecents,
    getRecentsSnapshot,
    getRecentsServerSnapshot,
  );

  const activeChat = useMemo(
    () => (activeChatId ? recents.find((c) => c.id === activeChatId) : undefined),
    [activeChatId, recents],
  );
  const baseTurns = activeChat?.turns ?? EMPTY_TURNS;
  const conversationId = activeChat?.conversationId;

  const [skillsCatalog, setSkillsCatalog] = useState<AgentSkill[]>(BUILTIN_AGENT_SKILLS);
  const [templatesCatalog, setTemplatesCatalog] = useState<AgentTemplate[]>(BUILTIN_IMAGE_TEMPLATES);
  const [assetsByProject, setAssetsByProject] = useState<Record<string, ProjectAsset[]>>({});
  const [runsByProject, setRunsByProject] = useState<Record<string, Record<string, WorkflowRunRecord>>>({});

  const projectAssets = useMemo(
    () => (activeChatId ? assetsByProject[activeChatId] ?? [] : []),
    [activeChatId, assetsByProject],
  );
  const runsByTurnKey = useMemo(
    () => (activeChatId ? runsByProject[activeChatId] ?? {} : {}),
    [activeChatId, runsByProject],
  );

  const setAssetsForProject = (projectId: string, updater: ProjectAsset[] | ((prev: ProjectAsset[]) => ProjectAsset[])) => {
    setAssetsByProject((prev) => {
      const current = prev[projectId] ?? [];
      const next = typeof updater === "function" ? updater(current) : updater;
      return { ...prev, [projectId]: next };
    });
  };

  const setRunForProject = (projectId: string, turnKey: string, run: WorkflowRunRecord) => {
    setRunsByProject((prev) => ({
      ...prev,
      [projectId]: { ...(prev[projectId] ?? {}), [turnKey]: run },
    }));
  };

  const turns = useMemo(
    () =>
      baseTurns.map((t) => {
        const hydratedRun = t.workflowRun ?? runsByTurnKey[t.key];
        return hydratedRun ? { ...t, workflowRun: hydratedRun } : t;
      }),
    [baseTurns, runsByTurnKey],
  );

  const [remoteConversations, setRemoteConversations] = useState<RemoteConversation[]>([]);
  const [loadingRemoteId, setLoadingRemoteId] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [prompt, setPrompt] = useState("");
  const [attachment, setAttachment] = useState<AttachmentItem>();
  const [urlInputOpen, setUrlInputOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadingFileName, setUploadingFileName] = useState<string | null>(null);
  const [busyChats, setBusyChats] = useState<Record<string, boolean>>({});
  const [stoppingChats, setStoppingChats] = useState<Record<string, boolean>>({});
  const busy = activeChatId ? Boolean(busyChats[activeChatId]) : false;
  const stopping = activeChatId ? Boolean(stoppingChats[activeChatId]) : false;
  const [confirmNewChatOpen, setConfirmNewChatOpen] = useState(false);
  const [model, setModel] = useState<string | undefined>(DEFAULT_MODEL);
  const [videoModel, setVideoModel] = useState<string | undefined>(undefined);

  const [catalogMediaType, setCatalogMediaType] = useState<MediaScope>("image");
  const [catalogTab, setCatalogTab] = useState<"templates" | "skills">("templates");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [selectedSkillCategory, setSelectedSkillCategory] = useState<string>("All");
  const [activeSkill, setActiveSkill] = useState<AgentSkill | null>(null);
  const [skillModalOpen, setSkillModalOpen] = useState(false);
  const [detailSkill, setDetailSkill] = useState<AgentSkill | null>(null);
  const [skillRulesExpanded, setSkillRulesExpanded] = useState(false);
  const [activeTemplate, setActiveTemplate] = useState<AgentTemplate | null>(null);
  const [templateVariables, setTemplateVariables] = useState<Record<string, string>>({});
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);

  const [assetsDrawerOpen, setAssetsDrawerOpen] = useState(false);
  const [addAssetModalOpen, setAddAssetModalOpen] = useState(false);
  const [mentionedAssetIds, setMentionedAssetIds] = useState<string[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionStartPos, setMentionStartPos] = useState<number>(0);
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);

  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<"create" | "manual">("manual");
  const [authError, setAuthError] = useState<string | null>(null);
  const [buyCreditsOpen, setBuyCreditsOpen] = useState(false);
  const [userMediaModalOpen, setUserMediaModalOpen] = useState(false);
  const [toasts, setToasts] = useState<StudioToastItem[]>([]);

  function pushToast(toast: Omit<StudioToastItem, "id">) {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
  }

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);
  const [pendingCreate, setPendingCreate] = useState<{
    text: string;
    baseTurnsList: Turn[];
    overrideAttachment?: AttachmentItem;
    extraOptions?: {
      reviseStepId?: string;
      existingRunId?: string;
      clarificationAnswers?: Record<string, string>;
      targetTurnKey?: string;
    };
  } | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const catalogRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const resumedIdsRef = useRef<Set<string>>(new Set());
  const uploadAbortRef = useRef<AbortController | null>(null);
  const sessionAbortRef = useRef<AbortController | null>(null);
  const activeAbortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const cancelledChatsRef = useRef<Set<string>>(new Set());
  const isPageUnloadingRef = useRef(false);

  useEffect(() => {
    const onUnload = () => {
      isPageUnloadingRef.current = true;
    };
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("pagehide", onUnload);
    try {
      const saved = window.localStorage.getItem("prism-atelier-theme");
      if (saved === "dark" || saved === "light") {
        document.documentElement.dataset.theme = saved;
        queueMicrotask(() => setTheme(saved));
      } else {
        document.documentElement.dataset.theme = "light";
      }
    } catch {
      // Ignore storage errors
    }

    let active = true;
    const sessionController = new AbortController();
    sessionAbortRef.current = sessionController;
    fetch("/api/auth/session", { cache: "no-store", signal: sessionController.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || sessionController.signal.aborted) return;
        if (data?.user) {
          setAuthUser(data.user as AuthUser);
          void loadFromSupabase();
          fetch("/api/conversations")
            .then((res) => (res.ok ? res.json() : null))
            .then((convData) => {
              if (active && Array.isArray(convData?.conversations)) {
                setRemoteConversations(convData.conversations);
              }
            })
            .catch(() => { });
        } else {
          clearRecentsState();
          setRemoteConversations([]);
          setStoredActiveChatId(undefined);
        }
      })
      .catch(() => {
        if (!active) return;
        clearRecentsState();
        setStoredActiveChatId(undefined);
      });

    try {
      const url = new URL(window.location.href);
      const errParam = url.searchParams.get("auth_error");
      if (errParam) {
        url.searchParams.delete("auth_error");
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
        queueMicrotask(() => {
          setAuthError(errParam);
          setAuthReason("manual");
          setAuthModalOpen(true);
        });
      }
    } catch {
      // Ignore URL parse errors
    }

    fetch("/api/skills")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.skills) && data.skills.length > 0) setSkillsCatalog(data.skills);
      })
      .catch(() => { });

    fetch("/api/templates")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.templates) && data.templates.length > 0) setTemplatesCatalog(data.templates);
      })
      .catch(() => { });
    return () => {
      active = false;
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("pagehide", onUnload);
    };
  }, []);

  useEffect(() => {
    if (!activeChatId) return;
    let active = true;
    Promise.all([
      fetch(`/api/assets?projectId=${encodeURIComponent(activeChatId)}`).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/workflows?projectId=${encodeURIComponent(activeChatId)}`).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([assetsData, wfData]) => {
        if (!active) return;
        if (Array.isArray(assetsData?.assets)) {
          setAssetsByProject((prev) => ({ ...prev, [activeChatId]: assetsData.assets }));
        }
        if (Array.isArray(wfData?.runs)) {
          const byKey: Record<string, WorkflowRunRecord> = {};
          for (const r of wfData.runs as WorkflowRunRecord[]) {
            if (r.turnKey) byKey[r.turnKey] = r;
          }
          setRunsByProject((prev) => ({ ...prev, [activeChatId]: byKey }));
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [activeChatId]);

  useEffect(() => {
    if (turns.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [turns]);

  async function refreshAssets(projectId: string) {
    try {
      const res = await fetch(`/api/assets?projectId=${encodeURIComponent(projectId)}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data?.assets)) {
        setAssetsForProject(projectId, data.assets);
      }
    } catch {
      // Ignore transient refresh failure
    }
  }

  async function stopGeneration(chatId: string, targetTurn?: Turn) {
    const chat = getRecentsSnapshot().find((c) => c.id === chatId);
    const activeTurn = targetTurn ?? chat?.turns[chat.turns.length - 1];
    cancelledChatsRef.current.add(chatId);
    setStoppingChats((m) => ({ ...m, [chatId]: true }));

    try {
      const controller = activeAbortControllersRef.current.get(chatId);
      controller?.abort();
      activeAbortControllersRef.current.delete(chatId);

      await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "cancel",
          responseId: activeTurn?.snap?.id,
          projectId: chatId,
          turnKey: activeTurn?.key,
          runId: activeTurn?.workflowRun?.id,
        }),
      }).catch(() => { });

      if (chat && activeTurn) {
        const cancelledRun = activeTurn.workflowRun
          ? {
              ...activeTurn.workflowRun,
              status: "failed" as const,
              steps: activeTurn.workflowRun.steps.map((s) =>
                s.status === "running"
                  ? {
                      ...s,
                      status: "failed" as const,
                      outputPayload: {
                        ...s.outputPayload,
                        summary: "Generation stopped by user",
                      },
                    }
                  : s,
              ),
            }
          : activeTurn.workflowRun;
        const nextTurns = chat.turns.map((t) =>
          t.key === activeTurn.key
            ? {
                ...t,
                error: "Generation stopped by user.",
                clarification: undefined,
                ...(cancelledRun ? { workflowRun: cancelledRun } : {}),
              }
            : t,
        );
        upsertRecent({
          ...chat,
          turns: nextTurns,
          updatedAt: Date.now(),
        });
      }

      pushToast({
        tone: "info",
        title: "Generation Stopped",
        message: "The active image or video generation was terminated.",
      });
    } finally {
      setStoppingChats((m) => {
        const next = { ...m };
        delete next[chatId];
        return next;
      });
    }
  }

  async function drive(
    chatId: string,
    baseTurnsList: Turn[],
    baseConvId: string | undefined,
    key: string,
    body: AgentBody,
  ) {
    setBusyChats((m) => ({ ...m, [chatId]: true }));
    cancelledChatsRef.current.delete(chatId);
    const controller = new AbortController();
    activeAbortControllersRef.current.set(chatId, controller);
    let last: Snapshot | undefined;
    let currentTurns = baseTurnsList;
    let currentConvId = baseConvId;

    const commitTurn = (patch: Partial<Turn>, nextConvId?: string) => {
      if (nextConvId) currentConvId = nextConvId;
      currentTurns = currentTurns.map((t) => (t.key === key ? { ...t, ...patch } : t));
      upsertRecent({
        id: chatId,
        conversationId: currentConvId,
        title: currentTurns[0]?.prompt?.trim() || "Untitled creation",
        imageModel: model,
        videoModel,
        turns: currentTurns,
        updatedAt: Date.now(),
      });
    };

    try {
      for (let attempt = 0; attempt < 4; attempt++) {
        if (controller.signal.aborted || cancelledChatsRef.current.has(chatId)) break;
        const res = await fetch("/api/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify(
            attempt === 0
              ? body
              : {
                  kind: "resume",
                  responseId: last!.id,
                  projectId: chatId,
                  turnKey: key,
                  runId: currentTurns.find((t) => t.key === key)?.workflowRun?.id,
                  model,
                  videoModel,
                },
          ),
        });
        if (!res.ok || !res.body) {
          const msg = (await res.json().catch(() => null)) as
            | { error?: string; code?: string; availableCredits?: number }
            | null;
          if (res.status === 402 || msg?.code === "INSUFFICIENT_CREDITS") {
            if (typeof msg?.availableCredits === "number") {
              setAuthUser((prev) => (prev ? { ...prev, credits: msg.availableCredits! } : prev));
            }
            pushToast({
              tone: "error",
              title: "Insufficient Credits",
              message: msg?.error || "Not enough credits to generate. Please top up to continue.",
              ...(typeof msg?.availableCredits === "number"
                ? { balance: formatCredits(msg.availableCredits) }
                : {}),
              actionLabel: "Add Credits",
              onAction: () => setBuyCreditsOpen(true),
            });
            setBuyCreditsOpen(true);
          }
          throw new Error(msg?.error ?? `Request failed (${res.status}).`);
        }
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = "";
        for (; ;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += value;
          const lines = buf.split("\n");
          buf = lines.pop()!;
          for (const line of lines) {
            if (!line.trim()) continue;
            const event = JSON.parse(line) as WorkflowStreamEvent & { snapshot?: Snapshot; error?: string };
            if ("error" in event && event.error) throw new Error(event.error);

            if (event.type === "credits_updated") {
              setAuthUser((prev) => (prev ? { ...prev, credits: event.credits } : prev));
              pushToast({
                tone: "credit",
                title: "Credits Used",
                delta: `-${formatCredits(event.deducted)} credits`,
                balance: formatCredits(event.credits),
                meta: `${event.modelName}${event.breakdown ? ` · ${event.breakdown}` : ""}`,
                message: "Generation cost settled from your balance.",
              });
              continue;
            }

            if (event.type === "workflow_run") {
              setRunForProject(chatId, key, event.run);
              commitTurn({ workflowRun: event.run, error: undefined });
            } else if (event.type === "step_started" || event.type === "step_completed") {
              const targetTurn = currentTurns.find((t) => t.key === key);
              const existingRun = targetTurn?.workflowRun;
              if (existingRun) {
                const updatedSteps = existingRun.steps.map((s) =>
                  s.id === event.step.id ? event.step : s,
                );
                const updatedRun: WorkflowRunRecord = {
                  ...existingRun,
                  status: existingRun.status === "clarifying" ? "running" : existingRun.status,
                  steps: updatedSteps,
                  currentStepIndex: event.step.stepIndex,
                };
                setRunForProject(chatId, key, updatedRun);
                commitTurn({ workflowRun: updatedRun });
              }
              if (event.type === "step_completed" && event.newAssets?.length) {
                setAssetsForProject(chatId, (prev) => {
                  const byId = new Map(prev.map((a) => [a.id, a]));
                  for (const a of event.newAssets!) byId.set(a.id, a);
                  return Array.from(byId.values());
                });
              }
            } else if (event.type === "clarification_needed") {
              commitTurn({ clarification: event.clarification });
            } else if (event.type === "final_output") {
              setRunForProject(chatId, key, event.run);
              if (Array.isArray(event.assets)) setAssetsForProject(chatId, event.assets);
              commitTurn({
                workflowRun: event.run,
                clarification: undefined,
                ...(event.snapshot ? { snap: event.snapshot } : {}),
              });
            } else if ("snapshot" in event && event.snapshot) {
              last = event.snapshot;
              resumedIdsRef.current.add(event.snapshot.id);
              commitTurn({ snap: event.snapshot, error: undefined }, event.snapshot.conversationId);
            }
          }
        }
        if (!last || isStopped(last)) break;
      }
      if (last && !isStopped(last)) {
        throw new Error("Lost connection to the agent. Please retry.");
      }

      // Guarantee workflow card never remains stuck on "clarifying"/"running" after generation finishes
      const settledTurn = currentTurns.find((t) => t.key === key);
      if (
        last?.phase === "finished" &&
        settledTurn?.workflowRun &&
        (settledTurn.workflowRun.status === "clarifying" || settledTurn.workflowRun.status === "running")
      ) {
        const isFailure = ["failed", "cancelled", "incomplete"].includes(last.status);
        const reconciledRun: WorkflowRunRecord = {
          ...settledTurn.workflowRun,
          status: isFailure ? "failed" : "completed",
          steps: settledTurn.workflowRun.steps.map((s) =>
            s.status === "completed" || s.status === "failed"
              ? s
              : {
                  ...s,
                  status: isFailure ? (s.status === "running" ? "failed" : s.status) : "completed",
                  outputPayload: {
                    ...s.outputPayload,
                    summary: s.outputPayload?.summary || (isFailure ? "Did not complete" : "Completed"),
                  },
                },
          ),
        };
        setRunForProject(chatId, key, reconciledRun);
        commitTurn({ workflowRun: reconciledRun, clarification: undefined });
      }
      void refreshAssets(chatId);
    } catch (err) {
      if (cancelledChatsRef.current.has(chatId)) {
        commitTurn({ error: "Generation stopped by user." });
      } else if (
        isPageUnloadingRef.current ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        // Browser is unloading / refreshing — leave server-side background job running cleanly
      } else {
        commitTurn({ error: err instanceof Error ? err.message : "Something went wrong." });
      }
    } finally {
      activeAbortControllersRef.current.delete(chatId);
      setBusyChats((m) => {
        const next = { ...m };
        delete next[chatId];
        return next;
      });
    }
  }

  // Automatically reconnect to an in-progress generation after a page refresh
  useEffect(() => {
    if (!activeChatId || busyChats[activeChatId] || turns.length === 0) return;
    const lastTurn = turns[turns.length - 1];
    if (lastTurn.error) return;

    const responseId = lastTurn?.snap?.id;
    if (!responseId) {
      // Refresh occurred right after sending before first snapshot reached client; re-poll Supabase
      const poll = setTimeout(() => {
        void loadFromSupabase();
      }, 1400);
      return () => clearTimeout(poll);
    }
    if (isStopped(lastTurn.snap)) return;
    if (resumedIdsRef.current.has(responseId)) return;

    resumedIdsRef.current.add(responseId);
    const timer = setTimeout(() => {
      void drive(activeChatId, turns, conversationId, lastTurn.key, {
        kind: "resume",
        responseId,
        projectId: activeChatId,
        turnKey: lastTurn.key,
        runId: lastTurn.workflowRun?.id,
        model,
        videoModel,
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [activeChatId, busyChats, conversationId, turns]);

  function send(
    text = prompt ?? "",
    baseTurnsList = turns,
    overrideAttachment = attachment,
    extraOptions?: {
      reviseStepId?: string;
      existingRunId?: string;
      clarificationAnswers?: Record<string, string>;
      targetTurnKey?: string;
      bypassAuthCheck?: boolean;
      overrideAuthUser?: AuthUser;
    },
  ) {
    const p = (text ?? "").trim();
    if ((!p && !activeTemplate && !extraOptions?.reviseStepId) || busy || uploading) return;

    const activeUser = extraOptions?.overrideAuthUser ?? authUser;
    if (!activeUser && !extraOptions?.bypassAuthCheck) {
      setPendingCreate({
        text: p,
        baseTurnsList,
        overrideAttachment,
        extraOptions,
      });
      setAuthError(null);
      setAuthReason("create");
      setAuthModalOpen(true);
      return;
    }

    const templateToUse = extraOptions?.reviseStepId ? null : activeTemplate;
    if (activeUser) {
      const isVideoTpl = templateToUse?.mediaType === "video";
      const prefModel = templateToUse?.presetConfig?.modelPreference;
      const targetImageModel = isVideoTpl
        ? undefined
        : prefModel && IMAGE_MODELS.some((m) => m.id === prefModel)
          ? prefModel
          : model;
      const targetVideoModel =
        videoModel ??
        (isVideoTpl
          ? (prefModel && VIDEO_MODELS.some((m) => m.id === prefModel) ? prefModel : DEFAULT_VIDEO_MODEL)
          : undefined);
      const estimate = estimateGenerationCredits({
        imageModel: targetImageModel,
        videoModel: targetVideoModel,
        prompt: p || templateToUse?.promptTemplate,
      });
      if (activeUser.credits < estimate.requiredCredits) {
        pushToast({
          tone: "error",
          title: "Insufficient Credits",
          message: `Needs at least ${formatCredits(estimate.requiredCredits)} credits (${estimate.rate.rateLabel}).`,
          balance: formatCredits(activeUser.credits),
          meta: estimate.rate.name,
          actionLabel: "Add Credits",
          onAction: () => setBuyCreditsOpen(true),
        });
        setBuyCreditsOpen(true);
        return;
      }
    }

    const key = extraOptions?.targetTurnKey ?? crypto.randomUUID();
    const chatId = activeChatId ?? crypto.randomUUID();
    if (!activeChatId) setStoredActiveChatId(chatId);

    const activeAttachment = overrideAttachment;

    // Resolve mentioned asset IDs from explicit selection + @handles typed in message
    const typedHandles = extractMentionHandles(p).map((h) => h.toLowerCase());
    const combinedAssetIds = Array.from(
      new Set([
        ...mentionedAssetIds,
        ...projectAssets
          .filter((a) => typedHandles.includes(a.handle.toLowerCase()))
          .map((a) => a.id),
      ]),
    );

    const isExistingTurnUpdate = Boolean(extraOptions?.targetTurnKey);
    const nextTurns: Turn[] = isExistingTurnUpdate
      ? baseTurnsList.map((t) =>
        t.key === key
          ? {
            ...t,
            error: undefined,
            clarification: undefined,
            attachment: activeAttachment ?? t.attachment,
          }
          : t,
      )
      : [
        ...baseTurnsList,
        {
          key,
          prompt: p || templateToUse?.title || "Image Creation",
          imageUrl: activeAttachment?.kind === "image" ? activeAttachment.url : undefined,
          attachment: activeAttachment,
        },
      ];

    upsertRecent({
      id: chatId,
      conversationId,
      title: nextTurns[0]?.prompt?.trim() || "Untitled creation",
      imageModel: model,
      videoModel,
      turns: nextTurns,
      updatedAt: Date.now(),
    });

    if (!isExistingTurnUpdate) {
      setPrompt("");
      setAttachment(undefined);
      setActiveTemplate(null);
      setTemplateVariables({});
      setMentionedAssetIds([]);
      setMentionOpen(false);
    }
    setUrlInputOpen(false);
    setUrlDraft("");

    void drive(chatId, nextTurns, conversationId, key, {
      kind: "message",
      projectId: chatId,
      turnKey: key,
      message: p,
      prompt: p,
      conversationId,
      skillId: extraOptions?.reviseStepId ? null : activeSkill?.id ?? null,
      templateId: templateToUse?.id ?? null,
      templateVariables: templateToUse ? templateVariables : undefined,
      mentionedAssetIds: combinedAssetIds,
      reviseStepId: extraOptions?.reviseStepId,
      existingRunId: extraOptions?.existingRunId,
      clarificationAnswers: extraOptions?.clarificationAnswers,
      imageUrl: activeAttachment?.kind === "image" ? activeAttachment.url : undefined,
      attachment: activeAttachment,
      model,
      videoModel,
    });
  }

  function handleReviseStep(turn: Turn, step: WorkflowStepRecord, instruction: string) {
    if (busy || !activeChatId) return;
    send(instruction || `Revise ${step.title}`, turns, undefined, {
      reviseStepId: step.id,
      targetTurnKey: turn.key,
    });
  }

  function attachAssetForEdit(item: AttachmentItem) {
    const nextKind = item.kind === "video" ? "video" : "image";
    handleMediaModeChange(nextKind);
    setAttachment({
      ...item,
      kind: nextKind,
      role: "edit",
    });
    requestAnimationFrame(() => promptRef.current?.focus());
  }

  function prepareNextStep(
    item: AttachmentItem,
    options: {
      mode: MediaScope;
      role: "edit" | "reference";
      suggestedPrompt: string;
    },
  ) {
    handleMediaModeChange(options.mode);
    setAttachment({
      ...item,
      role: options.role,
    });
    setPrompt(options.suggestedPrompt);
    requestAnimationFrame(() => {
      const el = promptRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(options.suggestedPrompt.length, options.suggestedPrompt.length);
      }
    });
  }

  function handleSubmitClarification(turn: Turn, answers: Record<string, string>) {
    if (busy || !activeChatId) return;
    const roleAnswer = answers.attachment_role?.trim().toLowerCase();
    const resolvedRole: AttachmentItem["role"] | undefined = roleAnswer
      ? roleAnswer.includes("edit")
        ? "edit"
        : "reference"
      : undefined;
    const nextAttachment =
      turn.attachment && resolvedRole
        ? { ...turn.attachment, role: resolvedRole }
        : turn.attachment;
    send(turn.prompt, turns, nextAttachment, {
      existingRunId: turn.workflowRun?.id,
      clarificationAnswers: answers,
      targetTurnKey: turn.key,
    });
  }

  function cancelUpload() {
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    setUploading(false);
    setUploadingFileName(null);
    if (fileRef.current) fileRef.current.value = "";
    pushToast({
      tone: "info",
      title: "Upload Cancelled",
      message: "Media upload was cancelled.",
    });
  }

  async function onFile(file?: File) {
    if (!file) return;
    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploading(true);
    setUploadingFileName(file.name);
    try {
      const chatId = activeChatId ?? crypto.randomUUID();
      if (!activeChatId) setStoredActiveChatId(chatId);
      const fd = new FormData();
      fd.append("file", file);
      fd.append("projectId", chatId);
      const res = await fetch("/api/upload", {
        method: "POST",
        body: fd,
        signal: controller.signal,
      });
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (!res.ok) throw new Error(data.error);
      setAttachment({
        url: data.url,
        falUrl: data.falUrl,
        mediaId: data.mediaId,
        kind: data.kind === "video" ? "video" : "image",
        name: file.name,
        mime: data.mime || file.type,
      });
      if (data.asset) {
        setAssetsForProject(chatId, (prev) => [data.asset, ...prev]);
      }
      setUrlInputOpen(false);
      pushToast({
        tone: "info",
        title: "Media Attached",
        meta: data.kind === "video" ? "Video upload" : "Image upload",
        message: `${file.name} is ready in the composer.`,
      });
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === "AbortError")
      ) {
        return;
      }
      pushToast({
        tone: "error",
        title: "Upload Failed",
        message: err instanceof Error ? err.message : "Upload failed.",
      });
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
        setUploading(false);
        setUploadingFileName(null);
      }
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function attachUrl() {
    const trimmed = urlDraft.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
      setAttachment({
        url: parsed.toString(),
        kind: "url",
        name: parsed.hostname + (parsed.pathname !== "/" ? parsed.pathname : ""),
      });
      setUrlDraft("");
      setUrlInputOpen(false);
      pushToast({
        tone: "info",
        title: "Reference URL Attached",
        meta: parsed.hostname,
        message: "The link will be passed to the creative agent.",
      });
    } catch {
      pushToast({
        tone: "error",
        title: "Invalid URL",
        message: "Please enter a valid URL (e.g. https://example.com/image.png).",
      });
    }
  }

  function toggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem("prism-atelier-theme", next);
    } catch {
      // Ignore storage errors
    }
  }

  function performNewChat() {
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    setUploading(false);
    setUploadingFileName(null);
    setConfirmNewChatOpen(false);
    setStoredActiveChatId(undefined);
    setPrompt("");
    setAttachment(undefined);
    setUrlInputOpen(false);
    setUrlDraft("");
    setActiveSkill(null);
    setDetailSkill(null);
    setSkillRulesExpanded(false);
    setActiveTemplate(null);
    setTemplateVariables({});
    setMentionedAssetIds([]);
    setMentionOpen(false);
    setMobileSidebarOpen(false);
    setSelectedCategory("All");
    if (fileRef.current) fileRef.current.value = "";
    mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    requestAnimationFrame(() => promptRef.current?.focus());
  }

  function newChat() {
    if (busy) {
      setConfirmNewChatOpen(true);
      return;
    }
    performNewChat();
  }

  function openRecent(chat: RecentChat) {
    setConfirmNewChatOpen(false);
    setStoredActiveChatId(chat.id);
    if (chat.videoModel && VIDEO_MODELS.some((m) => m.id === chat.videoModel) && !chat.imageModel) {
      setCatalogMediaType("video");
      setVideoModel(chat.videoModel);
      setModel(undefined);
    } else if (chat.imageModel && IMAGE_MODELS.some((m) => m.id === chat.imageModel)) {
      setCatalogMediaType("image");
      setModel(chat.imageModel);
      setVideoModel(undefined);
    }
    setPrompt("");
    setAttachment(undefined);
    const lastRunWithSkill = [...chat.turns].reverse().find((tr) => tr.workflowRun?.skillId)?.workflowRun;
    const restoredSkill = lastRunWithSkill?.skillId
      ? skillsCatalog.find((s) => s.id === lastRunWithSkill.skillId) ?? null
      : null;
    setActiveSkill(restoredSkill);
    setSkillRulesExpanded(false);
    setActiveTemplate(null);
    setTemplateVariables({});
    setMentionOpen(false);
    setMobileSidebarOpen(false);
  }

  async function openRemoteConversation(remote: RemoteConversation) {
    setLoadingRemoteId(remote.id);
    setMobileSidebarOpen(false);
    try {
      const res = await fetch(`/api/conversations/${encodeURIComponent(remote.conversationId)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to open conversation.");
      const loadedTurns: Turn[] = Array.isArray(data.turns) ? data.turns : [];
      const chat: RecentChat = {
        id: remote.conversationId,
        conversationId: remote.conversationId,
        title: remote.title,
        turns: loadedTurns,
        updatedAt: Date.now(),
      };
      upsertRecent(chat);
      setStoredActiveChatId(chat.id);
    } catch (err) {
      pushToast({
        tone: "error",
        title: "Could Not Open Session",
        message: err instanceof Error ? err.message : "Could not open conversation.",
      });
    } finally {
      setLoadingRemoteId(null);
    }
  }

  function deleteRecent(id: string) {
    if (busyChats[id]) return;
    removeRecent(id);
    if (activeChatId === id) {
      setStoredActiveChatId(undefined);
    }
  }

  function handleMediaModeChange(mode: MediaScope) {
    setCatalogMediaType(mode);
    setSelectedCategory("All");
    setSelectedSkillCategory("All");
    if (mode === "video") {
      setVideoModel((prev) => prev ?? DEFAULT_VIDEO_MODEL);
      setModel(undefined);
    } else {
      setModel((prev) => prev ?? DEFAULT_MODEL);
      setVideoModel(undefined);
    }
  }

  function selectTemplate(tpl: AgentTemplate) {
    setCatalogMediaType(tpl.mediaType);
    setActiveTemplate(tpl);
    const defaults: Record<string, string> = {};
    for (const v of tpl.variables) {
      if (v.defaultValue) defaults[v.key] = v.defaultValue;
    }
    setTemplateVariables(defaults);
    const pref = tpl.presetConfig?.modelPreference;
    if (tpl.mediaType === "video") {
      if (pref && VIDEO_MODELS.some((m) => m.id === pref)) {
        setVideoModel(pref);
      } else if (!videoModel) {
        setVideoModel(DEFAULT_VIDEO_MODEL);
      }
      setModel(undefined);
    } else {
      if (pref && IMAGE_MODELS.some((m) => m.id === pref)) {
        setModel(pref);
      } else if (!model) {
        setModel(DEFAULT_MODEL);
      }
      setVideoModel(undefined);
    }
    promptRef.current?.focus();
  }

  function handlePromptChange(nextVal: string, cursorPos: number | null) {
    setPrompt(nextVal);
    const pos = cursorPos ?? nextVal.length;
    const beforeCursor = nextVal.slice(0, pos);
    const atMatch = beforeCursor.match(/(?:^|\s)@([A-Za-z0-9_-]*)$/);
    if (atMatch) {
      setMentionOpen(true);
      setMentionQuery(atMatch[1] ?? "");
      setMentionStartPos(pos - (atMatch[1]?.length ?? 0) - 1);
      setMentionActiveIdx(0);
    } else {
      setMentionOpen(false);
    }
  }

  function insertAssetMention(asset: ProjectAsset) {
    const current = prompt ?? "";
    if (mentionOpen) {
      const before = current.slice(0, mentionStartPos);
      const after = current.slice(mentionStartPos + 1 + mentionQuery.length);
      const nextText = `${before}@${asset.handle} ${after.replace(/^\s+/, "")}`;
      setPrompt(nextText);
    } else {
      const sep = current && !current.endsWith(" ") ? " " : "";
      setPrompt(`${current}${sep}@${asset.handle} `);
    }
    setMentionedAssetIds((prev) => (prev.includes(asset.id) ? prev : [...prev, asset.id]));
    setMentionOpen(false);
    requestAnimationFrame(() => promptRef.current?.focus());
  }

  function insertHandleByName(handle: string) {
    const asset = projectAssets.find((a) => a.handle === handle);
    if (asset) {
      insertAssetMention(asset);
    } else {
      const sep = prompt && !prompt.endsWith(" ") ? " " : "";
      setPrompt(`${prompt}${sep}@${handle} `);
      requestAnimationFrame(() => promptRef.current?.focus());
    }
  }

  const filteredMentionAssets = useMemo(() => {
    const q = mentionQuery.trim().toLowerCase();
    return projectAssets.filter(
      (a) =>
        !q ||
        a.handle.toLowerCase().includes(q) ||
        a.assetType.toLowerCase().includes(q) ||
        String(a.metadata?.description || "").toLowerCase().includes(q),
    );
  }, [projectAssets, mentionQuery]);

  const mergedHistory = useMemo(() => {
    const localConvIds = new Set(recents.map((r) => r.conversationId).filter(Boolean));
    const remoteOnly: Array<{ kind: "remote"; item: RemoteConversation }> = remoteConversations
      .filter((r) => !localConvIds.has(r.conversationId))
      .map((item) => ({ kind: "remote", item }));
    const localItems: Array<{ kind: "local"; item: RecentChat }> = recents.map((item) => ({
      kind: "local",
      item,
    }));
    const combined = [...localItems, ...remoteOnly];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return combined;
    return combined.filter((entry) => (entry.item.title ?? "").toLowerCase().includes(q));
  }, [recents, remoteConversations, searchQuery]);

  const filteredTemplates = useMemo(
    () =>
      templatesCatalog.filter((t) => {
        if (t.mediaType !== catalogMediaType) return false;
        return selectedCategory === "All" || t.category === selectedCategory;
      }),
    [templatesCatalog, catalogMediaType, selectedCategory],
  );

  const filteredSkills = useMemo(
    () =>
      skillsCatalog.filter((s) => {
        if (s.mediaType !== catalogMediaType) return false;
        return selectedSkillCategory === "All" || s.category === selectedSkillCategory;
      }),
    [skillsCatalog, catalogMediaType, selectedSkillCategory],
  );

  const activeMentionedAssets = useMemo(() => {
    const typed = extractMentionHandles(prompt ?? "").map((h) => h.toLowerCase());
    const idSet = new Set(mentionedAssetIds);
    return projectAssets.filter((a) => idSet.has(a.id) || typed.includes(a.handle.toLowerCase()));
  }, [prompt, mentionedAssetIds, projectAssets]);

  const chatBoxForm = (isLanding: boolean) => (
    <form
      className={isLanding ? "relative z-20 mx-auto w-full max-w-3xl" : "mx-auto max-w-3xl"}
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      {activeMentionedAssets.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Continuity Assets:
          </span>
          {activeMentionedAssets.map((asset) => (
            <span
              key={asset.id}
              className="inline-flex items-center gap-1 rounded-full border border-[#4f46e5]/30 bg-[#4f46e5]/10 px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink)]"
            >
              <span>@{asset.handle}</span>
              <span className="text-[9px] opacity-75">({asset.assetType})</span>
            </span>
          ))}
        </div>
      )}

      {activeSkill && (
        <div className="mb-2 rounded-2xl border border-[#4f46e5]/30 bg-[#4f46e5]/8 px-3 py-2 text-xs text-[var(--ink)] backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#4f46e5] text-white">
                <RenderTemplateIcon icon={activeSkill.icon} className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <span className="font-semibold text-[var(--ink)]">Skill: {activeSkill.name}</span>
                <span className="ml-2 text-[11px] text-[var(--muted)]">
                  · {activeSkill.rules.length} rules active for generation
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSkillRulesExpanded((v) => !v)}
                className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink)] hover:border-[#4f46e5]/45"
              >
                {skillRulesExpanded ? "Hide rules" : "View rules"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSkill(null);
                  setSkillRulesExpanded(false);
                }}
                title="Clear active skill"
                className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--muted)] hover:border-rose-500/45 hover:text-rose-500"
              >
                ✕
              </button>
            </div>
          </div>
          {skillRulesExpanded && activeSkill.rules.length > 0 && (
            <ul className="mt-2 space-y-1 border-t border-[var(--line)] pt-2 text-[11px] text-[var(--ink)]">
              {activeSkill.rules.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="font-bold text-[var(--violet)]">•</span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTemplate && (
        <TemplateVariablesBar
          template={activeTemplate}
          values={templateVariables}
          onChange={setTemplateVariables}
          onApplyToPrompt={(hydrated) => {
            setPrompt(hydrated);
            requestAnimationFrame(() => promptRef.current?.focus());
          }}
          onLaunchNow={(hydrated) => send(hydrated)}
          onClear={() => {
            setActiveTemplate(null);
            setTemplateVariables({});
          }}
        />
      )}

      {(attachment || uploading) && (
        <div className="mb-2.5 flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] backdrop-blur-md">
          {uploading ? (
            <>
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <Spinner />
                <span className="truncate font-medium">
                  Uploading {uploadingFileName ? `${uploadingFileName}…` : "media…"}
                </span>
              </span>
              <button
                type="button"
                onClick={cancelUpload}
                className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-500 transition hover:bg-rose-500/20"
              >
                <span>✕</span>
                <span>Cancel</span>
              </button>
            </>
          ) : attachment?.kind === "image" ? (
            <>
              {attachment.role === "edit" && (
                <span className="rounded-full bg-[#4f46e5]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--violet)]">
                  Editing:
                </span>
              )}
              <img src={attachment.url} alt="" className="h-9 w-9 rounded-lg object-cover ring-1 ring-[var(--line)]" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {attachment.name || (attachment.role === "edit" ? "Target image" : "Attached image")}
                </p>
                {attachment.role === "edit" && !modelSupportsEdit(model ?? DEFAULT_MODEL) && (
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-amber-500">
                    <span>Current model does not support editing.</span>
                    <button
                      type="button"
                      onClick={() => {
                        handleMediaModeChange("image");
                        setModel(DEFAULT_EDIT_IMAGE_MODEL);
                      }}
                      className="font-semibold underline hover:text-amber-400"
                    >
                      Switch to Nano Banana 2
                    </button>
                  </p>
                )}
              </div>
              {attachment.role !== "edit" ? (
                <button
                  type="button"
                  onClick={() => setAttachment({ ...attachment, role: "edit" })}
                  className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)] transition hover:border-[#4f46e5]/50 hover:text-[var(--violet)]"
                >
                  ✎ Edit
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAttachment({ ...attachment, role: "reference" })}
                  className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)] transition hover:text-[var(--ink)]"
                >
                  Reference instead
                </button>
              )}
              <button
                type="button"
                onClick={() => setAttachment(undefined)}
                className="rounded-md px-1.5 py-0.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                ✕
              </button>
            </>
          ) : attachment?.kind === "video" ? (
            <>
              {attachment.role === "edit" && (
                <span className="rounded-full bg-[#4f46e5]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--violet)]">
                  Editing:
                </span>
              )}
              <video
                src={attachment.url}
                muted
                playsInline
                className="h-9 w-14 rounded-lg bg-black object-cover ring-1 ring-[var(--line)]"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {attachment.name || (attachment.role === "edit" ? "Target video" : "Attached video")}
                </p>
                {attachment.role === "edit" && !modelSupportsEdit(videoModel ?? DEFAULT_VIDEO_MODEL) && (
                  <p className="mt-0.5 text-[11px] text-amber-500">
                    Selected video model does not support editing.
                  </p>
                )}
              </div>
              {attachment.role !== "edit" ? (
                <button
                  type="button"
                  onClick={() => setAttachment({ ...attachment, role: "edit" })}
                  className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink)] transition hover:border-[#4f46e5]/50 hover:text-[var(--violet)]"
                >
                  ✎ Edit
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAttachment({ ...attachment, role: "reference" })}
                  className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--muted)] transition hover:text-[var(--ink)]"
                >
                  Reference instead
                </button>
              )}
              <button
                type="button"
                onClick={() => setAttachment(undefined)}
                className="rounded-md px-1.5 py-0.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                ✕
              </button>
            </>
          ) : (
            <>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#4f46e5]/12 text-[var(--violet)]">
                <LinkIcon className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1 truncate font-medium text-[var(--ink)]">{attachment?.url}</span>
              <button
                type="button"
                onClick={() => setAttachment(undefined)}
                className="ml-auto rounded-md px-1.5 py-0.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
              >
                ✕
              </button>
            </>
          )}
        </div>
      )}

      {urlInputOpen && (
        <div className="prism-glass-strong mb-2.5 flex flex-wrap items-center gap-2 rounded-2xl p-2 text-xs sm:flex-nowrap">
          <LinkIcon className="ml-1 h-4 w-4 shrink-0 text-[var(--violet)]" />
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                attachUrl();
              } else if (e.key === "Escape") {
                setUrlInputOpen(false);
              }
            }}
            placeholder="Paste an image, video, or reference webpage URL (https://…)"
            className="min-w-0 flex-1 bg-transparent text-[var(--ink)] placeholder:text-[var(--muted)] outline-none"
          />
          <button
            type="button"
            onClick={attachUrl}
            className="rounded-xl bg-[var(--violet)] px-3 py-1 font-semibold text-white transition hover:brightness-110"
          >
            Attach
          </button>
          <button
            type="button"
            onClick={() => setUrlInputOpen(false)}
            className="rounded-xl px-2 py-1 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Animated rainbow-border prompt box with 3D cursor tilt */}
      <Tilt3DPanel
        maxTilt={2.5}
        scale={1}
        className={`ca-prompt relative rounded-[30px] bg-[var(--surface-strong)] shadow-[var(--shadow-glass)] transition-[box-shadow] ${isLanding ? "p-3.5 sm:p-4" : "p-2.5"}`}
      >
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          hidden
          onChange={(e) => onFile(e.target.files?.[0])}
        />

        <div className="relative">
          <MentionAutocomplete
            open={mentionOpen}
            query={mentionQuery}
            assets={projectAssets}
            activeIndex={mentionActiveIdx}
            direction={isLanding ? "down" : "up"}
            onSelect={insertAssetMention}
            onAddNewAsset={() => {
              setMentionOpen(false);
              if (!activeChatId) setStoredActiveChatId(crypto.randomUUID());
              setAddAssetModalOpen(true);
            }}
          />
          {isLanding && !(prompt ?? "") && <AnimatedPlaceholder sentences={PROMPT_HINTS} />}
          <textarea
            ref={promptRef}
            value={prompt ?? ""}
            onChange={(e) => handlePromptChange(e.target.value, e.target.selectionStart)}
            onKeyDown={(e) => {
              if (mentionOpen && filteredMentionAssets.length > 0) {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setMentionActiveIdx((idx) => (idx + 1) % filteredMentionAssets.length);
                  return;
                }
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setMentionActiveIdx((idx) =>
                    (idx - 1 + filteredMentionAssets.length) % filteredMentionAssets.length,
                  );
                  return;
                }
                if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey) {
                  e.preventDefault();
                  insertAssetMention(filteredMentionAssets[mentionActiveIdx] ?? filteredMentionAssets[0]);
                  return;
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setMentionOpen(false);
                  return;
                }
              }
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            rows={isLanding ? 3 : 1}
            aria-label="Prompt input"
            placeholder={
              isLanding
                ? undefined
                : "Type @ to mention saved assets, or ask for refinements…"
            }
            className="studio-scroll relative z-10 max-h-44 w-full resize-none border-0 bg-transparent px-2 py-1 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] outline-none focus:outline-none focus-visible:outline-none sm:text-[15px]"
          />
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2.5">
          <div className="relative flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              title="Upload image or video"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="flex h-8 items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3 text-xs font-medium text-[var(--ink)] transition hover:-translate-y-0.5 hover:border-[#4f46e5]/45 disabled:opacity-40"
            >
              <span className="text-base leading-none">+</span>
              <span className="hidden sm:inline">Media</span>
            </button>

            <button
              type="button"
              title="Attach a reference URL"
              onClick={() => setUrlInputOpen((v) => !v)}
              className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition hover:-translate-y-0.5 ${urlInputOpen
                ? "border-[#4f46e5]/50 bg-[#4f46e5]/12 text-[var(--violet)]"
                : "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:border-[#4f46e5]/45"
                }`}
            >
              <LinkIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">URL</span>
            </button>

            <div
              role="group"
              aria-label="Generation media type"
              className="inline-flex h-8 items-center rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] p-0.5 text-xs font-semibold"
            >
              {(["image", "video"] as const).map((mode) => {
                const active = catalogMediaType === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleMediaModeChange(mode)}
                    aria-pressed={active}
                    className={`h-full rounded-full px-3 capitalize transition ${active
                      ? "bg-[#4f46e5] text-white shadow-xs"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                      }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ModelSelector
              mediaType={catalogMediaType}
              imageModel={model}
              videoModel={videoModel}
              onImageChange={(id) => {
                setCatalogMediaType("image");
                setModel(id);
                setVideoModel(undefined);
              }}
              onVideoChange={(id) => {
                setCatalogMediaType("video");
                setVideoModel(id);
                setModel(undefined);
              }}
              direction={isLanding ? "down" : "up"}
              compact
            />
            {busy && activeChatId ? (
              <button
                type="button"
                disabled={stopping}
                onClick={() => void stopGeneration(activeChatId)}
                title="Stop generation"
                className="flex h-8 items-center gap-1.5 rounded-full border border-rose-500/45 bg-rose-500/12 px-4 text-xs font-semibold text-rose-500 shadow-xs transition hover:-translate-y-0.5 hover:bg-rose-500/22 disabled:opacity-50"
              >
                <span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-current" />
                <span>{stopping ? "Stopping…" : "Stop"}</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={uploading || (!(prompt ?? "").trim() && !activeTemplate)}
                title={(prompt ?? "").trim() || activeTemplate ? "Generate" : "Type a prompt first"}
                className="ca-create flex h-8 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#4f46e5] to-[#3730a3] px-4 text-xs font-semibold text-white shadow-[0_10px_26px_-8px_rgba(79,70,229,0.5)] enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <SparklesIcon className="h-3.5 w-3.5" />
                <span>Generate</span>
              </button>
            )}
          </div>
        </div>
      </Tilt3DPanel>
    </form>
  );

  return (
    <div className="relative flex h-dvh overflow-hidden bg-[var(--bg)] text-[var(--ink)]">
      {/* Fixed 3-Blob Prism Background Layer */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" style={{ opacity: "var(--blob-opacity)" }}>
        <div
          className="prism-blob-a absolute -top-40 left-[10%] h-[520px] w-[520px] rounded-full blur-[120px]"
          style={{ background: "var(--violet)" }}
        />
        <div
          className="prism-blob-b absolute top-[18%] -right-24 h-[500px] w-[500px] rounded-full blur-[125px]"
          style={{ background: "var(--coral)" }}
        />
        <div
          className="prism-blob-c absolute -bottom-44 left-[36%] h-[480px] w-[480px] rounded-full blur-[120px]"
          style={{ background: "var(--mint)" }}
        />
      </div>

      {/* New Chat Confirmation Modal while generating */}
      {confirmNewChatOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-new-chat-title"
            className="prism-glass-strong animate-pop-in w-full max-w-sm rounded-3xl p-5 shadow-2xl"
          >
            <h3 id="confirm-new-chat-title" className="text-sm font-semibold text-[var(--ink)]">
              Are you sure you want to open a new chat?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--muted)]">
              Your current generation is still running and will finish safely in Recents, or you can stay in this chat.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmNewChatOpen(false)}
                className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] transition hover:-translate-y-0.5"
              >
                No, stay here
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmNewChatOpen(false);
                  performNewChat();
                }}
                className="prism-create-btn rounded-full px-3.5 py-1.5 text-xs font-semibold transition hover:-translate-y-0.5"
              >
                Yes, open new chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Recents Sidebar & Mobile Backdrop (only visible when signed in) */}
      {authUser && (
        <>
          {mobileSidebarOpen && (
            <div
              onClick={() => setMobileSidebarOpen(false)}
              className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs md:hidden"
            />
          )}

          <aside
            className={`flex shrink-0 flex-col overflow-hidden transition-all duration-300 ${mobileSidebarOpen
              ? "fixed inset-y-0 left-0 z-40 w-68 p-2.5 pl-[max(0.625rem,env(safe-area-inset-left))] pb-[max(0.625rem,env(safe-area-inset-bottom))] pt-[max(0.625rem,env(safe-area-inset-top))] md:static md:z-20 md:p-2.5 md:pr-0"
              : "hidden md:flex md:static md:z-20"
              } ${sidebarOpen ? "md:w-68 md:p-2.5 md:pr-0" : "md:w-16 md:p-2.5 md:pr-0"
              }`}
          >
            <div className="prism-glass flex h-full flex-col overflow-hidden rounded-[26px]">
              <div className="flex items-center justify-between border-b border-[var(--line)] px-3.5 py-3">
                {sidebarOpen && (
                  <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">
                    Workspace
                  </span>
                )}
                <div className="ml-auto flex items-center gap-1">
                  {sidebarOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchOpen((v) => !v);
                        if (searchOpen) setSearchQuery("");
                      }}
                      title="Search recents"
                      className={`rounded-lg p-1.5 transition ${searchOpen
                        ? "bg-[#4f46e5]/12 text-[var(--violet)]"
                        : "text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                        }`}
                    >
                      <SearchIcon className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (mobileSidebarOpen) {
                        setMobileSidebarOpen(false);
                      } else {
                        setSidebarOpen((v) => !v);
                      }
                    }}
                    title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
                    className="rounded-lg p-1.5 text-[var(--muted)] transition hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                  >
                    <SidebarIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {sidebarOpen ? (
                <div className="flex flex-1 flex-col overflow-hidden p-3">
                  {searchOpen && (
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter creations…"
                      className="mb-2.5 w-full rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] outline-none focus:border-[var(--violet)]"
                    />
                  )}

                  <button
                    type="button"
                    onClick={newChat}
                    className="sheen-btn group flex w-full items-center justify-between rounded-2xl bg-gradient-to-r from-[#4f46e5] to-[#3730a3] px-3.5 py-2.5 text-xs font-semibold text-white shadow-[0_10px_24px_-8px_rgba(79,70,229,0.45)] transition duration-200 hover:-translate-y-0.5 hover:scale-[1.02]"
                  >
                    <span className="flex items-center gap-2">
                      <PlusChatIcon className="h-4 w-4 text-white" />
                      <span>New Chat</span>
                    </span>
                    <span className="text-[11px] opacity-85 transition group-hover:opacity-100">✦</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileSidebarOpen(false);
                      setUserMediaModalOpen(true);
                    }}
                    className="mt-2 flex w-full items-center justify-between rounded-2xl border border-[var(--line)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--ink)] transition duration-200 hover:-translate-y-0.5 hover:border-[#4f46e5]/45 hover:text-[var(--violet)]"
                  >
                    <span className="flex items-center gap-2">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4 text-[var(--violet)]">
                        <rect x="3" y="4" width="18" height="16" rx="3" />
                        <circle cx="8.5" cy="9.5" r="1.5" />
                        <path d="m21 15-4.5-4.5L7 20" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span>My Media</span>
                    </span>
                    <span className="text-[11px] text-[var(--muted)]">↗</span>
                  </button>

                  <div className="mt-4 mb-2 flex items-center justify-between px-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--muted)]">
                      Recents
                    </span>
                    {mergedHistory.length > 0 && (
                      <span className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--muted)]">
                        {mergedHistory.length}
                      </span>
                    )}
                  </div>

                  {mergedHistory.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
                      <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--line)] bg-[#4f46e5]/10 text-[var(--violet)]">
                        <SparklesIcon className="h-5 w-5" />
                      </div>
                      <p className="text-xs font-medium text-[var(--ink)]">
                        {searchQuery ? "No matching sessions" : "Canvas history is clear"}
                      </p>
                      <p className="mt-1 text-[11px] text-[var(--muted)]">
                        {searchQuery ? "Try another keyword" : "Your generated threads appear here"}
                      </p>
                    </div>
                  ) : (
                    <div className="studio-scroll flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                      {mergedHistory.map((entry) => {
                        if (entry.kind === "local") {
                          const chat = entry.item;
                          const isActive = chat.id === activeChatId;
                          const isChatBusy = Boolean(busyChats[chat.id]);
                          return (
                            <div
                              key={chat.id}
                              className={`group relative flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs transition-all duration-200 ${isActive
                                ? "bg-[#4f46e5]/10 text-[var(--ink)] ring-1 ring-[#4f46e5]/30 shadow-sm"
                                : "text-[var(--muted)] hover:translate-x-1 hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                                }`}
                            >
                              {isActive && (
                                <span className="h-5 w-1 shrink-0 rounded-full bg-[#4f46e5]" />
                              )}
                              <button
                                type="button"
                                onClick={() => openRecent(chat)}
                                className="min-w-0 flex-1 text-left"
                              >
                                <div className="flex items-center gap-1.5">
                                  {isChatBusy && (
                                    <span
                                      title="Generating in background"
                                      className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[var(--violet)]"
                                    />
                                  )}
                                  <span className="truncate font-medium">{chat.title}</span>
                                </div>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[var(--muted)]">
                                  <span>
                                    {isChatBusy
                                      ? "Generating…"
                                      : `${chat.turns.length} ${chat.turns.length === 1 ? "step" : "steps"}`}
                                  </span>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteRecent(chat.id)}
                                title="Remove from recents"
                                className="rounded-md p-1 text-[var(--muted)] opacity-0 transition hover:bg-rose-500/12 hover:text-rose-500 group-hover:opacity-100"
                              >
                                ✕
                              </button>
                            </div>
                          );
                        }

                        const remote = entry.item;
                        const isActive = remote.conversationId === conversationId;
                        const isLoading = loadingRemoteId === remote.id;
                        return (
                          <div
                            key={`remote-${remote.id}`}
                            className={`group relative flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs transition-all duration-200 ${isActive
                              ? "bg-[#4f46e5]/10 text-[var(--ink)] ring-1 ring-[#4f46e5]/30"
                              : "text-[var(--muted)] hover:translate-x-1 hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                              }`}
                          >
                            <button
                              type="button"
                              onClick={() => openRemoteConversation(remote)}
                              disabled={isLoading}
                              className="min-w-0 flex-1 text-left disabled:opacity-50"
                            >
                              <div className="truncate font-medium">{remote.title}</div>
                              <div className="mt-0.5 text-[10px] text-[var(--muted)]">
                                {isLoading ? "Loading…" : "Cloud session"}
                              </div>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="hidden flex-1 flex-col items-center gap-2 py-3 md:flex">
                  <button
                    type="button"
                    onClick={newChat}
                    title="New Chat"
                    aria-label="New Chat"
                    className="rounded-xl bg-[#4f46e5] p-2 text-white shadow-md transition hover:-translate-y-0.5 hover:scale-105 hover:bg-[#4338ca]"
                  >
                    <PlusChatIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setUserMediaModalOpen(true)}
                    title="My Media"
                    aria-label="My Media"
                    className="rounded-xl border border-[var(--line)] bg-[var(--surface-subtle)] p-2 text-[var(--ink)] transition hover:-translate-y-0.5 hover:border-[#4f46e5]/45 hover:text-[var(--violet)]"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className="h-4 w-4">
                      <rect x="3" y="4" width="18" height="16" rx="3" />
                      <circle cx="8.5" cy="9.5" r="1.5" />
                      <path d="m21 15-4.5-4.5L7 20" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
              )}
            </div>
          </aside>
        </>
      )}

      {/* Main Content Area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="prism-glass sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-x-0 border-t-0 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:flex-nowrap sm:px-6 sm:pb-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
            {authUser && (
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                title="Open recents"
                aria-label="Open recents"
                className="shrink-0 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] p-1.5 text-[var(--ink)] transition hover:-translate-y-0.5 md:hidden"
              >
                <SidebarIcon className="h-4 w-4" />
              </button>
            )}
            <span className="prism-logo-mark flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-white">
              <PrismIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="font-display truncate text-sm font-bold tracking-tight text-[var(--ink)] sm:text-base">
                Creative Agent
              </h1>
              <span className="hidden text-[9px] font-semibold uppercase tracking-[0.2em] text-[var(--violet)] sm:block">
                Studio Atelier
              </span>
            </div>
            <span className="hidden items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--ink)] lg:inline-flex">
              <span className={`h-1.5 w-1.5 rounded-full ${busy ? "animate-ping bg-[#4f46e5]" : "bg-emerald-500"}`} />
              {busy ? "Generating" : "Studio Ready"}
            </span>
          </div>

          <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5 sm:flex-nowrap sm:gap-2">
            {/* Sun / Moon Theme Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={theme === "dark"}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
              onClick={toggleTheme}
              className="relative flex h-8 w-14 shrink-0 items-center rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] p-1 transition hover:-translate-y-0.5"
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] shadow-sm transition-transform duration-300 ${theme === "dark"
                  ? "translate-x-6 bg-[#4f46e5] text-white"
                  : "translate-x-0 bg-slate-900 text-amber-300"
                  }`}
              >
                {theme === "dark" ? "☾" : "☀"}
              </span>
            </button>

            {authUser ? (
              <>
                <button
                  type="button"
                  onClick={() => setBuyCreditsOpen(true)}
                  className="sheen-btn flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#4f46e5] px-2.5 text-[11px] font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#4338ca] sm:h-9 sm:px-3.5 sm:text-xs"
                >
                  <span>Add Credits</span>
                </button>
                <div
                  title={`Available credits: ${formatCredits(authUser.credits)}`}
                  className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--ink)] shadow-xs backdrop-blur-xl transition hover:-translate-y-0.5 sm:h-9 sm:px-3"
                >
                  <CreditGemIcon className="h-3.5 w-3.5 text-[var(--violet)]" />
                  <span>{formatCredits(authUser.credits)}</span>
                </div>
                <div
                  title={`Signed in as ${authUser.email}`}
                  className="hidden h-9 items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)] transition hover:-translate-y-0.5 lg:flex"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#4f46e5] text-[10px] font-bold text-white">
                    {(authUser.name || authUser.email)[0]?.toUpperCase()}
                  </span>
                  <span className="max-w-[96px] truncate font-medium">{authUser.name || authUser.email}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    sessionAbortRef.current?.abort();
                    setAuthUser(null);
                    setBuyCreditsOpen(false);
                    setUserMediaModalOpen(false);
                    setToasts([]);
                    setAssetsDrawerOpen(false);
                    setSkillModalOpen(false);
                    setDetailSkill(null);
                    setLibraryModalOpen(false);
                    clearRecentsState();
                    setRemoteConversations([]);
                    setSearchQuery("");
                    setSearchOpen(false);
                    performNewChat();
                    void fetch("/api/auth/logout", {
                      method: "POST",
                      keepalive: true,
                      cache: "no-store",
                    }).catch(() => { });
                  }}
                  title="Log out"
                  aria-label="Log out"
                  className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 text-xs font-semibold text-[var(--ink)] transition hover:-translate-y-0.5 hover:border-rose-500/40 hover:bg-rose-500/10 sm:h-9 sm:px-3"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    className="h-3.5 w-3.5 text-[var(--muted)]"
                  >
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M16 17l5-5-5-5M21 12H9" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="hidden sm:inline">Log out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setAuthError(null);
                  setAuthReason("manual");
                  setAuthModalOpen(true);
                }}
                className="sheen-btn flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--ink)] px-3 text-xs font-semibold text-[var(--bg)] shadow-sm transition hover:-translate-y-0.5 hover:opacity-90 sm:h-9 sm:px-4"
              >
                <span>Log in</span>
              </button>
            )}
          </div>
        </header>

        <StudioToastStack toasts={toasts} onDismiss={dismissToast} />

        <main ref={mainRef} className="studio-scroll flex-1 overflow-y-auto">
          {turns.length === 0 ? (
            <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
              {/* Editorial Studio Hero with 3D Decorative Objects */}
              <div className="relative mx-auto flex max-w-5xl items-center justify-center gap-6 pb-8 text-center">
                {/* Left 3D Glass Cube (Desktop >= 900px) */}
                <div aria-hidden="true" className="prism-cube-scene pointer-events-none hidden min-[900px]:block">
                  <div className="prism-cube">
                    <div className="prism-cube-face prism-cube-front" />
                    <div className="prism-cube-face prism-cube-back" />
                    <div className="prism-cube-face prism-cube-right" />
                    <div className="prism-cube-face prism-cube-left" />
                    <div className="prism-cube-face prism-cube-top" />
                    <div className="prism-cube-face prism-cube-bottom" />
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <h2 className="prism-hero-title">
                    What do you want to create?
                  </h2>
                  <p className="relative mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[var(--muted)]">
                    Describe an image or video, upload media or paste a URL to reference—then refine everything in follow-ups.
                  </p>
                </div>

                {/* Right 3D Glossy Orb & Butter Ring (Desktop >= 900px) */}
                <div aria-hidden="true" className="pointer-events-none hidden min-[900px]:block">
                  <div className="prism-orb-wrap">
                    <div className="prism-orb-sphere" />
                    <div className="prism-orb-ring" />
                  </div>
                </div>
              </div>

              {chatBoxForm(true)}

              {/* Templates & Skills Showcase below Chat Box */}
              <section ref={catalogRef} className="mt-12">
                <div className="flex flex-nowrap items-center justify-between gap-2 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <div className="flex shrink-0 flex-nowrap items-center gap-1.5">
                    {/* Image / Video Mode Selector */}
                    <div
                      role="group"
                      aria-label="Filter templates and skills by media type"
                      className="inline-flex shrink-0 items-center rounded-full border border-[var(--line)] bg-[var(--surface)] p-0.5 text-xs font-semibold shadow-xs"
                    >
                      {(["image", "video"] as const).map((mode) => {
                        const active = catalogMediaType === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => handleMediaModeChange(mode)}
                            aria-pressed={active}
                            className={`whitespace-nowrap rounded-full px-2.5 py-1 capitalize transition ${active
                              ? "bg-[#4f46e5] text-white shadow-xs"
                              : "text-[var(--muted)] hover:text-[var(--ink)]"
                              }`}
                          >
                            {mode}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => setCatalogTab("templates")}
                      aria-pressed={catalogTab === "templates"}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold shadow-xs transition duration-200 hover:-translate-y-0.5 ${catalogTab === "templates"
                        ? "border-[#4f46e5] bg-[#4f46e5]/12 text-[var(--ink)] ring-1 ring-[#4f46e5]/30"
                        : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:border-[#4f46e5]/45 hover:text-[var(--ink)]"
                        }`}
                    >
                      <TemplateGridIcon className="h-3.5 w-3.5 text-[var(--violet)]" />
                      <span>Templates</span>
                      <span className="rounded-full bg-[#4f46e5]/12 px-1.5 py-0.5 text-[10px] font-bold text-[var(--violet)]">
                        {filteredTemplates.length}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCatalogTab("skills")}
                      aria-pressed={catalogTab === "skills"}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold shadow-xs transition duration-200 hover:-translate-y-0.5 ${catalogTab === "skills"
                        ? "border-[#4f46e5] bg-[#4f46e5]/12 text-[var(--ink)] ring-1 ring-[#4f46e5]/30"
                        : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:border-[#4f46e5]/45 hover:text-[var(--ink)]"
                        }`}
                    >
                      <RenderTemplateIcon icon="wand" className="h-3.5 w-3.5 text-[var(--violet)]" />
                      <span>Skills</span>
                      <span className="rounded-full bg-[#4f46e5]/12 px-1.5 py-0.5 text-[10px] font-bold text-[var(--violet)]">
                        {filteredSkills.length}
                      </span>
                    </button>
                  </div>

                  {/* Category Filter Chips */}
                  <div className="flex min-w-0 shrink-0 flex-nowrap items-center gap-1 text-xs">
                    {catalogTab === "templates"
                      ? (catalogMediaType === "video" ? VIDEO_TEMPLATE_CATEGORIES : IMAGE_TEMPLATE_CATEGORIES).map((cat) => {
                          const active = selectedCategory === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setSelectedCategory(cat)}
                              className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 font-semibold transition duration-200 hover:-translate-y-0.5 hover:-rotate-[1.5deg] ${active
                                ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]"
                                : "border-transparent text-[var(--muted)] hover:border-[var(--line)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                                }`}
                            >
                              {cat}
                            </button>
                          );
                        })
                      : (catalogMediaType === "video" ? VIDEO_SKILL_CATEGORIES : IMAGE_SKILL_CATEGORIES).map((cat) => {
                          const active = selectedSkillCategory === cat;
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setSelectedSkillCategory(cat)}
                              className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 font-semibold transition duration-200 hover:-translate-y-0.5 hover:-rotate-[1.5deg] ${active
                                ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--bg)]"
                                : "border-transparent text-[var(--muted)] hover:border-[var(--line)] hover:bg-[var(--surface)] hover:text-[var(--ink)]"
                                }`}
                            >
                              {cat}
                            </button>
                          );
                        })}
                  </div>
                </div>

                {/* Editorial Divider Title */}
                <div className="mt-6 mb-5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="shrink-0 text-xs font-semibold uppercase tracking-[0.22em] text-[var(--muted)]">
                    {catalogTab === "skills"
                      ? catalogMediaType === "video"
                        ? "Curated Video Skills"
                        : "Curated Image Skills"
                      : catalogMediaType === "video"
                        ? "Curated Video Templates"
                        : "Curated Image Templates"}
                  </span>
                  <div className="h-px min-w-[2rem] flex-1 bg-gradient-to-r from-[var(--line)] to-transparent" />
                  <span className="w-full text-xs text-[var(--muted)] sm:w-auto">
                    {catalogTab === "skills"
                      ? selectedSkillCategory === "All"
                        ? "Tap any skill card to inspect its rules and select it in chat"
                        : selectedSkillCategory
                      : selectedCategory === "All"
                        ? catalogMediaType === "video"
                          ? "Video Ads, UGC Reels, Stories, 360° Spins & Logo Motion"
                          : "Portraits, Products, Logos, Posters, Art & Restyles"
                        : selectedCategory}
                  </span>
                </div>

                {/* 3D Layered Cards Grid (Templates or Skills) */}
                {catalogTab === "templates" ? (
                  <div className="ca-grid prism-preset-grid">
                    {filteredTemplates.map((tpl, idx) => {
                      const isSelected = activeTemplate?.id === tpl.id;
                      const cardGradient = PRESET_HUES[idx % PRESET_HUES.length];
                      const hasPreview = Boolean(tpl.previewUrl);
                      return (
                        <Tilt3DPresetCard
                          key={`${selectedCategory}-${tpl.id}`}
                          maxTilt={11}
                          scale={1.04}
                          onClick={() => selectTemplate(tpl)}
                          ariaPressed={isSelected}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              selectTemplate(tpl);
                            }
                          }}
                          className="ca-card prism-preset-card group relative flex cursor-pointer flex-col justify-between rounded-[26px] p-5 transition-[box-shadow]"
                        >
                          {/* Inner clipped preview image / gradient layer so .ca-card preserves 3D depth */}
                          <div
                            aria-hidden="true"
                            style={hasPreview ? undefined : { background: cardGradient }}
                            className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[26px] border ${isSelected
                              ? "border-[#4f46e5] shadow-[0_22px_50px_-14px_rgba(79,70,229,0.35)]"
                              : "border-[var(--line)] shadow-[var(--shadow-glass)]"
                              }`}
                          >
                            {tpl.previewUrl && (
                              <>
                                <img
                                  src={tpl.previewUrl}
                                  alt=""
                                  loading="lazy"
                                  className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/45 to-slate-950/15" />
                              </>
                            )}
                          </div>

                          {/* Top Tag Pill */}
                          <div className="relative z-20 flex items-center justify-between gap-2 [transform-style:preserve-3d]">
                            <span
                              className={`ca-tag inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold shadow-xs ${hasPreview
                                ? "border-white/20 bg-slate-950/70 text-white backdrop-blur-md"
                                : "border-[var(--line)] bg-[var(--surface-strong)] text-[var(--ink)]"
                                }`}
                            >
                              <RenderTemplateIcon
                                icon={tpl.icon}
                                className={`h-3 w-3 ${hasPreview ? "text-indigo-300" : "text-[var(--violet)]"}`}
                              />
                              <span>{tpl.badge}</span>
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${hasPreview
                                ? "border border-white/15 bg-slate-950/70 text-white/90 backdrop-blur-md"
                                : "bg-[var(--surface-strong)] text-[var(--muted)]"
                                }`}
                            >
                              {tpl.presetConfig?.aspectRatio || "Image"}
                            </span>
                          </div>

                          {/* Title & Description */}
                          <div className="relative z-20 mt-auto [transform-style:preserve-3d]">
                            <div
                              className={`text-[10px] font-semibold uppercase tracking-wider ${hasPreview ? "text-indigo-200" : "text-[var(--violet)]"
                                }`}
                            >
                              {tpl.category}
                            </div>
                            <h4
                              className={`ca-title font-display mt-1 text-base font-bold leading-snug ${hasPreview ? "text-white drop-shadow-sm" : "text-[var(--ink)]"
                                }`}
                            >
                              {tpl.title}
                            </h4>
                            <p
                              className={`ca-desc mt-1.5 line-clamp-2 text-xs leading-relaxed ${hasPreview ? "text-white/80" : "text-[var(--muted)]"
                                }`}
                            >
                              {tpl.description}
                            </p>
                            <div className="mt-3 flex items-center justify-between">
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#4f46e5] px-3 py-1 text-[10px] font-semibold text-white shadow-sm transition group-hover:bg-[#4338ca]">
                                {isSelected ? "Selected ✓" : "Use Template →"}
                              </span>
                            </div>
                          </div>

                          {!hasPreview && <span className="ca-orb" aria-hidden="true" />}
                        </Tilt3DPresetCard>
                      );
                    })}
                  </div>
                ) : (
                  <div className="ca-grid prism-preset-grid">
                    {filteredSkills.map((skill, idx) => {
                      const isSelected = activeSkill?.id === skill.id;
                      const cardGradient = PRESET_HUES[idx % PRESET_HUES.length];
                      const hasPreview = Boolean(skill.previewUrl);
                      return (
                        <Tilt3DPresetCard
                          key={`${selectedSkillCategory}-${skill.id}`}
                          maxTilt={11}
                          scale={1.04}
                          onClick={() => setDetailSkill(skill)}
                          ariaPressed={isSelected}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setDetailSkill(skill);
                            }
                          }}
                          className="ca-card prism-preset-card group relative flex cursor-pointer flex-col justify-between rounded-[26px] p-5 transition-[box-shadow]"
                        >
                          <div
                            aria-hidden="true"
                            style={hasPreview ? undefined : { background: cardGradient }}
                            className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[26px] border ${isSelected
                              ? "border-[#4f46e5] shadow-[0_22px_50px_-14px_rgba(79,70,229,0.42)]"
                              : "border-[var(--line)] shadow-[var(--shadow-glass)]"
                              }`}
                          >
                            {skill.previewUrl && (
                              <>
                                <img
                                  src={skill.previewUrl}
                                  alt=""
                                  loading="lazy"
                                  className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
                                />
                                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/45 to-slate-950/15" />
                              </>
                            )}
                          </div>

                          <div className="relative z-20 flex items-center justify-between gap-2 [transform-style:preserve-3d]">
                            <span
                              className={`ca-tag inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold shadow-xs ${hasPreview
                                ? "border-white/20 bg-slate-950/70 text-white backdrop-blur-md"
                                : "border-[var(--line)] bg-[var(--surface-strong)] text-[var(--ink)]"
                                }`}
                            >
                              <RenderTemplateIcon
                                icon={skill.icon}
                                className={`h-3 w-3 ${hasPreview ? "text-indigo-300" : "text-[var(--violet)]"}`}
                              />
                              <span>Skill</span>
                            </span>
                            {skill.defaultConfig?.aspectRatio && (
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${hasPreview
                                  ? "border border-white/15 bg-slate-950/70 text-white/90 backdrop-blur-md"
                                  : "bg-[var(--surface-strong)] text-[var(--muted)]"
                                  }`}
                              >
                                {String(skill.defaultConfig.aspectRatio)}
                              </span>
                            )}
                          </div>

                          <div className="relative z-20 mt-auto [transform-style:preserve-3d]">
                            <div
                              className={`text-[10px] font-semibold uppercase tracking-wider ${hasPreview ? "text-indigo-200" : "text-[var(--violet)]"
                                }`}
                            >
                              {skill.category}
                            </div>
                            <h4
                              className={`ca-title font-display mt-1 text-base font-bold leading-snug ${hasPreview ? "text-white drop-shadow-sm" : "text-[var(--ink)]"
                                }`}
                            >
                              {skill.name}
                            </h4>
                            <p
                              className={`ca-desc mt-1.5 line-clamp-2 text-xs leading-relaxed ${hasPreview ? "text-white/80" : "text-[var(--muted)]"
                                }`}
                            >
                              {skill.description}
                            </p>
                            <div className="mt-3 flex items-center justify-between">
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#4f46e5] px-3 py-1 text-[10px] font-semibold text-white shadow-sm transition group-hover:bg-[#4338ca]">
                                {isSelected ? "Active in Chat ✓" : "View Skill →"}
                              </span>
                            </div>
                          </div>

                          {!hasPreview && <span className="ca-orb" aria-hidden="true" />}
                        </Tilt3DPresetCard>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6 px-3 py-4 sm:px-4 sm:py-6">
              {turns.map((t, i) => {
                const mediaAtt = t.attachment ?? (t.imageUrl ? { url: t.imageUrl, kind: "image" as const } : undefined);
                return (
                  <div key={t.key} className="animate-fade-up space-y-3">
                    <div className="ml-auto w-fit max-w-[85%] rounded-2xl border border-[#4f46e5]/25 bg-[#4f46e5]/10 px-4 py-2.5 text-[var(--ink)] shadow-xs backdrop-blur-md">
                      {mediaAtt?.kind === "image" && (
                        <div className="mb-2 space-y-1.5">
                          <img
                            src={mediaAtt.url}
                            alt={mediaAtt.role === "edit" ? "edit target" : "reference"}
                            className="max-h-40 rounded-xl ring-1 ring-[var(--line)]"
                          />
                          <div className="flex items-center gap-2 text-[11px]">
                            {mediaAtt.role === "edit" && (
                              <span className="rounded-full bg-[#4f46e5]/15 px-2 py-0.5 font-semibold text-[var(--violet)]">
                                Editing
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => attachAssetForEdit(mediaAtt)}
                              className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-0.5 font-semibold text-[var(--ink)] transition hover:border-[#4f46e5]/50 hover:text-[var(--violet)]"
                            >
                              ✎ Edit
                            </button>
                          </div>
                        </div>
                      )}
                      {mediaAtt?.kind === "video" && (
                        <div className="mb-2 space-y-1.5">
                          <video
                            src={mediaAtt.url}
                            controls
                            playsInline
                            className="max-h-44 rounded-xl ring-1 ring-[var(--line)]"
                          />
                          <div className="flex items-center gap-2 text-[11px]">
                            {mediaAtt.role === "edit" && (
                              <span className="rounded-full bg-[#4f46e5]/15 px-2 py-0.5 font-semibold text-[var(--violet)]">
                                Editing
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => attachAssetForEdit(mediaAtt)}
                              className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 py-0.5 font-semibold text-[var(--ink)] transition hover:border-[#4f46e5]/50 hover:text-[var(--violet)]"
                            >
                              ✎ Edit
                            </button>
                          </div>
                        </div>
                      )}
                      {mediaAtt?.kind === "url" && (
                        <a
                          href={mediaAtt.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mb-2 inline-flex items-center gap-1.5 rounded-lg border border-[#4f46e5]/30 bg-[#4f46e5]/10 px-2.5 py-1 text-xs font-medium text-[var(--violet)] hover:bg-[#4f46e5]/18"
                        >
                          <LinkIcon className="h-3 w-3" />
                          <span className="max-w-full truncate sm:max-w-[260px]">{mediaAtt.url}</span>
                        </a>
                      )}
                      <p className="break-words whitespace-pre-wrap text-sm sm:text-[15px]">{t.prompt}</p>
                    </div>
                    {t.workflowRun && (
                      <WorkflowStepTracker
                        run={t.workflowRun}
                        clarification={t.clarification}
                        themeMode={theme}
                        interactive={i === turns.length - 1 && !busy}
                        busy={busy}
                        onSubmitClarification={(answers) => handleSubmitClarification(t, answers)}
                        onReviseStep={(step, instruction) => handleReviseStep(t, step, instruction)}
                        onInsertAssetHandle={insertHandleByName}
                      />
                    )}
                    <AgentTurn
                      turn={t}
                      themeMode={theme}
                      interactive={i === turns.length - 1 && !busy}
                      activeStream={i === turns.length - 1 && busy}
                      stopping={stopping}
                      onStop={
                        activeChatId && i === turns.length - 1 && busy
                          ? () => void stopGeneration(activeChatId, t)
                          : undefined
                      }
                      onEditAsset={attachAssetForEdit}
                      onPlanNextStep={prepareNextStep}
                      onAnswer={(req, answer) => {
                        const chatId = activeChatId ?? crypto.randomUUID();
                        if (!activeChatId) setStoredActiveChatId(chatId);
                        void drive(chatId, turns, conversationId, t.key, {
                          kind: "answer",
                          responseId: t.snap!.id,
                          inputRequestId: req.id,
                          answer,
                          projectId: chatId,
                          turnKey: t.key,
                          runId: t.workflowRun?.id,
                          model,
                          videoModel,
                        });
                      }}
                      onRetry={() => {
                        const remaining = turns.filter((x) => x.key !== t.key);
                        if (activeChatId) {
                          upsertRecent({
                            id: activeChatId,
                            conversationId,
                            title: remaining[0]?.prompt?.trim() || t.prompt,
                            imageModel: model,
                            videoModel,
                            turns: remaining,
                            updatedAt: Date.now(),
                          });
                        }
                        send(t.prompt, remaining, mediaAtt);
                      }}
                    />
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
          )}
        </main>

        {turns.length > 0 && (
          <footer className="prism-glass sticky bottom-0 z-20 border-x-0 border-b-0 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]">
            {chatBoxForm(false)}
          </footer>
        )}
      </div>

      <ProjectAssetsDrawer
        open={assetsDrawerOpen}
        projectId={activeChatId}
        assets={projectAssets}
        onClose={() => setAssetsDrawerOpen(false)}
        onAssetsChange={(next) => {
          if (activeChatId) setAssetsForProject(activeChatId, next);
        }}
        onInsertHandle={insertHandleByName}
        onRegenerateAsset={(asset) => {
          if (!asset.sourceStepId || busy || !activeChatId) return;
          const matchingTurn = turns.find((tr) =>
            tr.workflowRun?.steps.some((st) => st.id === asset.sourceStepId),
          );
          if (matchingTurn) {
            send(`Regenerate @${asset.handle} with a refined variation`, turns, undefined, {
              reviseStepId: asset.sourceStepId,
              targetTurnKey: matchingTurn.key,
            });
          } else {
            insertHandleByName(asset.handle);
          }
        }}
        openAddModalTrigger={addAssetModalOpen}
        onCloseAddModalTrigger={() => setAddAssetModalOpen(false)}
      />

      <SkillDetailsModal
        skill={detailSkill}
        isActive={Boolean(detailSkill && activeSkill?.id === detailSkill.id)}
        onClose={() => setDetailSkill(null)}
        onSelectSkill={(skill) => {
          setActiveSkill(skill);
          setSkillRulesExpanded(false);
          if (skill) handleMediaModeChange(skill.mediaType);
          requestAnimationFrame(() => promptRef.current?.focus());
        }}
      />

      <SkillPickerModal
        open={skillModalOpen}
        mediaType={catalogMediaType}
        skills={skillsCatalog}
        activeSkillId={activeSkill?.id}
        onMediaTypeChange={(next) => handleMediaModeChange(next)}
        onClose={() => setSkillModalOpen(false)}
        onSelectSkill={(skill) => {
          setActiveSkill(skill);
          setSkillRulesExpanded(false);
          if (skill) handleMediaModeChange(skill.mediaType);
          requestAnimationFrame(() => promptRef.current?.focus());
        }}
      />

      <TemplateLibraryModal
        open={libraryModalOpen}
        mediaType={catalogMediaType}
        templates={templatesCatalog}
        activeTemplateId={activeTemplate?.id}
        onMediaTypeChange={(next) => handleMediaModeChange(next)}
        onClose={() => setLibraryModalOpen(false)}
        onSelectTemplate={(tpl) => selectTemplate(tpl)}
      />

      {authModalOpen && (
        <AuthModal
          open={authModalOpen}
          reason={authReason}
          pendingPrompt={pendingCreate?.text || prompt}
          initialError={authError}
          onClose={() => {
            setAuthModalOpen(false);
            setPendingCreate(null);
          }}
          onSuccess={(user) => {
            clearRecentsState();
            setRemoteConversations([]);
            setAuthUser(user);
            setAuthModalOpen(false);
            setAuthError(null);
            if (pendingCreate) {
              const next = pendingCreate;
              setPendingCreate(null);
              setStoredActiveChatId(undefined);
              setPrompt((prev) => prev || next.text);
              if (next.overrideAttachment) {
                setAttachment(next.overrideAttachment);
              }
              requestAnimationFrame(() => promptRef.current?.focus());
            } else {
              performNewChat();
            }
            void loadFromSupabase();
            fetch("/api/conversations")
              .then((res) => (res.ok ? res.json() : null))
              .then((convData) => {
                if (Array.isArray(convData?.conversations)) {
                  setRemoteConversations(convData.conversations);
                }
              })
              .catch(() => { });
          }}
        />
      )}

      <BuyCreditsModal
        open={Boolean(authUser && buyCreditsOpen)}
        currentCredits={authUser?.credits ?? 0}
        onClose={() => setBuyCreditsOpen(false)}
        onPaymentVerified={(newBalance, added, packageName) => {
          setAuthUser((prev) => (prev ? { ...prev, credits: newBalance } : prev));
          pushToast({
            tone: "success",
            title: "Credits Added",
            delta: `+${formatCredits(added)} credits`,
            balance: formatCredits(newBalance),
            meta: packageName ? `${packageName} · Razorpay` : "Razorpay Verified",
            message: "Payment successful! Your credits are ready to use.",
          });
        }}
      />

      <UserMediaModal
        open={Boolean(authUser && userMediaModalOpen)}
        onClose={() => setUserMediaModalOpen(false)}
        onSelectForEdit={attachAssetForEdit}
        onSelectForReference={(item) => {
          const nextKind = item.kind === "video" ? "video" : "image";
          handleMediaModeChange(nextKind);
          setAttachment({
            ...item,
            kind: nextKind,
            role: "reference",
          });
          requestAnimationFrame(() => promptRef.current?.focus());
        }}
      />
    </div>
  );
}

function AgentTurn({
  turn,
  themeMode,
  interactive,
  activeStream,
  stopping,
  onStop,
  onEditAsset,
  onPlanNextStep,
  onAnswer,
  onRetry,
}: {
  turn: Turn;
  themeMode: "light" | "dark";
  interactive: boolean;
  activeStream: boolean;
  stopping?: boolean;
  onStop?: () => void;
  onEditAsset: (item: AttachmentItem) => void;
  onPlanNextStep: (
    item: AttachmentItem,
    options: {
      mode: MediaScope;
      role: "edit" | "reference";
      suggestedPrompt: string;
    },
  ) => void;
  onAnswer: (req: AgentInputRequest, answer: AgentAnswer) => void;
  onRetry: () => void;
}) {
  const s = turn.snap;
  const operations = Array.isArray(s?.operations) ? s.operations : [];
  const artifacts = Array.isArray(s?.artifacts) ? s.artifacts : [];
  const pendingInputs = Array.isArray(s?.pendingInputs) ? s.pendingInputs : [];
  const running = operations.filter((o) => o.status === "queued" || o.status === "in_progress");
  const failedOps = operations.filter((o) => o.status === "failed");
  const interruptedBeforeId = !s && !turn.error && !activeStream;
  const errorMsg =
    turn.error ??
    (interruptedBeforeId
      ? "Connection was interrupted before the task started."
      : s && ["failed", "cancelled", "incomplete"].includes(s.status)
        ? s.error?.message ?? `The agent stopped (${s.status}).`
        : undefined);
  const working = !errorMsg && (!s || !isStopped(s));

  return (
    <div className="space-y-3">
      {s?.text && (
        <OpenUIAgentMessage
          text={s.text}
          themeMode={themeMode}
          isStreaming={activeStream}
          hasInteractiveQuestions={pendingInputs.length > 0}
        />
      )}

      {running.map((o) => {
        const pct = o.progress?.total
          ? Math.min(100, Math.round((o.progress.completed / o.progress.total) * 100))
          : null;
        return (
          <div
            key={o.id}
            className="prism-glass space-y-2.5 rounded-3xl p-4 text-sm"
          >
            <div className="flex items-center gap-3">
              <Spinner />
              <span className="font-semibold text-[var(--ink)]">
                {o.progress?.message || `Running ${o.name}…`}
              </span>
              <div className="ml-auto flex items-center gap-2">
                <span className="rounded-full border border-[var(--line)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--violet)]">
                  {pct !== null ? `${pct}%` : o.status === "queued" ? "Queued" : "In progress"}
                </span>
                {activeStream && onStop && (
                  <button
                    type="button"
                    disabled={stopping}
                    onClick={onStop}
                    className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-rose-500 transition hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    <span className="inline-block h-2 w-2 rounded-[1px] bg-current" />
                    <span>{stopping ? "Stopping…" : "Stop"}</span>
                  </button>
                )}
              </div>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
              {pct !== null ? (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#4f46e5] to-[#6366f1] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              ) : (
                <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-to-r from-[#4f46e5] to-[#6366f1]" />
              )}
            </div>
            <div className="prism-skeleton h-40 w-full rounded-2xl border border-[var(--line)]" />
          </div>
        );
      })}
      {working && running.length === 0 && (
        <div className="prism-glass space-y-3 rounded-3xl p-4">
          <div className="flex items-center justify-between gap-2 text-sm font-medium text-[var(--muted)]">
            <span className="flex items-center gap-2">
              <Spinner /> {s ? (s.activity ? `${s.activity}…` : "Thinking…") : "Starting…"}
            </span>
            {activeStream && onStop && (
              <button
                type="button"
                disabled={stopping}
                onClick={onStop}
                className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-rose-500 transition hover:bg-rose-500/20 disabled:opacity-50"
              >
                <span className="inline-block h-2 w-2 rounded-[1px] bg-current" />
                <span>{stopping ? "Stopping…" : "Stop"}</span>
              </button>
            )}
          </div>
          <div className="prism-skeleton h-32 w-full rounded-2xl border border-[var(--line)]" />
        </div>
      )}

      {artifacts.length > 0 && (
        <div className="grid gap-3.5 sm:grid-cols-2">
          {artifacts.flatMap((a) =>
            (Array.isArray(a.files) ? a.files : []).map((f) =>
              f.mode === "edit" && f.sourceAssetId ? (
                <BeforeAfter
                  key={a.id + f.url}
                  beforeUrl={f.sourceUrl || `/api/media/${f.sourceAssetId}`}
                  afterUrl={f.url}
                  mime={f.mime}
                  mediaType={a.mediaType}
                  mediaId={f.mediaId ?? undefined}
                  falUrl={f.falUrl ?? undefined}
                  sourceAssetId={f.sourceAssetId ?? undefined}
                  onEdit={onEditAsset}
                />
              ) : (
                <Tilt3DPanel key={a.id + f.url} maxTilt={4.5} scale={1.015}>
                  <Media
                    url={f.url}
                    mime={f.mime}
                    mediaType={a.mediaType}
                    mediaId={f.mediaId ?? undefined}
                    falUrl={f.falUrl ?? undefined}
                    onEdit={onEditAsset}
                  />
                </Tilt3DPanel>
              ),
            ),
          )}
        </div>
      )}

      {/* Step-by-step Next Planning Card shown below generated images/videos */}
      {interactive &&
        !working &&
        artifacts.length > 0 &&
        (() => {
          const primaryArtifact = artifacts[0];
          const primaryFile = Array.isArray(primaryArtifact?.files)
            ? primaryArtifact.files[0]
            : undefined;
          if (!primaryFile) return null;
          const kind =
            primaryArtifact.mediaType === "video" || primaryFile.mime.startsWith("video/")
              ? "video"
              : "image";
          const baseItem: AttachmentItem = {
            url: primaryFile.url,
            falUrl: primaryFile.falUrl ?? undefined,
            mediaId: primaryFile.mediaId ?? undefined,
            kind,
            role: "reference",
            name: kind === "video" ? "Generated video" : "Generated image",
            mime: primaryFile.mime,
          };

          const steps =
            kind === "image"
              ? [
                  {
                    badge: "Edit",
                    title: "Edit This Image",
                    subtitle: "Modify objects, colors, or details",
                    onClick: () =>
                      onPlanNextStep(baseItem, {
                        mode: "image",
                        role: "edit",
                        suggestedPrompt: "Edit this image to ",
                      }),
                  },
                  {
                    badge: "Video",
                    title: "Animate to Video",
                    subtitle: "Turn this still into smooth motion",
                    onClick: () =>
                      onPlanNextStep(baseItem, {
                        mode: "video",
                        role: "reference",
                        suggestedPrompt:
                          "Animate this image with smooth cinematic camera motion and natural movement.",
                      }),
                  },
                  {
                    badge: "Scene",
                    title: "Plan Next Scene",
                    subtitle: "Continue story with consistent look",
                    onClick: () =>
                      onPlanNextStep(baseItem, {
                        mode: "image",
                        role: "reference",
                        suggestedPrompt:
                          "Create the next scene keeping the exact same subject and visual style: ",
                      }),
                  },
                  {
                    badge: "Restyle",
                    title: "Restyle Lighting",
                    subtitle: "Try golden hour, studio, or neon mood",
                    onClick: () =>
                      onPlanNextStep(baseItem, {
                        mode: "image",
                        role: "edit",
                        suggestedPrompt:
                          "Restyle lighting and mood while keeping the subject intact: ",
                      }),
                  },
                ]
              : [
                  {
                    badge: "Next",
                    title: "Plan Next Scene",
                    subtitle: "Continue the sequence in same style",
                    onClick: () =>
                      onPlanNextStep(baseItem, {
                        mode: "video",
                        role: "reference",
                        suggestedPrompt:
                          "Continue with the next connected scene matching this visual mood and pacing: ",
                      }),
                  },
                  {
                    badge: "Remix",
                    title: "Alternate Motion",
                    subtitle: "Try different camera angle or pacing",
                    onClick: () =>
                      onPlanNextStep(baseItem, {
                        mode: "video",
                        role: "reference",
                        suggestedPrompt:
                          "Create an alternate variation with dynamic camera movement and lighting: ",
                      }),
                  },
                  {
                    badge: "Image",
                    title: "Create Keyframe Still",
                    subtitle: "Generate a crisp companion poster image",
                    onClick: () =>
                      onPlanNextStep(baseItem, {
                        mode: "image",
                        role: "reference",
                        suggestedPrompt:
                          "Create a high-resolution companion keyframe image inspired by this video: ",
                      }),
                  },
                ];

          return (
            <Tilt3DPanel
              maxTilt={3}
              scale={1.005}
              className="studio-3d-next-card animate-spring-pop prism-glass rounded-[24px] p-4"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-2.5">
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-emerald-500">
                    ✓ 1. Planned
                  </span>
                  <span className="text-[var(--muted)]">→</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-emerald-500">
                    ✓ 2. Generated
                  </span>
                  <span className="text-[var(--muted)]">→</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#4f46e5]/15 px-2.5 py-0.5 text-[var(--violet)]">
                    ✦ 3. Plan Next Step
                  </span>
                </div>
                <span className="text-[11px] text-[var(--muted)]">
                  Pick a step to continue seamlessly
                </span>
              </div>

              <div className={`grid gap-2 sm:grid-cols-2 ${steps.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
                {steps.map((st) => (
                  <button
                    key={st.title}
                    type="button"
                    onClick={st.onClick}
                    className="group flex flex-col justify-between rounded-2xl border border-[var(--line)] bg-[var(--surface-subtle)] p-3 text-left transition-all duration-200 hover:-translate-y-1 hover:border-[#4f46e5]/50 hover:bg-[var(--surface)] hover:shadow-[0_14px_26px_-14px_rgba(79,70,229,0.5)]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-[#4f46e5]/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--violet)]">
                          {st.badge}
                        </span>
                        <span className="text-xs text-[var(--muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--violet)]">
                          →
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-bold text-[var(--ink)]">{st.title}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-[var(--muted)]">
                        {st.subtitle}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </Tilt3DPanel>
          );
        })()}

      {failedOps.map((o) => (
        <OpenUICallout
          key={o.id}
          variant="warning"
          title={`Operation failed (${o.name})`}
          description="You can ask the agent to try again."
          themeMode={themeMode}
        />
      ))}

      {pendingInputs.map((req) => (
        <InputCard key={req.id} req={req} themeMode={themeMode} disabled={!interactive} onAnswer={(a) => onAnswer(req, a)} />
      ))}

      {errorMsg && (
        <OpenUICallout
          variant="danger"
          title="Generation could not finish"
          description={errorMsg}
          themeMode={themeMode}
          actionLabel={interactive ? "Retry" : undefined}
          onAction={interactive ? onRetry : undefined}
        />
      )}
    </div>
  );
}

function Media({
  url,
  mime,
  mediaType,
  mediaId,
  falUrl,
  onEdit,
}: {
  url: string;
  mime: string;
  mediaType: string | null;
  mediaId?: string;
  falUrl?: string;
  onEdit?: (item: AttachmentItem) => void;
}) {
  const [downloading, setDownloading] = useState(false);
  const kind = mediaType ?? mime.split("/")[0];
  const box = "animate-spring-pop prism-glass group overflow-hidden rounded-[26px] transition hover:-translate-y-0.5 hover:border-[#4f46e5]/45";

  async function handleDownload() {
    if (downloading) return;
    setDownloading(true);
    try {
      const extFromMime = mime.split("/")[1]?.split(";")[0]?.replace(/[^a-z0-9]/gi, "") || (kind === "video" ? "mp4" : "png");
      const filename = `creative-agent-${Date.now()}.${extFromMime}`;
      const downloadUrl = url.startsWith("/")
        ? url
        : `/api/download?url=${encodeURIComponent(url)}&name=${encodeURIComponent(filename)}`;
      const res = await fetch(downloadUrl);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      window.open(url, "_blank", "noopener,noreferrer");
    } finally {
      setDownloading(false);
    }
  }

  const actionsBar = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-3.5 py-2.5 text-xs">
      <a href={url} target="_blank" rel="noreferrer" className="font-medium text-[var(--muted)] transition hover:text-[var(--violet)]">
        Open ↗
      </a>
      <div className="flex items-center gap-2">
        {onEdit && (kind === "image" || kind === "video") && (
          <button
            type="button"
            onClick={() =>
              onEdit({
                url,
                falUrl,
                mediaId,
                kind,
                role: "edit",
                name: kind === "video" ? "Generated video" : "Generated image",
                mime,
              })
            }
            className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 font-semibold text-[var(--ink)] transition hover:-translate-y-0.5 hover:border-[#4f46e5]/50 hover:text-[var(--violet)]"
          >
            <span>✎ Edit</span>
          </button>
        )}
        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#4f46e5] px-3 py-1 font-semibold text-white shadow-xs transition hover:-translate-y-0.5 hover:bg-[#4338ca] disabled:opacity-50"
        >
          <DownloadIcon className="h-3.5 w-3.5" />
          <span>{downloading ? "Downloading…" : "Download"}</span>
        </button>
      </div>
    </div>
  );

  if (kind === "image") {
    return (
      <div className={box}>
        <img src={url} alt="generated" className="w-full" />
        {actionsBar}
      </div>
    );
  }
  if (kind === "video") return <div className={box}><video src={url} controls loop playsInline className="w-full" />{actionsBar}</div>;
  if (kind === "audio") return <div className={box + " p-3"}><audio src={url} controls className="w-full" />{actionsBar}</div>;
  return <div className={box}>{actionsBar}</div>;
}

function InputCard({ req, themeMode, disabled, onAnswer }: { req: AgentInputRequest; themeMode: "light" | "dark"; disabled: boolean; onAnswer: (a: AgentAnswer) => void }) {
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});

  if (req.kind === "approval") {
    return (
      <OpenUIScope themeMode={themeMode}>
        <Card variant="card" width="full">
          <CardHeader
            title="Approval Required"
            subtitle={req.prompt}
            actions={[
              <Tag key="badge" text="OpenUI" variant="info" size="sm" />,
            ]}
          />
          <Buttons variant="horizontal">
            <Button
              variant="primary"
              size="small"
              disabled={disabled}
              onClick={() => onAnswer({ kind: "approval", decision: "approve" })}
            >
              Approve
            </Button>
            <Button
              variant="secondary"
              size="small"
              disabled={disabled}
              onClick={() => onAnswer({ kind: "approval", decision: "reject" })}
            >
              Reject
            </Button>
          </Buttons>
        </Card>
      </OpenUIScope>
    );
  }

  const toggleMulti = (qid: string, oid: string, checked: boolean) =>
    setPicked((p) => {
      const cur = p[qid] ?? [];
      const next = checked ? (cur.includes(oid) ? cur : [...cur, oid]) : cur.filter((x) => x !== oid);
      return { ...p, [qid]: next };
    });

  const complete = req.questions.every(
    (q) => (picked[q.id]?.length ?? 0) > 0 || (texts[q.id] ?? "").trim().length > 0,
  );

  return (
    <OpenUIScope themeMode={themeMode}>
      <Card variant="card" width="full">
        <CardHeader
          title="Agent Question"
          subtitle={req.prompt || "Select an option or enter your details to continue"}
          actions={[
            <Tag key="badge" text="OpenUI" variant="info" size="sm" />,
          ]}
        />
        <div className="mt-3 space-y-4">
          {req.questions.map((q) => (
            <FormControl key={q.id}>
              <Label required>{q.text}</Label>
              {q.options.length > 0 && (
                q.multiple ? (
                  <CheckBoxGroup variant="card">
                    {q.options.map((o) => (
                      <CheckBoxItem
                        key={o.id}
                        name={`${q.id}-${o.id}`}
                        value={o.id}
                        label={o.label}
                        description={o.description ?? ""}
                        checked={picked[q.id]?.includes(o.id) ?? false}
                        disabled={disabled}
                        onChange={(checked) => toggleMulti(q.id, o.id, checked)}
                      />
                    ))}
                  </CheckBoxGroup>
                ) : (
                  <RadioGroup
                    variant="card"
                    value={picked[q.id]?.[0] ?? ""}
                    disabled={disabled}
                    onValueChange={(val) => setPicked((p) => ({ ...p, [q.id]: [val] }))}
                  >
                    {q.options.map((o) => (
                      <RadioItem
                        key={o.id}
                        value={o.id}
                        label={o.label}
                        description={o.description ?? ""}
                        disabled={disabled}
                      />
                    ))}
                  </RadioGroup>
                )
              )}
              {q.allow_text && (
                <Input
                  disabled={disabled}
                  value={texts[q.id] ?? ""}
                  maxLength={2000}
                  placeholder="Or type your own answer"
                  onChange={(e) => setTexts((t) => ({ ...t, [q.id]: e.target.value }))}
                />
              )}
            </FormControl>
          ))}
          <Buttons variant="horizontal">
            <Button
              variant="primary"
              size="small"
              disabled={disabled || !complete}
              onClick={() =>
                onAnswer({
                  kind: "answers",
                  answers: req.questions.map((q) => ({
                    question_id: q.id,
                    selected_option_ids: picked[q.id] ?? [],
                    ...(q.allow_text && texts[q.id]?.trim() ? { text: texts[q.id].trim() } : {}),
                  })),
                })
              }
            >
              Continue
            </Button>
          </Buttons>
        </div>
      </Card>
    </OpenUIScope>
  );
}

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="M12 4v11m0 0-4-4m4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" strokeLinecap="round" />
    </svg>
  );
}

function PrismIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className}>
      {/* Back prism refraction facets */}
      <path d="M14 3.5 4.5 21.5h19L14 3.5Z" fill="white" fillOpacity="0.14" />
      <path d="M14 3.5 14 21.5h9.5L14 3.5Z" fill="white" fillOpacity="0.18" />
      <path d="M14 3.5 4.5 21.5H14V3.5Z" fill="white" fillOpacity="0.06" />
      {/* Crisp faceted outer & internal ridges */}
      <path
        d="M14 3.5 4.5 21.5h19L14 3.5Z"
        stroke="white"
        strokeWidth="1.65"
        strokeLinejoin="round"
      />
      <path
        d="M14 3.5v10.2m0 0-9.5 7.8m9.5-7.8 9.5 7.8M14 13.7V21.5"
        stroke="white"
        strokeOpacity="0.72"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      {/* Luminous apex sparkle */}
      <path
        d="M14 1.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z"
        fill="#a5f3fc"
      />
    </svg>
  );
}

function SearchIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function SidebarIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 4v16" />
    </svg>
  );
}

function PlusChatIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function TemplateGridIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="8" rx="1.5" />
      <rect x="3" y="13" width="8" height="8" rx="1.5" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" />
    </svg>
  );
}

function LinkIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
    </svg>
  );
}

function ModelSelector({
  mediaType,
  imageModel,
  videoModel,
  onImageChange,
  onVideoChange,
  direction = "down",
  compact = false,
}: {
  mediaType: MediaScope;
  imageModel?: string;
  videoModel?: string;
  onImageChange: (id: string) => void;
  onVideoChange: (id: string) => void;
  direction?: "down" | "up";
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selectedImage = IMAGE_MODELS.find((m) => m.id === imageModel) ?? IMAGE_MODELS[0];
  const selectedVideo = VIDEO_MODELS.find((m) => m.id === videoModel) ?? VIDEO_MODELS[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const splitLabel = (label: string) => {
    const [tier, name] = label.split(" · ");
    return { tier: name ? tier : "Model", name: name ?? label };
  };

  const tierTone = (tier: string) => {
    if (tier === "Fast") return "border-emerald-500/35 bg-emerald-500/10 text-[var(--ink)]";
    if (tier === "Balanced" || tier === "Smooth") return "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]";
    if (tier === "Best" || tier === "Cinematic") return "border-[#4f46e5]/35 bg-[#4f46e5]/12 text-[var(--ink)]";
    return "border-[var(--line)] bg-[var(--surface-subtle)] text-[var(--ink)]";
  };

  const activeKind = mediaType === "video" ? "Video" : "Image";
  const activeName =
    mediaType === "video"
      ? splitLabel(selectedVideo.label).name
      : splitLabel(selectedImage.label).name;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title={mediaType === "video" ? "Select video model" : "Select image model"}
        className={`group flex items-center gap-1.5 rounded-full border backdrop-blur-xl transition-all duration-200 sm:gap-2 ${compact ? "h-8 px-2.5 text-[11px]" : "h-8 px-2.5 text-xs sm:h-9 sm:px-3 sm:text-sm"
          } ${open
            ? "border-[#4f46e5] bg-[var(--surface-strong)] text-[var(--ink)] shadow-md"
            : "border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:-translate-y-0.5 hover:border-[#4f46e5]/45"
          }`}
      >
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${activeKind === "Video"
            ? "bg-slate-400 shadow-[0_0_6px_rgba(148,163,184,0.6)]"
            : "bg-[#4f46e5] shadow-[0_0_6px_rgba(79,70,229,0.55)]"
            }`}
        />
        <span className="max-w-[105px] truncate font-medium min-[420px]:max-w-[140px] sm:max-w-none">{activeName}</span>
        <span className="hidden rounded-full bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--muted)] sm:inline">
          {activeKind}
        </span>
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className={`h-3.5 w-3.5 shrink-0 text-[var(--muted)] transition-transform duration-200 ${open ? "rotate-180 text-[var(--violet)]" : ""}`}
        >
          <path d="m5 7.5 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={mediaType === "video" ? "Video models" : "Image models"}
          className={`prism-glass-strong studio-scroll z-50 max-h-[70vh] overflow-y-auto rounded-2xl p-2 ${direction === "up"
            ? "animate-pop-in absolute left-0 bottom-10 w-[min(20rem,calc(100vw-2.5rem))] sm:left-auto sm:right-0"
            : "animate-pop-down absolute left-0 top-10 w-[min(20rem,calc(100vw-2.5rem))] sm:left-auto sm:right-0 sm:top-11 sm:w-80"
            }`}
        >
          <div className="mb-1.5 px-2 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            {mediaType === "video" ? "Video Models" : "Image Models"}
          </div>

          {mediaType === "image" ? (
            <div className="space-y-1">
              {IMAGE_MODELS.map((m) => {
                const active = m.id === selectedImage.id;
                const { tier, name } = splitLabel(m.label);
                const rate = resolveModelCreditRate(m.id, "image");
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onImageChange(m.id);
                      setOpen(false);
                    }}
                    className={`group/opt flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-all duration-150 ${active
                      ? "bg-[#4f46e5]/12 text-[var(--ink)] ring-1 ring-[#4f46e5]/45"
                      : "text-[var(--ink)] hover:translate-x-0.5 hover:bg-[var(--surface-subtle)]"
                      }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold">{name}</span>
                        <span className={`rounded-full border px-1.5 py-0.5 text-[9px] font-medium ${tierTone(tier)}`}>
                          {tier}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-[var(--muted)]">
                        <span className="truncate">Edit: {m.edit}</span>
                        <span className="shrink-0 font-semibold text-[var(--violet)]">{rate.rateLabel}</span>
                      </div>
                    </div>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] transition ${active
                        ? "bg-[#4f46e5] text-white font-bold"
                        : "border border-[var(--line)] text-transparent group-hover/opt:border-[#4f46e5]/45"
                        }`}
                    >
                      ✓
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-1">
              {VIDEO_MODELS.map((m) => {
                const active = m.id === selectedVideo.id;
                const { tier, name } = splitLabel(m.label);
                const rate = resolveModelCreditRate(m.id, "video");
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onVideoChange(m.id);
                      setOpen(false);
                    }}
                    className={`group/opt flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-all duration-150 ${active
                      ? "bg-[#4f46e5]/12 text-[var(--ink)] ring-1 ring-[#4f46e5]/45"
                      : "text-[var(--ink)] hover:translate-x-0.5 hover:bg-[var(--surface-subtle)]"
                      }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold">{name}</span>
                        <span className={`rounded-full border px-1.5 py-0.5 text-[9px] font-medium ${tierTone(tier)}`}>
                          {tier}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-[var(--muted)]">
                        <span className="truncate">{m.id}</span>
                        <span className="shrink-0 font-semibold text-[var(--violet)]">{rate.rateLabel}</span>
                      </div>
                    </div>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] transition ${active
                        ? "bg-[#4f46e5] text-white font-bold"
                        : "border border-[var(--line)] text-transparent group-hover/opt:border-[#4f46e5]/45"
                        }`}
                    >
                      ✓
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AnimatedPlaceholder({ sentences }: { sentences: readonly string[] }) {
  const [state, setState] = useState<{
    index: number;
    chars: number;
    phase: "typing" | "holding" | "fading";
  }>({ index: 0, chars: 0, phase: "typing" });

  useEffect(() => {
    const current = sentences[state.index] ?? "";

    if (state.phase === "typing") {
      if (state.chars < current.length) {
        const t = setTimeout(
          () => setState((s) => ({ ...s, chars: s.chars + 1 })),
          26,
        );
        return () => clearTimeout(t);
      }
      const t = setTimeout(
        () => setState((s) => ({ ...s, phase: "holding" })),
        2100,
      );
      return () => clearTimeout(t);
    }

    if (state.phase === "holding") {
      const t = setTimeout(
        () => setState((s) => ({ ...s, phase: "fading" })),
        100,
      );
      return () => clearTimeout(t);
    }

    const t = setTimeout(
      () =>
        setState((s) => ({
          index: (s.index + 1) % sentences.length,
          chars: 0,
          phase: "typing",
        })),
      320,
    );
    return () => clearTimeout(t);
  }, [state, sentences]);

  const text = (sentences[state.index] ?? "").slice(0, state.chars);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden px-2 py-1 text-sm text-[var(--muted)] transition-all duration-300 sm:text-[15px] ${state.phase === "fading" ? "opacity-0 -translate-y-1" : "opacity-100 translate-y-0"
        }`}
    >
      <span>{text}</span>
      <span className="ml-0.5 inline-block h-[1.05em] w-[1.5px] translate-y-[2px] animate-pulse rounded-full bg-[var(--violet)]" />
    </div>
  );
}
