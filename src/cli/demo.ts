#!/usr/bin/env npx tsx
/**
 * Interactive CLI demo for CCWrapper.
 *
 * Exercises all wrapper features:
 *   - Streaming text output
 *   - Tool call visibility (start / result)
 *   - Permission prompt flow
 *   - Structured question (AskUserQuestion) flow
 *   - MCP elicitation flow
 *
 * Usage:
 *   npx tsx src/cli/demo.ts                        # default permission mode
 *   npx tsx src/cli/demo.ts --mode acceptEdits      # auto-accept edits
 */

import * as readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { CCWrapper } from "../core/wrapper.js";
import type {
  ToolPermissionRequest,
  QuestionRequest,
  ElicitationRequestEvent,
  StreamChunk,
  AssistantMessage,
  ToolResult,
  SessionInitInfo,
  SessionResult,
  SessionError,
  ToolProgress,
} from "../core/types.js";

// ---------------------------------------------------------------------------
// Parse CLI args
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
let permissionMode: string | undefined;
let model: string | undefined;
let resumeSession: string | undefined;

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--mode" && args[i + 1]) {
    permissionMode = args[++i];
  } else if (args[i] === "--model" && args[i + 1]) {
    model = args[++i];
  } else if (args[i] === "--resume" && args[i + 1]) {
    resumeSession = args[++i];
  }
}

// ---------------------------------------------------------------------------
// Colour helpers (basic ANSI)
// ---------------------------------------------------------------------------

const dim = (s: string) => `\x1b[2m${s}\x1b[22m`;
const cyan = (s: string) => `\x1b[36m${s}\x1b[39m`;
const yellow = (s: string) => `\x1b[33m${s}\x1b[39m`;
const green = (s: string) => `\x1b[32m${s}\x1b[39m`;
const red = (s: string) => `\x1b[31m${s}\x1b[39m`;
const bold = (s: string) => `\x1b[1m${s}\x1b[22m`;

// ---------------------------------------------------------------------------
// Create wrapper
// ---------------------------------------------------------------------------

const wrapper = new CCWrapper({
  permissionMode: (permissionMode as any) ?? "default",
  model,
  resume: resumeSession,
  streaming: true,
});

// ---------------------------------------------------------------------------
// Wire up events
// ---------------------------------------------------------------------------

// Track whether we're mid-stream (to insert newlines cleanly)
let streamingText = false;

function ensureNewline() {
  if (streamingText) {
    stdout.write("\n");
    streamingText = false;
  }
}

wrapper.on("session:init", (info: SessionInitInfo) => {
  console.log(
    dim(
      `Session: ${info.sessionId}\n` +
        `Model:   ${info.model}\n` +
        `Mode:    ${info.permissionMode}\n` +
        `Tools:   ${info.tools.length} available`
    )
  );
  if (info.mcpServers.length > 0) {
    console.log(
      dim(`MCP:     ${info.mcpServers.map((s) => `${s.name}(${s.status})`).join(", ")}`)
    );
  }
  console.log();
});

wrapper.on("stream:chunk", (chunk: StreamChunk) => {
  switch (chunk.type) {
    case "text":
      streamingText = true;
      stdout.write(chunk.text ?? "");
      break;
    case "tool_start":
      ensureNewline();
      stdout.write(dim(`  [${chunk.toolName}] `));
      break;
    case "tool_input_delta":
      // Show partial JSON inline in dim
      stdout.write(dim(chunk.partialJson ?? ""));
      break;
    case "tool_end":
      stdout.write("\n");
      break;
  }
});

wrapper.on("assistant:message", (_msg: AssistantMessage) => {
  ensureNewline();
  // Complete message received — we already streamed the text, so just ensure clean newline
});

wrapper.on("tool:result", (result: ToolResult) => {
  if (result.isError) {
    console.log(red(`  Error: ${truncate(result.output, 200)}`));
  } else {
    console.log(dim(`  Result: ${truncate(result.output, 200)}`));
  }
});

wrapper.on("tool:progress", (progress: ToolProgress) => {
  // Show progress dots for long-running tools
  if (progress.elapsedSeconds > 3) {
    stdout.write(dim("."));
  }
});

wrapper.on("session:result", (result: SessionResult) => {
  ensureNewline();
  console.log();
  console.log(
    dim(`--- Done (${result.numTurns} turns, $${result.costUsd.toFixed(4)}, ${result.durationMs}ms) ---`)
  );
  console.log();
});

wrapper.on("session:error", (error: SessionError) => {
  ensureNewline();
  console.log(red(`\nError: ${error.message}`));
  console.log(dim(`($${error.costUsd.toFixed(4)}, ${error.durationMs}ms)`));
  console.log();
});

// ---------------------------------------------------------------------------
// Permission prompt handler
// ---------------------------------------------------------------------------

