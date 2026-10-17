import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { rpc } from "../lib/supabase.js";
import { useAction } from "../lib/usePortal.js";
import { date, WHATSAPP_URL } from "../lib/config.js";
import { panel } from "../components/Common.jsx";
import { Input } from "../../components/ui/Input.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Badge } from "../../components/ui/Badge.jsx";

export default function Conversations() {
  const { snapshot, owner } = useOutletContext();
  const { execute, busy } = useAction();
  const [selected, setSelected] = useState(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [reply, setReply] = useState("");
  const query = useQuery({
    queryKey: ["messages", selected],
    queryFn: () => rpc("aub_ticket_messages", { p_ticket: selected }),
    enabled: Boolean(selected),
    retry: false,
    refetchInterval: 5000,
  });
  const current = snapshot.tickets.find((t) => t.id === selected);
  const names = Object.fromEntries(
    (snapshot.customers || []).map((u) => [u.id, u.full_name]),
  );
  return (
    <div className="space-y-5">
      <div className={`${panel} flex flex-wrap justify-between gap-3`}>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Messages stay with the account and are checked on the server. Never
          send passwords, verification codes, ID documents or payment-card
          numbers.
        </p>
        <a
          href={WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 text-xs font-semibold underline"
        >
          WhatsApp support
        </a>
      </div>
      <div className="grid gap-4 xl:grid-cols-[.8fr_1.2fr]">
        <section className={panel}>
          <h2 className="text-base font-semibold">
            {owner ? "Customer support inbox" : "Your conversations"}
          </h2>
          <div className="mt-4 space-y-2">
            {snapshot.tickets.map((t) => (
              <button
                key={t.id}
                onClick={() => setSelected(t.id)}
                className={`w-full rounded-xl border p-3 text-left ${selected === t.id ? "border-gold-500 bg-gold-500/5" : "border-border"}`}
              >
                <p className="text-sm font-semibold">{t.subject}</p>
                {owner ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {names[t.user_id] || t.user_id}
                  </p>
                ) : null}
                <div className="mt-2 flex flex-wrap justify-between gap-2">
                  <Badge
                    tone={t.status === "open" ? "info" : "success"}
                    size="sm"
                  >
                    {t.status}
                  </Badge>
                  <span className="text-2xs text-muted-foreground">
                    {date(t.created_at)}
                  </span>
                </div>
              </button>
            ))}
          </div>
          {!snapshot.tickets.length ? (
            <p className="mt-5 text-sm text-muted-foreground">
              No support conversations.
            </p>
          ) : null}
          {!owner ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const result = await execute(
                  "aub_create_ticket",
                  { p_subject: subject, p_body: body },
                  "Support conversation opened",
                );
                if (result.ok) {
                  setSelected(result.data);
                  setSubject("");
                  setBody("");
                }
              }}
              className="mt-6 space-y-3 border-t border-border pt-5"
            >
              <h3 className="text-sm font-semibold">Start a conversation</h3>
              <Input
                label="Subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                minLength={3}
                maxLength={140}
                required
              />
              <label className="block text-sm font-medium">
                Your message
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  maxLength={2000}
                  required
                  className="mt-2 min-h-28 w-full rounded-xl border border-input bg-background p-3 text-sm"
                />
              </label>
              <Button type="submit" loading={busy}>
                Send to account support
              </Button>
            </form>
          ) : null}
        </section>
        <section className={`${panel} flex min-h-[460px] flex-col`}>
          <h2 className="text-base font-semibold">
            {current?.subject || "Select a conversation"}
          </h2>
          <div
            className="my-5 max-h-[450px] flex-1 space-y-3 overflow-y-auto"
            aria-live="polite"
          >
            {query.isPending && selected ? (
              <p className="text-xs text-muted-foreground">Loading messages…</p>
            ) : null}
            {query.isError ? (
              <p role="alert" className="text-xs text-destructive">
                {query.error.message}
              </p>
            ) : null}
            {(query.data || []).map((m) => (
              <article
                key={m.id}
                className={`rounded-xl p-3 ${m.author_role === "owner" ? "bg-navy-800 text-white" : "bg-secondary"}`}
              >
                <p className="text-[10px] font-semibold uppercase opacity-60">
                  {m.author_role === "owner" ? "AAUB owner" : "Customer"} ·{" "}
                  {date(m.created_at)}
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed">
                  {m.body}
                </p>
              </article>
            ))}
          </div>
          {current?.status === "open" ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const result = await execute(
                  "aub_send_message",
                  { p_ticket: current.id, p_body: reply },
                  "Reply sent",
                );
                if (result.ok) setReply("");
              }}
              className="flex gap-2 border-t border-border pt-4"
            >
              <Input
                aria-label="Conversation reply"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                required
                maxLength={2000}
                containerClassName="flex-1"
                placeholder="Write your reply"
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Send conversation reply"
                disabled={!reply.trim()}
                loading={busy}
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
          ) : null}
          {owner && current?.status === "open" ? (
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={busy}
              onClick={() =>
                execute(
                  "aub_resolve_ticket",
                  { p_ticket: current.id },
                  "Support conversation resolved",
                )
              }
            >
              Resolve conversation
            </Button>
          ) : null}
          <p className="mt-3 text-2xs text-muted-foreground">
            Account messages refresh every five seconds. WhatsApp is a separate
            conversation.
          </p>
        </section>
      </div>
    </div>
  );
}
