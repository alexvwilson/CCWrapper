import { useEffect, useRef } from "react";
import type { ChatMessage } from "../lib/types";
import Message from "./Message";

interface MessageListProps {
  messages: ChatMessage[];
  onResolvePermission: (id: string, allow: boolean) => void;
  onResolveQuestion: (id: string, answer: string) => void;
}

export default function MessageList({
  messages,
  onResolvePermission,
  onResolveQuestion,
}: MessageListProps) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (messages.length === 0) {
    return (
      <div className="message-list-empty">
        <div className="empty-title">CCWrapper</div>
        <div className="empty-subtitle">
          A desktop GUI for Claude Code
        </div>
      </div>
    );
  }

  return (
    <div className="message-list">
      {messages.map((msg, i) => (
        <Message
          key={i}
          message={msg}
          onResolvePermission={onResolvePermission}
          onResolveQuestion={onResolveQuestion}
        />
      ))}
      <div ref={endRef} />
    </div>
  );
}
