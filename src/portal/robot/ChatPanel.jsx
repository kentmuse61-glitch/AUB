import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ActionBarPrimitive,
  AssistantRuntimeProvider,
  ComposerPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAuiState,
  useLocalRuntime,
} from "@assistant-ui/react";
import { MarkdownTextPrimitive } from "@assistant-ui/react-markdown";
import {
  ArrowUpRight,
  Check,
  Copy,
  Cpu,
  Download,
  Loader2,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  X,
} from "lucide-react";
import RobotAvatar from "./RobotAvatar.jsx";
import { useConnection } from "../lib/usePortal.js";
import { useRobot } from "./state.js";
import { robotAdapter } from "./adapter.js";
import { safeChatHref } from "./knowledge.js";
import {
  clearLocalModelCache,
  disableLocalAI,
  enableLocalAI,
} from "./local-model.js";
import { WHATSAPP_URL } from "../lib/config.js";

const EMPTY_META = Object.freeze({});
const suggestions = [
  "Why can’t I log in?",
  "How do I add a customer?",
  "Explain withdrawal approval",
  "How do I record a cash deposit?",
];
function SafeLink({ href, children }) {
  const safe = safeChatHref(href);
  if (!safe) return <span>{children}</span>;
  return safe.startsWith("/") ? (
    <Link
      to={safe}
      className="font-semibold text-gold-700 underline dark:text-gold-300"
    >
      {children}
    </Link>
  ) : (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer"
      className="font-semibold text-gold-700 underline dark:text-gold-300"
    >
      {children}
    </a>
  );
}
function Markdown() {
  return (
    <MarkdownTextPrimitive
      skipHtml
      smooth={false}
      className="aub-robot-markdown"
      components={{ a: SafeLink, img: () => null }}
    />
  );
}
function UserMessage() {
  return (
    <MessagePrimitive.Root className="mb-5 ml-12 flex justify-end">
      <div className="max-w-full rounded-2xl rounded-tr-md bg-navy-800 px-4 py-3 text-sm leading-relaxed text-white">
        <MessagePrimitive.Parts
          components={{
            Text: ({ text }) => (
              <p className="whitespace-pre-wrap break-words">{text}</p>
            ),
          }}
        />
      </div>
    </MessagePrimitive.Root>
  );
}
function AssistantMessage() {
  const meta = useAuiState((s) => s.message.metadata?.custom || EMPTY_META);
  const running = useAuiState((s) => s.message.status.type === "running");
  return (
    <MessagePrimitive.Root className="mb-6 flex gap-2.5">
      <RobotAvatar size={40} speaking={running} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          AAUB robot · {meta.engine || "AAUB guide"}
        </p>
        <div className="rounded-2xl rounded-tl-md border border-border bg-card px-4 py-3 text-sm leading-relaxed">
          <MessagePrimitive.Parts components={{ Text: Markdown }} />
          <MessagePrimitive.Error>
            <p className="mt-2 text-xs text-destructive">
              The answer could not finish. Try again or use the guide.
            </p>
          </MessagePrimitive.Error>
        </div>
        {meta.notice ? (
          <p className="mt-2 text-2xs text-muted-foreground">{meta.notice}</p>
        ) : null}
        {!running && meta.actions?.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {meta.actions.map((a) => (
              <SafeAction key={a.href} action={a} />
            ))}
          </div>
        ) : null}
        {!running && meta.sources?.length ? (
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground">
            <span>Source:</span>
            {meta.sources.map((s) => (
              <SafeLink key={s.href} href={s.href}>
                {s.title}
              </SafeLink>
            ))}
          </div>
        ) : null}
        <ActionBarPrimitive.Root hideWhenRunning className="mt-2 flex gap-1">
          <ActionBarPrimitive.Copy
            aria-label="Copy robot answer"
            className="group rounded-lg p-1.5 text-muted-foreground hover:bg-secondary"
          >
            <Copy className="h-3.5 w-3.5 group-data-[copied=true]:hidden" />
            <Check className="hidden h-3.5 w-3.5 group-data-[copied=true]:block" />
          </ActionBarPrimitive.Copy>
          <ActionBarPrimitive.Reload
            aria-label="Regenerate robot answer"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </ActionBarPrimitive.Reload>
        </ActionBarPrimitive.Root>
      </div>
    </MessagePrimitive.Root>
  );
}
function SafeAction({ action }) {
  const safe = safeChatHref(action.href);
  if (!safe) return null;
  const cls =
    "inline-flex items-center gap-1.5 rounded-xl border border-gold-500/30 bg-gold-500/5 px-3 py-2 text-xs font-semibold text-foreground transition hover:bg-gold-500/15";
  return safe.startsWith("/") ? (
    <Link to={safe} className={cls}>
      {action.label}
      <ArrowUpRight className="h-3 w-3" />
    </Link>
  ) : (
    <a href={safe} target="_blank" rel="noopener noreferrer" className={cls}>
      {action.label}
      <ArrowUpRight className="h-3 w-3" />
    </a>
  );
}
function ThreadContent({ runtime, compact, onClose }) {
  const connection = useConnection();
  useEffect(() => {
    useRobot.getState().set({ connection: connection.data || null });
  }, [connection.data]);
  const running = useAuiState((s) => s.thread.isRunning);
  const hasMessages = useAuiState((s) => s.thread.messages.length > 0);
  const [options, setOptions] = useState(false);
  const [consent, setConsent] = useState(false);
  const [cacheMessage, setCacheMessage] = useState("");
  const mode = useRobot((s) => s.mode);
  const modelStatus = useRobot((s) => s.modelStatus);
  const progress = useRobot((s) => s.progress);
  const progressText = useRobot((s) => s.progressText);
  const error = useRobot((s) => s.error);
  return (
    <ThreadPrimitive.Root className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-soft">
      <header className="flex shrink-0 items-center gap-2.5 border-b border-border bg-navy-800 px-4 py-3 text-white">
        <RobotAvatar size={54} speaking={running} />
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold tracking-tight">AAUB Robot</p>
          <p className="mt-0.5 text-[10px] text-white/65">
            {mode === "local"
              ? "On-device language model"
              : "Guided help · no model download"}
          </p>
        </div>
        <button
          onClick={() => setOptions((v) => !v)}
          aria-label="Robot AI settings"
          aria-expanded={options}
          className="rounded-xl border border-white/15 p-2 text-gold-300 hover:bg-white/10"
        >
          <Cpu className="h-4 w-4" />
        </button>
        <button
          onClick={() => {
            runtime.thread.cancelRun();
            runtime.thread.reset();
            useRobot.getState().saveHistory([]);
          }}
          aria-label="Start new robot conversation"
          className="rounded-xl p-2 text-white/65 hover:bg-white/10"
        >
          <Trash2 className="h-4 w-4" />
        </button>
        {compact ? (
          <>
            <Link
              to="/assistant"
              aria-label="Open full robot page"
              className="rounded-xl p-2 text-white/65 hover:bg-white/10"
            >
              <ArrowUpRight className="h-4 w-4" />
            </Link>
            <button
              onClick={onClose}
              aria-label="Close support chat"
              className="rounded-xl p-2 text-white/65 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </>
        ) : null}
      </header>
      {options ? (
        <section
          aria-label="On-device AI options"
          className="max-h-[45%] shrink-0 overflow-y-auto border-b border-border bg-secondary/50 p-4"
        >
          <h3 className="text-sm font-semibold">Optional on-device AI</h3>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Powered by WebLLM. No paid AI server or API key. Requires WebGPU and
            a large model download (hundreds of MB), with substantial device
            memory. Model files come from their public hosts; chat prompts are
            not sent to an AI service.
          </p>
          {modelStatus === "ready" ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full bg-success/10 px-3 py-1.5 text-xs text-success">
                Language model ready
              </span>
              <button
                onClick={() => {
                  runtime.thread.cancelRun();
                  disableLocalAI();
                }}
                className="rounded-lg border border-border px-3 py-1.5 text-xs"
              >
                Disable AI
              </button>
            </div>
          ) : modelStatus === "loading" ? (
            <div className="mt-3">
              <div className="h-1.5 overflow-hidden rounded-full bg-border">
                <div
                  className="h-full bg-gold-500"
                  style={{ width: `${progress * 100}%` }}
                />
              </div>
              <p role="status" className="mt-2 break-words text-2xs">
                {progressText}
              </p>
              <button
                onClick={disableLocalAI}
                className="mt-2 text-xs underline"
              >
                Cancel model download
              </button>
            </div>
          ) : (
            <>
              <label className="mt-3 flex gap-2 text-xs leading-relaxed">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 accent-[#D4AF37]"
                />
                <span>
                  I agree to download the optional model and use my device’s GPU
                  memory. Use Wi-Fi if mobile data is limited.
                </span>
              </label>
              <button
                onClick={() => {
                  runtime.thread.cancelRun();
                  enableLocalAI();
                }}
                disabled={!consent}
                className="mt-3 flex items-center gap-2 rounded-xl bg-navy-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Enable on-device AI
              </button>
            </>
          )}
          {error ? (
            <p
              role="status"
              className="mt-3 text-xs leading-relaxed text-warning"
            >
              {error}
            </p>
          ) : null}
          <button
            onClick={async () => {
              runtime.thread.cancelRun();
              try {
                await clearLocalModelCache();
                setCacheMessage("Downloaded model cache cleared.");
              } catch {
                setCacheMessage(
                  "The browser could not clear the model cache. Clear this site’s storage in browser settings.",
                );
              }
            }}
            className="mt-3 text-[10px] text-muted-foreground underline"
          >
            Clear downloaded model cache
          </button>
          {cacheMessage ? (
            <p role="status" className="mt-2 text-2xs">
              {cacheMessage}
            </p>
          ) : null}
          <p className="mt-3 text-[10px] text-muted-foreground">
            Small local models can make mistakes. This robot has no
            account-changing tools.
          </p>
        </section>
      ) : null}
      <ThreadPrimitive.Viewport
        scrollToBottomOnInitialize={false}
        scrollToBottomOnThreadSwitch={false}
        autoScroll={hasMessages}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-5"
        aria-label="Robot conversation"
      >
        <ThreadPrimitive.Empty>
          <div className="mx-auto max-w-lg pb-5 pt-2 text-center">
            <RobotAvatar size={compact ? 88 : 112} className="mx-auto" />
            <h2 className="mt-2 text-xl font-bold tracking-tight">
              Hello. I’m your AAUB robot.
            </h2>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
              Let’s work through customer approvals, practice deposits and
              withdrawal holds. Ask me in your own words.
            </p>
            <div className="mt-5 grid gap-2 text-left sm:grid-cols-2">
              {suggestions.map((prompt) => (
                <ThreadPrimitive.Suggestion
                  key={prompt}
                  prompt={prompt}
                  send
                  className="rounded-xl border border-border bg-card px-3 py-3 text-xs font-medium transition hover:border-gold-500/50 hover:bg-gold-500/5"
                >
                  {prompt}
                  <ArrowUpRight className="ml-1 inline h-3 w-3 text-gold-600" />
                </ThreadPrimitive.Suggestion>
              ))}
            </div>
            <p className="mt-4 text-[10px] text-muted-foreground">
              Guide mode works immediately. Open the chip icon for optional
              browser AI.
            </p>
          </div>
        </ThreadPrimitive.Empty>
        <ThreadPrimitive.Messages
          components={{ UserMessage, AssistantMessage }}
        />
        {running ? (
          <div
            role="status"
            className="mb-3 flex items-center gap-2 pl-12 text-2xs text-muted-foreground"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {mode === "local"
              ? "Generating on your device…"
              : "Composing platform guidance…"}
          </div>
        ) : null}
      </ThreadPrimitive.Viewport>
      <div className="shrink-0 border-t border-border bg-card px-3 pb-3 pt-2 sm:px-4">
        <div className="mb-2 flex items-center justify-between gap-3 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <ShieldCheck className="h-3 w-3" />
            No private account access
          </span>
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-emerald-600"
          >
            WhatsApp handoff ↗
          </a>
        </div>
        <ComposerPrimitive.Root className="flex items-end gap-2 rounded-2xl border border-input bg-background p-2 focus-within:ring-2 focus-within:ring-gold-500/40">
          <ComposerPrimitive.Input
            aria-label="Message the support assistant"
            placeholder="Ask the AAUB robot…"
            maxLength={1500}
            rows={1}
            minRows={1}
            maxRows={4}
            addAttachmentOnPaste={false}
            className="min-h-10 min-w-0 flex-1 resize-none border-0 bg-transparent px-2 py-2.5 text-sm outline-none"
          />
          {running ? (
            <ComposerPrimitive.Cancel
              aria-label="Stop robot response"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary"
            >
              <Square className="h-4 w-4" />
            </ComposerPrimitive.Cancel>
          ) : (
            <ComposerPrimitive.Send
              aria-label="Send chat message"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-800 text-gold-300 disabled:opacity-30"
            >
              <Send className="h-4 w-4" />
            </ComposerPrimitive.Send>
          )}
        </ComposerPrimitive.Root>
        <p className="mt-2 text-center text-[9px] text-muted-foreground">
          Automated assistant · no passwords, OTPs or identity documents ·
          session-memory only
        </p>
      </div>
    </ThreadPrimitive.Root>
  );
}
export default function ChatPanel({ compact = false, onClose }) {
  const [initialMessages] = useState(() =>
    useRobot
      .getState()
      .history.map((message) =>
        message.role === "assistant" && message.status?.type === "running"
          ? { ...message, status: { type: "incomplete", reason: "cancelled" } }
          : message,
      ),
  );
  const runtime = useLocalRuntime(robotAdapter, { initialMessages });
  useEffect(
    () =>
      runtime.thread.subscribe(() =>
        useRobot
          .getState()
          .saveHistory(runtime.thread.getState().messages.slice(-40)),
      ),
    [runtime],
  );
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <ThreadContent runtime={runtime} compact={compact} onClose={onClose} />
    </AssistantRuntimeProvider>
  );
}
