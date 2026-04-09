import type { ToolPermissionRequest } from "../lib/types";

interface PermissionDialogProps {
  request: ToolPermissionRequest;
  onResolve: (id: string, allow: boolean) => void;
}

export default function PermissionDialog({
  request,
  onResolve,
}: PermissionDialogProps) {
  return (
    <div className="permission-dialog">
      <div className="permission-header">
        Permission Required: <strong>{request.toolName}</strong>
      </div>
      {request.title && <div className="permission-title">{request.title}</div>}
      {request.description && (
        <div className="permission-desc">{request.description}</div>
      )}
      <pre className="permission-input">
        {JSON.stringify(request.input, null, 2)}
      </pre>
      <div className="permission-actions">
        <button
          className="btn btn-primary"
          onClick={() => onResolve(request.id, true)}
        >
          Allow
        </button>
        <button
          className="btn btn-danger"
          onClick={() => onResolve(request.id, false)}
        >
          Deny
        </button>
      </div>
    </div>
  );
}
