import { lazy, Suspense, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import RobotAvatar from "../robot/RobotAvatar.jsx";
import { useRobot } from "../robot/state.js";

const ChatPanel = lazy(() => import("../robot/ChatPanel.jsx"));
export default function SupportWidget() {
  const open = useRobot((s) => s.open),
    close = useRobot((s) => s.closeChat),
    toggle = useRobot((s) => s.toggleChat);
  const path = useLocation().pathname;
  const launcher = useRef(null),
    dialog = useRef(null);
  useEffect(() => {
    close();
  }, [path, close]);
  useEffect(() => {
    if (!open) return undefined;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") {
        close();
        launcher.current?.focus();
        return;
      }
      if (e.key === "Tab" && dialog.current) {
        const all = dialog.current.querySelectorAll(
          "a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled])",
        );
        const first = all[0],
          last = all[all.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  if (path === "/assistant") return null;
  return (
    <>
      <div className="fixed bottom-5 right-4 z-[70] flex flex-col items-end gap-2 sm:right-6">
        {open ? (
          <>
            <button
              onClick={close}
              aria-label="Close robot overlay"
              className="fixed inset-0 -z-10 bg-navy-950/25 backdrop-blur-[2px]"
            />
            <section
              ref={dialog}
              role="dialog"
              aria-modal="true"
              aria-label="AAUB support assistant"
              className="h-[min(760px,calc(100dvh-115px))] w-[min(460px,calc(100vw-24px))] overflow-hidden rounded-2xl shadow-lift"
            >
              <Suspense
                fallback={
                  <div
                    role="status"
                    className="flex h-full items-center justify-center gap-2 rounded-2xl border border-border bg-card"
                  >
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Opening AAUB Robot…
                  </div>
                }
              >
                <ChatPanel
                  compact
                  onClose={() => {
                    close();
                    launcher.current?.focus();
                  }}
                />
              </Suspense>
            </section>
          </>
        ) : (
          <div className="hidden max-w-[230px] rounded-2xl rounded-br-sm border border-border bg-card px-4 py-2.5 text-xs shadow-soft sm:block">
            <strong>Hi, I’m the AAUB robot.</strong>
            <p className="mt-1 text-[10px] text-muted-foreground">
              Ask about login, customers or withdrawals.
            </p>
          </div>
        )}
        <button
          ref={launcher}
          onClick={toggle}
          aria-label={
            open ? "Hide support assistant" : "Open support assistant"
          }
          aria-expanded={open}
          className="group flex items-center gap-2 rounded-full border border-gold-500/40 bg-navy-800 pl-1 pr-5 text-left text-white shadow-lift"
        >
          <RobotAvatar size={66} className="-my-1 shrink-0" />
          <span>
            <strong className="block text-sm">Ask AAUB Robot</strong>
            <span className="mt-0.5 flex items-center gap-1.5 text-[10px] text-white/60">
              <span className="h-1.5 w-1.5 rounded-full bg-gold-400" />
              Your virtual assistant
            </span>
          </span>
        </button>
      </div>
    </>
  );
}
