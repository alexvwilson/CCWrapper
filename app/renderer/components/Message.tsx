import ReactMarkdown from "react-markdown";
import type { ChatMessage } from "../lib/types";
import ToolCallBlock from "./ToolCallBlock";
import PermissionDialog from "./PermissionDialog";
import QuestionDialog from "./QuestionDialog";

interface MessageProps {
  message: ChatMessage;
  onResolvePermission: (id: string, allow: boolean) => void;
  onResolveQuestion: (id: string, answer: string) => void;
}

export default function Message({
  message,
  onResolvePermission,
  onResolveQuestion,
}: MessageProps) {
  if (message.role === "user") {
    return (
      <div className="message message-user">
        <div className="message-label">You</div>
        <div className="message-body">{message.text}</div>
      </div>
    );
  }

  if (message.role === "assistant") {
    return (
      <div className="message message-assistant">
        <div className="message-label">Claude</div>
        {message.text && (
          <div className="message-body markdown">
            <ReactMarkdown>{message.text}</ReactMarkdown>
          </div>
        )}
        {message.toolCalls?.map((tc, i) => (
          <ToolCallBlock key={tc.toolUseId || i} tool={tc} />
        ))}
      </div>
    );
  }

  if (message.role === "permission") {
    return (
      <div className="message message-interactive">
        <PermissionDialog
          request={message.request}
          onResolve={onResolvePermission}
        />
      </div>
    );
  }

  if (message.role === "question") {
    return (
      <div className="message message-interactive">
        <QuestionDialog
          request={message.request}
          onResolve={onResolveQuestion}
        />
      </div>
    );
  }

  // system
  return (
    <div className="message message-system">
      <div className="message-body-system">{message.text}</div>
    </div>
  );
}
