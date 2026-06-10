#!/usr/bin/env node
/**
 * MCP Geometry Prover
 *
 * Wraps AlphaGeometry2's DDAR engine as an MCP server.
 * Provides geometry theorem proving capabilities to Mikey Agent.
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema, } from "@modelcontextprotocol/sdk/types.js";
import { spawn } from "child_process";
import * as path from "path";
const AG2_PATH = path.join(process.env.HOME || "", "Code", "alphageometry2");
const PYTHON_PATH = path.join(AG2_PATH, "ag2_env", "bin", "python");
/**
 * Run DDAR on a geometry problem
 */
async function proveGeometry(problemString) {
    return new Promise((resolve, reject) => {
        const pythonCode = `
import sys
sys.path.insert(0, '${AG2_PATH}')

from ddar import DDAR
from parse import AGProblem

problem_string = '''${problemString.replace(/'/g, "\\'")}'''

try:
    problem = AGProblem.parse(problem_string)
    ddar = DDAR(problem.points)

    for pred in problem.preds:
        ddar.force_pred(pred)

    steps = 0
    # Count deduction steps
    import io
    from contextlib import redirect_stdout

    f = io.StringIO()
    with redirect_stdout(f):
        ddar.deduction_closure()
    output = f.getvalue()
    steps = output.count('.')

    if ddar.check_pred(problem.goal):
        print(f"PROVEN|{steps}|Successfully proved the goal")
    else:
        print(f"UNPROVEN|{steps}|Could not prove - may need auxiliary construction")
except Exception as e:
    print(f"ERROR|0|{str(e)}")
`;
        const proc = spawn(PYTHON_PATH, ["-c", pythonCode]);
        let stdout = "";
        let stderr = "";
        proc.stdout.on("data", (data) => {
            stdout += data.toString();
        });
        proc.stderr.on("data", (data) => {
            stderr += data.toString();
        });
        proc.on("close", (code) => {
            const output = stdout.trim();
            const parts = output.split("|");
            if (parts.length >= 3) {
                const [status, stepsStr, message] = parts;
                resolve({
                    success: status === "PROVEN",
                    problem: problemString.substring(0, 100) + "...",
                    steps: parseInt(stepsStr) || 0,
                    message: message + (stderr ? `\nStderr: ${stderr}` : ""),
                });
            }
            else {
                resolve({
                    success: false,
                    problem: problemString.substring(0, 100) + "...",
                    steps: 0,
                    message: `Unexpected output: ${output}\nStderr: ${stderr}`,
                });
            }
        });
        proc.on("error", (err) => {
            reject(err);
        });
    });
}
/**
 * Parse a natural language geometry problem into AG2 format
 * This is a simplified parser - real implementation would need LLM assistance
 */
