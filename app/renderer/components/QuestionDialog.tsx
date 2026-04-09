import { useState } from "react";
import type { QuestionRequest } from "../lib/types";

interface QuestionDialogProps {
  request: QuestionRequest;
  onResolve: (id: string, answer: string) => void;
}

export default function QuestionDialog({
  request,
  onResolve,
}: QuestionDialogProps) {
  const [answer, setAnswer] = useState("");
  const q = request.questions[0];

  return (
    <div className="question-dialog">
      {q?.header && <div className="question-header">{q.header}</div>}
      <div className="question-text">{q?.question}</div>
      {q?.options.length > 0 ? (
        <div className="question-options">
          {q.options.map((opt, i) => (
            <button
              key={i}
              className="btn btn-option"
              onClick={() => onResolve(request.id, opt.label)}
            >
              <strong>{opt.label}</strong>
              {opt.description && <span> — {opt.description}</span>}
            </button>
          ))}
        </div>
      ) : (
        <div className="question-input-row">
          <input
            className="question-input"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onResolve(request.id, answer);
            }}
            placeholder="Type your answer..."
            autoFocus
          />
          <button
            className="btn btn-primary"
            onClick={() => onResolve(request.id, answer)}
            disabled={!answer.trim()}
          >
            Submit
          </button>
        </div>
      )}
    </div>
  );
}
