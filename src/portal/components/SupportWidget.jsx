import { useState } from "react";
import { Bot, MessageCircle, Send, X, ArrowUpRight } from "lucide-react";
import { helpReply, WHATSAPP_URL } from "../lib/config.js";

export default function SupportWidget() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [messages, setMessages] = useState([
    { role: "assistant", body: helpReply("hello") },
  ]);
  const send = (value) => {
    if (!value.trim()) return;
    setMessages((items) => [
      ...items.slice(-18),
      { role: "you", body: value.trim().slice(0, 1000) },
      { role: "assistant", body: helpReply(value) },
    ]);
    setText("");
  };
  return (
    <div className="fixed bottom-5 right-5 z-[70]">
      {open ? (
        <section
          role="dialog"
          aria-label="AUB support assistant"
          className="mb-3 flex max-h-[min(620px,80dvh)] w-[min(360px,calc(100vw-40px))] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-lift"
        >
          <header className="flex items-center gap-3 bg-navy-800 p-4 text-white">
            <span className="rounded-xl bg-white/10 p-2">
              <Bot className="h-5 w-5" />
            </span>
            <div className="flex-1">
              <p className="text-sm font-semibold">AUB support assistant</p>
              <p className="text-2xs text-white/70">
                Automated guidance · human help available
              </p>
            </div>
            <button
              aria-label="Close support chat"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </header>
          <div
            className="flex-1 space-y-3 overflow-y-auto p-4"
            aria-live="polite"
          >
            {messages.map((m, i) => (
              <div
                key={i}
                className={
                  m.role === "you"
                    ? "ml-6 rounded-xl bg-navy-800 px-3 py-2 text-xs leading-relaxed text-white"
                    : "mr-4 rounded-xl bg-secondary px-3 py-2 text-xs leading-relaxed text-foreground"
                }
              >
                <p className="mb-1 text-[10px] font-bold uppercase opacity-60">
                  {m.role === "you" ? "You" : "AUB assistant"}
                </p>
                {m.body}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 px-4 pb-3">
            {["Account approval", "Top-up", "Withdrawals", "Security"].map(
              (value) => (
                <button
                  key={value}
                  onClick={() => send(value)}
                  className="rounded-full border border-border px-2.5 py-1.5 text-2xs font-medium hover:bg-secondary"
                >
                  {value}
                </button>
              ),
            )}
          </div>
          <a
            href={WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mx-4 mb-3 flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white"
          >
            Talk to a person on WhatsApp
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(text);
            }}
            className="flex gap-2 border-t border-border p-3"
          >
            <input
              aria-label="Message the support assistant"
              maxLength={1000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="How can we help?"
              className="min-w-0 flex-1 rounded-xl border border-input bg-background px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-gold-500"
            />
            <button
              type="submit"
              disabled={!text.trim()}
              aria-label="Send chat message"
              className="rounded-xl bg-navy-800 p-2.5 text-white disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
          <p className="px-3 pb-3 text-center text-[10px] text-muted-foreground">
            Never share passwords, codes, ID documents or card details.
          </p>
        </section>
      ) : null}
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Hide support assistant" : "Open support assistant"}
        aria-expanded={open}
        className="flex h-13 items-center gap-2 rounded-full bg-navy-800 px-5 py-3.5 text-sm font-semibold text-white shadow-lift ring-1 ring-white/10"
      >
        <MessageCircle className="h-5 w-5 text-gold-400" />
        <span>Support</span>
        {!open ? (
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
        ) : null}
      </button>
    </div>
  );
}
