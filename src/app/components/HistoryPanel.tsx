"use client";

export interface HistoryEntry {
  id: string;
  timestamp: number;
  state: string;
  payload: Record<string, unknown>;
  response: Record<string, unknown> | null;
  error: string | null;
  elapsed: number;
}

interface Props {
  entries: HistoryEntry[];
  onSelect: (entry: HistoryEntry) => void;
  onClear: () => void;
}

export default function HistoryPanel({ entries, onSelect, onClear }: Props) {
  if (entries.length === 0) {
    return (
      <div
        style={{
          padding: 20,
          textAlign: "center",
          color: "var(--muted)",
          fontSize: 13,
        }}
      >
        No requests yet. Run a query to see history here.
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 10,
        }}
      >
        <span style={{ fontSize: 12, color: "var(--muted)" }}>
          {entries.length} request{entries.length !== 1 ? "s" : ""}
        </span>
        <button
          onClick={onClear}
          style={{
            background: "none",
            border: "none",
            color: "var(--error)",
            cursor: "pointer",
            fontSize: 12,
          }}
        >
          Clear all
        </button>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 6,
          maxHeight: 400,
          overflowY: "auto",
        }}
      >
        {entries.map((entry) => (
          <button
            key={entry.id}
            onClick={() => onSelect(entry)}
            style={{
              background: "var(--card)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              padding: "10px 12px",
              cursor: "pointer",
              textAlign: "left",
              color: "var(--foreground)",
              transition: "border-color 0.15s",
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.borderColor = "var(--accent)")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.borderColor = "var(--border)")
            }
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 4,
              }}
            >
              <span style={{ fontSize: 12, color: "var(--muted)" }}>
                {new Date(entry.timestamp).toLocaleTimeString()}
              </span>
              <span
                style={{
                  fontSize: 11,
                  padding: "1px 6px",
                  borderRadius: 4,
                  background: entry.error
                    ? "rgba(239, 68, 68, 0.15)"
                    : "rgba(34, 197, 94, 0.15)",
                  color: entry.error ? "var(--error)" : "var(--success)",
                }}
              >
                {entry.error ? "Error" : `${entry.elapsed}ms`}
              </span>
            </div>
            <div
              style={{
                fontSize: 13,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {entry.state.slice(0, 80) || "(empty state)"}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
