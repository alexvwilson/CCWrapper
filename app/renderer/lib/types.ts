/** Types shared between the renderer and the IPC bridge. */

export interface SessionInitInfo {
  sessionId: string;
  tools: string[];
  model: string;
  permissionMode: string;
  mcpServers: Array<{ name: string; status: string }>;
}

export interface SessionResult {
  text: string;
  costUsd: number;
  durationMs: number;
  numTurns: number;
  sessionId: string;
}

export interface SessionError {
  message: string;
  costUsd: number;
  durationMs: number;
  sessionId: string;
}

export interface StreamChunk {
  type: "text" | "tool_start" | "tool_input_delta" | "tool_end";
  text?: string;
  toolName?: string;
  toolUseId?: string;
  partialJson?: string;
}

export interface ToolPermissionRequest {
  id: string;
  toolName: string;
  input: Record<string, unknown>;
  title?: string;
  displayName?: string;
  description?: string;
}

export interface QuestionRequest {
  id: string;
  questions: Array<{
    question: string;
    header: string;
    options: Array<{ label: string; description: string }>;
    multiSelect: boolean;
  }>;
}

export interface ToolResultEvent {
  toolUseId: string;
  output: string;
  isError: boolean;
}

export interface ToolProgress {
  toolUseId: string;
  toolName: string;
  elapsedSeconds: number;
}

// Chat message model for the UI
export type ChatMessage =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; toolCalls?: ToolCallInfo[] }
  | { role: "permission"; request: ToolPermissionRequest }
  | { role: "question"; request: QuestionRequest }
  | { role: "system"; text: string };

export interface ToolCallInfo {
  toolName: string;
  toolUseId: string;
  input: string;
  output?: string;
  isError?: boolean;
}
