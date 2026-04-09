import { useState, useEffect, useCallback, useRef } from "react";
import type {
  ChatMessage,
  ToolCallInfo,
  StreamChunk,
  SessionInitInfo,
  SessionResult,
  SessionError,
  ToolPermissionRequest,
  QuestionRequest,
  ToolResultEvent,
} from "./types";

declare global {
  interface Window {
    ccWrapper: {
      submitPrompt: (text: string) => void;
      interrupt: () => void;
      resolvePermission: (id: string, allow: boolean) => void;
      resolveQuestion: (id: string, answer: string) => void;
      on: (channel: string, cb: (...args: any[]) => void) => () => void;
      getCwd: () => Promise<string>;
    };
  }
}

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [processing, setProcessing] = useState(false);
  const [cwd, setCwd] = useState<string>("");

  // Track streaming text accumulation
  const streamingRef = useRef("");
  const toolCallsRef = useRef<ToolCallInfo[]>([]);

  // Flush the current streaming buffer into a complete assistant message
  const flushAssistant = useCallback(() => {
    const text = streamingRef.current;
    const tools = [...toolCallsRef.current];
    if (text || tools.length > 0) {
      setMessages((prev) => {
        // Remove the last streaming assistant entry if present, replace with final
        const filtered = prev.filter(
          (m) => !(m.role === "assistant" && m === prev[prev.length - 1] && streamingRef.current !== "")
        );
        return [...filtered, { role: "assistant", text, toolCalls: tools.length > 0 ? tools : undefined }];
      });
    }
    streamingRef.current = "";
    toolCallsRef.current = [];
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.ccWrapper) return;

    window.ccWrapper.getCwd().then(setCwd);

    const unsubs: (() => void)[] = [];

    unsubs.push(
      window.ccWrapper.on("cc:session-init", (info: SessionInitInfo) => {
        setMessages((prev) => [
          ...prev,
          { role: "system", text: `Session started (model: ${info.model})` },
        ]);
      })
    );

    unsubs.push(
      window.ccWrapper.on("cc:stream-chunk", (chunk: StreamChunk) => {
        if (chunk.type === "text" && chunk.text) {
          streamingRef.current += chunk.text;
          // Update the last assistant message in-place for live streaming
          setMessages((prev) => {
            const last = prev[prev.length - 1];
            if (last?.role === "assistant") {
              return [
                ...prev.slice(0, -1),
                { ...last, text: streamingRef.current },
              ];
            }
            return [
              ...prev,
              { role: "assistant", text: streamingRef.current },
            ];
          });
        } else if (chunk.type === "tool_start" && chunk.toolName) {
          toolCallsRef.current.push({
            toolName: chunk.toolName,
            toolUseId: chunk.toolUseId ?? "",
            input: "",
          });
        } else if (chunk.type === "tool_input_delta" && chunk.partialJson) {
          const last = toolCallsRef.current[toolCallsRef.current.length - 1];
          if (last) last.input += chunk.partialJson;
        }
      })
    );

    unsubs.push(
      window.ccWrapper.on("cc:assistant-message", () => {
        flushAssistant();
      })
    );

    unsubs.push(
      window.ccWrapper.on("cc:tool-result", (result: ToolResultEvent) => {
        // Attach output to matching tool call
        const tc = toolCallsRef.current.find(
          (t) => t.toolUseId === result.toolUseId
        );
        if (tc) {
          tc.output = result.output;
          tc.isError = result.isError;
        }
      })
    );

    unsubs.push(
      window.ccWrapper.on("cc:session-result", (result: SessionResult) => {
        flushAssistant();
        setMessages((prev) => [
          ...prev,
          {
            role: "system",
            text: `Done — ${result.numTurns} turn(s), $${result.costUsd.toFixed(4)}, ${(result.durationMs / 1000).toFixed(1)}s`,
          },
        ]);
      })
    );

    unsubs.push(
      window.ccWrapper.on("cc:session-error", (error: SessionError) => {
        flushAssistant();
        setMessages((prev) => [
          ...prev,
          { role: "system", text: `Error: ${error.message}` },
        ]);
      })
    );

    unsubs.push(
      window.ccWrapper.on("cc:processing", (isProcessing: boolean) => {
        setProcessing(isProcessing);
      })
    );

    unsubs.push(
      window.ccWrapper.on(
        "cc:permission-request",
        (request: ToolPermissionRequest) => {
          setMessages((prev) => [...prev, { role: "permission", request }]);
        }
      )
    );

    unsubs.push(
      window.ccWrapper.on("cc:question-request", (request: QuestionRequest) => {
        setMessages((prev) => [...prev, { role: "question", request }]);
      })
    );

    return () => unsubs.forEach((fn) => fn());
  }, [flushAssistant]);

  const submit = useCallback(
    (text: string) => {
      if (!text.trim() || processing) return;
      // Reset streaming state for new prompt
      streamingRef.current = "";
      toolCallsRef.current = [];
      setMessages((prev) => [...prev, { role: "user", text }]);
      window.ccWrapper.submitPrompt(text);
    },
    [processing]
  );

  const interrupt = useCallback(() => {
    window.ccWrapper.interrupt();
  }, []);

  const resolvePermission = useCallback((id: string, allow: boolean) => {
    window.ccWrapper.resolvePermission(id, allow);
    setMessages((prev) =>
      prev.map((m) =>
        m.role === "permission" && m.request.id === id
          ? {
              role: "system",
              text: `Permission ${allow ? "granted" : "denied"}: ${m.request.toolName}`,
            }
          : m
      )
    );
  }, []);

  const resolveQuestion = useCallback((id: string, answer: string) => {
    window.ccWrapper.resolveQuestion(id, answer);
    setMessages((prev) =>
      prev.map((m) =>
        m.role === "question" && m.request.id === id
          ? { role: "system", text: `Answered: ${answer}` }
          : m
      )
    );
  }, []);

  return {
    messages,
    processing,
    cwd,
    submit,
    interrupt,
    resolvePermission,
    resolveQuestion,
  };
}
