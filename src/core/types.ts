/**
 * CCWrapper type definitions.
 *
 * These types define the wrapper's public API surface. They are deliberately
 * simpler than the underlying SDK types — the wrapper normalizes SDK messages
 * into these shapes so consumers don't need to depend on the SDK directly.
 */

import type {
  PermissionUpdate,
  PermissionMode,
  SDKSessionInfo,
} from "@anthropic-ai/claude-agent-sdk";

// Re-export SDK types that consumers may need
export type { PermissionMode, PermissionUpdate, SDKSessionInfo };

// ---------------------------------------------------------------------------
// Constructor options
// ---------------------------------------------------------------------------

export interface CCWrapperOptions {
  /** Working directory for the session. Defaults to process.cwd(). */
  cwd?: string;

  /** Tools that are auto-allowed without prompting. */
  allowedTools?: string[];

  /** Tools that are removed entirely from the model's context. */
  disallowedTools?: string[];

  /** Model to use (e.g. "claude-sonnet-4-6"). */
  model?: string;

  /** MCP server configurations keyed by name. */
  mcpServers?: Record<string, McpServerConfig>;

  /** Permission mode for the session. */
  permissionMode?: PermissionMode;

  /** Replace the default system prompt entirely. */
  systemPrompt?: string;

  /** Append to the default system prompt. */
  appendSystemPrompt?: string;

  /** Resume an existing session by ID. */
  resume?: string;

  /** Continue the most recent session in the cwd. */
  continue?: boolean;

  /** Include streaming partial messages (text deltas). */
  streaming?: boolean;

  /** Maximum turns before the query stops. */
  maxTurns?: number;

  /** Maximum spend in USD. */
  maxBudgetUsd?: number;
}

/** Minimal MCP server config — mirrors the SDK's process transport shape. */
export interface McpServerConfig {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

// ---------------------------------------------------------------------------
// Event payloads
// ---------------------------------------------------------------------------

/** Emitted once on session start. */
export interface SessionInitInfo {
  sessionId: string;
  tools: string[];
  model: string;
  permissionMode: PermissionMode;
  mcpServers: Array<{ name: string; status: string }>;
}

/** Emitted when a query completes successfully. */
export interface SessionResult {
  text: string;
  costUsd: number;
  durationMs: number;
  numTurns: number;
  sessionId: string;
  usage: Record<string, unknown>;
}

/** Emitted when a query ends with an error. */
export interface SessionError {
  message: string;
  costUsd: number;
  durationMs: number;
  sessionId: string;
}

/** Incremental streaming chunk. */
export interface StreamChunk {
  type: "text" | "tool_start" | "tool_input_delta" | "tool_end";
  /** Text content (for type "text"). */
  text?: string;
  /** Tool name (for type "tool_start"). */
  toolName?: string;
  /** Tool use ID (for tool_start / tool_input_delta / tool_end). */
  toolUseId?: string;
  /** Partial JSON input (for type "tool_input_delta"). */
  partialJson?: string;
}

/** A complete assistant message with all content blocks. */
export interface AssistantMessage {
  content: ContentBlock[];
  model: string;
  sessionId: string;
}

export type ContentBlock = TextBlock | ToolUseBlock;

export interface TextBlock {
  type: "text";
  text: string;
}

export interface ToolUseBlock {
  type: "tool_use";
  id: string;
  name: string;
  input: Record<string, unknown>;
}

/** Emitted when a tool result arrives. */
export interface ToolResult {
  toolUseId: string;
  output: string;
  isError: boolean;
}

// ---------------------------------------------------------------------------
// Permission flow
// ---------------------------------------------------------------------------

/** Emitted when Claude wants to use a tool that requires approval. */
export interface ToolPermissionRequest {
  /** Unique ID for correlating the response. */
  id: string;
  toolName: string;
  input: Record<string, unknown>;
  /** Human-readable title (e.g. "Claude wants to run: ls -la"). */
  title?: string;
  /** Short noun phrase for compact UI (e.g. "Run command"). */
  displayName?: string;
  /** Explanation of why this was blocked. */
  description?: string;
  decisionReason?: string;
  blockedPath?: string;
  suggestions?: PermissionUpdate[];
}

export interface PermissionDecision {
  allow: boolean;
  /** Modified tool input (only when allow=true). */
  updatedInput?: Record<string, unknown>;
  /** Permission updates to apply for future calls. */
  updatedPermissions?: PermissionUpdate[];
}

// ---------------------------------------------------------------------------
// AskUserQuestion flow
// ---------------------------------------------------------------------------

export interface QuestionOption {
  label: string;
  description: string;
}

export interface Question {
  question: string;
  header: string;
  options: QuestionOption[];
  multiSelect: boolean;
}

/** Emitted when Claude uses the AskUserQuestion tool. */
export interface QuestionRequest {
  id: string;
  questions: Question[];
}

// ---------------------------------------------------------------------------
// MCP elicitation flow
// ---------------------------------------------------------------------------

/** Emitted when an MCP server needs user input. */
export interface ElicitationRequestEvent {
  id: string;
  serverName: string;
  message: string;
  mode?: "form" | "url";
  url?: string;
  requestedSchema?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Tool progress
// ---------------------------------------------------------------------------

export interface ToolProgress {
  toolUseId: string;
  toolName: string;
  elapsedSeconds: number;
}

// ---------------------------------------------------------------------------
// Event map (for typed EventEmitter)
// ---------------------------------------------------------------------------

export interface CCWrapperEventMap {
  // Lifecycle
  "session:init": [info: SessionInitInfo];
  "session:result": [result: SessionResult];
  "session:error": [error: SessionError];

  // Streaming
  "stream:chunk": [chunk: StreamChunk];

  // Complete messages
  "assistant:message": [message: AssistantMessage];
  "tool:result": [result: ToolResult];

  // Interaction requests — GUI must resolve these via wrapper methods
  "permission:request": [request: ToolPermissionRequest];
  "question:request": [request: QuestionRequest];
  "elicitation:request": [request: ElicitationRequestEvent];

  // Tool progress
  "tool:progress": [progress: ToolProgress];
}
