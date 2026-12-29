"use client";

import { QuestionData, createEmptyQuestion } from "./QuestionEditor";

interface Preset {
  name: string;
  description: string;
  state: string;
  questions: QuestionData[];
}

export const PRESETS: Preset[] = [
  {
    name: "Empty Playground",
    description: "Your own workspace — add questions freely",
    state: "",
    questions: [],
  },
  {
    name: "Billing Detection",
    description: "Classify if a customer message is about billing",
    state: "I was charged twice for my subscription this month. Can you help me get a refund?",
    questions: [
      {
        ...createEmptyQuestion("noul"),
        name: "is_billing",
        instructions: "Is this customer message about a billing issue?",
        criteriaTrue: "The message is about billing, charges, payments, or refunds",
        criteriaFalse: "The message is not about billing",
      },
    ],
  },
  {
    name: "Sentiment Analysis",
    description: "Score the sentiment of a text from negative to positive",
    state: "The product arrived on time and works perfectly. However, the packaging was damaged and customer support took 3 days to respond.",
    questions: [
      {
        ...createEmptyQuestion("score"),
        name: "sentiment",
        instructions: "Rate the overall sentiment of this text",
        scoreLevels: [
          "Very negative - angry, hostile",
          "Negative - disappointed, frustrated",
          "Mixed - both positive and negative elements",
          "Positive - satisfied, happy",
          "Very positive - enthusiastic, delighted",
        ],
      },
    ],
  },
  {
    name: "Support Ticket Router",
    description: "Classify a support ticket into departments",
    state: "My account got locked after too many failed login attempts. I need to reset my password but the reset email never arrives.",
    questions: [
      {
        ...createEmptyQuestion("choice"),
        name: "department",
        instructions: "Which department should handle this support ticket?",
        choiceOptions: [
          { name: "technical", description: "Technical issues, bugs, system errors" },
          { name: "account", description: "Account access, login, password, security" },
          { name: "billing", description: "Payments, charges, subscriptions, refunds" },
          { name: "general", description: "General inquiries, feedback, feature requests" },
        ],
      },
      {
        ...createEmptyQuestion("score"),
        name: "urgency",
        instructions: "How urgent is this support ticket?",
        scoreLevels: [
          "Low - informational, no immediate action needed",
          "Medium - needs attention but not blocking",
          "High - user is blocked or experiencing significant issues",
          "Critical - security concern or complete service outage",
        ],
      },
    ],
  },
  {
    name: "Content Moderation",
    description: "Multi-signal content moderation",
    state: "Hey everyone! Check out this amazing deal on luxury watches at www.totally-legit-watches.com! Use code DISCOUNT50 for 50% off! DM me for more info.",
    questions: [
      {
        ...createEmptyQuestion("noul"),
        name: "is_spam",
        instructions: "Is this message spam or unsolicited advertising?",
        criteriaTrue: "The message is spam, advertising, or promotional content",
        criteriaFalse: "The message is genuine, non-promotional content",
      },
      {
        ...createEmptyQuestion("noul"),
        name: "is_scam",
        instructions: "Does this message appear to be a scam or fraudulent?",
        criteriaTrue: "The message shows signs of being a scam or fraud",
        criteriaFalse: "The message appears legitimate",
      },
      {
        ...createEmptyQuestion("score"),
        name: "risk_level",
        instructions: "Rate the overall risk level of this content",
        scoreLevels: [
          "Safe - no concerns",
          "Low risk - minor concerns",
          "Medium risk - should be reviewed",
          "High risk - likely harmful or policy-violating",
        ],
      },
    ],
  },
];

interface Props {
  onSelect: (name: string, state: string, questions: QuestionData[]) => void;
  activePreset: string | null;
}

export default function PresetSelector({ onSelect, activePreset }: Props) {
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {PRESETS.map((preset) => {
        const isActive = activePreset === preset.name;
        return (
          <button
            key={preset.name}
            onClick={() => onSelect(preset.name, preset.state, preset.questions)}
            style={{
              background: isActive
                ? "rgba(99, 102, 241, 0.15)"
                : "var(--card)",
              border: isActive
                ? "1px solid var(--accent)"
                : "1px solid var(--border)",
              borderRadius: 8,
              padding: "8px 14px",
              color: isActive ? "var(--accent)" : "var(--foreground)",
              cursor: "pointer",
              fontSize: 13,
              transition: "all 0.15s",
              textAlign: "left",
            }}
            onMouseEnter={(e) => {
              if (!isActive) {
                e.currentTarget.style.borderColor = "var(--accent)";
                e.currentTarget.style.background = "var(--card-hover)";
              }
            }}
            onMouseLeave={(e) => {
              if (!isActive) {
                e.currentTarget.style.borderColor = "var(--border)";
                e.currentTarget.style.background = "var(--card)";
              }
            }}
            title={preset.description}
          >
            <div style={{ fontWeight: 600, marginBottom: 2 }}>{preset.name}</div>
            <div
              style={{
                fontSize: 11,
                color: isActive ? "var(--accent)" : "var(--muted)",
                opacity: isActive ? 0.8 : 1,
              }}
            >
              {preset.description}
            </div>
          </button>
        );
      })}
    </div>
  );
}
