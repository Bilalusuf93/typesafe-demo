"use client";

import { useState } from "react";

type QuestionType = "noul" | "choice" | "score" | "box";

export interface QuestionData {
  id: string;
  name: string;
  type: QuestionType;
  instructions: string;
  // noul
  criteriaTrue: string;
  criteriaFalse: string;
  // choice
  choiceOptions: { name: string; description: string }[];
  // score
  scoreLevels: string[];
}

export function createEmptyQuestion(type: QuestionType = "noul"): QuestionData {
  return {
    id: crypto.randomUUID(),
    name: "",
    type,
    instructions: "",
    criteriaTrue: "",
    criteriaFalse: "",
    choiceOptions: [
      { name: "", description: "" },
      { name: "", description: "" },
    ],
    scoreLevels: ["", ""],
  };
}

export function questionToPayload(q: QuestionData): Record<string, unknown> {
  const base: Record<string, unknown> = { type: q.type };
  if (q.instructions.trim()) base.instructions = q.instructions.trim();

  switch (q.type) {
    case "noul":
      if (q.criteriaTrue.trim() || q.criteriaFalse.trim()) {
        base.criteria = {
          true: q.criteriaTrue.trim() || null,
          false: q.criteriaFalse.trim() || null,
        };
      }
      break;
    case "choice": {
      const criteria: Record<string, string | null> = {};
      for (const opt of q.choiceOptions) {
        if (opt.name.trim()) {
          criteria[opt.name.trim()] = opt.description.trim() || null;
        }
      }
      base.criteria = criteria;
      break;
    }
    case "score":
      base.criteria = q.scoreLevels.map((l) => l.trim() || null);
      break;
    case "box":
      // box has no criteria
      break;
  }

  return base;
}

const TYPE_INFO: Record<
  QuestionType,
  { label: string; badge: string; desc: string }
> = {
  noul: {
    label: "Noul",
    badge: "badge-noul",
    desc: "Yes/No probability (0-1)",
  },
  choice: {
    label: "Choice",
    badge: "badge-choice",
    desc: "Pick from multiple options",
  },
  score: {
    label: "Score",
    badge: "badge-score",
    desc: "Rating on a scale (0-N)",
  },
  box: {
    label: "Box",
    badge: "badge-box",
    desc: "Bounding box on an image",
  },
};

interface Props {
  question: QuestionData;
  onChange: (q: QuestionData) => void;
  onRemove: () => void;
  index: number;
}

