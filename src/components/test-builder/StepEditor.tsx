import { type TestStep, type HttpMethod } from "@/types/testPlan";

interface StepEditorProps {
  step: TestStep;
  index: number;
  onChange: (updated: TestStep) => void;
  onRemove: () => void;
}

const HTTP_METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

const METHOD_COLORS: Record<HttpMethod, string> = {
  GET: "bg-green-500/10 text-green-500",
  POST: "bg-blue-500/10 text-blue-500",
  PUT: "bg-yellow-500/10 text-yellow-500",
  PATCH: "bg-orange-500/10 text-orange-500",
  DELETE: "bg-red-500/10 text-red-500",
  HEAD: "bg-purple-500/10 text-purple-500",
  OPTIONS: "bg-gray-500/10 text-gray-400",
};

/**
 * Editor for a single HTTP request step within a scenario.
 * Supports method selection, path, headers, body, and assertions.
 */
export function StepEditor({ step, index, onChange, onRemove }: StepEditorProps) {
  const updateField = <K extends keyof TestStep>(field: K, value: TestStep[K]) => {
    onChange({ ...step, [field]: value });
  };

  return (
    <div className="rounded-md border border-border bg-background p-3 space-y-3">
      {/* Step header */}
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground font-mono w-5">{index + 1}.</span>

        {/* Method selector */}
        <select
          value={step.method}
          onChange={(e) => updateField("method", e.target.value as HttpMethod)}
          className={`rounded px-2 py-1 text-xs font-bold border-0 cursor-pointer ${METHOD_COLORS[step.method]}`}
          aria-label="HTTP method"
        >
          {HTTP_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>

        {/* Path */}
        <input
          type="text"
          value={step.path}
          onChange={(e) => updateField("path", e.target.value)}
          className="flex-1 rounded-md border border-input bg-background px-2 py-1 text-sm font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          placeholder="/api/endpoint"
          aria-label={`Step ${index + 1} path`}
        />

        {/* Remove button */}
        <button
          onClick={onRemove}
          className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          aria-label={`Remove step ${index + 1}`}
          title="Remove step"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Step name */}
      <input
        type="text"
        value={step.name}
        onChange={(e) => updateField("name", e.target.value)}
        className="w-full rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
        placeholder="Step name (e.g., Login Request)"
        aria-label={`Step ${index + 1} name`}
      />

      {/* Headers (collapsible) */}
      <HeadersEditor
        headers={step.headers ?? {}}
        onChange={(headers) => updateField("headers", headers)}
      />

      {/* Body (for POST/PUT/PATCH) */}
      {(step.method === "POST" || step.method === "PUT" || step.method === "PATCH") && (
        <BodyEditor
          body={step.body}
          onChange={(body) => updateField("body", body)}
        />
      )}
    </div>
  );
}

// ─── Headers Editor ─────────────────────────────────────────────────────────

interface HeadersEditorProps {
  headers: Record<string, string>;
  onChange: (headers: Record<string, string>) => void;
}

function HeadersEditor({ headers, onChange }: HeadersEditorProps) {
  const entries = Object.entries(headers);

  const addHeader = () => {
    onChange({ ...headers, "": "" });
  };

  const updateHeader = (oldKey: string, newKey: string, value: string) => {
    const updated = { ...headers };
    if (oldKey !== newKey) {
      delete updated[oldKey];
    }
    updated[newKey] = value;
    onChange(updated);
  };

  const removeHeader = (key: string) => {
    const updated = { ...headers };
    delete updated[key];
    onChange(updated);
  };

  return (
    <details className="group">
      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
        Headers ({entries.length})
      </summary>
      <div className="mt-2 space-y-1">
        {entries.map(([key, value], i) => (
          <div key={i} className="flex items-center gap-1">
            <input
              type="text"
              value={key}
              onChange={(e) => updateHeader(key, e.target.value, value)}
              className="w-1/3 rounded border border-input bg-background px-2 py-0.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              placeholder="Header name"
              aria-label={`Header ${i + 1} name`}
            />
            <span className="text-xs text-muted-foreground">:</span>
            <input
              type="text"
              value={value}
              onChange={(e) => updateHeader(key, key, e.target.value)}
              className="flex-1 rounded border border-input bg-background px-2 py-0.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              placeholder="Value"
              aria-label={`Header ${i + 1} value`}
            />
            <button
              onClick={() => removeHeader(key)}
              className="text-xs text-muted-foreground hover:text-destructive"
              aria-label={`Remove header ${key}`}
            >
              ×
            </button>
          </div>
        ))}
        <button
          onClick={addHeader}
          className="text-xs text-primary hover:underline"
        >
          + Add Header
        </button>
      </div>
    </details>
  );
}

// ─── Body Editor ────────────────────────────────────────────────────────────

interface BodyEditorProps {
  body: TestStep["body"];
  onChange: (body: TestStep["body"]) => void;
}

function BodyEditor({ body, onChange }: BodyEditorProps) {
  const bodyType = body?.type ?? "none";
  const content = body?.type === "raw" ? body.content : body?.type === "template" ? body.template : "";

  return (
    <details className="group">
      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
        Request Body
      </summary>
      <div className="mt-2 space-y-2">
        <select
          value={bodyType}
          onChange={(e) => {
            const type = e.target.value as "none" | "raw" | "template";
            if (type === "none") {
              onChange({ type: "none" });
            } else if (type === "raw") {
              onChange({ type: "raw", content: content });
            } else {
              onChange({ type: "template", template: content });
            }
          }}
          className="rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
          aria-label="Body type"
        >
          <option value="none">None</option>
          <option value="raw">Raw JSON</option>
          <option value="template">Template (with variables)</option>
        </select>

        {bodyType !== "none" && (
          <textarea
            value={content}
            onChange={(e) => {
              if (bodyType === "raw") {
                onChange({ type: "raw", content: e.target.value });
              } else {
                onChange({ type: "template", template: e.target.value });
              }
            }}
            className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs font-mono text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            rows={4}
            placeholder={bodyType === "template"
              ? '{"email": "{{data.email}}", "password": "{{data.password}}"}'
              : '{"key": "value"}'
            }
            aria-label="Request body content"
          />
        )}
      </div>
    </details>
  );
}
