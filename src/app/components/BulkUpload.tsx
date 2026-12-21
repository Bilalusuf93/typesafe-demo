"use client";

import { useState, useRef, useCallback } from "react";

export interface BulkRow {
  rowIndex: number;
  state: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  response: any | null;
  error: string | null;
  elapsed: number;
  status: "pending" | "running" | "done" | "error";
}

interface Props {
  apiKey: string;
  model: string;
  questions: Array<{ name: string; payload: Record<string, unknown> }>;
  hasQuestions: boolean;
}

export default function BulkUpload({
  apiKey,
  model,
  questions,
  hasQuestions,
}: Props) {
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [processing, setProcessing] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [concurrency, setConcurrency] = useState(3);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef(false);

  const parseExcel = useCallback(async (file: File) => {
    const XLSX = await import("xlsx");
    const data = await file.arrayBuffer();
    const wb = XLSX.read(data, { type: "array" });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    // Read all rows, header-less — just grab column A
    const json: unknown[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

    // Filter out empty rows; first column is the state
    const parsed: BulkRow[] = [];
    for (let i = 0; i < json.length; i++) {
      const row = json[i];
      const val = row?.[0];
      if (val === undefined || val === null || String(val).trim() === "")
        continue;
      parsed.push({
        rowIndex: i + 1,
        state: String(val).trim(),
        response: null,
        error: null,
        elapsed: 0,
        status: "pending",
      });
    }
    return parsed;
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    try {
      const parsed = await parseExcel(file);
      setRows(parsed);
      setProgress({ done: 0, total: parsed.length });
    } catch {
      setRows([]);
      setFileName(null);
      alert("Failed to parse Excel file. Please upload a valid .xlsx or .xls file.");
    }
    // Reset input so same file can be re-uploaded
    if (fileRef.current) fileRef.current.value = "";
  };

  const processAll = async () => {
    if (!apiKey.trim() || !hasQuestions || rows.length === 0) return;
    abortRef.current = false;
    setProcessing(true);
    setProgress({ done: 0, total: rows.length });

    // Reset all statuses
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        response: null,
        error: null,
        elapsed: 0,
        status: "pending" as const,
      }))
    );

    const questionsObj: Record<string, Record<string, unknown>> = {};
    for (const q of questions) {
      questionsObj[q.name] = q.payload;
    }

    let doneCount = 0;
    const queue = [...Array(rows.length).keys()]; // indices

    const worker = async () => {
      while (queue.length > 0) {
        if (abortRef.current) return;
        const idx = queue.shift()!;
        const row = rows[idx];

        // Mark running
        setRows((prev) =>
          prev.map((r, i) => (i === idx ? { ...r, status: "running" } : r))
        );

        try {
          const payload = {
            model,
            state: row.state,
            questions: questionsObj,
          };
          const res = await fetch("/api/systemone", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ apiKey, payload }),
          });
          const data = await res.json();

          if (!res.ok || data.error) {
            const errMsg =
              typeof data.error === "string"
                ? data.error
                : JSON.stringify(data.error);
            setRows((prev) =>
              prev.map((r, i) =>
                i === idx
                  ? {
                      ...r,
                      status: "error",
                      error: errMsg,
                      elapsed: data.elapsed || 0,
                    }
                  : r
              )
            );
          } else {
            setRows((prev) =>
              prev.map((r, i) =>
                i === idx
                  ? {
                      ...r,
                      status: "done",
                      response: data,
                      elapsed: data._elapsed || 0,
                    }
                  : r
              )
            );
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "Network error";
          setRows((prev) =>
            prev.map((r, i) =>
              i === idx ? { ...r, status: "error", error: msg } : r
            )
          );
        }

        doneCount++;
        setProgress({ done: doneCount, total: rows.length });
      }
    };

    // Run N concurrent workers
    const workers = Array.from(
      { length: Math.min(concurrency, rows.length) },
      () => worker()
    );
    await Promise.all(workers);
    setProcessing(false);
  };

  const stopProcessing = () => {
    abortRef.current = true;
  };

  const downloadResults = async () => {
    const XLSX = await import("xlsx");
    // Build worksheet data
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const wsData: any[][] = [];

    // Header row: Row#, State, Status, Elapsed(ms), then dynamic answer columns
    const questionNames = questions.map((q) => q.name);
    const headerRow = ["Row #", "State", "Status", "Elapsed (ms)"];

    // For each question, add columns based on the first successful response
    const firstSuccess = rows.find((r) => r.response?.answers);
    if (firstSuccess) {
      for (const qName of questionNames) {
        const ans = firstSuccess.response.answers[qName];
        if (!ans) {
          headerRow.push(qName);
          continue;
        }
        switch (ans.type) {
          case "noul":
            headerRow.push(`${qName}_probability`);
            break;
          case "choice":
            headerRow.push(`${qName}_choice`, `${qName}_confidence`);
            break;
          case "score":
            headerRow.push(
              `${qName}_score`,
              `${qName}_legend`,
              `${qName}_confidence`
            );
            break;
          case "box":
            headerRow.push(
              `${qName}_top`,
              `${qName}_right`,
              `${qName}_bottom`,
              `${qName}_left`
            );
            break;
          default:
            headerRow.push(`${qName}_raw`);
        }
      }
    } else {
      for (const qName of questionNames) {
        headerRow.push(qName);
      }
    }
    headerRow.push("Error");
    wsData.push(headerRow);

    // Data rows
    for (const row of rows) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dataRow: any[] = [
        row.rowIndex,
        row.state,
        row.status,
        row.elapsed,
      ];

      if (row.response?.answers) {
        for (const qName of questionNames) {
          const ans = row.response.answers[qName];
          if (!ans) {
            // push empty cells matching header columns
            if (firstSuccess?.response?.answers?.[qName]) {
              const refAns = firstSuccess.response.answers[qName];
              switch (refAns.type) {
                case "noul":
                  dataRow.push("");
                  break;
                case "choice":
                  dataRow.push("", "");
                  break;
                case "score":
                  dataRow.push("", "", "");
                  break;
                case "box":
                  dataRow.push("", "", "", "");
                  break;
                default:
                  dataRow.push("");
              }
            } else {
              dataRow.push("");
            }
            continue;
          }
          switch (ans.type) {
            case "noul":
              dataRow.push(ans.probability);
              break;
            case "choice":
              dataRow.push(ans.choice, ans.confidence);
              break;
            case "score":
              dataRow.push(ans.score, ans.legend, ans.confidence);
              break;
            case "box":
              dataRow.push(ans.top, ans.right, ans.bottom, ans.left);
              break;
            default:
              dataRow.push(JSON.stringify(ans));
          }
        }
      } else {
        // No response — push empty cells
        for (const qName of questionNames) {
          if (firstSuccess?.response?.answers?.[qName]) {
            const refAns = firstSuccess.response.answers[qName];
            switch (refAns.type) {
              case "noul":
                dataRow.push("");
                break;
              case "choice":
                dataRow.push("", "");
                break;
              case "score":
                dataRow.push("", "", "");
                break;
              case "box":
                dataRow.push("", "", "", "");
                break;
              default:
                dataRow.push("");
            }
          } else {
            dataRow.push("");
          }
        }
      }

      dataRow.push(row.error || "");
      wsData.push(dataRow);
    }

    const ws = XLSX.utils.aoa_to_sheet(wsData);

    // Auto-width columns
    const colWidths = headerRow.map((h: string, i: number) => {
      let max = String(h).length;
      for (const dataRow of wsData.slice(1)) {
        const cellLen = String(dataRow[i] ?? "").length;
        if (cellLen > max) max = cellLen;
      }
      return { wch: Math.min(max + 2, 60) };
    });
    ws["!cols"] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Results");
    XLSX.writeFile(wb, `typesafe-results-${Date.now()}.xlsx`);
  };

  const doneCount = rows.filter(
    (r) => r.status === "done" || r.status === "error"
  ).length;
  const errorCount = rows.filter((r) => r.status === "error").length;
  const successCount = rows.filter((r) => r.status === "done").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Upload area */}
      <div
        style={{
          border: "2px dashed var(--border)",
          borderRadius: 12,
          padding: 32,
          textAlign: "center",
          transition: "border-color 0.15s",
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.currentTarget.style.borderColor = "var(--accent)";
        }}
        onDragLeave={(e) => {
          e.currentTarget.style.borderColor = "var(--border)";
        }}
        onDrop={async (e) => {
          e.preventDefault();
          e.currentTarget.style.borderColor = "var(--border)";
          const file = e.dataTransfer.files[0];
          if (file) {
            setFileName(file.name);
            try {
              const parsed = await parseExcel(file);
              setRows(parsed);
              setProgress({ done: 0, total: parsed.length });
            } catch {
              alert("Failed to parse Excel file.");
            }
          }
        }}
      >
        <div style={{ fontSize: 36, marginBottom: 8 }}>&#128196;</div>
        <p style={{ color: "var(--foreground)", fontWeight: 600, fontSize: 15 }}>
          Drop an Excel file here, or{" "}
          <label
            style={{
              color: "var(--accent)",
              cursor: "pointer",
              textDecoration: "underline",
            }}
          >
            browse
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              style={{ display: "none" }}
            />
          </label>
        </p>
        <p style={{ color: "var(--muted)", fontSize: 13, margin: "4px 0 0" }}>
          First column will be used as the &quot;state&quot; input for each row.
          .xlsx, .xls, or .csv supported.
        </p>
        {fileName && (
          <div
            style={{
              marginTop: 12,
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              background: "var(--card)",
              padding: "6px 14px",
              borderRadius: 8,
              fontSize: 13,
            }}
          >
            <span style={{ color: "var(--accent)" }}>&#128206;</span>
            <span style={{ color: "var(--foreground)" }}>{fileName}</span>
            <span style={{ color: "var(--muted)" }}>
              ({rows.length} row{rows.length !== 1 ? "s" : ""})
            </span>
            <button
              onClick={() => {
                setRows([]);
                setFileName(null);
                setProgress({ done: 0, total: 0 });
              }}
              style={{
                background: "none",
                border: "none",
                color: "var(--muted)",
                cursor: "pointer",
                fontSize: 16,
              }}
            >
              &times;
            </button>
          </div>
        )}
      </div>

      {/* Controls */}
      {rows.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <label
              style={{ fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap" }}
            >
              Concurrency
            </label>
            <select
              value={concurrency}
              onChange={(e) => setConcurrency(Number(e.target.value))}
              disabled={processing}
              style={{ width: 60 }}
            >
              {[1, 2, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          {!processing ? (
            <button
              onClick={processAll}
              disabled={!apiKey.trim() || !hasQuestions}
              style={{
                background:
                  !apiKey.trim() || !hasQuestions
                    ? "var(--border)"
                    : "linear-gradient(135deg, var(--accent), #8b5cf6)",
                color: "white",
                border: "none",
                borderRadius: 8,
                padding: "10px 24px",
                fontSize: 14,
                fontWeight: 700,
                cursor:
                  !apiKey.trim() || !hasQuestions ? "not-allowed" : "pointer",
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              &#9654; Process All ({rows.length} rows)
            </button>
          ) : (
            <button
              onClick={stopProcessing}
              style={{
                background: "var(--error)",
                color: "white",
                border: "none",
                borderRadius: 8,
                padding: "10px 24px",
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              &#9632; Stop
            </button>
          )}

          {doneCount > 0 && (
            <button
              onClick={downloadResults}
              style={{
                background: "var(--card)",
                color: "var(--foreground)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                padding: "10px 24px",
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              &#11015; Download Results (.xlsx)
            </button>
          )}
        </div>
      )}

      {/* Validation warnings */}
      {rows.length > 0 && !apiKey.trim() && (
        <div
          style={{
            padding: "10px 16px",
            background: "rgba(239, 68, 68, 0.1)",
            borderRadius: 8,
            fontSize: 13,
            color: "var(--error)",
          }}
        >
          Please enter your API key before processing.
        </div>
      )}
      {rows.length > 0 && !hasQuestions && (
        <div
          style={{
            padding: "10px 16px",
            background: "rgba(239, 68, 68, 0.1)",
            borderRadius: 8,
            fontSize: 13,
            color: "var(--error)",
          }}
        >
          Please configure at least one question in the Playground tab before
          bulk processing.
        </div>
      )}

      {/* Progress bar */}
      {(processing || doneCount > 0) && rows.length > 0 && (
        <div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              fontSize: 12,
              color: "var(--muted)",
              marginBottom: 4,
            }}
          >
            <span>
              {progress.done} / {progress.total} processed
            </span>
            <span>
              <span style={{ color: "#22c55e" }}>{successCount} ok</span>
              {errorCount > 0 && (
                <>
                  {" "}
                  &middot;{" "}
                  <span style={{ color: "var(--error)" }}>
                    {errorCount} failed
                  </span>
                </>
              )}
            </span>
          </div>
          <div
            style={{
              height: 6,
              background: "var(--border)",
              borderRadius: 3,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${rows.length > 0 ? (doneCount / rows.length) * 100 : 0}%`,
                background: "linear-gradient(90deg, var(--accent), #8b5cf6)",
                borderRadius: 3,
                transition: "width 0.3s",
              }}
            />
          </div>
        </div>
      )}

      {/* Results table */}
      {rows.length > 0 && (
        <div
          style={{
            border: "1px solid var(--border)",
            borderRadius: 10,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              overflowX: "auto",
              maxHeight: 500,
              overflowY: "auto",
            }}
          >
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 13,
              }}
            >
              <thead>
                <tr
                  style={{
                    background: "var(--card)",
                    position: "sticky",
                    top: 0,
                    zIndex: 1,
                  }}
                >
                  <th
                    style={{
                      padding: "10px 14px",
                      textAlign: "left",
                      borderBottom: "1px solid var(--border)",
                      color: "var(--muted)",
                      fontWeight: 600,
                      fontSize: 11,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      width: 50,
                    }}
                  >
                    #
                  </th>
                  <th
                    style={{
                      padding: "10px 14px",
                      textAlign: "left",
                      borderBottom: "1px solid var(--border)",
                      color: "var(--muted)",
                      fontWeight: 600,
                      fontSize: 11,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      minWidth: 200,
                    }}
                  >
                    State
                  </th>
                  <th
                    style={{
                      padding: "10px 14px",
                      textAlign: "center",
                      borderBottom: "1px solid var(--border)",
                      color: "var(--muted)",
                      fontWeight: 600,
                      fontSize: 11,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      width: 90,
                    }}
                  >
                    Status
                  </th>
                  <th
                    style={{
                      padding: "10px 14px",
                      textAlign: "right",
                      borderBottom: "1px solid var(--border)",
                      color: "var(--muted)",
                      fontWeight: 600,
                      fontSize: 11,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      width: 80,
                    }}
                  >
                    ms
                  </th>
                  <th
                    style={{
                      padding: "10px 14px",
                      textAlign: "left",
                      borderBottom: "1px solid var(--border)",
                      color: "var(--muted)",
                      fontWeight: 600,
                      fontSize: 11,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                    }}
                  >
                    Result
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr
                    key={i}
                    style={{
                      borderBottom: "1px solid var(--border)",
                      background:
                        row.status === "running"
                          ? "rgba(99, 102, 241, 0.05)"
                          : "transparent",
                    }}
                  >
                    <td
                      style={{
                        padding: "8px 14px",
                        color: "var(--muted)",
                        fontSize: 12,
                      }}
                    >
                      {row.rowIndex}
                    </td>
                    <td
                      style={{
                        padding: "8px 14px",
                        maxWidth: 300,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {row.state}
                    </td>
                    <td
                      style={{
                        padding: "8px 14px",
                        textAlign: "center",
                      }}
                    >
                      <StatusBadge status={row.status} />
                    </td>
                    <td
                      style={{
                        padding: "8px 14px",
                        textAlign: "right",
                        color: "var(--muted)",
                        fontFamily: "monospace",
                        fontSize: 12,
                      }}
                    >
                      {row.elapsed > 0 ? row.elapsed : "—"}
                    </td>
                    <td style={{ padding: "8px 14px" }}>
                      <ResultCell row={row} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: BulkRow["status"] }) {
  const styles: Record<
    string,
    { bg: string; color: string; label: string }
  > = {
    pending: {
      bg: "rgba(107, 114, 128, 0.15)",
      color: "var(--muted)",
      label: "Pending",
    },
    running: {
      bg: "rgba(99, 102, 241, 0.15)",
      color: "var(--accent)",
      label: "Running",
    },
    done: {
      bg: "rgba(34, 197, 94, 0.15)",
      color: "#22c55e",
      label: "Done",
    },
    error: {
      bg: "rgba(239, 68, 68, 0.15)",
      color: "var(--error)",
      label: "Error",
    },
  };
  const s = styles[status];
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 10px",
        borderRadius: 12,
        fontSize: 11,
        fontWeight: 600,
        background: s.bg,
        color: s.color,
      }}
    >
      {status === "running" ? (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
          <span className="spinner" style={{ width: 10, height: 10 }} />
          {s.label}
        </span>
      ) : (
        s.label
      )}
    </span>
  );
}

function ResultCell({ row }: { row: BulkRow }) {
  const [expanded, setExpanded] = useState(false);

  if (row.status === "pending" || row.status === "running") {
    return <span style={{ color: "var(--muted)", fontSize: 12 }}>—</span>;
  }

  if (row.error) {
    return (
      <span
        style={{ color: "var(--error)", fontSize: 12, cursor: "pointer" }}
        title={row.error}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? row.error : row.error.slice(0, 60) + (row.error.length > 60 ? "..." : "")}
      </span>
    );
  }

  if (!row.response?.answers) {
    return <span style={{ color: "var(--muted)", fontSize: 12 }}>No data</span>;
  }

  const answers = row.response.answers;
  const keys = Object.keys(answers);

  return (
    <div>
      <div
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        {keys.map((k) => {
          const a = answers[k];
          return (
            <span
              key={k}
              style={{
                fontSize: 12,
                background: "var(--card)",
                padding: "2px 8px",
                borderRadius: 6,
                border: "1px solid var(--border)",
                fontFamily: "monospace",
              }}
            >
              <span style={{ color: "var(--muted)" }}>{k}:</span>{" "}
              <span style={{ color: "var(--foreground)", fontWeight: 600 }}>
                {formatAnswer(a)}
              </span>
            </span>
          );
        })}
        <button
          onClick={() => setExpanded(!expanded)}
          style={{
            background: "none",
            border: "none",
            color: "var(--accent)",
            cursor: "pointer",
            fontSize: 11,
            padding: 0,
          }}
        >
          {expanded ? "hide" : "json"}
        </button>
      </div>
      {expanded && (
        <pre
          style={{
            marginTop: 6,
            fontSize: 11,
            background: "var(--background)",
            padding: 8,
            borderRadius: 6,
            overflowX: "auto",
            maxWidth: 400,
          }}
        >
          {JSON.stringify(answers, null, 2)}
        </pre>
      )}
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function formatAnswer(a: any): string {
  if (!a) return "—";
  switch (a.type) {
    case "noul":
      return `${(a.probability * 100).toFixed(1)}%`;
    case "choice":
      return a.choice;
    case "score":
      return `${a.score} (${a.legend})`;
    case "box":
      return `[${a.top?.toFixed(2)},${a.left?.toFixed(2)},${a.bottom?.toFixed(2)},${a.right?.toFixed(2)}]`;
    default:
      return JSON.stringify(a);
  }
}
