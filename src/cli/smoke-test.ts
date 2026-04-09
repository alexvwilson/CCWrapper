#!/usr/bin/env npx tsx
/**
 * Non-interactive smoke test — sends a single prompt, prints events, exits.
 */

import { CCWrapper } from "../core/wrapper.js";

const wrapper = new CCWrapper({
  permissionMode: "bypassPermissions",
  streaming: true,
});

wrapper.on("session:init", (info) => {
  console.log(`[init] session=${info.sessionId} model=${info.model}`);
});

wrapper.on("stream:chunk", (chunk) => {
  if (chunk.type === "text") {
    process.stdout.write(chunk.text ?? "");
  } else {
    console.log(`[stream] ${chunk.type} ${chunk.toolName ?? ""}`);
  }
});

wrapper.on("assistant:message", (msg) => {
  console.log(`\n[assistant] ${msg.content.length} blocks`);
});

wrapper.on("tool:result", (result) => {
  console.log(`[tool_result] error=${result.isError} ${result.output.slice(0, 100)}`);
});

wrapper.on("session:result", (result) => {
  console.log(`[result] turns=${result.numTurns} cost=$${result.costUsd.toFixed(4)} time=${result.durationMs}ms`);
});

wrapper.on("session:error", (err) => {
  console.error(`[error] ${err.message}`);
});

async function main() {
  console.log("Sending prompt: 'Say hello in exactly 3 words'\n");
  try {
    await wrapper.submitPrompt("Say hello in exactly 3 words");
  } catch (e: any) {
    console.error("Fatal:", e.message);
  } finally {
    wrapper.close();
  }
}

main();
