/**
 * CCWrapper — The main wrapper class around Claude Code's Agent SDK.
 *
 * Provides a typed EventEmitter interface that decouples Claude Code's
 * chat/tool/permission logic from any particular UI framework.
 */

import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import {
  query,
  type Query,
  type SDKMessage,
  type CanUseTool,
  type PermissionResult,
  type OnElicitation,
} from "@anthropic-ai/claude-agent-sdk";
import type { ElicitResult } from "@modelcontextprotocol/sdk/types.js";
import type {
  CCWrapperOptions,
  CCWrapperEventMap,
  StreamChunk,
  AssistantMessage,
  ContentBlock,
  ToolResult,
  ToolPermissionRequest,
  PermissionDecision,
  QuestionRequest,
  ElicitationRequestEvent,
} from "./types.js";

// ---------------------------------------------------------------------------
// Deferred promise helper
// ---------------------------------------------------------------------------

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// ---------------------------------------------------------------------------
// Typed emitter helper
// ---------------------------------------------------------------------------

type EventKey = keyof CCWrapperEventMap;

export interface TypedEmitter {
  on<K extends EventKey>(event: K, listener: (...args: CCWrapperEventMap[K]) => void): this;
  off<K extends EventKey>(event: K, listener: (...args: CCWrapperEventMap[K]) => void): this;
  once<K extends EventKey>(event: K, listener: (...args: CCWrapperEventMap[K]) => void): this;
  emit<K extends EventKey>(event: K, ...args: CCWrapperEventMap[K]): boolean;
}

// ---------------------------------------------------------------------------
// CCWrapper
// ---------------------------------------------------------------------------

export class CCWrapper extends (EventEmitter as new () => TypedEmitter) {
  private options: CCWrapperOptions;
  private currentQuery: Query | null = null;
  private sessionId: string | null = null;
  private processing = false;

  /** Pending permission requests waiting for GUI resolution. */
  private pendingPermissions = new Map<string, Deferred<PermissionResult>>();

  /** Pending question requests waiting for GUI resolution. */
  private pendingQuestions = new Map<string, Deferred<Record<string, unknown>>>();

  /** Pending elicitation requests waiting for GUI resolution. */
  private pendingElicitations = new Map<string, Deferred<ElicitResult>>();

  constructor(options: CCWrapperOptions = {}) {
    super();
    this.options = {
      cwd: process.cwd(),
      streaming: true,
      ...options,
    };
  }

  // -----------------------------------------------------------------------
  // Public API
  // -----------------------------------------------------------------------

  /** Send a prompt and start processing the response stream. */
  async submitPrompt(text: string): Promise<void> {
    if (this.processing) {
      throw new Error("A prompt is already being processed. Call interrupt() first.");
    }
    this.processing = true;

    try {
      const q = query({
        prompt: text,
        options: {
          cwd: this.options.cwd,
          model: this.options.model,
          allowedTools: this.options.allowedTools,
          disallowedTools: this.options.disallowedTools,
          mcpServers: this.options.mcpServers as any,
          permissionMode: this.options.permissionMode,
          includePartialMessages: this.options.streaming ?? true,
          maxTurns: this.options.maxTurns,
          maxBudgetUsd: this.options.maxBudgetUsd,
          continue: this.options.continue,
          resume: this.options.resume,
          canUseTool: this.buildCanUseTool(),
          onElicitation: this.buildOnElicitation(),
          extraArgs: this.buildExtraArgs(),
        },
      });

      this.currentQuery = q;

      // After first use, clear continue/resume so subsequent calls start fresh turns
      this.options.continue = undefined;
      this.options.resume = undefined;

      await this.consumeStream(q);
    } finally {
      this.processing = false;
      this.currentQuery = null;
    }
  }

  /** Interrupt the currently running query. */
  async interrupt(): Promise<void> {
    if (this.currentQuery) {
      await this.currentQuery.interrupt();
    }
  }

  /** Close the wrapper and terminate any running query. */
  close(): void {
    // Reject all pending interactions
    for (const [id, d] of this.pendingPermissions) {
      d.reject(new Error("Wrapper closed"));
      this.pendingPermissions.delete(id);
    }
    for (const [id, d] of this.pendingQuestions) {
      d.reject(new Error("Wrapper closed"));
      this.pendingQuestions.delete(id);
    }
    for (const [id, d] of this.pendingElicitations) {
      d.reject(new Error("Wrapper closed"));
      this.pendingElicitations.delete(id);
    }
    this.currentQuery?.close();
    this.currentQuery = null;
    this.processing = false;
  }

  /** Whether a query is currently processing. */
  get isProcessing(): boolean {
    return this.processing;
  }

  /** The current session ID (available after session:init). */
  getSessionId(): string | null {
    return this.sessionId;
  }

