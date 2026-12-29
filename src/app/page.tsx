"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import QuestionEditor, {
  QuestionData,
  createEmptyQuestion,
  questionToPayload,
} from "./components/QuestionEditor";
import ResponseViewer from "./components/ResponseViewer";
import PresetSelector from "./components/Presets";
import HistoryPanel, { HistoryEntry } from "./components/HistoryPanel";
import BulkUpload from "./components/BulkUpload";

type Tab = "playground" | "bulk" | "history";

export default function PlaygroundPage() {
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState("jev-latest");
  const [state, setState] = useState("");
  const [questions, setQuestions] = useState<QuestionData[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [response, setResponse] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [rawPayload, setRawPayload] = useState("");
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [tab, setTab] = useState<Tab>("playground");
  const [activePreset, setActivePreset] = useState<string | null>("Empty Playground");
  const hydrated = useRef(false);

  // Load all persisted state on mount
  useEffect(() => {
    const saved = localStorage.getItem("typesafe-api-key");
    if (saved) setApiKey(saved);
    const savedModel = localStorage.getItem("typesafe-model");
    if (savedModel) setModel(savedModel);
    const savedState = localStorage.getItem("typesafe-state");
    if (savedState) setState(savedState);
    const savedQuestions = localStorage.getItem("typesafe-questions");
    if (savedQuestions) {
      try {
        setQuestions(JSON.parse(savedQuestions));
      } catch {
        // ignore
      }
    }
    const savedPreset = localStorage.getItem("typesafe-active-preset");
    if (savedPreset !== null) setActivePreset(savedPreset || null);
    const savedHistory = localStorage.getItem("typesafe-history");
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch {
        // ignore
      }
    }
    // Mark hydrated after a tick so save effects skip the initial empty write
    requestAnimationFrame(() => {
      hydrated.current = true;
    });
  }, []);

  // Persist all fields on change — only after hydration to avoid overwriting with defaults
  useEffect(() => {
    if (!hydrated.current) return;
    if (apiKey) localStorage.setItem("typesafe-api-key", apiKey);
  }, [apiKey]);

  useEffect(() => {
    if (!hydrated.current) return;
    localStorage.setItem("typesafe-model", model);
  }, [model]);

  useEffect(() => {
    if (!hydrated.current) return;
    localStorage.setItem("typesafe-state", state);
    // Keep Empty Playground's own storage in sync while editing
    if (activePreset === "Empty Playground") {
      localStorage.setItem("typesafe-empty-state", state);
    }
  }, [state, activePreset]);

  useEffect(() => {
    if (!hydrated.current) return;
    localStorage.setItem("typesafe-questions", JSON.stringify(questions));
    if (activePreset === "Empty Playground") {
      localStorage.setItem("typesafe-empty-questions", JSON.stringify(questions));
    }
  }, [questions, activePreset]);

  useEffect(() => {
    if (!hydrated.current) return;
    localStorage.setItem("typesafe-active-preset", activePreset || "");
  }, [activePreset]);

  useEffect(() => {
    if (!hydrated.current) return;
    localStorage.setItem("typesafe-history", JSON.stringify(history));
  }, [history]);

  const addQuestion = (type: "noul" | "choice" | "score" | "box" = "noul") => {
    setQuestions((prev) => [...prev, createEmptyQuestion(type)]);
  };

  const updateQuestion = (index: number, q: QuestionData) => {
    setQuestions((prev) => prev.map((item, i) => (i === index ? q : item)));
  };

  const removeQuestion = (index: number) => {
    setQuestions((prev) => prev.filter((_, i) => i !== index));
  };

  const buildPayload = useCallback(() => {
    const questionsObj: Record<string, Record<string, unknown>> = {};
    for (const q of questions) {
      const key = q.name.trim() || `q${questions.indexOf(q)}`;
      questionsObj[key] = questionToPayload(q);
    }
    return { model, state: state.trim(), questions: questionsObj };
  }, [model, state, questions]);

  const runQuery = async () => {
    if (!apiKey.trim()) {
      setError("Please enter your TypeSafe API key");
      return;
    }
    if (questions.length === 0) {
      setError("Please add at least one question");
      return;
    }
    if (!state.trim()) {
      setError("Please enter a state (the input data to analyze)");
      return;
    }

    const payload = buildPayload();
    const formatted = JSON.stringify(payload, null, 2);
    setRawPayload(formatted);
    setResponse(null);
    setError(null);
    setLoading(true);

    try {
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
            : JSON.stringify(data.error, null, 2);
        setError(
          `${res.status} — ${errMsg}${data.elapsed ? ` (${data.elapsed}ms)` : ""}`
        );
        setHistory((prev) => [
          {
            id: crypto.randomUUID(),
            timestamp: Date.now(),
            state,
            payload,
            response: null,
            error: errMsg,
            elapsed: data.elapsed || 0,
          },
          ...prev,
        ]);
      } else {
        setResponse(data);
        setHistory((prev) => [
          {
            id: crypto.randomUUID(),
            timestamp: Date.now(),
            state,
            payload,
            response: data,
            error: null,
            elapsed: data._elapsed || 0,
          },
          ...prev,
        ]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const clearPlayground = () => {
    setState("");
    setQuestions([]);
    setModel("jev-latest");
    setResponse(null);
    setError(null);
    setRawPayload("");
    setActivePreset("Empty Playground");
    localStorage.removeItem("typesafe-state");
    localStorage.removeItem("typesafe-questions");
    localStorage.removeItem("typesafe-model");
    localStorage.removeItem("typesafe-empty-state");
    localStorage.removeItem("typesafe-empty-questions");
  };

  const loadPreset = (presetName: string, presetState: string, presetQuestions: QuestionData[]) => {
    // If switching AWAY from Empty Playground, save its data first
    if (activePreset === "Empty Playground" && presetName !== "Empty Playground") {
      localStorage.setItem("typesafe-empty-state", state);
      localStorage.setItem("typesafe-empty-questions", JSON.stringify(questions));
    }

    // Switching TO Empty Playground — restore its saved data
    if (presetName === "Empty Playground") {
      const savedState = localStorage.getItem("typesafe-empty-state");
      const savedQuestions = localStorage.getItem("typesafe-empty-questions");
      setState(savedState ?? "");
      try {
        setQuestions(savedQuestions ? JSON.parse(savedQuestions) : []);
      } catch {
        setQuestions([]);
      }
      setActivePreset("Empty Playground");
      setResponse(null);
      setError(null);
      setRawPayload("");
      return;
    }

    setState(presetState);
    setQuestions(presetQuestions);
    setActivePreset(presetName);
    setResponse(null);
    setError(null);
    setRawPayload("");
  };

  const loadHistoryEntry = (entry: HistoryEntry) => {
    setState(entry.state);
    setRawPayload(JSON.stringify(entry.payload, null, 2));
    if (entry.response) {
      setResponse(entry.response);
      setError(null);
    } else {
      setResponse(null);
      setError(entry.error);
    }
    setTab("playground");
  };

  return (
    <div style={{ maxWidth: 1400, margin: "0 auto", padding: "20px 24px" }}>
      {/* Header */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 24,
          paddingBottom: 16,
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div>
          <h1
            style={{
              fontSize: 24,
              fontWeight: 700,
              display: "flex",
              alignItems: "center",
              gap: 10,
              margin: 0,
            }}
          >
            <span
              style={{
                background: "linear-gradient(135deg, var(--accent), #8b5cf6)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              TypeSafe
            </span>{" "}
            Jev Playground
          </h1>
          <p style={{ fontSize: 13, color: "var(--muted)", margin: "4px 0 0" }}>
            Test TypeSafe&apos;s System One model with structured questions —
            Noul, Choice, Score, and Box
          </p>
        </div>

        <div
          style={{
            display: "flex",
            gap: 2,
            background: "var(--card)",
            borderRadius: 8,
            padding: 2,
          }}
        >
          {(["playground", "bulk", "history"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                padding: "6px 16px",
                borderRadius: 6,
                fontSize: 13,
                fontWeight: 500,
                border: "none",
                cursor: "pointer",
                background: tab === t ? "var(--accent)" : "transparent",
                color: tab === t ? "white" : "var(--muted)",
                transition: "all 0.15s",
                textTransform: "capitalize",
              }}
            >
              {t}
              {t === "history" && history.length > 0 && (
                <span style={{ marginLeft: 6, fontSize: 11, opacity: 0.8 }}>
                  ({history.length})
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      {tab === "history" ? (
        <HistoryPanel
          entries={history}
          onSelect={loadHistoryEntry}
          onClear={() => setHistory([])}
        />
      ) : tab === "bulk" ? (
        <BulkUpload
          apiKey={apiKey}
          model={model}
          questions={questions.map((q) => ({
            name: q.name.trim() || `q${questions.indexOf(q)}`,
            payload: questionToPayload(q),
          }))}
          hasQuestions={questions.length > 0}
        />
      ) : (
        <>
          {/* API Key bar */}
          <div
            style={{
              display: "flex",
              gap: 10,
              marginBottom: 20,
              alignItems: "flex-end",
            }}
          >
            <div style={{ flex: 1 }}>
              <label
                style={{
                  fontSize: 12,
                  color: "var(--muted)",
                  display: "block",
                  marginBottom: 4,
                }}
              >
                TypeSafe API Key
              </label>
              <div style={{ position: "relative" }}>
                <input
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="ts-..."
                  style={{ paddingRight: 70 }}
                />
                <button
                  onClick={() => setShowKey(!showKey)}
                  style={{
                    position: "absolute",
                    right: 8,
                    top: "50%",
                    transform: "translateY(-50%)",
                    background: "none",
                    border: "none",
                    color: "var(--muted)",
                    cursor: "pointer",
                    fontSize: 12,
                  }}
                >
                  {showKey ? "Hide" : "Show"}
                </button>
              </div>
            </div>
            <div style={{ width: 200 }}>
              <label
                style={{
                  fontSize: 12,
                  color: "var(--muted)",
                  display: "block",
                  marginBottom: 4,
                }}
              >
                Model
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="jev-latest"
              />
            </div>
          </div>

          {/* Presets + Clear */}
          <div style={{ marginBottom: 20 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 8,
              }}
            >
              <label
                style={{
                  fontSize: 12,
                  color: "var(--muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  fontWeight: 600,
                }}
              >
                Quick Start Presets
              </label>
              <button
                onClick={clearPlayground}
                style={{
                  background: "none",
                  border: "1px solid var(--border)",
                  color: "var(--muted)",
                  cursor: "pointer",
                  padding: "4px 12px",
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 600,
                  transition: "all 0.15s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "var(--error)";
                  e.currentTarget.style.color = "var(--error)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "var(--border)";
                  e.currentTarget.style.color = "var(--muted)";
                }}
                title="Clear all state, questions, and responses"
              >
                Clear All
              </button>
            </div>
            <PresetSelector onSelect={loadPreset} activePreset={activePreset} />
          </div>

          {/* Two-column layout */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 24,
              alignItems: "start",
            }}
          >
            {/* Left — Input */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div>
                <label
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    color: "var(--muted)",
                    display: "block",
                    marginBottom: 6,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                  }}
                >
                  State{" "}
                  <span
                    style={{
                      opacity: 0.6,
                      fontWeight: 400,
                      textTransform: "none",
                    }}
                  >
                    (the input data to analyze)
                  </span>
                </label>
                <textarea
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="Enter the text, data, or context you want to analyze..."
                  style={{ minHeight: 120 }}
                />
              </div>

              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <label
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: "var(--muted)",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                    }}
                  >
                    Questions ({questions.length})
                  </label>
                  <div style={{ display: "flex", gap: 6 }}>
                    {(["noul", "choice", "score", "box"] as const).map(
                      (type) => (
                        <button
                          key={type}
                          onClick={() => addQuestion(type)}
                          className={`badge-${type}`}
                          style={{
                            border: "none",
                            borderRadius: 6,
                            padding: "5px 10px",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: "pointer",
                            textTransform: "uppercase",
                            letterSpacing: "0.03em",
                            opacity: 0.85,
                            transition: "opacity 0.15s",
                          }}
                          onMouseEnter={(e) =>
                            (e.currentTarget.style.opacity = "1")
                          }
                          onMouseLeave={(e) =>
                            (e.currentTarget.style.opacity = "0.85")
                          }
                        >
                          + {type}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {questions.length === 0 ? (
                  <div
                    style={{
                      padding: 32,
                      textAlign: "center",
                      color: "var(--muted)",
                      fontSize: 13,
                      border: "1px dashed var(--border)",
                      borderRadius: 10,
                    }}
                  >
                    Add questions using the buttons above, or pick a preset to
                    get started.
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                    }}
                  >
                    {questions.map((q, i) => (
                      <QuestionEditor
                        key={q.id}
                        question={q}
                        onChange={(updated) => updateQuestion(i, updated)}
                        onRemove={() => removeQuestion(i)}
                        index={i}
                      />
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={runQuery}
                disabled={loading}
                style={{
                  background: loading
                    ? "var(--border)"
                    : "linear-gradient(135deg, var(--accent), #8b5cf6)",
                  color: "white",
                  border: "none",
                  borderRadius: 10,
                  padding: "12px 24px",
                  fontSize: 15,
                  fontWeight: 700,
                  cursor: loading ? "not-allowed" : "pointer",
                  transition: "all 0.15s",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                {loading ? (
                  <>
                    <div className="spinner" /> Running...
                  </>
                ) : (
                  <>&#9654; Run Query</>
                )}
              </button>
            </div>

            {/* Right — Response */}
            <div style={{ position: "sticky", top: 20 }}>
              <label
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: "var(--muted)",
                  display: "block",
                  marginBottom: 10,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                Response
              </label>
              <ResponseViewer
                response={response}
                error={error}
                loading={loading}
                rawPayload={rawPayload}
              />
              {!response && !error && !loading && (
                <div
                  style={{
                    padding: 40,
                    textAlign: "center",
                    color: "var(--muted)",
                    fontSize: 13,
                    border: "1px dashed var(--border)",
                    borderRadius: 10,
                  }}
                >
                  Response will appear here after you run a query.
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
