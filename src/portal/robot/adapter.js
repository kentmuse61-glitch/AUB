import { groundReply, privilegedRequest, sensitiveInput } from "./knowledge.js";
import { useRobot } from "./state.js";
import { getLocalEngine } from "./local-model.js";
import { backendConfigured, health } from "../lib/supabase.js";

const messageText = (message) =>
  message.content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n");
const delay = (ms, signal) =>
  new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    }
    signal.addEventListener("abort", done, { once: true });
  });
export const robotAdapter = {
  async *run({ messages, abortSignal }) {
    const latest = messages.filter((m) => m.role === "user").at(-1);
    const query = latest ? messageText(latest) : "";
    const previous = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && m.metadata?.custom?.articleId)
      ?.metadata.custom.articleId;
    let connection = useRobot.getState().connection;
    if (!connection && backendConfigured) connection = await health();
    const grounded = groundReply(query, previous, connection);
    const metadata = {
      custom: {
        articleId: grounded.articleId,
        sources: grounded.sources,
        actions: grounded.actions,
        engine: "AAUB guide",
      },
    };
    const model = getLocalEngine();
    if (
      useRobot.getState().mode === "local" &&
      model &&
      !sensitiveInput(query) &&
      !privilegedRequest(query)
    ) {
      const stop = () => model.interruptGenerate();
      abortSignal.addEventListener("abort", stop, { once: true });
      try {
        const system =
          "You are the automated AAUB website robot, not a bank officer. Do not claim to perform actions or access private accounts. Never ask for passwords, OTPs, ID documents, card details or private keys. Account access depends on the current project connection, verified email, a registered account and the required permissions. Never guess that a user has an active account or any balance. Use the supplied current platform notes. Staff evaluation contains fictional users and test funds only. Never imply real cash is accepted or paid. GHS/USD test balances have no cash value. WhatsApp support is +233 53 909 6310, human handoff only. Answer briefly in plain English, grounded in the supplied platform notes. If unsure, say so. You have no tools and cannot change accounts or balances.\nPLATFORM NOTES:\n" +
          grounded.text.slice(0, 1800);
        const history = messages
          .filter((m) => m.role === "user" || m.role === "assistant")
          .slice(-4)
          .map((m) => ({
            role: m.role,
            content: sensitiveInput(messageText(m))
              ? "[Private information omitted]"
              : messageText(m).slice(0, 700),
          }));
        const stream = await model.chat.completions.create({
          messages: [{ role: "system", content: system }, ...history],
          temperature: 0.25,
          max_tokens: 240,
          stream: true,
        });
        let text = "";
        for await (const chunk of stream) {
          if (abortSignal.aborted) return;
          text += chunk.choices[0]?.delta?.content || "";
          yield {
            content: [{ type: "text", text }],
            metadata: {
              custom: { ...metadata.custom, engine: "On-device AI" },
            },
          };
        }
        // Always retain the source-grounded answer alongside a small model's advice.
        if (text.trim()) {
          const final = grounded.articleId
            ? text + "\n\n---\n**Verified AAUB guidance**\n\n" + grounded.text
            : text;
          yield {
            content: [{ type: "text", text: final }],
            metadata: {
              custom: { ...metadata.custom, engine: "On-device AI" },
            },
          };
          return;
        }
      } catch {
        if (abortSignal.aborted) return;
        metadata.custom.notice =
          "The local model could not finish; showing verified platform guidance instead.";
      } finally {
        abortSignal.removeEventListener("abort", stop);
      }
    }
    let text = "";
    const chunks = grounded.text.match(/.{1,65}(?:\s|$)|\S+/gs) || [
      grounded.text,
    ];
    for (const chunk of chunks) {
      if (abortSignal.aborted) return;
      text += chunk;
      yield { content: [{ type: "text", text }], metadata };
      await delay(8, abortSignal);
    }
    if (text !== grounded.text && !abortSignal.aborted)
      yield { content: [{ type: "text", text: grounded.text }], metadata };
  },
};
