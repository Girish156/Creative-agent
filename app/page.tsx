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
  DEFAULT_VIDEO_MODEL,
  IMAGE_MODELS,
  VIDEO_MODELS,
} from "@/lib/models";
import {
  CATEGORIES,
  SKILLS,
  TEMPLATES,
  getRecentsServerSnapshot,
  getRecentsSnapshot,
  getSavedSkillsServerSnapshot,
  getSavedSkillsSnapshot,
  getActiveChatIdServerSnapshot,
  getActiveChatIdSnapshot,
  getDbStatusServerSnapshot,
  getDbStatusSnapshot,
  loadFromSupabase,
  removeCustomSkill,
  removeRecent,
  saveCustomSkill,
  setStoredActiveChatId,
  subscribeActiveChatId,
  subscribeDbStatus,
  subscribeRecents,
  subscribeSavedSkills,
  upsertRecent,
  type AttachmentItem,
  type CatalogIcon,
  type RecentChat,
  type SkillItem,
  type StoredTurn,
  type TemplateItem,
} from "@/lib/catalog";

type Turn = StoredTurn;
type RemoteConversation = { id: string; conversationId: string; title: string };
type AgentBody =
  | {
      kind: "message";
      prompt: string;
      conversationId?: string;
      imageUrl?: string;
      attachment?: AttachmentItem;
      model?: string;
      videoModel?: string;
    }
  | { kind: "answer"; responseId: string; inputRequestId: string; answer: AgentAnswer }
  | { kind: "resume"; responseId: string };

const isStopped = (s?: Snapshot) => !!s && (s.phase === "finished" || s.phase === "waiting_for_input");