wrapper.on("permission:request", async (request: ToolPermissionRequest) => {
  ensureNewline();
  console.log();
  console.log(yellow(bold("Permission Required")));
  if (request.title) {
    console.log(yellow(`  ${request.title}`));
  } else {
    console.log(yellow(`  Tool: ${request.toolName}`));
  }

  if (request.description) {
    console.log(dim(`  ${request.description}`));
  }

  // Show relevant input details
  if (request.toolName === "Bash" && request.input.command) {
    console.log(`  Command: ${cyan(String(request.input.command))}`);
  } else if (request.toolName === "Edit" && request.input.file_path) {
    console.log(`  File: ${cyan(String(request.input.file_path))}`);
  } else if (request.toolName === "Write" && request.input.file_path) {
    console.log(`  File: ${cyan(String(request.input.file_path))}`);
  } else {
    console.log(dim(`  Input: ${truncate(JSON.stringify(request.input), 200)}`));
  }

  if (request.decisionReason) {
    console.log(dim(`  Reason: ${request.decisionReason}`));
  }

  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    const answer = await rl.question(yellow("  Allow? (y/n/a=always): "));
    const choice = answer.trim().toLowerCase();

    if (choice === "y" || choice === "yes") {
      wrapper.resolvePermission(request.id, { allow: true });
    } else if (choice === "a" || choice === "always") {
      wrapper.resolvePermission(request.id, {
        allow: true,
        updatedPermissions: request.suggestions,
      });
    } else {
      wrapper.resolvePermission(request.id, { allow: false });
    }
  } finally {
    rl.close();
  }
});

// ---------------------------------------------------------------------------
// Structured question handler
// ---------------------------------------------------------------------------

wrapper.on("question:request", async (request: QuestionRequest) => {
  ensureNewline();
  console.log();
  console.log(cyan(bold("Claude has a question:")));

  const answers: Record<string, string> = {};

  const rl = readline.createInterface({ input: stdin, output: stdout });
  try {
    for (const q of request.questions) {
      console.log();
      console.log(cyan(`  ${q.header}: ${q.question}`));

      if (q.options.length > 0) {
        for (let i = 0; i < q.options.length; i++) {
          const opt = q.options[i];
          console.log(`    ${green(`${i + 1}.`)} ${opt.label}`);
          if (opt.description) {
            console.log(dim(`       ${opt.description}`));
          }
        }

        const hint = q.multiSelect
          ? "Enter numbers separated by commas: "
          : "Enter number: ";
        const answer = await rl.question(`  ${hint}`);

        if (q.multiSelect) {
          // Parse comma-separated numbers into labels
          const indices = answer
            .split(",")
            .map((s) => parseInt(s.trim(), 10) - 1)
            .filter((i) => i >= 0 && i < q.options.length);
          answers[q.question] = indices.map((i) => q.options[i].label).join(", ");
        } else {
          const idx = parseInt(answer.trim(), 10) - 1;
          if (idx >= 0 && idx < q.options.length) {
            answers[q.question] = q.options[idx].label;
          } else {
            // Fall back to raw text
            answers[q.question] = answer.trim();
          }
        }
      } else {
        // Free-form question
        const answer = await rl.question("  Your answer: ");
        answers[q.question] = answer.trim();
      }
    }

    wrapper.resolveQuestion(request.id, answers);
  } finally {
    rl.close();
  }
});

// ---------------------------------------------------------------------------
// MCP elicitation handler
// ---------------------------------------------------------------------------

wrapper.on("elicitation:request", async (request: ElicitationRequestEvent) => {
  ensureNewline();
  console.log();
  console.log(yellow(bold(`MCP Elicitation from ${request.serverName}:`)));
  console.log(`  ${request.message}`);

  if (request.mode === "url" && request.url) {
    console.log(cyan(`  URL: ${request.url}`));
    console.log(dim("  Open the URL above, complete the flow, then press Enter."));
    const rl = readline.createInterface({ input: stdin, output: stdout });
    await rl.question("  Press Enter when done: ");
    rl.close();
    wrapper.resolveElicitation(request.id, { action: "accept" });
  } else if (request.mode === "form" && request.requestedSchema) {
    console.log(dim(`  Schema: ${JSON.stringify(request.requestedSchema, null, 2)}`));
    const rl = readline.createInterface({ input: stdin, output: stdout });
    const answer = await rl.question("  Enter JSON response (or 'skip' to decline): ");
    rl.close();

    if (answer.trim().toLowerCase() === "skip") {
      wrapper.resolveElicitation(request.id, { action: "decline" });
    } else {
      try {
        const content = JSON.parse(answer);
        wrapper.resolveElicitation(request.id, { action: "accept", content });
      } catch {
        console.log(red("  Invalid JSON, declining."));
        wrapper.resolveElicitation(request.id, { action: "decline" });
      }
    }
  } else {
    const rl = readline.createInterface({ input: stdin, output: stdout });
    const answer = await rl.question("  Accept? (y/n): ");
    rl.close();
    wrapper.resolveElicitation(request.id, {
      action: answer.trim().toLowerCase().startsWith("y") ? "accept" : "decline",
    });
  }
});

// ---------------------------------------------------------------------------
// Main REPL loop
// ---------------------------------------------------------------------------

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max) + "...";
}

async function main() {
  console.log(bold("CCWrapper Demo"));
  console.log(dim("Type a message to chat. Ctrl+C to exit.\n"));

  const rl = readline.createInterface({ input: stdin, output: stdout });

  try {
    while (true) {
      const prompt = await rl.question(green("> "));
      const trimmed = prompt.trim();
      if (!trimmed) continue;

      if (trimmed === "/quit" || trimmed === "/exit") {
        break;
      }

      try {
        await wrapper.submitPrompt(trimmed);
      } catch (err: any) {
        console.log(red(`Error: ${err.message}`));
      }
    }
  } catch {
    // Ctrl+C or stdin closed
  } finally {
    rl.close();
    wrapper.close();
    console.log(dim("\nGoodbye."));
    process.exit(0);
  }
}

main();