function parseNaturalLanguage(description) {
    // TODO: Use LLM to convert natural language to AG2 format
    // For now, return null to indicate manual format needed
    return null;
}
// Create MCP server
const server = new Server({
    name: "mcp-geometry-prover",
    version: "0.1.0",
}, {
    capabilities: {
        tools: {},
    },
});
// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
        tools: [
            {
                name: "geometry_prove",
                description: `Prove a geometry theorem using AlphaGeometry2's DDAR engine.

Input format (AG2 problem string):
- Points with coordinates: "a@x_y = ;"
- Constraints: "coll a b c" (collinear), "cong a b c d" (congruent),
  "perp a b c d" (perpendicular), "para a b c d" (parallel),
  "cyclic a b c d" (concyclic), "eqangle a b c d e f g h" (equal angles)
- Goal after "?": "cong e p e q" (prove EP = EQ)

Example (IMO 2000 P1):
"a@-0.52_0.11 = ; b@-0.19_0.19 = ; ... cong a g1 g1 m, ... ? cong e p e q"

Returns proof status and number of deduction steps.`,
                inputSchema: {
                    type: "object",
                    properties: {
                        problem: {
                            type: "string",
                            description: "Geometry problem in AG2 format",
                        },
                    },
                    required: ["problem"],
                },
            },
            {
                name: "geometry_example",
                description: "Get an example geometry problem in AG2 format",
                inputSchema: {
                    type: "object",
                    properties: {
                        problem_id: {
                            type: "string",
                            description: "Problem ID like '2000_p1', '2008_p6', etc.",
                            enum: [
                                "2000_p1", "2002_p2a", "2003_p4", "2004_p5", "2005_p5",
                                "2007_p4", "2010_p4", "2012_p1", "2013_p4", "2014_p4",
                                "2015_p4", "2016_p1", "2017_p4", "2022_p4",
                                "2001_p5a", "2005_p1", "2008_p6", "2013_p3", "2019_p2"
                            ],
                        },
                    },
                    required: ["problem_id"],
                },
            },
            {
                name: "geometry_help",
                description: "Get help on the geometry prover and AG2 format",
                inputSchema: {
                    type: "object",
                    properties: {},
                },
            },
        ],
    };
});
// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    try {
        switch (name) {
            case "geometry_prove": {
                const problem = args?.problem;
                if (!problem) {
                    return {
                        content: [{ type: "text", text: "Error: problem string required" }],
                    };
                }
                const result = await proveGeometry(problem);
                const status = result.success ? "✓ PROVEN" : "✗ NOT PROVEN";
                return {
                    content: [{
                            type: "text",
                            text: `${status}\n\nDeduction steps: ${result.steps}\n\n${result.message}`,
                        }],
                };
            }
            case "geometry_example": {
                const problemId = args?.problem_id;
                // Return example problems from test.py
                const examples = {
                    "2000_p1": `a@-0.5224995081800106_0.10855387073174794 = ; b@-0.18661048092098675_0.19019216505952974 = ; g1@-0.4843181580129312_-0.04853780631339801 = ; g2@-0.12022634032706143_-0.08293583930559657 = ; m@-0.3631425485390431_0.05847659536258823 = ; n@-0.3853283338800269_-0.17635261459308932 = ; c@-0.6410940637479596_-0.009079906237506334 = ; d@0.030683990770088265_0.15419668241805734 = ; e@-0.4039049526120616_0.22618764770100208 = ; p@-0.48422076136091424_0.029048367665792673 = ; q@-0.242064335717172_0.08790482305938377 = perp a b a g1, perp a b b g2, cong a g1 g1 m, cong b g2 g2 m, cong a g1 g1 n, cong b g2 g2 n, cong a g1 g1 c, para a b m c, cong b g2 g2 d, para a b m d, coll a c e, coll b d e, coll a n p, coll c d p, coll b n q, coll c d q ? cong e p e q`,
                };
                const example = examples[problemId];
                if (example) {
                    return {
                        content: [{
                                type: "text",
                                text: `Problem ${problemId}:\n\n${example}`,
                            }],
                    };
                }
                else {
                    return {
                        content: [{
                                type: "text",
                                text: `Example ${problemId} not loaded. Available: ${Object.keys(examples).join(", ")}`,
                            }],
                    };
                }
            }
            case "geometry_help": {
                return {
                    content: [{
                            type: "text",
                            text: `# MCP Geometry Prover

Wraps AlphaGeometry2's DDAR (Deductive Database with Algebraic Reasoning) engine.

## AG2 Problem Format

Points: \`name@x_y = ;\`
  - Coordinates are numerical approximations
  - Separated by semicolons

Predicates (constraints):
  - \`coll a b c\` - points are collinear
  - \`cong a b c d\` - |AB| = |CD| (congruent segments)
  - \`perp a b c d\` - AB ⊥ CD
  - \`para a b c d\` - AB ∥ CD
  - \`cyclic a b c d\` - points lie on a circle
  - \`eqangle a b c d e f g h\` - ∠(AB,CD) = ∠(EF,GH)

Goal: After \`?\`, state what to prove

## How DDAR Works

1. Initialize with point coordinates
2. Add predicates as constraints
3. Run deduction closure:
   - Find similar triangles (SSS, AA, SAS)
   - Find cyclic quadrilaterals
   - Merge equal points
   - Transfer between angle/distance constraints
4. Check if goal is in the database

## When It Fails

If DDAR cannot prove the goal, the problem may need an auxiliary construction.
In full AlphaGeometry2, an LLM suggests auxiliary points.`,
                        }],
                };
            }
            default:
                return {
                    content: [{ type: "text", text: `Unknown tool: ${name}` }],
                };
        }
    }
    catch (error) {
        return {
            content: [{
                    type: "text",
                    text: `Error: ${error instanceof Error ? error.message : String(error)}`,
                }],
        };
    }
});
// Start server
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("MCP Geometry Prover running");
}
main().catch(console.error);