const PROMPT_HINTS = [
  "Paint a scene with words, attach an image or video to remix, or choose a skill below…",
  "Turn a brief into a studio product shot, cinematic video clip, ad poster, or logo…",
  "Paste a reference URL or upload media to direct lighting, motion, and new styles…",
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
  const savedSkills = useSyncExternalStore(
    subscribeSavedSkills,
    getSavedSkillsSnapshot,
    getSavedSkillsServerSnapshot,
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
  const turns = activeChat?.turns ?? EMPTY_TURNS;
  const conversationId = activeChat?.conversationId;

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
  const [model, setModel] = useState<string>(DEFAULT_MODEL);
  const [videoModel, setVideoModel] = useState<string>(DEFAULT_VIDEO_MODEL);

  const [libraryTab, setLibraryTab] = useState<"skills" | "templates">("skills");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [activeSkill, setActiveSkill] = useState<SkillItem | null>(null);
  const [skillMenuOpen, setSkillMenuOpen] = useState(false);

  const [saveSkillOpen, setSaveSkillOpen] = useState(false);
  const [skillTitleDraft, setSkillTitleDraft] = useState("");
  const [skillCategoryDraft, setSkillCategoryDraft] = useState<string>("Creative Tools");
  const [skillPromptDraft, setSkillPromptDraft] = useState("");

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const catalogRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const skillMenuRef = useRef<HTMLDivElement>(null);
  const resumedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    void loadFromSupabase();
    let active = true;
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
    if (!skillMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!skillMenuRef.current?.contains(e.target as Node)) setSkillMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSkillMenuOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [skillMenuOpen]);

  useEffect(() => {
    if (turns.length > 0) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [turns]);

  async function drive(
    chatId: string,
    baseTurns: Turn[],
    baseConvId: string | undefined,
    key: string,
    body: AgentBody,
  ) {
    setBusyChats((m) => ({ ...m, [chatId]: true }));
    let last: Snapshot | undefined;
    let currentTurns = baseTurns;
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
          body: JSON.stringify(attempt === 0 ? body : { kind: "resume", responseId: last!.id }),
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
            const msg = JSON.parse(line) as { snapshot?: Snapshot; error?: string };
            if (msg.error) throw new Error(msg.error);
            if (msg.snapshot) {
              last = msg.snapshot;
              resumedIdsRef.current.add(msg.snapshot.id);
              commitTurn({ snap: msg.snapshot, error: undefined }, msg.snapshot.conversationId);
            }
          }
        }
        if (!last || isStopped(last)) break;
      }
      if (last && !isStopped(last)) {
        throw new Error("Lost connection to the agent. Please retry.");
      }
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
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [activeChatId, busyChats, conversationId, turns]);

  function send(
    text = prompt ?? "",
    baseTurns = turns,
    overrideSkill?: SkillItem | null,
    overrideAttachment = attachment,
  ) {
    const p = (text ?? "").trim();
    if (!p || busy || uploading) return;
    const key = crypto.randomUUID();
    const chatId = activeChatId ?? crypto.randomUUID();
    if (!activeChatId) setStoredActiveChatId(chatId);
    const skillToUse = overrideSkill === undefined ? activeSkill : overrideSkill;
    const finalPrompt =
      skillToUse && !p.startsWith(skillToUse.promptPrefix)
        ? `${skillToUse.promptPrefix}: ${p}`
        : p;
    const activeAttachment = overrideAttachment;
    const nextTurns: Turn[] = [
      ...baseTurns,
      {
        key,
        prompt: p,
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
    setPrompt("");
    setAttachment(undefined);
    setUrlInputOpen(false);
    setUrlDraft("");
    setSkillMenuOpen(false);
    void drive(chatId, nextTurns, conversationId, key, {
      kind: "message",
      prompt: finalPrompt,
      conversationId,
      imageUrl: activeAttachment?.kind === "image" ? activeAttachment.url : undefined,
      attachment: activeAttachment,
      model,
      videoModel,
    });
  }

  async function onFile(file?: File) {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAttachment({
        url: data.url,
        kind: data.kind === "video" ? "video" : "image",
        name: file.name,
        mime: data.mime || file.type,
      });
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
    setActiveSkill(null);
    setSkillMenuOpen(false);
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
    if (chat.imageModel && IMAGE_MODELS.some((m) => m.id === chat.imageModel)) {
      setModel(chat.imageModel);
    }
    if (chat.videoModel && VIDEO_MODELS.some((m) => m.id === chat.videoModel)) {
      setVideoModel(chat.videoModel);
    }
    setPrompt("");
    setAttachment(undefined);
    setSkillMenuOpen(false);
    setMobileSidebarOpen(false);
  }

  async function openRemoteConversation(remote: RemoteConversation) {
    setLoadingRemoteId(remote.id);
    setSkillMenuOpen(false);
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

  function applySkill(skill: SkillItem) {
    setActiveSkill(skill);
    setSkillMenuOpen(false);
    const currentPrompt = (prompt ?? "").trim();
    const nextStarter = skill.starterPrompt ?? skill.promptPrefix ?? "";
    if (!currentPrompt || allSkills.some((s) => s.starterPrompt === currentPrompt)) {
      setPrompt(nextStarter);
    }
    promptRef.current?.focus();
  }

  function runSkill(skill: SkillItem) {
    setActiveSkill(skill);
    setSkillMenuOpen(false);
    send(skill.starterPrompt ?? skill.promptPrefix ?? "", turns, skill);
  }

  function openSaveSkillModal() {
    setSkillTitleDraft("");
    setSkillCategoryDraft(selectedCategory === "All" ? "Creative Tools" : selectedCategory);
    setSkillPromptDraft((prompt ?? "").trim() || activeSkill?.starterPrompt || "");
    setSaveSkillOpen(true);
  }

  function submitSaveSkill(e: React.FormEvent) {
    e.preventDefault();
    if (!(skillPromptDraft ?? "").trim()) return;
    const saved = saveCustomSkill({
      title: skillTitleDraft,
      category: skillCategoryDraft,
      prompt: skillPromptDraft,
    });
    setActiveSkill(saved);
    setLibraryTab("skills");
    setSaveSkillOpen(false);
  }

  function applyTemplate(tpl: TemplateItem) {
    setPrompt(tpl.prompt ?? "");
    promptRef.current?.focus();
  }

  const allSkills = useMemo(() => [...savedSkills, ...SKILLS], [savedSkills]);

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

  const filteredSkills = useMemo(
    () => (selectedCategory === "All" ? allSkills : allSkills.filter((s) => s.category === selectedCategory)),
    [allSkills, selectedCategory],
  );

  const filteredTemplates = useMemo(
    () => (selectedCategory === "All" ? TEMPLATES : TEMPLATES.filter((t) => t.category === selectedCategory)),
    [selectedCategory],
  );

  const quickCategories = CATEGORIES.filter((c) => c !== "All");

  const chatBoxForm = (isLanding: boolean) => (
    <form
      className={isLanding ? "relative z-20 mx-auto w-full max-w-3xl" : "mx-auto max-w-3xl"}
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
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
            {isLanding && !(prompt ?? "") && <AnimatedPlaceholder sentences={PROMPT_HINTS} />}
            <textarea
              ref={promptRef}
              value={prompt ?? ""}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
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
                  : "Ask for refinements, lighting tweaks, or a fresh variation…"
              }
              className="studio-scroll relative z-10 max-h-44 w-full resize-none bg-transparent px-2 py-1 text-sm text-slate-100 placeholder:text-slate-500 outline-none sm:text-[15px]"
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
            <div ref={skillMenuRef} className="relative flex flex-wrap items-center gap-1.5">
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
                onClick={() => setSkillMenuOpen((v) => !v)}
                className={`flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition ${
                  activeSkill || skillMenuOpen
                    ? "border-teal-400/50 bg-teal-400/15 text-teal-200 shadow-[0_0_20px_-6px_rgba(45,212,191,0.5)]"
                    : "border-white/10 bg-white/[0.04] text-slate-300 hover:border-indigo-400/40 hover:bg-indigo-400/10 hover:text-white"
                }`}
              >
                <SkillBookIcon className="h-3.5 w-3.5" />
                <span>{activeSkill ? activeSkill.title : "Skills"}</span>
                <span className="text-[10px] opacity-70">▾</span>
              </button>

              {activeSkill && (
                <button
                  type="button"
                  onClick={() => setActiveSkill(null)}
                  title="Clear selected skill"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-xs text-slate-400 transition hover:border-rose-400/40 hover:bg-rose-400/10 hover:text-rose-200"
                >
                  ✕
                </button>
              )}

              {(prompt ?? "").trim() && (
                <button
                  type="button"
                  onClick={openSaveSkillModal}
                  title="Save current prompt as a reusable 1-click skill"
                  className="flex h-8 items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 text-[11px] font-medium text-teal-200 transition hover:border-teal-400/40 hover:bg-teal-400/10"
                >
                  <span>★</span>
                  <span className="hidden sm:inline">Save Skill</span>
                </button>
              )}

              {skillMenuOpen && (
                <div
                  className={`${
                    isLanding ? "animate-pop-down top-11" : "animate-pop-in bottom-11"
                  } studio-scroll absolute left-0 z-40 w-80 rounded-2xl border border-white/12 bg-[#0c0f1a]/95 p-2 shadow-2xl backdrop-blur-2xl`}
                >
                  <div className="flex items-center justify-between px-2.5 py-1">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-teal-300/80">
                      Skills &amp; Saved Recipes
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSkillMenuOpen(false);
                        openSaveSkillModal();
                      }}
                      className="text-[11px] font-medium text-teal-300 hover:text-teal-200"
                    >
                      + New
                    </button>
                  </div>
                  <div className="studio-scroll max-h-64 space-y-0.5 overflow-y-auto">
                    {allSkills.map((s) => (
                      <div
                        key={s.id}
                        className={`flex items-center gap-1 rounded-xl px-2 py-1.5 text-xs transition ${
                          activeSkill?.id === s.id
                            ? "bg-teal-400/15 text-teal-100 ring-1 ring-teal-400/30"
                            : "text-slate-300 hover:bg-white/[0.06]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => applySkill(s)}
                          className="flex min-w-0 flex-1 items-start gap-2 text-left"
                        >
                          <span className="mt-0.5 rounded-lg bg-white/[0.06] p-1.5 text-teal-300">
                            <RenderCatalogIcon icon={s.icon} className="h-3.5 w-3.5" />
                          </span>
                          <span className="min-w-0">
                            <span className="flex items-center gap-1.5 font-medium text-slate-100">
                              <span className="truncate">{s.title}</span>
                              {s.isCustom && (
                                <span className="rounded bg-teal-400/20 px-1 py-0.5 text-[9px] text-teal-200">
                                  Saved
                                </span>
                              )}
                            </span>
                            <span className="block truncate text-[11px] text-slate-400">{s.category}</span>
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => runSkill(s)}
                          title="Run in one click"
                          className="shrink-0 rounded-lg bg-teal-400/15 px-2 py-1 text-[10px] font-semibold text-teal-200 hover:bg-teal-300 hover:text-slate-950"
                        >
                          Run ↗
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="hidden sm:block">
                <ModelSelector
                  imageModel={model}
                  videoModel={videoModel}
                  onImageChange={setModel}
                  onVideoChange={setVideoModel}
                  direction={isLanding ? "down" : "up"}
                  compact
                />
              </div>
              <button
                type="submit"
                disabled={busy || uploading || !(prompt ?? "").trim()}
                title={(prompt ?? "").trim() ? "Send" : "Type a prompt first"}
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

      {/* Save Skill Modal */}
      {saveSkillOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <form
            onSubmit={submitSaveSkill}
            className="animate-pop-in w-full max-w-md rounded-2xl border border-white/14 bg-[#0b0e18]/95 p-5 shadow-2xl backdrop-blur-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Save Reusable Skill</h3>
              <button
                type="button"
                onClick={() => setSaveSkillOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Save this prompt recipe to run it in one click anytime.
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Skill Name</label>
                <input
                  type="text"
                  required
                  value={skillTitleDraft}
                  onChange={(e) => setSkillTitleDraft(e.target.value)}
                  placeholder="e.g. Studio Sneaker Shot"
                  className="w-full rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-teal-400/60"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Category</label>
                <select
                  value={skillCategoryDraft}
                  onChange={(e) => setSkillCategoryDraft(e.target.value)}
                  className="w-full rounded-xl border border-white/12 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-teal-400/60"
                >
                  {quickCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Recipe Prompt</label>
                <textarea
                  required
                  rows={3}
                  value={skillPromptDraft}
                  onChange={(e) => setSkillPromptDraft(e.target.value)}
                  placeholder="Describe the prompt recipe to run when clicked…"
                  className="w-full resize-none rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-xs text-white outline-none focus:border-teal-400/60"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSaveSkillOpen(false)}
                className="rounded-xl border border-white/12 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-gradient-to-r from-teal-300 to-sky-300 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:brightness-105"
              >
                Save Skill
              </button>
            </div>
          </form>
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

          <div className="flex items-center gap-2.5">
            <ModelSelector
              imageModel={model}
              videoModel={videoModel}
              onImageChange={setModel}
              onVideoChange={setVideoModel}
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

              {/* Quick Category Pills below Chat Box */}
              <div className="mx-auto mt-5 flex max-w-3xl flex-wrap items-center justify-center gap-2">
                {quickCategories.map((cat) => {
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
              </div>

              {/* Skills & Templates Atelier Showcase below Chat Box */}
              <section ref={catalogRef} className="mt-12">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="inline-flex w-fit rounded-2xl border border-white/10 bg-white/[0.03] p-1 backdrop-blur-xl">
                      <button
                        type="button"
                        onClick={() => setLibraryTab("skills")}
                        className={`flex items-center gap-2 rounded-xl px-4 py-1.5 text-xs font-medium transition ${
                          libraryTab === "skills"
                            ? "bg-gradient-to-r from-teal-400/20 to-indigo-400/20 text-white ring-1 ring-teal-300/40 shadow-[0_4px_20px_-6px_rgba(45,212,191,0.45)]"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        <span>Skills</span>
                        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-200">
                          {filteredSkills.length}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLibraryTab("templates")}
                        className={`flex items-center gap-2 rounded-xl px-4 py-1.5 text-xs font-medium transition ${
                          libraryTab === "templates"
                            ? "bg-gradient-to-r from-indigo-400/20 to-rose-400/20 text-white ring-1 ring-indigo-300/40 shadow-[0_4px_20px_-6px_rgba(129,140,248,0.45)]"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        <span>Templates</span>
                        <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-200">
                          {filteredTemplates.length}
                        </span>
                      </button>
                    </div>

                    {libraryTab === "skills" && (
                      <button
                        type="button"
                        onClick={openSaveSkillModal}
                        className="rounded-xl border border-teal-400/30 bg-teal-400/10 px-3 py-1.5 text-xs font-medium text-teal-200 transition hover:bg-teal-400/20"
                      >
                        + Save Skill
                      </button>
                    )}
                  </div>

                  {/* Category Filter Chips */}
                  <div className="studio-scroll flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                    {CATEGORIES.map((cat) => {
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
                    {libraryTab === "skills" ? "Saved & Director Skills" : "Prompt Templates"}
                  </span>
                  <div className="h-px flex-1 bg-gradient-to-r from-white/12 via-white/[0.05] to-transparent" />
                  <span className="text-xs text-slate-500">
                    {selectedCategory === "All" ? "One-click recipes" : selectedCategory}
                  </span>
                </div>

                {/* Artistic Cards Grid */}
                {libraryTab === "skills" ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {filteredSkills.map((skill) => {
                      const isSelected = activeSkill?.id === skill.id;
                      return (
                        <div
                          key={`${selectedCategory}-${skill.id}`}
                          onClick={() => (skill.isCustom ? runSkill(skill) : applySkill(skill))}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              if (skill.isCustom) {
                                runSkill(skill);
                              } else {
                                applySkill(skill);
                              }
                            }
                          }}
                          className={`group relative cursor-pointer overflow-hidden rounded-2xl border bg-white/[0.025] backdrop-blur-md transition-all duration-200 hover:-translate-y-1 ${
                            isSelected
                              ? "border-teal-400/70 shadow-[0_18px_44px_-14px_rgba(45,212,191,0.5)]"
                              : "border-white/[0.08] hover:border-teal-300/40 hover:shadow-[0_20px_44px_-16px_rgba(56,189,248,0.3)]"
                          }`}
                        >
                          <div className={`relative h-32 overflow-hidden bg-gradient-to-br ${skill.gradient} p-3.5 flex flex-col justify-between`}>
                            <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/10 blur-xl transition duration-500 group-hover:scale-125 group-hover:bg-teal-300/25" />
                            <div className="pointer-events-none absolute right-3 bottom-2 h-16 w-16 rounded-full border border-white/[0.1] transition duration-500 group-hover:scale-110" />
                            <div className="pointer-events-none absolute -left-8 -bottom-8 h-20 w-20 rounded-full border border-white/[0.06]" />

                            <div className="relative z-10 flex items-center justify-between gap-1">
                              <span className="rounded-full border border-white/15 bg-black/35 px-2.5 py-0.5 text-[10px] font-medium text-slate-200 backdrop-blur-md">
                                {skill.badge}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    runSkill(skill);
                                  }}
                                  className="sheen-btn rounded-full bg-gradient-to-r from-teal-300 to-sky-300 px-2.5 py-0.5 text-[10px] font-semibold text-slate-950 opacity-0 shadow-md transition group-hover:opacity-100 hover:brightness-105"
                                >
                                  Run ↗
                                </button>
                                {skill.isCustom && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      removeCustomSkill(skill.id);
                                      if (activeSkill?.id === skill.id) setActiveSkill(null);
                                    }}
                                    title="Delete saved skill"
                                    className="rounded-full bg-black/45 px-1.5 py-0.5 text-[10px] text-slate-300 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/80 hover:text-white"
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="relative z-10 flex items-center gap-2.5">
                              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/35 text-teal-200 backdrop-blur-md transition duration-300 group-hover:scale-105 group-hover:border-teal-300/45">
                                <RenderCatalogIcon icon={skill.icon} className="h-4 w-4" />
                              </div>
                              <span className="text-[11px] font-medium text-slate-300/90">
                                {skill.category}
                              </span>
                            </div>
                          </div>

                          <div className="p-4">
                            <div className="flex items-center justify-between gap-2">
                              <h4 className="font-semibold text-sm text-slate-100 transition group-hover:text-teal-200">
                                {skill.title}
                              </h4>
                              <span className="text-[11px] text-slate-500 transition group-hover:text-teal-300">
                                {skill.isCustom ? "1-click" : "Select"}
                              </span>
                            </div>
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
                              {skill.description}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {filteredTemplates.map((tpl) => (
                      <div
                        key={`${selectedCategory}-${tpl.id}`}
                        onClick={() => applyTemplate(tpl)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            applyTemplate(tpl);
                          }
                        }}
                        className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] backdrop-blur-md transition-all duration-200 hover:-translate-y-1 hover:border-indigo-300/45 hover:shadow-[0_20px_44px_-16px_rgba(129,140,248,0.34)]"
                      >
                        <div className={`relative h-32 overflow-hidden bg-gradient-to-br ${tpl.gradient} p-3.5 flex flex-col justify-between`}>
                          <div className="pointer-events-none absolute -right-5 -top-5 h-24 w-24 rounded-full bg-indigo-300/18 blur-xl transition duration-500 group-hover:scale-125" />
                          <div className="pointer-events-none absolute right-4 bottom-2 h-14 w-14 rotate-12 rounded-xl border border-white/[0.1] transition duration-500 group-hover:rotate-45" />

                          <div className="relative z-10 flex items-center justify-between">
                            <span className="rounded-full border border-white/15 bg-black/35 px-2.5 py-0.5 text-[10px] font-medium text-slate-200 backdrop-blur-md">
                              {tpl.badge}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                send(tpl.prompt);
                              }}
                              className="sheen-btn rounded-full bg-gradient-to-r from-teal-300 to-indigo-300 px-2.5 py-0.5 text-[10px] font-semibold text-slate-950 opacity-0 shadow-md transition group-hover:opacity-100 hover:brightness-105"
                            >
                              Run ↗
                            </button>
                          </div>

                          <div className="relative z-10 flex items-center gap-2.5">
                            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/35 text-indigo-200 backdrop-blur-md transition duration-300 group-hover:scale-105">
                              <RenderCatalogIcon icon={tpl.icon} className="h-4 w-4" />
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
                              Use
                            </span>
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
                            {tpl.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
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
                        send(t.prompt, remaining, null, mediaAtt);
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
      const res = await fetch(`/api/download?url=${encodeURIComponent(url)}&name=${encodeURIComponent(filename)}`);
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
        <div className="relative">
          <img src={url} alt="generated" className="w-full" />
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            title="Download image"
            className="absolute right-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[11px] font-medium text-white opacity-90 backdrop-blur-md transition hover:border-teal-300/60 hover:bg-teal-300 hover:text-slate-950 group-hover:opacity-100 disabled:opacity-50"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            <span>{downloading ? "…" : "Download"}</span>
          </button>
        </div>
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

function Spinner() {
  return <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-teal-300" />;
}

function RenderCatalogIcon({ icon, className }: { icon: CatalogIcon; className?: string }) {
  switch (icon) {
    case "film":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4" />
        </svg>
      );
    case "megaphone":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M3 11v2a1 1 0 0 0 1 1h2l4 5h2l-2-5h3l7 3V7l-7 3H4a1 1 0 0 0-1 1Z" />
        </svg>
      );
    case "shopping":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M6 7h12l-1 12H7L6 7Z" />
          <path d="M9 7a3 3 0 0 1 6 0" />
        </svg>
      );
    case "palette":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5H13a1.5 1.5 0 0 1 0-3h3a5 5 0 0 0 5-5 5 5 0 0 0-9-2Z" />
          <circle cx="8" cy="10" r="1" fill="currentColor" />
          <circle cx="11" cy="7.5" r="1" fill="currentColor" />
        </svg>
      );
    case "wand":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="m15 4 5 5L8 21l-5-5L15 4Z" />
          <path d="m12 7 5 5" />
        </svg>
      );
    case "camera":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M4 8h3l2-2h6l2 2h3v11H4V8Z" />
          <circle cx="12" cy="13.5" r="3" />
        </svg>
      );
    case "music":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
          <path d="M9 18V6l10-2v12" />
          <circle cx="6.5" cy="18" r="2.5" />
          <circle cx="16.5" cy="16" r="2.5" />
        </svg>
      );
    default:
      return <SparklesIcon className={className} />;
  }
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

function SparklesIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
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

function SkillBookIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className}>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5V5.5Z" />
      <path d="M8 7h8M8 11h5" />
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
  imageModel: string;
  videoModel: string;
  onImageChange: (id: string) => void;
  onVideoChange: (id: string) => void;
  direction?: "down" | "up";
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"image" | "video">("image");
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
    if (tier === "Fast") return "border-teal-400/30 bg-teal-400/12 text-teal-200";
    if (tier === "Balanced" || tier === "Smooth") return "border-sky-400/30 bg-sky-400/12 text-sky-200";
    if (tier === "Best" || tier === "Cinematic") return "border-indigo-400/35 bg-indigo-400/15 text-indigo-200";
    return "border-rose-400/30 bg-rose-400/12 text-rose-200";
  };

  const currentImg = splitLabel(selectedImage.label);
  const currentVid = splitLabel(selectedVideo.label);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="listbox"
        title="Image and video models"
        className={`group flex items-center gap-2 rounded-full border backdrop-blur-xl transition-all duration-200 ${
          compact ? "h-8 px-2.5 text-[11px]" : "h-9 px-3 text-xs sm:text-sm"
        } ${
          open
            ? "border-teal-400/60 bg-white/[0.09] text-white shadow-[0_0_24px_-6px_rgba(45,212,191,0.55)]"
            : "border-white/12 bg-white/[0.04] text-slate-200 hover:-translate-y-0.5 hover:border-teal-300/40 hover:bg-white/[0.08] hover:text-white"
        }`}
      >
        <span className="h-2 w-2 rounded-full bg-gradient-to-r from-teal-300 to-indigo-300 shadow-[0_0_8px_rgba(45,212,191,0.8)]" />
        <span className="max-w-[170px] truncate font-medium sm:max-w-none">
          {currentImg.name} · {currentVid.name}
        </span>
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
                const active = m.id === selectedImage.id;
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
                const active = m.id === selectedVideo.id;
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
