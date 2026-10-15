import { WebWorkerMLCEngineHandler } from "@mlc-ai/web-llm";

// Loaded only after the visitor explicitly enables the optional model.
const handler = new WebWorkerMLCEngineHandler();
self.onmessage = (event) => handler.onmessage(event);
