#!/usr/bin/env npx tsx
/**
 * Smoke test with tool use — reads a file via the Read tool.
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
  } else if (chunk.type === "tool_start") {
    console.log(`\n[tool_start] ${chunk.toolName} (${chunk.toolUseId})`);
  }
});

wrapper.on("assistant:message", (msg) => {
  const toolUses = msg.content.filter((b) => b.type === "tool_use");
  if (toolUses.length > 0) {
    for (const t of toolUses) {
      if (t.type === "tool_use") {
        console.log(`[tool_use] ${t.name}: ${JSON.stringify(t.input).slice(0, 100)}`);
      }
    }
  }
});

wrapper.on("tool:result", (result) => {
  const preview = result.output.slice(0, 150).replace(/\n/g, "\\n");
  console.log(`[tool_result] error=${result.isError} ${preview}`);
});

wrapper.on("session:result", (result) => {
  console.log(`\n[result] turns=${result.numTurns} cost=$${result.costUsd.toFixed(4)} time=${result.durationMs}ms`);
});

wrapper.on("session:error", (err) => {
  console.error(`[error] ${err.message}`);
});

async function main() {
  console.log("Sending prompt: 'Read the file package.json and tell me the project name'\n");
  try {
    await wrapper.submitPrompt(
      "Read the file package.json and tell me the project name. Be brief."
    );
  } catch (e: any) {
    console.error("Fatal:", e.message);
  } finally {
    wrapper.close();
  }
}

main();
