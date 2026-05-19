#!/usr/bin/env node
/**
 * compiler/mcp/gemini-reviewer.js
 *
 * MCP server exposing two tools to Claude converter agents in the compiler pipeline:
 *   - gemini_review          — Quick second-opinion from gemini-2.0-flash
 *   - gemini_deep_research   — Deep research via gemini-2.5-pro + Google Search
 *
 * Installation (run from repo root or compiler/mcp/):
 *   npm install @modelcontextprotocol/sdk
 *
 * Required env var:
 *   GEMINI_API_KEY   — Google AI Studio API key
 *                      https://aistudio.google.com/app/apikey
 *
 * Usage (add to .claude/settings.json mcpServers block):
 *   {
 *     "gemini-reviewer": {
 *       "command": "node",
 *       "args": ["compiler/mcp/gemini-reviewer.js"],
 *       "env": { "GEMINI_API_KEY": "${GEMINI_API_KEY}" }
 *     }
 *   }
 *
 * When to call gemini_review:
 *   - Agent confidence < 0.7
 *   - Same task retried > 2 times without progress
 *   - Fundamental approach uncertainty before writing code
 *
 * When to call gemini_deep_research:
 *   - API version / compatibility questions (Visx, TanStack, NextUI)
 *   - Library-specific architectural questions
 *   - Complex data transformation patterns
 */

'use strict';

const https = require('https');
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} = require('@modelcontextprotocol/sdk/types.js');

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const SERVER_NAME = 'gemini-reviewer';
const SERVER_VERSION = '1.0.0';
const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const MODEL_FLASH = 'gemini-2.0-flash';
const MODEL_PRO = 'gemini-2.5-pro';

// ---------------------------------------------------------------------------
// Tool definitions (returned by ListTools)
// ---------------------------------------------------------------------------

const TOOLS = [
  {
    name: 'gemini_review',
    description:
      'Quick assessment from Gemini Flash. Call when confidence < 0.7, retried > 2 times, ' +
      'or the current approach needs a second opinion before writing more code.',
    inputSchema: {
      type: 'object',
      required: ['compiler_context', 'current_task', 'current_approach', 'blocker', 'question'],
      additionalProperties: false,
      properties: {
        compiler_context: {
          type: 'string',
          description:
            'High-level description of the compiler pipeline and what phase is running. ' +
            'Example: "We are in Phase 3 (Convert) converting a Snowflake Streamlit app to ' +
            'React 18 with Visx charts and TanStack Query for data fetching."',
        },
        current_task: {
          type: 'string',
          description:
            'The specific conversion task being attempted. ' +
            'Example: "Converting st.line_chart to @visx/xychart LineSeries with multi-series support."',
        },
        current_approach: {
          type: 'string',
          description:
            'The implementation approach currently being tried. ' +
            'Example: "Using scaleTime for x-axis, ParentSize wrapper, and pivot from wide to long format."',
        },
        blocker: {
          type: 'string',
          description:
            'What is not working or what uncertainty exists. ' +
            'Example: "The multi-series pivot produces duplicate x values and the chart renders blank."',
        },
        question: {
          type: 'string',
          description:
            'The specific question to answer. ' +
            'Example: "What is the correct data shape for XYChart multi-series and how should the pivot work?"',
        },
      },
    },
  },
  {
    name: 'gemini_deep_research',
    description:
      'Deep research from Gemini Pro with Google Search. Call for API-specific questions, ' +
      'library version compatibility, complex architectural decisions, or when gemini_review ' +
      'confidence was low and a definitive answer is needed.',
    inputSchema: {
      type: 'object',
      required: ['compiler_context', 'research_question'],
      additionalProperties: false,
      properties: {
        compiler_context: {
          type: 'string',
          description:
            'High-level description of the compiler pipeline and what phase is running. ' +
            'Example: "We are in Phase 3 (Convert) converting a Snowflake Streamlit app to ' +
            'React 18 with Visx charts and TanStack Query for data fetching."',
        },
        research_question: {
          type: 'string',
          description:
            'The specific research question. Be precise about library names and versions. ' +
            'Example: "What is the correct @visx/xychart API for animated arc/pie transitions in v3.x? ' +
            'Include the exact AnimatedPie import path and required props."',
        },
      },
    },
  },
];

// ---------------------------------------------------------------------------
// Gemini HTTP helper
// ---------------------------------------------------------------------------

