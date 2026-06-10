/**
 * Elvis Integration for Geometry Prover
 *
 * Uses local Ollama models to suggest auxiliary constructions
 * when DDAR cannot prove the goal directly.
 */

import { spawn } from "child_process";

const OLLAMA_HOST = process.env.OLLAMA_HOST || "http://192.168.12.175:11434";

interface AuxiliaryConstruction {
  point: string;
  construction: string;
  rationale: string;
}

/**
 * Ask Elvis (local LLM) to suggest an auxiliary point construction
 */
export async function suggestAuxiliaryPoint(
  problemDescription: string,
  currentPoints: string[],
  currentConstraints: string[],
  goal: string
): Promise<AuxiliaryConstruction | null> {
  const prompt = `You are an expert geometry problem solver.

Given this geometry problem, suggest ONE auxiliary point construction that would help prove the goal.

Current points: ${currentPoints.join(", ")}
Constraints: ${currentConstraints.join("; ")}
Goal to prove: ${goal}

Common auxiliary constructions in competition geometry:
- Circumcenter of a triangle
- Incenter/excenter
- Foot of altitude
- Midpoint of a segment
- Intersection of two lines
- Point on a circle with a specific angle
- Reflection of a point

Respond in this exact format:
POINT: <name for new point, like X or P>
CONSTRUCTION: <how to construct it, e.g., "intersection of line AB and line CD" or "circumcenter of triangle ABC">
RATIONALE: <why this helps prove the goal>

If no auxiliary point would help, respond with:
NONE`;

  try {
    const response = await fetch(`${OLLAMA_HOST}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "qwen2-math:7b", // Use math-specialized model
        prompt: prompt,
        stream: false,
        options: {
          temperature: 0.3, // Lower temperature for more focused suggestions
          num_predict: 200,
        },
      }),
    });

    if (!response.ok) {
      console.error("Ollama request failed:", response.status);
      return null;
    }

    const data = await response.json();
    const text = data.response || "";

    if (text.includes("NONE")) {
      return null;
    }

    // Parse the response
    const pointMatch = text.match(/POINT:\s*(\w+)/);
    const constructionMatch = text.match(/CONSTRUCTION:\s*(.+?)(?:\n|RATIONALE)/s);
    const rationaleMatch = text.match(/RATIONALE:\s*(.+)/s);

    if (pointMatch && constructionMatch) {
      return {
        point: pointMatch[1],
        construction: constructionMatch[1].trim(),
        rationale: rationaleMatch ? rationaleMatch[1].trim() : "",
      };
    }

    return null;
  } catch (error) {
    console.error("Elvis suggestion failed:", error);
    return null;
  }
}

/**
 * Convert natural language construction to AG2 format
 */
export function constructionToAG2(
  construction: AuxiliaryConstruction,
  existingPoints: Map<string, [number, number]>
): string | null {
  // This is a simplified converter - real implementation would need
  // geometric computation to find coordinates

  const { point, construction: desc } = construction;

  // Parse common patterns
  if (desc.includes("midpoint")) {
    const match = desc.match(/midpoint of (?:segment )?(\w+)\s*(\w+)?/i);
    if (match) {
      const [, p1, p2] = match;
      const a = existingPoints.get(p1);
      const b = existingPoints.get(p2 || "");
      if (a && b) {
        const x = (a[0] + b[0]) / 2;
        const y = (a[1] + b[1]) / 2;
        return `${point}@${x}_${y} = coll ${p1} ${point} ${p2}, cong ${p1} ${point} ${point} ${p2}`;
      }
    }
  }

  if (desc.includes("circumcenter")) {
    const match = desc.match(/circumcenter of (?:triangle )?(\w+)\s*(\w+)\s*(\w+)/i);
    if (match) {
      const [, a, b, c] = match;
      // Would need actual computation here
      return `${point}@0_0 = cong ${point} ${a} ${point} ${b}, cong ${point} ${b} ${point} ${c}`;
    }
  }

  if (desc.includes("intersection")) {
    const match = desc.match(/intersection of line (\w+)\s*(\w+) and line (\w+)\s*(\w+)/i);
    if (match) {
      const [, a, b, c, d] = match;
      return `${point}@0_0 = coll ${a} ${b} ${point}, coll ${c} ${d} ${point}`;
    }
  }

  // Fallback - can't convert
  return null;
}

/**
 * Full neuro-symbolic loop: DDAR + Elvis suggestions
 */
export async function proveWithAuxiliary(
  problem: string,
  maxAttempts: number = 3
): Promise<{
  proved: boolean;
  auxiliaryPoints: AuxiliaryConstruction[];
  finalProblem: string;
  steps: number;
}> {
  const auxiliaryPoints: AuxiliaryConstruction[] = [];
  let currentProblem = problem;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    // Try DDAR first
    // ... (would call proveGeometry here)

    // If failed, ask Elvis for suggestion
    // ... (would parse problem and call suggestAuxiliaryPoint)

    // Add auxiliary point and retry
    // ...
  }

  return {
    proved: false,
    auxiliaryPoints,
    finalProblem: currentProblem,
    steps: 0,
  };
}
