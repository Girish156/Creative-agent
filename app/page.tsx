"use client";

import "@openuidev/react-ui/components.css";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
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
  ThemeProvider,
  createTheme,
} from "@openuidev/react-ui";
import type { Snapshot } from "@/lib/fal";
import {
  DEFAULT_MODEL,
  IMAGE_MODELS,
  VIDEO_MODELS,
} from "@/lib/models";
import {
  BUILTIN_IMAGE_TEMPLATES,
  IMAGE_TEMPLATE_CATEGORIES,
  QUICK_IMAGE_CATEGORIES,
  extractMentionHandles,
  type AgentTemplate,
  type ProjectAsset,
  type WorkflowRunRecord,
  type WorkflowStepRecord,
  type WorkflowStreamEvent,
} from "@/lib/templates-types";
import { RenderTemplateIcon, SparklesIcon, Spinner } from "@/app/components/TemplateIcons";
import { TemplateLibraryModal } from "@/app/components/TemplateLibraryModal";
import { TemplateVariablesBar } from "@/app/components/TemplateVariablesBar";
import { MentionAutocomplete } from "@/app/components/MentionAutocomplete";
import { ProjectAssetsDrawer } from "@/app/components/ProjectAssetsDrawer";
import { WorkflowStepTracker } from "@/app/components/WorkflowStepTracker";
import {
  getRecentsServerSnapshot,
  getRecentsSnapshot,
  getActiveChatIdServerSnapshot,
  getActiveChatIdSnapshot,
  getDbStatusServerSnapshot,
  getDbStatusSnapshot,
  loadFromSupabase,
  removeRecent,
  setStoredActiveChatId,
  subscribeActiveChatId,
  subscribeDbStatus,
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
  | { kind: "answer"; responseId: string; inputRequestId: string; answer: AgentAnswer; projectId?: string; turnKey?: string }
  | { kind: "resume"; responseId: string; projectId?: string; turnKey?: string };

const isStopped = (s?: Snapshot) => !!s && (s.phase === "finished" || s.phase === "waiting_for_input");

const PROMPT_HINTS = [
  "Paint a scene with words, attach an image to remix, or choose an image template below…",
  "Turn a brief into a studio portrait, product hero shot, brand logo, poster, or anime art…",
  "Paste a reference URL or type @ to reuse saved characters and products across images…",
] as const;

const openuiAtelierTheme = createTheme({
  background: "rgba(11, 14, 24, 0.92)",
  foreground: "rgba(18, 22, 36, 0.95)",
  interactiveAccentDefault: "#2dd4bf",
  interactiveAccentHover: "#5eead4",
  interactiveAccentPressed: "#14b8a6",
  borderDefault: "rgba(255, 255, 255, 0.1)",
  borderInteractive: "rgba(255, 255, 255, 0.16)",
  borderInteractiveEmphasis: "rgba(45, 212, 191, 0.5)",
  textAccentPrimary: "#042f2e",
});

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
  const dbStatus = useSyncExternalStore(
    subscribeDbStatus,
    getDbStatusSnapshot,
    getDbStatusServerSnapshot,
  );

  const activeChat = useMemo(
    () => (activeChatId ? recents.find((c) => c.id === activeChatId) : undefined),
    [activeChatId, recents],
  );
  const baseTurns = activeChat?.turns ?? EMPTY_TURNS;
  const conversationId = activeChat?.conversationId;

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
  const [busyChats, setBusyChats] = useState<Record<string, boolean>>({});
  const busy = activeChatId ? Boolean(busyChats[activeChatId]) : false;
  const [confirmNewChatOpen, setConfirmNewChatOpen] = useState(false);
  const [model, setModel] = useState<string | undefined>(DEFAULT_MODEL);
  const [videoModel, setVideoModel] = useState<string | undefined>(undefined);

  const [selectedCategory, setSelectedCategory] = useState<string>("All");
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

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const catalogRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const resumedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    void loadFromSupabase();
    let active = true;
    fetch("/api/templates")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.templates) && data.templates.length > 0) setTemplatesCatalog(data.templates);
      })
      .catch(() => {});
    fetch("/api/conversations")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.conversations)) {
          setRemoteConversations(data.conversations);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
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
      .catch(() => {});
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

  async function drive(
    chatId: string,
    baseTurnsList: Turn[],
    baseConvId: string | undefined,
    key: string,
    body: AgentBody,
  ) {
    setBusyChats((m) => ({ ...m, [chatId]: true }));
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
        const res = await fetch("/api/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            attempt === 0
              ? body
              : { kind: "resume", responseId: last!.id, projectId: chatId, turnKey: key },
          ),
        });
        if (!res.ok || !res.body) {
          const msg = await res.json().catch(() => null);
          throw new Error(msg?.error ?? `Request failed (${res.status}).`);
        }
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += value;
          const lines = buf.split("\n");
          buf = lines.pop()!;
          for (const line of lines) {
            if (!line.trim()) continue;
            const event = JSON.parse(line) as WorkflowStreamEvent & { snapshot?: Snapshot; error?: string };
            if ("error" in event && event.error) throw new Error(event.error);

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
      void refreshAssets(chatId);
    } catch (err) {
      commitTurn({ error: err instanceof Error ? err.message : "Something went wrong." });
    } finally {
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
    const responseId = lastTurn?.snap?.id;
    if (!responseId || lastTurn.error || isStopped(lastTurn.snap)) return;
    if (resumedIdsRef.current.has(responseId)) return;

    resumedIdsRef.current.add(responseId);
    const timer = setTimeout(() => {
      void drive(activeChatId, turns, conversationId, lastTurn.key, {
        kind: "resume",
        responseId,
        projectId: activeChatId,
        turnKey: lastTurn.key,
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
    },
  ) {
    const p = (text ?? "").trim();
    if ((!p && !activeTemplate && !extraOptions?.reviseStepId) || busy || uploading) return;

    const key = extraOptions?.targetTurnKey ?? crypto.randomUUID();
    const chatId = activeChatId ?? crypto.randomUUID();
    if (!activeChatId) setStoredActiveChatId(chatId);

    const templateToUse = extraOptions?.reviseStepId ? null : activeTemplate;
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
          t.key === key ? { ...t, error: undefined, clarification: undefined } : t,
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

  function handleSubmitClarification(turn: Turn, answers: Record<string, string>) {
    if (busy || !activeChatId) return;
    send(turn.prompt, turns, turn.attachment, {
      existingRunId: turn.workflowRun?.id,
      clarificationAnswers: answers,
      targetTurnKey: turn.key,
    });
  }

  async function onFile(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      const chatId = activeChatId ?? crypto.randomUUID();
      if (!activeChatId) setStoredActiveChatId(chatId);
      const fd = new FormData();
      fd.append("file", file);
      fd.append("projectId", chatId);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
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
    } catch (err) {
      alert(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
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
    } catch {
      alert("Please enter a valid URL (e.g. https://example.com/image.png).");
    }
  }

  function performNewChat() {
    setConfirmNewChatOpen(false);
    setStoredActiveChatId(undefined);
    setPrompt("");
    setAttachment(undefined);
    setUrlInputOpen(false);
    setUrlDraft("");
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
      setVideoModel(chat.videoModel);
      setModel(undefined);
    } else if (chat.imageModel && IMAGE_MODELS.some((m) => m.id === chat.imageModel)) {
      setModel(chat.imageModel);
      setVideoModel(undefined);
    }
    setPrompt("");
    setAttachment(undefined);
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
      alert(err instanceof Error ? err.message : "Could not open conversation.");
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

  function selectTemplate(tpl: AgentTemplate) {
    setActiveTemplate(tpl);
    const defaults: Record<string, string> = {};
    for (const v of tpl.variables) {
      if (v.defaultValue) defaults[v.key] = v.defaultValue;
    }
    setTemplateVariables(defaults);
    if (tpl.presetConfig?.modelPreference && IMAGE_MODELS.some((m) => m.id === tpl.presetConfig.modelPreference)) {
      setModel(tpl.presetConfig.modelPreference);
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
      selectedCategory === "All"
        ? templatesCatalog
        : templatesCatalog.filter((t) => t.category === selectedCategory),
    [templatesCatalog, selectedCategory],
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
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
            Continuity Assets:
          </span>
          {activeMentionedAssets.map((asset) => (
            <span
              key={asset.id}
              className="inline-flex items-center gap-1 rounded-full border border-teal-400/35 bg-teal-400/12 px-2.5 py-0.5 text-[11px] font-medium text-teal-200"
            >
              <span>@{asset.handle}</span>
              <span className="text-[9px] opacity-75">({asset.assetType})</span>
            </span>
          ))}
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
        <div className="mb-2.5 flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-300 backdrop-blur-md">
          {uploading ? (
            <span className="flex items-center gap-2">
              <Spinner /> Uploading media…
            </span>
          ) : attachment?.kind === "image" ? (
            <>
              <img src={attachment.url} alt="" className="h-9 w-9 rounded-lg object-cover ring-1 ring-white/15" />
              <span className="truncate font-medium">{attachment.name || "Reference image"}</span>
              <button
                type="button"
                onClick={() => setAttachment(undefined)}
                className="ml-auto rounded-md px-1.5 py-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </>
          ) : attachment?.kind === "video" ? (
            <>
              <video
                src={attachment.url}
                muted
                playsInline
                className="h-9 w-14 rounded-lg bg-black object-cover ring-1 ring-white/15"
              />
              <span className="truncate font-medium">{attachment.name || "Reference video"}</span>
              <button
                type="button"
                onClick={() => setAttachment(undefined)}
                className="ml-auto rounded-md px-1.5 py-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </>
          ) : (
            <>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-400/15 text-sky-300">
                <LinkIcon className="h-3.5 w-3.5" />
              </span>
              <span className="truncate font-medium text-sky-200">{attachment?.url}</span>
              <button
                type="button"
                onClick={() => setAttachment(undefined)}
                className="ml-auto rounded-md px-1.5 py-0.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </>
          )}
        </div>
      )}

      {urlInputOpen && (
        <div className="mb-2.5 flex items-center gap-2 rounded-xl border border-white/12 bg-[#0b0e18]/95 p-2 text-xs backdrop-blur-xl">
          <LinkIcon className="ml-1 h-4 w-4 shrink-0 text-sky-300" />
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
            className="flex-1 bg-transparent text-slate-100 placeholder:text-slate-500 outline-none"
          />
          <button
            type="button"
            onClick={attachUrl}
            className="rounded-lg bg-teal-300 px-3 py-1 font-semibold text-slate-950 hover:bg-teal-200"
          >
            Attach
          </button>
          <button
            type="button"
            onClick={() => setUrlInputOpen(false)}
            className="rounded-lg px-2 py-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Luminous gradient outer frame */}
      <div
        className={`group/composer relative rounded-3xl p-[1px] transition-all duration-300 ${
          isLanding
            ? "bg-gradient-to-r from-teal-400/40 via-indigo-400/35 to-rose-400/35 shadow-[0_20px_60px_-20px_rgba(45,212,191,0.28)] focus-within:from-teal-300/75 focus-within:via-sky-400/70 focus-within:to-violet-400/75"
            : "bg-gradient-to-r from-white/15 via-teal-400/20 to-indigo-400/20 focus-within:from-teal-400/55 focus-within:to-indigo-400/55"
        }`}
      >
        <div
          className={`relative rounded-[23px] bg-[#0b0d15]/92 backdrop-blur-2xl ${
            isLanding ? "p-3.5 sm:p-4" : "p-2.5"
          }`}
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
              className="studio-scroll relative z-10 max-h-44 w-full resize-none bg-transparent px-2 py-1 text-sm text-slate-100 placeholder:text-slate-500 outline-none sm:text-[15px]"
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
            <div className="relative flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                title="Upload image or video"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="flex h-8 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 text-xs font-medium text-slate-300 transition hover:border-teal-400/40 hover:bg-teal-400/10 hover:text-white disabled:opacity-40"
              >
                <span className="text-base leading-none">+</span>
                <span className="hidden sm:inline">Media</span>
              </button>

              <button
                type="button"
                title="Attach a reference URL"
                onClick={() => setUrlInputOpen((v) => !v)}
                className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition ${
                  urlInputOpen
                    ? "border-sky-400/50 bg-sky-400/15 text-sky-200"
                    : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-sky-400/40 hover:bg-sky-400/10 hover:text-white"
                }`}
              >
                <LinkIcon className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">URL</span>
              </button>

              <button
                type="button"
                onClick={() => setLibraryModalOpen(true)}
                className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition ${
                  activeTemplate
                    ? "border-indigo-400/50 bg-indigo-400/15 text-indigo-200 shadow-[0_0_20px_-6px_rgba(129,140,248,0.5)]"
                    : "border-white/10 bg-white/[0.04] text-indigo-200 hover:border-indigo-400/45 hover:bg-indigo-400/12"
                }`}
              >
                <TemplateGridIcon className="h-3.5 w-3.5" />
                <span>{activeTemplate ? activeTemplate.title : "Image Templates"}</span>
              </button>

              {activeTemplate && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTemplate(null);
                    setTemplateVariables({});
                  }}
                  title="Clear selected template"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-xs text-slate-400 transition hover:border-rose-400/40 hover:bg-rose-400/10 hover:text-rose-200"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden sm:block">
                <ModelSelector
                  imageModel={model}
                  videoModel={videoModel}
                  onImageChange={(id) => {
                    setModel(id);
                    setVideoModel(undefined);
                  }}
                  onVideoChange={(id) => {
                    setVideoModel(id);
                    setModel(undefined);
                  }}
                  direction={isLanding ? "down" : "up"}
                  compact
                />
              </div>
              <button
                type="submit"
                disabled={busy || uploading || (!(prompt ?? "").trim() && !activeTemplate)}
                title={(prompt ?? "").trim() || activeTemplate ? "Send" : "Type a prompt first"}
                className="sheen-btn flex h-8 items-center gap-1.5 rounded-full bg-gradient-to-r from-teal-300 via-sky-300 to-indigo-300 px-4 text-xs font-semibold text-slate-950 shadow-[0_6px_24px_-6px_rgba(56,189,248,0.65)] transition enabled:hover:scale-[1.03] enabled:hover:brightness-105 enabled:active:translate-y-0.5 enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-30"
              >
                <SparklesIcon className="h-3.5 w-3.5" />
                <span>{busy ? "Creating…" : "Create"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  );

  return (
    <div className="relative flex h-dvh overflow-hidden bg-[#07080d] text-slate-100">
      {/* Ambient Artistic Aurora & Dot Canvas */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="atelier-dots absolute inset-0 opacity-45" />
        <div className="animate-aurora absolute -top-36 left-1/4 h-[420px] w-[420px] rounded-full bg-teal-500/12 blur-[120px]" />
        <div className="animate-aurora-delayed absolute top-1/4 -right-24 h-[460px] w-[460px] rounded-full bg-indigo-500/14 blur-[130px]" />
        <div className="animate-aurora absolute -bottom-32 left-1/3 h-[380px] w-[380px] rounded-full bg-rose-500/10 blur-[130px]" />
      </div>

      {/* New Chat Confirmation Modal while generating */}
      {confirmNewChatOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-new-chat-title"
            className="animate-pop-in w-full max-w-sm rounded-2xl border border-white/14 bg-[#0b0e18]/95 p-5 shadow-2xl backdrop-blur-2xl"
          >
            <h3 id="confirm-new-chat-title" className="text-sm font-semibold text-white">
              Are you sure you want to open a new chat?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Your current generation is still running and will finish safely in Recents, or you can stay in this chat.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmNewChatOpen(false)}
                className="rounded-xl border border-white/12 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
              >
                No, stay here
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmNewChatOpen(false);
                  performNewChat();
                }}
                className="rounded-xl bg-gradient-to-r from-teal-300 to-sky-300 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:brightness-105"
              >
                Yes, open new chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile backdrop only when explicitly opened on < md */}
      {mobileSidebarOpen && (
        <div
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs md:hidden"
        />
      )}

      {/* Left Sidebar: Floating Atelier Recents Rail */}
      <aside
        className={`flex shrink-0 flex-col overflow-hidden transition-all duration-300 ${
          mobileSidebarOpen
            ? "fixed inset-y-0 left-0 z-40 w-68 p-2.5 md:static md:z-20 md:pr-0"
            : "hidden md:flex md:static md:z-20"
        } ${
          sidebarOpen ? "md:w-68 md:p-2.5 md:pr-0" : "md:w-16 md:p-2.5 md:pr-0"
        }`}
      >
        <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03] backdrop-blur-2xl">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-3 py-3">
            {sidebarOpen && (
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400/25 via-sky-400/20 to-indigo-400/30 ring-1 ring-white/15 text-teal-200">
                  <PrismIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <span className="block truncate text-xs font-semibold tracking-wide text-white">
                    Creative Agent
                  </span>
                  <span className="block text-[10px] tracking-widest uppercase text-teal-300/75">
                    Atelier
                  </span>
                </div>
              </div>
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
                  className={`rounded-lg p-1.5 transition ${
                    searchOpen
                      ? "bg-teal-400/15 text-teal-200"
                      : "text-slate-400 hover:bg-white/[0.06] hover:text-white"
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
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
              >
                <SidebarIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          {sidebarOpen ? (
            <div className="flex flex-1 flex-col overflow-hidden p-2.5">
              {searchOpen && (
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter creations…"
                  className="mb-2.5 w-full rounded-xl border border-white/10 bg-black/35 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 outline-none focus:border-teal-400/50"
                />
              )}

              <button
                type="button"
                onClick={newChat}
                className={`group flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition ${
                  !activeChatId
                    ? "bg-gradient-to-r from-teal-400/20 via-sky-400/15 to-indigo-400/15 text-white ring-1 ring-teal-300/35 shadow-[0_6px_24px_-10px_rgba(45,212,191,0.5)]"
                    : "border border-white/[0.07] bg-white/[0.03] text-slate-300 hover:bg-white/[0.07] hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2">
                  <PlusChatIcon className="h-4 w-4 text-teal-300" />
                  <span>New Canvas</span>
                </span>
                <span className="text-[10px] text-teal-300/80 opacity-80 group-hover:opacity-100">✦</span>
              </button>

              <div className="mt-4 mb-2 flex items-center justify-between px-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                  Recents
                </span>
                {mergedHistory.length > 0 && (
                  <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-slate-400">
                    {mergedHistory.length}
                  </span>
                )}
              </div>

              {mergedHistory.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
                  <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-gradient-to-br from-teal-500/10 to-indigo-500/10 text-teal-300/80">
                    <SparklesIcon className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-medium text-slate-400">
                    {searchQuery ? "No matching sessions" : "Canvas history is clear"}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600">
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
                          className={`group relative flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs transition-all duration-200 ${
                            isActive
                              ? "bg-white/[0.09] text-white ring-1 ring-white/15 shadow-[0_6px_20px_-10px_rgba(45,212,191,0.4)]"
                              : "text-slate-400 hover:translate-x-0.5 hover:bg-white/[0.05] hover:text-slate-200"
                          }`}
                        >
                          {isActive && (
                            <span className="h-5 w-1 shrink-0 rounded-full bg-gradient-to-b from-teal-300 to-indigo-400" />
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
                                  className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-teal-300"
                                />
                              )}
                              <span className="truncate font-medium">{chat.title}</span>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500">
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
                            className="rounded-md p-1 text-slate-500 opacity-0 transition hover:bg-white/10 hover:text-rose-300 group-hover:opacity-100"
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
                        className={`group relative flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs transition-all duration-200 ${
                          isActive
                            ? "bg-white/[0.09] text-white ring-1 ring-white/15"
                            : "text-slate-400 hover:translate-x-0.5 hover:bg-white/[0.05] hover:text-slate-200"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => openRemoteConversation(remote)}
                          disabled={isLoading}
                          className="min-w-0 flex-1 text-left disabled:opacity-50"
                        >
                          <div className="truncate font-medium">{remote.title}</div>
                          <div className="mt-0.5 text-[10px] text-slate-500">
                            {isLoading ? "Loading…" : "Cloud session"}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {dbStatus.loaded && (
                <div className="mt-2.5 border-t border-white/[0.06] pt-2.5 px-1">
                  {dbStatus.configured ? (
                    <div
                      title={dbStatus.error || "Connected to Supabase Postgres"}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px] ${
                        dbStatus.error
                          ? "border-amber-400/25 bg-amber-400/10 text-amber-200"
                          : "border-emerald-400/20 bg-emerald-400/10 text-emerald-200/90"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          dbStatus.error ? "bg-amber-300" : "bg-emerald-400"
                        }`}
                      />
                      <span className="truncate">
                        {dbStatus.error ? "Supabase schema needed" : "Supabase connected"}
                      </span>
                    </div>
                  ) : (
                    <div
                      title="Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or NEXT_PUBLIC_SUPABASE_ANON_KEY) to .env.local"
                      className="flex items-center gap-2 rounded-xl border border-amber-400/25 bg-amber-400/10 px-2.5 py-1.5 text-[11px] text-amber-200"
                    >
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />
                      <span className="truncate">Add Supabase keys to .env.local</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="hidden flex-1 flex-col items-center gap-2 py-3 md:flex">
              <button
                type="button"
                onClick={newChat}
                title="New Canvas"
                className="rounded-xl border border-white/10 bg-teal-400/10 p-2 text-teal-300 transition hover:bg-teal-400/20"
              >
                <PlusChatIcon className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="relative z-30 flex items-center justify-between border-b border-white/[0.06] bg-[#07080d]/60 px-4 py-3 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              title="Open recents"
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-300 hover:bg-white/[0.08] hover:text-white md:hidden"
            >
              <SidebarIcon className="h-4 w-4" />
            </button>
            <h1 className="text-sm font-semibold tracking-wide text-slate-100 sm:text-base">
              Creative Agent
            </h1>
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300 sm:inline-flex">
              <span className={`h-1.5 w-1.5 rounded-full ${busy ? "animate-ping bg-sky-300" : "bg-emerald-400"}`} />
              {busy ? "Generating" : "Studio Ready"}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <ModelSelector
              imageModel={model}
              videoModel={videoModel}
              onImageChange={(id) => {
                setModel(id);
                setVideoModel(undefined);
              }}
              onVideoChange={(id) => {
                setVideoModel(id);
                setModel(undefined);
              }}
            />
            <button
              type="button"
              onClick={newChat}
              className="sheen-btn flex h-9 items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3.5 text-xs font-medium text-slate-100 backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-300/45 hover:bg-white/[0.1] hover:shadow-[0_10px_28px_-10px_rgba(45,212,191,0.45)] active:translate-y-0 sm:text-sm"
            >
              <PlusChatIcon className="h-3.5 w-3.5 text-teal-300" />
              <span>New chat</span>
            </button>
          </div>
        </header>

        <main ref={mainRef} className="studio-scroll flex-1 overflow-y-auto">
          {turns.length === 0 ? (
            <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
              {/* Editorial Studio Hero */}
              <div className="relative pb-7 text-center">
                <div className="relative mb-3 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1.5 text-[11px] font-medium text-slate-200 backdrop-blur-md shadow-[0_8px_30px_-12px_rgba(45,212,191,0.35)]">
                  <SparklesIcon className="h-3.5 w-3.5 text-teal-300" />
                  <span>Visual Direction · Image &amp; Video Atelier</span>
                </div>
                <h2 className="relative text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                  What do you want to{" "}
                  <span className="animate-gradient-flow bg-gradient-to-r from-teal-300 via-sky-300 to-indigo-300 bg-clip-text text-transparent">
                    create
                  </span>
                  ?
                </h2>
                <p className="relative mx-auto mt-2.5 max-w-xl text-sm text-slate-400">
                  Describe an image or video, upload media or paste a URL to reference—then refine everything in follow-ups.
                </p>
              </div>

              {chatBoxForm(true)}

              {/* Quick Image Category Pills below Chat Box */}
              <div className="mx-auto mt-5 flex max-w-3xl flex-wrap items-center justify-center gap-2">
                {QUICK_IMAGE_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(active ? "All" : cat);
                        catalogRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                      }}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                        active
                          ? "border-teal-400/60 bg-teal-400/15 text-teal-200 shadow-[0_0_20px_-6px_rgba(45,212,191,0.5)]"
                          : "border-white/[0.08] bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setLibraryModalOpen(true)}
                  className="rounded-full border border-indigo-400/35 bg-indigo-400/12 px-3.5 py-1.5 text-xs font-medium text-indigo-200 transition hover:bg-indigo-400/20 hover:text-white"
                >
                  All Image Templates ↗
                </button>
              </div>

              {/* Image Templates Showcase below Chat Box */}
              <section ref={catalogRef} className="mt-12">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="inline-flex items-center gap-2 rounded-2xl border border-indigo-300/30 bg-gradient-to-r from-indigo-400/15 to-teal-400/15 px-4 py-1.5 text-xs font-semibold text-white">
                      <TemplateGridIcon className="h-3.5 w-3.5 text-indigo-200" />
                      <span>Image Templates</span>
                      <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-200">
                        {filteredTemplates.length}
                      </span>
                    </div>
                  </div>

                  {/* Category Filter Chips */}
                  <div className="studio-scroll flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                    {IMAGE_TEMPLATE_CATEGORIES.map((cat) => {
                      const active = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={`shrink-0 rounded-lg px-2.5 py-1 font-medium transition ${
                            active
                              ? "bg-white/[0.1] text-teal-200 ring-1 ring-white/15"
                              : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Editorial Divider Title */}
                <div className="mt-6 mb-5 flex items-center gap-3">
                  <span className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-400">
                    Curated Image Presets
                  </span>
                  <div className="h-px flex-1 bg-gradient-to-r from-white/12 via-white/[0.05] to-transparent" />
                  <span className="text-xs text-slate-500">
                    {selectedCategory === "All" ? "Portraits, Products, Logos, Posters, Art & Restyles" : selectedCategory}
                  </span>
                </div>

                {/* Image Templates Cards Grid */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {filteredTemplates.map((tpl) => {
                    const isSelected = activeTemplate?.id === tpl.id;
                    return (
                      <div
                        key={`${selectedCategory}-${tpl.id}`}
                        onClick={() => selectTemplate(tpl)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            selectTemplate(tpl);
                          }
                        }}
                        className={`group relative cursor-pointer overflow-hidden rounded-2xl border bg-white/[0.025] backdrop-blur-md transition-all duration-200 hover:-translate-y-1 ${
                          isSelected
                            ? "border-indigo-400/75 shadow-[0_18px_44px_-14px_rgba(129,140,248,0.5)]"
                            : "border-white/[0.08] hover:border-indigo-300/45 hover:shadow-[0_20px_44px_-16px_rgba(129,140,248,0.34)]"
                        }`}
                      >
                        <div className={`relative h-32 overflow-hidden bg-gradient-to-br ${tpl.gradient} p-3.5 flex flex-col justify-between`}>
                          <div className="pointer-events-none absolute -right-5 -top-5 h-24 w-24 rounded-full bg-indigo-300/18 blur-xl transition duration-500 group-hover:scale-125" />
                          <div className="pointer-events-none absolute right-4 bottom-2 h-14 w-14 rotate-12 rounded-xl border border-white/[0.1] transition duration-500 group-hover:rotate-45" />

                          <div className="relative z-10 flex items-center justify-between">
                            <span className="rounded-full border border-white/15 bg-black/35 px-2.5 py-0.5 text-[10px] font-medium text-slate-200 backdrop-blur-md">
                              {tpl.badge}
                            </span>
                            <span className="sheen-btn rounded-full bg-gradient-to-r from-teal-300 to-indigo-300 px-2.5 py-0.5 text-[10px] font-semibold text-slate-950 opacity-0 shadow-md transition group-hover:opacity-100">
                              Use Template
                            </span>
                          </div>

                          <div className="relative z-10 flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/35 text-indigo-200 backdrop-blur-md transition duration-300 group-hover:scale-105">
                              <RenderTemplateIcon icon={tpl.icon} className="h-4 w-4" />
                            </div>
                            <span className="text-[11px] font-medium text-slate-300/90">
                              {tpl.category}
                            </span>
                          </div>
                        </div>

                        <div className="p-4">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-semibold text-sm text-slate-100 transition group-hover:text-indigo-200">
                              {tpl.title}
                            </h4>
                            <span className="text-[11px] text-slate-500 transition group-hover:text-indigo-300">
                              {tpl.presetConfig?.aspectRatio || "Image"}
                            </span>
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
                            {tpl.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
              {turns.map((t, i) => {
                const mediaAtt = t.attachment ?? (t.imageUrl ? { url: t.imageUrl, kind: "image" as const } : undefined);
                return (
                  <div key={t.key} className="animate-fade-up space-y-3">
                    <div className="ml-auto w-fit max-w-[85%] rounded-2xl border border-white/10 bg-gradient-to-br from-indigo-500/20 via-sky-500/10 to-teal-500/15 px-4 py-2.5 backdrop-blur-md">
                      {mediaAtt?.kind === "image" && (
                        <img
                          src={mediaAtt.url}
                          alt="reference"
                          className="mb-2 max-h-40 rounded-xl ring-1 ring-white/15"
                        />
                      )}
                      {mediaAtt?.kind === "video" && (
                        <video
                          src={mediaAtt.url}
                          controls
                          playsInline
                          className="mb-2 max-h-44 rounded-xl ring-1 ring-white/15"
                        />
                      )}
                      {mediaAtt?.kind === "url" && (
                        <a
                          href={mediaAtt.url}
                          target="_blank"
                          rel="noreferrer"
                          className="mb-2 inline-flex items-center gap-1.5 rounded-lg border border-sky-400/25 bg-sky-400/10 px-2.5 py-1 text-xs text-sky-200 hover:bg-sky-400/20"
                        >
                          <LinkIcon className="h-3 w-3" />
                          <span className="max-w-[260px] truncate">{mediaAtt.url}</span>
                        </a>
                      )}
                      <p className="whitespace-pre-wrap text-sm sm:text-[15px]">{t.prompt}</p>
                    </div>
                    {t.workflowRun && (
                      <WorkflowStepTracker
                        run={t.workflowRun}
                        clarification={t.clarification}
                        interactive={i === turns.length - 1 && !busy}
                        busy={busy}
                        onSubmitClarification={(answers) => handleSubmitClarification(t, answers)}
                        onReviseStep={(step, instruction) => handleReviseStep(t, step, instruction)}
                        onInsertAssetHandle={insertHandleByName}
                      />
                    )}
                    <AgentTurn
                      turn={t}
                      interactive={i === turns.length - 1 && !busy}
                      activeStream={i === turns.length - 1 && busy}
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
          <footer className="border-t border-white/[0.06] bg-[#07080d]/70 p-3 backdrop-blur-xl">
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

      <TemplateLibraryModal
        open={libraryModalOpen}
        templates={templatesCatalog}
        activeTemplateId={activeTemplate?.id}
        onClose={() => setLibraryModalOpen(false)}
        onSelectTemplate={(tpl) => selectTemplate(tpl)}
      />
    </div>
  );
}

function AgentTurn({
  turn,
  interactive,
  activeStream,
  onAnswer,
  onRetry,
}: {
  turn: Turn;
  interactive: boolean;
  activeStream: boolean;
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
      {s?.text && <p className="whitespace-pre-wrap text-slate-200">{s.text}</p>}

      {running.map((o) => {
        const pct = o.progress?.total
          ? Math.min(100, Math.round((o.progress.completed / o.progress.total) * 100))
          : null;
        return (
          <div
            key={o.id}
            className="space-y-2 rounded-2xl border border-teal-400/20 bg-white/[0.03] p-3.5 text-sm backdrop-blur-md"
          >
            <div className="flex items-center gap-3">
              <Spinner />
              <span className="font-medium text-slate-100">
                {o.progress?.message || `Running ${o.name}…`}
              </span>
              <span className="ml-auto rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-teal-200">
                {pct !== null ? `${pct}%` : o.status === "queued" ? "Queued" : "In progress"}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
              {pct !== null ? (
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-300 via-sky-300 to-indigo-300 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              ) : (
                <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-to-r from-teal-300/70 to-indigo-300/70" />
              )}
            </div>
          </div>
        );
      })}
      {working && running.length === 0 && (
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Spinner /> {s ? (s.activity ? `${s.activity}…` : "Thinking…") : "Starting…"}
        </div>
      )}

      {artifacts.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {artifacts.flatMap((a) =>
            (Array.isArray(a.files) ? a.files : []).map((f) => (
              <Media key={a.id + f.url} url={f.url} mime={f.mime} mediaType={a.mediaType} />
            )),
          )}
        </div>
      )}

      {failedOps.map((o) => (
        <p key={o.id} className="text-sm text-amber-300">⚠ {o.name} failed. You can ask the agent to try again.</p>
      ))}

      {pendingInputs.map((req) => (
        <InputCard key={req.id} req={req} disabled={!interactive} onAnswer={(a) => onAnswer(req, a)} />
      ))}

      {errorMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-950/30 p-3 text-sm text-rose-200">
          <span>{errorMsg}</span>
          {interactive && (
            <button onClick={onRetry} className="shrink-0 rounded-lg border border-rose-400/40 px-3 py-1 hover:bg-rose-500/20">Retry</button>
          )}
        </div>
      )}
    </div>
  );
}

function Media({ url, mime, mediaType }: { url: string; mime: string; mediaType: string | null }) {
  const [downloading, setDownloading] = useState(false);
  const kind = mediaType ?? mime.split("/")[0];
  const box = "group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-md transition hover:border-teal-300/40 hover:shadow-[0_18px_40px_-14px_rgba(45,212,191,0.3)]";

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
    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
      <a href={url} target="_blank" rel="noreferrer" className="text-slate-400 transition hover:text-teal-200">
        Open ↗
      </a>
      <button
        type="button"
        onClick={handleDownload}
        disabled={downloading}
        className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/35 bg-teal-400/12 px-3 py-1 font-medium text-teal-200 transition hover:border-teal-300/60 hover:bg-teal-300 hover:text-slate-950 disabled:opacity-50"
      >
        <DownloadIcon className="h-3.5 w-3.5" />
        <span>{downloading ? "Downloading…" : "Download"}</span>
      </button>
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

function InputCard({ req, disabled, onAnswer }: { req: AgentInputRequest; disabled: boolean; onAnswer: (a: AgentAnswer) => void }) {
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});

  if (req.kind === "approval") {
    return (
      <div className="openui-scope">
        <ThemeProvider mode="dark" darkTheme={openuiAtelierTheme} cssSelector=".openui-scope">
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
        </ThemeProvider>
      </div>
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
    <div className="openui-scope">
      <ThemeProvider mode="dark" darkTheme={openuiAtelierTheme} cssSelector=".openui-scope">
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
      </ThemeProvider>
    </div>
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
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="M12 3 3 18h18L12 3Z" />
      <path d="M12 3v15M12 12l9 6M12 12l-9 6" opacity="0.6" />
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
  imageModel,
  videoModel,
  onImageChange,
  onVideoChange,
  direction = "down",
  compact = false,
}: {
  imageModel?: string;
  videoModel?: string;
  onImageChange: (id: string) => void;
  onVideoChange: (id: string) => void;
  direction?: "down" | "up";
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"image" | "video">(
    videoModel && !imageModel ? "video" : "image",
  );
  const rootRef = useRef<HTMLDivElement>(null);

  const selectedImage = IMAGE_MODELS.find((m) => m.id === imageModel) ?? null;
  const selectedVideo = VIDEO_MODELS.find((m) => m.id === videoModel) ?? null;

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
    if (tier === "Fast") return "border-teal-400/30 bg-teal-400/12 text-teal-200";
    if (tier === "Balanced" || tier === "Smooth") return "border-sky-400/30 bg-sky-400/12 text-sky-200";
    if (tier === "Best" || tier === "Cinematic") return "border-indigo-400/35 bg-indigo-400/15 text-indigo-200";
    return "border-rose-400/30 bg-rose-400/12 text-rose-200";
  };

  const activeKind = selectedVideo && !selectedImage ? "Video" : selectedImage ? "Image" : null;
  const activeName = selectedImage
    ? splitLabel(selectedImage.label).name
    : selectedVideo
      ? splitLabel(selectedVideo.label).name
      : "Select model";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setTab(videoModel && !imageModel ? "video" : "image");
          setOpen((v) => !v);
        }}
        aria-expanded={open}
        aria-haspopup="listbox"
        title="Select image or video model"
        className={`group flex items-center gap-2 rounded-full border backdrop-blur-xl transition-all duration-200 ${
          compact ? "h-8 px-2.5 text-[11px]" : "h-9 px-3 text-xs sm:text-sm"
        } ${
          open
            ? "border-teal-400/60 bg-white/[0.09] text-white shadow-[0_0_24px_-6px_rgba(45,212,191,0.55)]"
            : "border-white/12 bg-white/[0.04] text-slate-200 hover:-translate-y-0.5 hover:border-teal-300/40 hover:bg-white/[0.08] hover:text-white"
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            activeKind === "Video"
              ? "bg-indigo-300 shadow-[0_0_8px_rgba(129,140,248,0.8)]"
              : "bg-teal-300 shadow-[0_0_8px_rgba(45,212,191,0.8)]"
          }`}
        />
        <span className="max-w-[170px] truncate font-medium sm:max-w-none">{activeName}</span>
        {activeKind && (
          <span className="hidden rounded-full bg-white/[0.08] px-1.5 py-0.5 text-[9px] uppercase tracking-wider text-slate-300 sm:inline">
            {activeKind}
          </span>
        )}
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${open ? "rotate-180 text-teal-300" : ""}`}
        >
          <path d="m5 7.5 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Image and video models"
          className={`studio-scroll absolute right-0 z-50 max-h-[70vh] w-80 overflow-y-auto rounded-2xl border border-white/14 bg-[#0b0e18]/95 p-2 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.88),0_0_32px_-12px_rgba(45,212,191,0.3)] backdrop-blur-2xl ${
            direction === "up" ? "animate-pop-in bottom-10" : "animate-pop-down top-11"
          }`}
        >
          <div className="mb-2 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
            <button
              type="button"
              onClick={() => setTab("image")}
              className={`rounded-lg py-1 text-xs font-medium transition ${
                tab === "image"
                  ? "bg-teal-400/20 text-teal-100 ring-1 ring-teal-300/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Image Model
            </button>
            <button
              type="button"
              onClick={() => setTab("video")}
              className={`rounded-lg py-1 text-xs font-medium transition ${
                tab === "video"
                  ? "bg-indigo-400/20 text-indigo-100 ring-1 ring-indigo-300/40"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Video Model
            </button>
          </div>

          {tab === "image" ? (
            <div className="space-y-1">
              {IMAGE_MODELS.map((m) => {
                const active = m.id === selectedImage?.id;
                const { tier, name } = splitLabel(m.label);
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
                    className={`group/opt flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-all duration-150 ${
                      active
                        ? "bg-gradient-to-r from-teal-400/18 via-sky-400/12 to-indigo-400/15 text-white ring-1 ring-teal-300/40"
                        : "text-slate-300 hover:translate-x-0.5 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold">{name}</span>
                        <span className={`rounded-full border px-1.5 py-0.5 text-[9px] font-medium ${tierTone(tier)}`}>
                          {tier}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-slate-400">
                        Edit engine: {m.edit}
                      </div>
                    </div>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] transition ${
                        active
                          ? "bg-teal-300 text-slate-950 font-bold"
                          : "border border-white/10 text-transparent group-hover/opt:border-white/25"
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
                const active = m.id === selectedVideo?.id;
                const { tier, name } = splitLabel(m.label);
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
                    className={`group/opt flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-all duration-150 ${
                      active
                        ? "bg-gradient-to-r from-indigo-400/20 via-sky-400/12 to-teal-400/15 text-white ring-1 ring-indigo-300/40"
                        : "text-slate-300 hover:translate-x-0.5 hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold">{name}</span>
                        <span className={`rounded-full border px-1.5 py-0.5 text-[9px] font-medium ${tierTone(tier)}`}>
                          {tier}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[10px] text-slate-400">{m.id}</div>
                    </div>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] transition ${
                        active
                          ? "bg-indigo-300 text-slate-950 font-bold"
                          : "border border-white/10 text-transparent group-hover/opt:border-white/25"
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
      className={`pointer-events-none absolute inset-0 overflow-hidden px-2 py-1 text-sm text-slate-500 transition-all duration-300 sm:text-[15px] ${
        state.phase === "fading" ? "opacity-0 -translate-y-1" : "opacity-100 translate-y-0"
      }`}
    >
      <span>{text}</span>
      <span className="ml-0.5 inline-block h-[1.05em] w-[1.5px] translate-y-[2px] animate-pulse rounded-full bg-teal-300/75" />
    </div>
  );
}
