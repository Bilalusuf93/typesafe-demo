"use client";

interface Answer {
  type: string;
  noul?: number;
  choice?: string;
  confidence?: number | null;
  probabilities?: Record<string, number>;
  score?: number;
  legend?: Record<string, string>;
  box?: { top: number; bottom: number; left: number; right: number };
}

interface Response {
  model: string;
  answers: Record<string, Answer>;
  usage: { input_tokens: number; output_tokens: number };
  _elapsed: number;
}

interface Props {
  response: Response | null;
  error: string | null;
  loading: boolean;
  rawPayload: string;
}

export default function ResponseViewer({
  response,
  error,
  loading,
  rawPayload,
}: Props) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Request payload */}
      {rawPayload && (
        <div>
          <h3
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: "var(--muted)",
              marginBottom: 8,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
            }}
          >
            Request Payload
          </h3>
          <div className="json-display" style={{ maxHeight: 200, overflow: "auto" }}>
            {rawPayload}
          </div>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: 20,
            justifyContent: "center",
          }}
        >
          <div className="spinner" />
          <span style={{ color: "var(--muted)" }}>Calling Jev...</span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div
          className="slide-in"
          style={{
            background: "rgba(239, 68, 68, 0.08)",
            border: "1px solid rgba(239, 68, 68, 0.3)",
            borderRadius: 8,
            padding: 14,
          }}
        >
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: "var(--error)",
              marginBottom: 6,
            }}
          >
            Error
          </div>
          <pre
            style={{
              fontSize: 13,
              fontFamily: "var(--font-mono), monospace",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
              color: "var(--foreground)",
              margin: 0,
            }}
          >
            {error}
          </pre>
        </div>
      )}

      {/* Response */}
      {response && !loading && (
        <div className="slide-in" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Meta bar */}
          <div
            style={{
              display: "flex",
              gap: 16,
              flexWrap: "wrap",
              fontSize: 13,
            }}
          >
            <MetaChip label="Model" value={response.model} />
            <MetaChip
              label="Latency"
              value={`${response._elapsed}ms`}
            />
            <MetaChip
              label="Input tokens"
              value={response.usage.input_tokens.toLocaleString()}
            />
            <MetaChip
              label="Output tokens"
              value={response.usage.output_tokens.toLocaleString()}
            />
          </div>

          {/* Answers */}
          {Object.entries(response.answers).map(([name, answer]) => (
            <AnswerCard key={name} name={name} answer={answer} />
          ))}

          {/* Raw JSON */}
          <details>
            <summary
              style={{
                cursor: "pointer",
                fontSize: 13,
                color: "var(--muted)",
                marginBottom: 8,
              }}
            >
              Raw Response JSON
            </summary>
            <div className="json-display">
              {JSON.stringify(response, null, 2)}
            </div>
          </details>
        </div>
      )}
    </div>
  );
}

function MetaChip({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 6,
        padding: "6px 12px",
        display: "flex",
        gap: 6,
        alignItems: "center",
      }}
    >
      <span style={{ color: "var(--muted)" }}>{label}:</span>
      <span style={{ fontWeight: 600 }}>{value}</span>
    </div>
  );
}

function AnswerCard({ name, answer }: { name: string; answer: Answer }) {
  const badgeClass = `badge-${answer.type}`;

  return (
    <div
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 10,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 14px",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <span
          className={badgeClass}
          style={{
            padding: "2px 8px",
            borderRadius: 4,
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
          }}
        >
          {answer.type}
        </span>
        <span style={{ fontWeight: 600, fontSize: 15 }}>{name}</span>
        {answer.confidence != null && (
          <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--muted)" }}>
            Confidence: {(answer.confidence * 100).toFixed(1)}%
          </span>
        )}
      </div>

      <div style={{ padding: 14 }}>
        {answer.type === "noul" && <NoulResult noul={answer.noul!} />}
        {answer.type === "choice" && (
          <ChoiceResult
            choice={answer.choice!}
            probabilities={answer.probabilities || {}}
          />
        )}
        {answer.type === "score" && (
          <ScoreResult
            score={answer.score!}
            legend={answer.legend || {}}
            probabilities={answer.probabilities || {}}
          />
        )}
        {answer.type === "box" && answer.box && (
          <BoxResult box={answer.box} />
        )}
      </div>
    </div>
  );
}

