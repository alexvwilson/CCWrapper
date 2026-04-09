/**
 * Session management helpers — thin wrappers around the Agent SDK's
 * session listing and retrieval functions.
 */

import {
  listSessions as sdkListSessions,
  getSessionMessages as sdkGetSessionMessages,
  getSessionInfo as sdkGetSessionInfo,
  type SDKSessionInfo,
} from "@anthropic-ai/claude-agent-sdk";

export type { SDKSessionInfo };

export interface SessionListOptions {
  /** Project directory to search. Omit to search all projects. */
  dir?: string;
  /** Maximum number of sessions to return. */
  limit?: number;
}

export interface SessionMessagesOptions {
  /** Project directory. */
  dir?: string;
  /** Maximum messages to return. */
  limit?: number;
}

/** List recent sessions, newest first. */
export async function listSessions(
  options: SessionListOptions = {}
): Promise<SDKSessionInfo[]> {
  return sdkListSessions({
    dir: options.dir,
    limit: options.limit,
  });
}

/** Get metadata for a specific session. */
export async function getSessionInfo(
  sessionId: string,
  options: { dir?: string } = {}
): Promise<SDKSessionInfo | undefined> {
  return sdkGetSessionInfo(sessionId, { dir: options.dir });
}

/** Get the messages in a session. */
export async function getSessionMessages(
  sessionId: string,
  options: SessionMessagesOptions = {}
): Promise<unknown[]> {
  return sdkGetSessionMessages(sessionId, {
    dir: options.dir,
    limit: options.limit,
  });
}