  // -----------------------------------------------------------------------
  // Resolve pending interactions
  // -----------------------------------------------------------------------

  /** Resolve a pending permission request. */
  resolvePermission(id: string, decision: PermissionDecision): void {
    const pending = this.pendingPermissions.get(id);
    if (!pending) {
      throw new Error(`No pending permission request with id: ${id}`);
    }
    this.pendingPermissions.delete(id);

    if (decision.allow) {
      pending.resolve({
        behavior: "allow",
        updatedInput: decision.updatedInput,
        updatedPermissions: decision.updatedPermissions,
      });
    } else {
      pending.resolve({
        behavior: "deny",
        message: "User denied this operation",
      });
    }
  }

  /** Resolve a pending AskUserQuestion request. */
  resolveQuestion(id: string, answers: Record<string, string>): void {
    const pending = this.pendingQuestions.get(id);
    if (!pending) {
      throw new Error(`No pending question request with id: ${id}`);
    }
    this.pendingQuestions.delete(id);
    pending.resolve(answers);
  }

  /** Resolve a pending MCP elicitation request. */
  resolveElicitation(
    id: string,
    result: { action: "accept"; content?: Record<string, unknown> } | { action: "decline" | "cancel" }
  ): void {
    const pending = this.pendingElicitations.get(id);
    if (!pending) {
      throw new Error(`No pending elicitation request with id: ${id}`);
    }
    this.pendingElicitations.delete(id);
    pending.resolve(result as ElicitResult);
  }

  // -----------------------------------------------------------------------
  // Internals — stream consumption
  // -----------------------------------------------------------------------

  private async consumeStream(q: Query): Promise<void> {
    for await (const message of q) {
      this.handleMessage(message);
    }
  }

  private handleMessage(msg: SDKMessage): void {
    switch (msg.type) {
      case "system":
        this.handleSystemMessage(msg);
        break;

      case "assistant":
        this.handleAssistantMessage(msg);
        break;

      case "user":
        this.handleUserMessage(msg);
        break;

      case "result":
        this.handleResultMessage(msg);
        break;

      case "stream_event":
        this.handleStreamEvent(msg);
        break;

      case "tool_progress":
        this.emit("tool:progress", {
          toolUseId: msg.tool_use_id,
          toolName: msg.tool_name,
          elapsedSeconds: msg.elapsed_time_seconds,
        });
        break;

      // Silently ignore other message types (rate_limit_event, etc.)
      default:
        break;
    }
  }

  private handleSystemMessage(msg: SDKMessage): void {
    // SDKSystemMessage has subtype "init"
    if ("subtype" in msg && msg.subtype === "init") {
      const init = msg as any;
      this.sessionId = init.session_id;
      this.emit("session:init", {
        sessionId: init.session_id,
        tools: init.tools ?? [],
        model: init.model ?? "",
        permissionMode: init.permissionMode ?? "default",
        mcpServers: init.mcp_servers ?? [],
      });
    }
  }

  private handleAssistantMessage(msg: SDKMessage): void {
    if (msg.type !== "assistant") return;
    const assistantMsg = msg as any;
    const betaMessage = assistantMsg.message;

    const content: ContentBlock[] = (betaMessage.content ?? []).map((block: any) => {
      if (block.type === "text") {
        return { type: "text" as const, text: block.text };
      }
      if (block.type === "tool_use") {
        return {
          type: "tool_use" as const,
          id: block.id,
          name: block.name,
          input: block.input ?? {},
        };
      }
      // Fall through for thinking blocks etc — treat as text
      return { type: "text" as const, text: "" };
    });

    this.emit("assistant:message", {
      content,
      model: betaMessage.model ?? "",
      sessionId: assistantMsg.session_id ?? "",
    });
  }

  private handleUserMessage(msg: SDKMessage): void {
    if (msg.type !== "user") return;
    const userMsg = msg as any;
    const messageContent = userMsg.message?.content;

    if (!Array.isArray(messageContent)) return;

    for (const block of messageContent) {
      if (block.type === "tool_result") {
        const output =
          typeof block.content === "string"
            ? block.content
            : JSON.stringify(block.content ?? "");
        this.emit("tool:result", {
          toolUseId: block.tool_use_id ?? "",
          output,
          isError: block.is_error ?? false,
        });
      }
    }
  }