export default function QuestionEditor({
  question,
  onChange,
  onRemove,
  index,
}: Props) {
  const [collapsed, setCollapsed] = useState(false);

  const update = (partial: Partial<QuestionData>) =>
    onChange({ ...question, ...partial });

  const info = TYPE_INFO[question.type];

  return (
    <div
      className="slide-in"
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 10,
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "10px 14px",
          borderBottom: collapsed ? "none" : "1px solid var(--border)",
          cursor: "pointer",
        }}
        onClick={() => setCollapsed(!collapsed)}
      >
        <span style={{ color: "var(--muted)", fontSize: 12, fontWeight: 600 }}>
          Q{index + 1}
        </span>
        <span
          className={info.badge}
          style={{
            padding: "2px 8px",
            borderRadius: 4,
            fontSize: 11,
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
          }}
        >
          {info.label}
        </span>
        <span
          style={{ flex: 1, fontSize: 14, color: "var(--foreground)" }}
          className="truncate"
        >
          {question.name || (
            <span style={{ color: "var(--muted)" }}>Unnamed question</span>
          )}
        </span>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          style={{
            background: "none",
            border: "none",
            color: "var(--muted)",
            cursor: "pointer",
            fontSize: 18,
            padding: "0 4px",
          }}
          title="Remove question"
        >
          &times;
        </button>
        <span
          style={{
            color: "var(--muted)",
            fontSize: 12,
            transform: collapsed ? "rotate(-90deg)" : "rotate(0)",
            transition: "transform 0.15s",
          }}
        >
          &#9660;
        </span>
      </div>

      {/* Body */}
      {!collapsed && (
        <div style={{ padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Name and Type */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <label
                style={{
                  fontSize: 12,
                  color: "var(--muted)",
                  display: "block",
                  marginBottom: 4,
                }}
              >
                Question Name (ID key)
              </label>
              <input
                type="text"
                value={question.name}
                onChange={(e) => update({ name: e.target.value })}
                placeholder="e.g. sentiment, billing, category"
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: 12,
                  color: "var(--muted)",
                  display: "block",
                  marginBottom: 4,
                }}
              >
                Type
              </label>
              <select
                value={question.type}
                onChange={(e) =>
                  update({ type: e.target.value as QuestionType })
                }
              >
                {(
                  Object.entries(TYPE_INFO) as [
                    QuestionType,
                    { label: string; desc: string },
                  ][]
                ).map(([key, val]) => (
                  <option key={key} value={key}>
                    {val.label} — {val.desc}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Instructions */}
          <div>
            <label
              style={{
                fontSize: 12,
                color: "var(--muted)",
                display: "block",
                marginBottom: 4,
              }}
            >
              Instructions{" "}
              <span style={{ opacity: 0.6 }}>(optional)</span>
            </label>
            <textarea
              value={question.instructions}
              onChange={(e) => update({ instructions: e.target.value })}
              placeholder="Additional instructions for this question..."
              style={{ minHeight: 60 }}
            />
          </div>

          {/* Type-specific fields */}
          {question.type === "noul" && (
            <NoulFields question={question} update={update} />
          )}
          {question.type === "choice" && (
            <ChoiceFields question={question} update={update} />
          )}
          {question.type === "score" && (
            <ScoreFields question={question} update={update} />
          )}
          {question.type === "box" && (
            <div
              style={{
                padding: 12,
                background: "rgba(52, 211, 153, 0.08)",
                borderRadius: 6,
                fontSize: 13,
                color: "var(--muted)",
              }}
            >
              Box questions detect bounding boxes in images. Requires an image
              asset in the state. The response will contain top/bottom/left/right
              coordinates (0-1).
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function NoulFields({
  question,
  update,
}: {
  question: QuestionData;
  update: (p: Partial<QuestionData>) => void;
}) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 10,
      }}
    >
      <div>
        <label
          style={{
            fontSize: 12,
            color: "var(--muted)",
            display: "block",
            marginBottom: 4,
          }}
        >
          True criteria{" "}
          <span style={{ opacity: 0.6 }}>(optional)</span>
        </label>
        <input
          type="text"
          value={question.criteriaTrue}
          onChange={(e) => update({ criteriaTrue: e.target.value })}
          placeholder="Describe what 'true' means"
        />
      </div>
      <div>
        <label
          style={{
            fontSize: 12,
            color: "var(--muted)",
            display: "block",
            marginBottom: 4,
          }}
        >
          False criteria{" "}
          <span style={{ opacity: 0.6 }}>(optional)</span>
        </label>
        <input
          type="text"
          value={question.criteriaFalse}
          onChange={(e) => update({ criteriaFalse: e.target.value })}
          placeholder="Describe what 'false' means"
        />
      </div>
    </div>
  );
}

function ChoiceFields({
  question,
  update,
}: {
  question: QuestionData;
  update: (p: Partial<QuestionData>) => void;
}) {
  const opts = question.choiceOptions;

  const setOpt = (i: number, partial: Partial<{ name: string; description: string }>) => {
    const next = opts.map((o, j) => (j === i ? { ...o, ...partial } : o));
    update({ choiceOptions: next });
  };

  return (
    <div>
      <label
        style={{
          fontSize: 12,
          color: "var(--muted)",
          display: "block",
          marginBottom: 8,
        }}
      >
        Choice Options (min 1, max 255)
      </label>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {opts.map((opt, i) => (
          <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input
              type="text"
              value={opt.name}
              onChange={(e) => setOpt(i, { name: e.target.value })}
              placeholder="Option name"
              style={{ flex: 1 }}
            />
            <input
              type="text"
              value={opt.description}
              onChange={(e) => setOpt(i, { description: e.target.value })}
              placeholder="Description (optional)"
              style={{ flex: 2 }}
            />
            {opts.length > 1 && (
              <button
                onClick={() =>
                  update({ choiceOptions: opts.filter((_, j) => j !== i) })
                }
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--error)",
                  cursor: "pointer",
                  fontSize: 16,
                  padding: "0 4px",
                }}
              >
                &times;
              </button>
            )}
          </div>
        ))}
      </div>
      <button
        onClick={() =>
          update({
            choiceOptions: [...opts, { name: "", description: "" }],
          })
        }
        style={{
          marginTop: 8,
          background: "none",
          border: "1px dashed var(--border)",
          color: "var(--muted)",
          cursor: "pointer",
          padding: "6px 12px",
          borderRadius: 6,
          fontSize: 12,
        }}
      >
        + Add option
      </button>
    </div>
  );
}

function ScoreFields({
  question,
  update,
}: {
  question: QuestionData;
  update: (p: Partial<QuestionData>) => void;
}) {
  const levels = question.scoreLevels;

  return (
    <div>
      <label
        style={{
          fontSize: 12,
          color: "var(--muted)",
          display: "block",
          marginBottom: 8,
        }}
      >
        Score Levels (ordered, min 2, max 10 — level number = array index
        starting at 0)
      </label>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {levels.map((level, i) => (
          <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span
              style={{
                fontSize: 12,
                color: "var(--muted)",
                minWidth: 20,
                textAlign: "right",
              }}
            >
              {i}
            </span>
            <input
              type="text"
              value={level}
              onChange={(e) => {
                const next = [...levels];
                next[i] = e.target.value;
                update({ scoreLevels: next });
              }}
              placeholder={`Level ${i} description`}
              style={{ flex: 1 }}
            />
            {levels.length > 2 && (
              <button
                onClick={() =>
                  update({ scoreLevels: levels.filter((_, j) => j !== i) })
                }
                style={{
                  background: "none",
                  border: "none",
                  color: "var(--error)",
                  cursor: "pointer",
                  fontSize: 16,
                  padding: "0 4px",
                }}
              >
                &times;
              </button>
            )}
          </div>
        ))}
      </div>
      {levels.length < 10 && (
        <button
          onClick={() => update({ scoreLevels: [...levels, ""] })}
          style={{
            marginTop: 8,
            background: "none",
            border: "1px dashed var(--border)",
            color: "var(--muted)",
            cursor: "pointer",
            padding: "6px 12px",
            borderRadius: 6,
            fontSize: 12,
          }}
        >
          + Add level
        </button>
      )}
    </div>
  );
}
