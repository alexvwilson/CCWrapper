import { useState } from "react";
import type { ToolCallInfo } from "../lib/types";

interface ToolCallBlockProps {
  tool: ToolCallInfo;
}

export default function ToolCallBlock({ tool }: ToolCallBlockProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="tool-call">
      <div className="tool-header" onClick={() => setExpanded(!expanded)}>
        <span className="tool-icon">{tool.isError ? "!" : ">"}</span>
        <span className="tool-name">{tool.toolName}</span>
        <span className="tool-expand">{expanded ? "[-]" : "[+]"}</span>
      </div>
      {expanded && (
        <div className="tool-details">
          {tool.input && (
            <div className="tool-section">
              <div className="tool-section-label">Input</div>
              <pre className="tool-pre">{formatJson(tool.input)}</pre>
            </div>
          )}
          {tool.output !== undefined && (
            <div className="tool-section">
              <div className="tool-section-label">
                {tool.isError ? "Error" : "Output"}
              </div>
              <pre className="tool-pre">{truncate(tool.output, 2000)}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function formatJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max) + "\n... (truncated)";
}