  private handleResultMessage(msg: SDKMessage): void {
    if (msg.type !== "result") return;
    const result = msg as any;

    if (result.subtype === "success") {
      this.emit("session:result", {
        text: result.result ?? "",
        costUsd: result.total_cost_usd ?? 0,
        durationMs: result.duration_ms ?? 0,
        numTurns: result.num_turns ?? 0,
        sessionId: result.session_id ?? "",
        usage: result.usage ?? {},
      });
    } else {
      // Error result
      const errors = result.errors ?? [];
      this.emit("session:error", {
        message: errors.join("; ") || `Query failed: ${result.subtype}`,
        costUsd: result.total_cost_usd ?? 0,
        durationMs: result.duration_ms ?? 0,
        sessionId: result.session_id ?? "",
      });
    }
  }

  private handleStreamEvent(msg: SDKMessage): void {
    if (msg.type !== "stream_event") return;
    const streamMsg = msg as any;
    const event = streamMsg.event;
    if (!event) return;

    if (event.type === "content_block_start") {
      const block = event.content_block;
      if (block?.type === "tool_use") {
        this.emit("stream:chunk", {
          type: "tool_start",
          toolName: block.name,
          toolUseId: block.id,
        });
      }
    } else if (event.type === "content_block_delta") {
      const delta = event.delta;
      if (delta?.type === "text_delta" && delta.text) {
        this.emit("stream:chunk", { type: "text", text: delta.text });
      } else if (delta?.type === "input_json_delta" && delta.partial_json) {
        this.emit("stream:chunk", {
          type: "tool_input_delta",
          partialJson: delta.partial_json,
        });
      }
    } else if (event.type === "content_block_stop") {
      // We don't have enough context to know if this was a tool_use block
      // that ended, but tool_end can be emitted generically
      this.emit("stream:chunk", { type: "tool_end" });
    }
  }

  // -----------------------------------------------------------------------
  // Internals — canUseTool callback
  // -----------------------------------------------------------------------

  private buildCanUseTool(): CanUseTool {
    return async (toolName, input, options): Promise<PermissionResult> => {
      // Handle AskUserQuestion specially — surface as a structured question
      if (toolName === "AskUserQuestion") {
        return this.handleAskUserQuestion(input, options.toolUseID);
      }

      // For all other tools, emit a permission request and wait for resolution
      const id = randomUUID();

      const request: ToolPermissionRequest = {
        id,
        toolName,
        input,
        title: options.title,
        displayName: options.displayName,
        description: options.description,
        decisionReason: options.decisionReason,
        blockedPath: options.blockedPath,
        suggestions: options.suggestions,
      };

      const d = deferred<PermissionResult>();
      this.pendingPermissions.set(id, d);

      this.emit("permission:request", request);

      // Block until the GUI resolves this
      return d.promise;
    };
  }

  private async handleAskUserQuestion(
    input: Record<string, unknown>,
    toolUseID: string
  ): Promise<PermissionResult> {
    const id = randomUUID();
    const rawQuestions = (input.questions as any[]) ?? [];

    const questions = rawQuestions.map((q: any) => ({
      question: q.question ?? "",
      header: q.header ?? "",
      options: (q.options ?? []).map((o: any) => ({
        label: o.label ?? "",
        description: o.description ?? "",
      })),
      multiSelect: q.multiSelect ?? false,
    }));

    const request: QuestionRequest = { id, questions };
    const d = deferred<Record<string, unknown>>();
    this.pendingQuestions.set(id, d);

    this.emit("question:request", request);

    // Wait for the GUI to provide answers
    const answers = await d.promise;

    return {
      behavior: "allow",
      updatedInput: {
        ...input,
        answers,
      },
    };
  }

  // -----------------------------------------------------------------------
  // Internals — onElicitation callback
  // -----------------------------------------------------------------------

  private buildOnElicitation(): OnElicitation {
    return async (request, { signal }): Promise<ElicitResult> => {
      const id = randomUUID();

      const event: ElicitationRequestEvent = {
        id,
        serverName: request.serverName,
        message: request.message,
        mode: request.mode,
        url: request.url,
        requestedSchema: request.requestedSchema,
      };

      const d = deferred<ElicitResult>();
      this.pendingElicitations.set(id, d);

      // If the signal aborts, auto-decline
      signal.addEventListener("abort", () => {
        if (this.pendingElicitations.has(id)) {
          this.pendingElicitations.delete(id);
          d.resolve({ action: "decline" } as ElicitResult);
        }
      });

      this.emit("elicitation:request", event);

      return d.promise;
    };
  }

  // -----------------------------------------------------------------------
  // Internals — extra args builder
  // -----------------------------------------------------------------------

  private buildExtraArgs(): Record<string, string | null> | undefined {
    const args: Record<string, string | null> = {};

    if (this.options.systemPrompt) {
      args["system-prompt"] = this.options.systemPrompt;
    }
    if (this.options.appendSystemPrompt) {
      args["append-system-prompt"] = this.options.appendSystemPrompt;
    }

    return Object.keys(args).length > 0 ? args : undefined;
  }
}