function NoulResult({ noul }: { noul: number }) {
  const pct = (noul * 100).toFixed(1);
  const isYes = noul >= 0.5;

  return (
    <div>
      <div
        style={{
          fontSize: 32,
          fontWeight: 700,
          color: isYes ? "var(--success)" : "var(--error)",
          marginBottom: 8,
        }}
      >
        {isYes ? "Yes" : "No"}{" "}
        <span style={{ fontSize: 18, color: "var(--muted)" }}>{pct}%</span>
      </div>
      <div
        style={{
          background: "var(--border)",
          borderRadius: 4,
          height: 8,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: isYes
              ? "var(--success)"
              : "var(--error)",
            borderRadius: 4,
            transition: "width 0.5s ease",
          }}
        />
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 11,
          color: "var(--muted)",
          marginTop: 4,
        }}
      >
        <span>False (0)</span>
        <span>True (1)</span>
      </div>
    </div>
  );
}

function ChoiceResult({
  choice,
  probabilities,
}: {
  choice: string;
  probabilities: Record<string, number>;
}) {
  const sorted = Object.entries(probabilities).sort(([, a], [, b]) => b - a);

  const colors = [
    "var(--choice-color)",
    "#818cf8",
    "#a78bfa",
    "#c084fc",
    "#e879f9",
    "#f472b6",
    "#fb7185",
    "#fb923c",
  ];

  return (
    <div>
      <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 12 }}>
        Selected:{" "}
        <span style={{ color: "var(--choice-color)" }}>{choice}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {sorted.map(([name, prob], i) => (
          <div key={name}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 12,
                marginBottom: 2,
              }}
            >
              <span style={{ fontWeight: name === choice ? 700 : 400 }}>
                {name}
              </span>
              <span style={{ color: "var(--muted)" }}>
                {(prob * 100).toFixed(1)}%
              </span>
            </div>
            <div
              style={{
                background: "var(--border)",
                borderRadius: 4,
                height: 6,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${prob * 100}%`,
                  height: "100%",
                  background: colors[i % colors.length],
                  borderRadius: 4,
                  transition: "width 0.5s ease",
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ScoreResult({
  score,
  legend,
  probabilities,
}: {
  score: number;
  legend: Record<string, string>;
  probabilities: Record<string, number>;
}) {
  const sorted = Object.entries(probabilities).sort(
    ([a], [b]) => Number(a) - Number(b)
  );

  return (
    <div>
      <div style={{ fontSize: 32, fontWeight: 700, marginBottom: 4 }}>
        {score.toFixed(2)}{" "}
        <span style={{ fontSize: 14, color: "var(--muted)" }}>
          / {Object.keys(legend).length - 1}
        </span>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 6,
          marginTop: 12,
        }}
      >
        {sorted.map(([level, prob]) => (
          <div key={level}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 12,
                marginBottom: 2,
              }}
            >
              <span>
                <strong>{level}</strong>{" "}
                <span style={{ color: "var(--muted)" }}>
                  {legend[level] || ""}
                </span>
              </span>
              <span style={{ color: "var(--muted)" }}>
                {(prob * 100).toFixed(1)}%
              </span>
            </div>
            <div
              style={{
                background: "var(--border)",
                borderRadius: 4,
                height: 6,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${prob * 100}%`,
                  height: "100%",
                  background: "var(--score-color)",
                  borderRadius: 4,
                  transition: "width 0.5s ease",
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BoxResult({
  box,
}: {
  box: { top: number; bottom: number; left: number; right: number };
}) {
  return (
    <div>
      <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
        Bounding Box Coordinates
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 8,
          maxWidth: 300,
        }}
      >
        {(["top", "bottom", "left", "right"] as const).map((key) => (
          <div
            key={key}
            style={{
              background: "rgba(52, 211, 153, 0.08)",
              padding: "8px 12px",
              borderRadius: 6,
              fontSize: 13,
            }}
          >
            <span style={{ color: "var(--muted)", textTransform: "capitalize" }}>
              {key}:
            </span>{" "}
            <strong>{box[key].toFixed(4)}</strong>
          </div>
        ))}
      </div>
      {/* Visual box preview */}
      <div
        style={{
          marginTop: 12,
          width: 200,
          height: 200,
          background: "var(--border)",
          borderRadius: 6,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: `${box.top * 100}%`,
            left: `${box.left * 100}%`,
            width: `${(box.right - box.left) * 100}%`,
            height: `${(box.bottom - box.top) * 100}%`,
            border: "2px solid var(--box-color)",
            borderRadius: 2,
            background: "rgba(52, 211, 153, 0.15)",
          }}
        />
        <span
          style={{
            position: "absolute",
            bottom: 4,
            right: 6,
            fontSize: 10,
            color: "var(--muted)",
          }}
        >
          200&times;200 preview
        </span>
      </div>
    </div>
  );
}
