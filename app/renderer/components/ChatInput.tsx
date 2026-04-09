import { useState, useRef, useEffect } from "react";

interface ChatInputProps {
  onSubmit: (text: string) => void;
  onInterrupt: () => void;
  processing: boolean;
  cwd: string;
}

export default function ChatInput({
  onSubmit,
  onInterrupt,
  processing,
  cwd,
}: ChatInputProps) {
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    textareaRef.current?.focus();
  }, [processing]);

  const handleSubmit = () => {
    if (text.trim() && !processing) {
      onSubmit(text.trim());
      setText("");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="chat-input-container">
      <div className="cwd-label">{cwd || "..."}</div>
      <div className="chat-input-row">
        <textarea
          ref={textareaRef}
          className="chat-textarea"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={processing ? "Processing..." : "Ask Claude Code..."}
          disabled={processing}
          rows={1}
        />
        {processing ? (
          <button className="btn btn-danger" onClick={onInterrupt}>
            Stop
          </button>
        ) : (
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={!text.trim()}
          >
            Send
          </button>
        )}
      </div>
    </div>
  );
}
