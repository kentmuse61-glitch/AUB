import { useRobot } from "./state.js";

export const MODEL_ID = "SmolLM2-360M-Instruct-q4f32_1-MLC";
let engine = null;
let worker = null;
let generation = 0;
let cancelLoading = null;

export function getLocalEngine() {
  return engine;
}
export async function enableLocalAI() {
  if (engine) return engine;
  if (!navigator.gpu) {
    useRobot.getState().set({
      modelStatus: "unsupported",
      error:
        "This browser does not provide WebGPU. The AAUB guide still works. Try current Chrome or Edge on a compatible device for on-device AI.",
    });
    return null;
  }
  const token = ++generation;
  const set = useRobot.getState().set;
  set({
    modelStatus: "loading",
    progress: 0,
    progressText: "Checking your device…",
    error: "",
  });
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter)
      throw new Error(
        "No compatible WebGPU adapter is available. The AAUB guide remains available.",
      );
    if (token !== generation) return null;
    // No SDK worker, model file or inference resource loads before consent.
    const { CreateWebWorkerMLCEngine } = await import("@mlc-ai/web-llm");
    if (token !== generation) return null;
    worker = new Worker(new URL("./local-model.worker.js", import.meta.url), {
      type: "module",
    });
    const cancelled = new Promise((_, reject) => {
      cancelLoading = () => reject(new Error("Model download cancelled."));
    });
    const loaded = await Promise.race([
      CreateWebWorkerMLCEngine(
        worker,
        MODEL_ID,
        {
          initProgressCallback: (info) => {
            if (token === generation)
              set({
                progress: Math.max(0, Math.min(1, info.progress || 0)),
                progressText: info.text || "Loading model…",
              });
          },
          logLevel: "ERROR",
        },
        { context_window_size: 2048 },
      ),
      cancelled,
    ]);
    if (token !== generation) return null;
    engine = loaded;
    cancelLoading = null;
    set({
      mode: "local",
      modelStatus: "ready",
      progress: 1,
      progressText: "On-device model ready",
      modelId: MODEL_ID,
      error: "",
    });
    return engine;
  } catch (error) {
    if (token === generation) {
      worker?.terminate();
      worker = null;
      engine = null;
      set({
        mode: "guide",
        modelStatus: "error",
        error: /cache|fetch|network|request failed/i.test(
          String(error?.message || error),
        )
          ? "The model files could not be downloaded. Your network or the model host may require human verification. No AI model was activated; the AAUB guide still works."
          : (error?.message || String(error) || "The model could not load.") +
            " The AAUB guide remains available.",
      });
    }
    return null;
  }
}
export function disableLocalAI() {
  generation++;
  cancelLoading?.();
  cancelLoading = null;
  try {
    engine?.interruptGenerate();
    engine?.unload().catch(() => {});
  } catch {
    /* worker termination releases resources */
  }
  worker?.terminate();
  worker = null;
  engine = null;
  useRobot.getState().set({
    mode: "guide",
    modelStatus: "idle",
    progress: 0,
    progressText: "",
    error: "",
    modelId: null,
  });
}
export async function clearLocalModelCache() {
  disableLocalAI();
  const { deleteModelAllInfoInCache } = await import("@mlc-ai/web-llm");
  await deleteModelAllInfoInCache(MODEL_ID);
}
