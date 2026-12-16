import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const { apiKey, payload } = await req.json();

    if (!apiKey) {
      return NextResponse.json(
        { error: "API key is required" },
        { status: 400 }
      );
    }

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    };

    // Enable experimental features if the payload uses images or box questions
    const hasBox = Object.values(payload.questions || {}).some(
      (q: unknown) => (q as { type: string }).type === "box"
    );
    if (hasBox || payload.assets) {
      headers["TypeSafe-Danger-Zone-Images"] = "true";
    }

    const startTime = Date.now();

    const response = await fetch("https://api.typesafe.ai/v1/systemone", {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    const elapsed = Date.now() - startTime;
    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { error: data.detail || data, status: response.status, elapsed },
        { status: response.status }
      );
    }

    return NextResponse.json({ ...data, _elapsed: elapsed });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
