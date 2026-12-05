// The web front door for the recommendation engine (spec.md §4b): POST { profile } (a taste
// profile, decision 2.24) or the legacy { tasteDescription } paragraph → { picks }, or
// { error: { code, message } }, including for a failure nothing else expected. Checks the request and the AI configuration, turns a profile
// into the reader brief, then hands the work to the engine (lib/engine/recommend.ts).
//
// Every part of the request is untrusted and limited before the engine sees it: the body's
// type and size (requestBody.ts), the profile (validateProfile.ts), the paragraph (at most
// LEGACY_PARAGRAPH_CHARS, quoted as data) and the eval tag (a short plain label).
import { NextRequest, NextResponse } from "next/server";
import { aiConfigError } from "@/lib/ai/gateway";
import { errorBody, recommend } from "@/lib/engine/recommend";
import { renderBrief, renderParagraph } from "@/lib/engine/profile/renderBrief";
import { validateParagraph, validateProfile } from "@/lib/engine/profile/validateProfile";
import type { LengthBand } from "@/lib/engine/profile/slots";
import { readJsonBody } from "./requestBody";

// Engine runs take up to ~2 min; 300s is the Vercel Hobby maximum.
export const maxDuration = 300;

// The eval runner's label for a request (its logs and traces): a short plain name, so it can't
// carry text into log files or file names.
const EVAL_TAG = /^[A-Za-z0-9._-]{1,64}$/;

// The safety net: anything our own code didn't expect still gets the clean error body, never
// Next's default error page. The detail goes to the server log only.
export async function POST(request: NextRequest) {
  try {
    return await handle(request);
  } catch (err) {
    console.error("recommend route: unexpected failure:", err);
    return NextResponse.json(
      errorBody("internal_error", "Something went wrong on our side. Please try again."),
      { status: 500 },
    );
  }
}

async function handle(request: NextRequest): Promise<NextResponse> {
  // The detail (which setting is missing) goes to the server log only (sweep S28).
  const configError = aiConfigError();
  if (configError) {
    console.error("recommend route: not configured:", configError);
    return NextResponse.json(
      errorBody("misconfigured", "The recommendation service isn't available right now. Please try again later."),
      { status: 500 },
    );
  }

  const read = await readJsonBody(request);
  if (!read.ok) return NextResponse.json(errorBody("bad_request", read.message), { status: read.status });
  const body = read.body as Record<string, unknown> | null;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(errorBody("bad_request", "The request must be a JSON object"), { status: 400 });
  }

  let evalTag: string | null = null;
  if (body.evalTag !== undefined) {
    if (typeof body.evalTag !== "string" || !EVAL_TAG.test(body.evalTag)) {
      return NextResponse.json(errorBody("bad_request", "evalTag: expected up to 64 letters, digits, dots, dashes or underscores"), { status: 400 });
    }
    evalTag = body.evalTag;
  }

  let tasteDescription: string;
  let length: LengthBand | undefined;
  let avoid: string[] = [];
  if (body.profile !== undefined) {
    const check = validateProfile(body.profile);
    if (!check.ok) {
      return NextResponse.json(errorBody("bad_request", `Invalid profile: ${check.problems.slice(0, 5).join("; ")}`), { status: 400 });
    }
    tasteDescription = renderBrief(check.profile);
    length = check.profile.slots.length?.value;
    avoid = check.profile.slots.avoid?.value ?? [];
  } else if (body.tasteDescription !== undefined) {
    const check = validateParagraph(body.tasteDescription);
    if (!check.ok) return NextResponse.json(errorBody("bad_request", check.problem), { status: 400 });
    tasteDescription = renderParagraph(check.text);
  } else {
    return NextResponse.json(errorBody("bad_request", "profile (object) or tasteDescription (string) is required"), { status: 400 });
  }

  const result = await recommend({ tasteDescription, length, avoid, evalTag });
  return NextResponse.json(result.body, { status: result.status });
}
