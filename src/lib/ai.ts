import { NextRequest } from 'next/server';

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434/api/generate';
const MODEL = process.env.OLLAMA_MODEL || 'phi:latest';

interface TailorResult {
  content: string;
  score: number;
}

export async function processWithAI(
  resumeContent: string,
  jobDescription: string
): Promise<TailorResult> {
  // Try Ollama first (offline)
  try {
    const response = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        prompt: `You are an expert resume optimizer. Given a resume and job description, rewrite the resume to maximize ATS keyword match while keeping it truthful and professional.

Resume:
${resumeContent}

Job Description:
${jobDescription}

Instructions:
1. Identify key skills/keywords from the job description
2. Rewrite the resume to naturally incorporate these keywords where applicable
3. Keep all information truthful — do not fabricate experience
4. Preserve the overall structure and truthfulness of the original resume
5. Output ONLY the optimized resume text — no explanations or commentary
6. At the end, include a line with the ATS match score: "ATS_SCORE: XX%" (estimate based on keyword overlap)

Optimized Resume:`,
        stream: false,
      }),
    });

    if (!response.ok) throw new Error('Ollama request failed');

    const data = await response.json();
    const content = data.response as string;

    // Extract score from response
    const scoreMatch = content.match(/ATS_SCORE:\s*(\d+)%/);
    const score = scoreMatch ? parseInt(scoreMatch[1], 10) : 65;

    // Remove the ATS_SCORE line from displayed content
    const cleanContent = content.replace(/ATS_SCORE:\s*\d+%\s*$/, '').trim();

    return { content: cleanContent, score };
  } catch {
    // Fallback to Anthropic API if Ollama fails
    try {
      const anthropicKey = process.env.ANTHROPIC_API_KEY;
      if (!anthropicKey) throw new Error('No AI provider available');

      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': anthropicKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-6-20250514',
          max_tokens: 2048,
          messages: [
            {
              role: 'user',
              content: `You are an expert resume optimizer. Given a resume and job description, rewrite the resume to maximize ATS keyword match while keeping it truthful and professional.

Resume:
${resumeContent}

Job Description:
${jobDescription}

Instructions:
1. Identify key skills/keywords from the job description
2. Rewrite the resume to naturally incorporate these keywords where applicable
3. Keep all information truthful — do not fabricate experience
4. Preserve the overall structure and truthfulness of the original resume
5. Output ONLY the optimized resume text — no explanations or commentary
6. At the end, include a line with the ATS match score: "ATS_SCORE: XX%"`,
            },
          ],
        }),
      });

      if (!response.ok) throw new Error('Anthropic API request failed');

      const data = await response.json();
      const content = data.content[0].text;

      const scoreMatch = content.match(/ATS_SCORE:\s*(\d+)%/);
      const score = scoreMatch ? parseInt(scoreMatch[1], 10) : 65;
      const cleanContent = content.replace(/ATS_SCORE:\s*\d+%\s*$/, '').trim();

      return { content: cleanContent, score };
    } catch (err) {
      throw new Error(
        err instanceof Error ? err.message : 'AI processing failed. Ensure Ollama is running or API key is set.'
      );
    }
  }
}