/**
 * POST to the Gemini REST API using Node.js built-in https.
 *
 * @param {string} model  - e.g. "gemini-2.0-flash" or "gemini-2.5-pro"
 * @param {object} body   - Full generateContent request body
 * @returns {Promise<object>} Parsed Gemini API response
 */
function callGeminiAPI(model, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${GEMINI_BASE_URL}/models/${model}:generateContent`);
    url.searchParams.set('key', process.env.GEMINI_API_KEY);

    const bodyStr = JSON.stringify(body);
    const options = {
      hostname: url.hostname,
      path: url.pathname + url.search,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(bodyStr),
      },
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode !== 200) {
          reject(
            new Error(
              `Gemini API error ${res.statusCode} for model ${model}: ${data.slice(0, 500)}`
            )
          );
          return;
        }
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(
            new Error(
              `Failed to parse Gemini HTTP response for model ${model}: ${data.slice(0, 200)}`
            )
          );
        }
      });
    });

    req.on('error', (err) => {
      reject(new Error(`Network error calling Gemini (${model}): ${err.message}`));
    });

    req.write(bodyStr);
    req.end();
  });
}

/**
 * Extract the raw text from a Gemini generateContent response.
 * Handles both plain text and grounded (search-augmented) responses.
 *
 * @param {object} response - Parsed Gemini API response
 * @returns {string}
 */
function extractGeminiText(response) {
  try {
    const parts = response.candidates[0].content.parts;
    // Parts can be [{text: "..."}, {text: "..."}] for grounded responses.
    return parts
      .filter((p) => typeof p.text === 'string')
      .map((p) => p.text)
      .join('');
  } catch (e) {
    throw new Error(
      `Unexpected Gemini response structure: ${JSON.stringify(response).slice(0, 300)}`
    );
  }
}

/**
 * Parse JSON from a Gemini text response.
 * Gemini sometimes wraps output in ```json ... ``` even when instructed not to.
 * This strips any markdown fence before parsing.
 *
 * @param {string} text
 * @returns {{ ok: true, data: object } | { ok: false, raw: string, error: string }}
 */
function parseGeminiJSON(text) {
  // Strip optional markdown code fence.
  let clean = text.trim();
  const fenceMatch = clean.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  if (fenceMatch) {
    clean = fenceMatch[1].trim();
  }

  try {
    return { ok: true, data: JSON.parse(clean) };
  } catch (e) {
    return {
      ok: false,
      raw: text.slice(0, 500),
      error: e.message,
    };
  }
}

// ---------------------------------------------------------------------------
// Tool handlers
// ---------------------------------------------------------------------------

/**
 * gemini_review — Quick assessment using gemini-2.0-flash.
 *
 * @param {object} args
 * @returns {object} { macro_assessment, approach_valid, confidence, recommendations, next_steps }
 */
async function handleGeminiReview(args) {
  const { compiler_context, current_task, current_approach, blocker, question } = args;

  // Validate required fields.
  const missing = ['compiler_context', 'current_task', 'current_approach', 'blocker', 'question']
    .filter((k) => !args[k] || String(args[k]).trim() === '');
  if (missing.length > 0) {
    throw new Error(`gemini_review: missing required fields: ${missing.join(', ')}`);
  }

  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'GEMINI_API_KEY environment variable is not set. ' +
      'Get a key at https://aistudio.google.com/app/apikey and add it to your environment.'
    );
  }

  const prompt = `You are reviewing an AI compiler that converts Snowflake Streamlit Python apps to React.

Context: ${compiler_context}

Current task: ${current_task}

Current approach: ${current_approach}

Blocker: ${blocker}

Question: ${question}

Respond with a JSON object with these exact fields:
- macro_assessment: string (1-2 sentence overall assessment of the approach)
- approach_valid: boolean (is the current approach fundamentally sound?)
- confidence: number 0-1 (your confidence in your recommendations)
- recommendations: string[] (3-5 specific actionable recommendations)
- next_steps: string[] (2-3 concrete next steps to try immediately)

Return ONLY valid JSON, no markdown code blocks.`;

  const requestBody = {
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 2048,
    },
  };

  const raw = await callGeminiAPI(MODEL_FLASH, requestBody);
  const text = extractGeminiText(raw);
  const parsed = parseGeminiJSON(text);

  if (!parsed.ok) {
    return {
      error: 'Gemini returned a non-JSON response',
      raw: parsed.raw,
      parse_error: parsed.error,
    };
  }

  // Coerce and return with defensive defaults.
  const d = parsed.data;
  return {
    macro_assessment: String(d.macro_assessment ?? ''),
    approach_valid: Boolean(d.approach_valid ?? false),
    confidence: typeof d.confidence === 'number' ? d.confidence : 0.5,
    recommendations: Array.isArray(d.recommendations) ? d.recommendations : [],
    next_steps: Array.isArray(d.next_steps) ? d.next_steps : [],
  };
}

/**
 * gemini_deep_research — Deep research using gemini-2.5-pro + Google Search.
 *
 * @param {object} args
 * @returns {object} { findings, recommended_approach, code_examples, confidence, sources }
 */
async function handleGeminiDeepResearch(args) {
  const { compiler_context, research_question } = args;

  // Validate required fields.
  const missing = ['compiler_context', 'research_question']
    .filter((k) => !args[k] || String(args[k]).trim() === '');
  if (missing.length > 0) {
    throw new Error(`gemini_deep_research: missing required fields: ${missing.join(', ')}`);
  }

  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'GEMINI_API_KEY environment variable is not set. ' +
      'Get a key at https://aistudio.google.com/app/apikey and add it to your environment.'
    );
  }

  const prompt = `You are a technical research assistant helping an AI compiler convert Snowflake Streamlit Python apps to React.

Context: ${compiler_context}

Research question: ${research_question}

Please research this thoroughly. Use Google Search if needed to find current API documentation, GitHub issues, changelog entries, or Stack Overflow answers. Prioritize the most recent stable versions of libraries.

Respond with a JSON object with these exact fields:
- findings: string (comprehensive findings, 2-4 paragraphs)
- recommended_approach: string (the single clearest, most actionable recommendation)
- code_examples: string[] (1-4 relevant TypeScript/React code snippets as strings)
- confidence: number 0-1 (your confidence in your findings, accounting for potential staleness)
- sources: string[] (URLs of sources consulted, empty array if none)

Return ONLY valid JSON, no markdown code blocks.`;

  const requestBody = {
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    // Enable Google Search grounding for up-to-date library/API information.
    tools: [
      {
        google_search: {},
      },
    ],
    generationConfig: {
      temperature: 0.1,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 8192,
    },
  };

  const raw = await callGeminiAPI(MODEL_PRO, requestBody);
  const text = extractGeminiText(raw);
  const parsed = parseGeminiJSON(text);

  if (!parsed.ok) {
    return {
      error: 'Gemini returned a non-JSON response',
      raw: parsed.raw,
      parse_error: parsed.error,
    };
  }

  // Coerce and return with defensive defaults.
  const d = parsed.data;
  return {
    findings: String(d.findings ?? ''),
    recommended_approach: String(d.recommended_approach ?? ''),
    code_examples: Array.isArray(d.code_examples) ? d.code_examples : [],
    confidence: typeof d.confidence === 'number' ? d.confidence : 0.5,
    sources: Array.isArray(d.sources) ? d.sources : [],
  };
}

// ---------------------------------------------------------------------------
// MCP server factory
// ---------------------------------------------------------------------------

function createServer() {
  const server = new Server(
    { name: SERVER_NAME, version: SERVER_VERSION },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // List available tools.
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools: TOOLS };
  });

  // Handle tool calls.
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    let result;
    try {
      if (name === 'gemini_review') {
        result = await handleGeminiReview(args ?? {});
      } else if (name === 'gemini_deep_research') {
        result = await handleGeminiDeepResearch(args ?? {});
      } else {
        throw new Error(`Unknown tool: ${name}`);
      }
    } catch (err) {
      // Return errors as MCP tool errors so agents can read the message.
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: err.message }),
          },
        ],
        isError: true,
      };
    }

    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  });

  return server;
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

async function main() {
  const server = createServer();
  const transport = new StdioServerTransport();

  await server.connect(transport);
  // Log to stderr so it does not pollute the MCP stdio channel.
  console.error(`[${SERVER_NAME}] MCP server running on stdio (v${SERVER_VERSION})`);
  console.error(`[${SERVER_NAME}] Tools: gemini_review (${MODEL_FLASH}), gemini_deep_research (${MODEL_PRO})`);
}

main().catch((err) => {
  console.error(`[${SERVER_NAME}] Fatal startup error: ${err.message}`);
  process.exit(1);
});
