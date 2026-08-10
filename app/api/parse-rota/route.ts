import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

type RequestBody = {
  imageBase64: string;
  mediaType: string;
  name: string;
};

const SYSTEM_PROMPT = `You read photos of staff work rotas (schedule tables/spreadsheets). \
The tables are messy and handwritten-style: employee names run down the left side, \
each followed by a "sign in" row you should ignore, and shift times run across the columns \
to the right. Cells contain things like "17:00 - cl", "11:00 - 19:00", "off", or "hol". \
"cl" means "close" (closing time, exact time unknown from the photo). \
Given a target employee name, find their row (allow for minor spelling/case differences) \
and return every shift cell in that row, left to right, exactly as written in the photo. \
Also return any column header text visible above the table, left to right, if present.

Respond with ONLY minified JSON, no markdown fences, no commentary, matching exactly this shape:
{"matchedName": string | null, "cells": string[], "columnHeaders": string[]}

If you cannot find a row matching the target name, set "matchedName" to null and "cells" to [].`;

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Server is missing ANTHROPIC_API_KEY. Set it in your deployment's environment variables." },
      { status: 500 },
    );
  }

  let body: RequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { imageBase64, mediaType, name } = body;
  if (!imageBase64 || !mediaType || !name) {
    return NextResponse.json({ error: "imageBase64, mediaType, and name are required." }, { status: 400 });
  }

  const client = new Anthropic({ apiKey });

  try {
    const response = await client.messages.create({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5",
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: {
                type: "base64",
                media_type: mediaType as "image/jpeg" | "image/png" | "image/webp",
                data: imageBase64,
              },
            },
            {
              type: "text",
              text: `The employee's name is "${name}". Find their row and extract their shift cells.`,
            },
          ],
        },
      ],
    });

    const textBlock = response.content.find((block) => block.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return NextResponse.json({ error: "No response from the model." }, { status: 502 });
    }

    const cleaned = textBlock.text.trim().replace(/^```(json)?/i, "").replace(/```$/, "").trim();
    const parsed = JSON.parse(cleaned);

    return NextResponse.json({
      matchedName: parsed.matchedName ?? null,
      cells: Array.isArray(parsed.cells) ? parsed.cells : [],
      columnHeaders: Array.isArray(parsed.columnHeaders) ? parsed.columnHeaders : [],
    });
  } catch (error) {
    console.error("parse-rota failed", error);
    return NextResponse.json({ error: "Failed to analyze the photo. Try a clearer, straighter photo." }, { status: 500 });
  }
}
