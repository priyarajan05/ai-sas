import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('.');
const pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
const apiKey = process.env.GEMINI_API_KEY || '';
const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

let sdkVersion = 'not installed';
try {
  const sdkPkg = JSON.parse(
    await fs.readFile(path.join(root, 'node_modules', '@google', 'genai', 'package.json'), 'utf8')
  );
  sdkVersion = sdkPkg.version || 'unknown';
} catch (_) {}

const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const headers = {
  'Content-Type': 'application/json',
  'x-goog-api-key': apiKey
};

const payload = {
  contents: [
    {
      parts: [{ text: 'Hello' }]
    }
  ]
};

const response = await fetch(endpoint, {
  method: 'POST',
  headers,
  body: JSON.stringify(payload)
});

const responseText = await response.text();

console.log(`SDK version: ${sdkVersion}`);
console.log(`Endpoint: ${endpoint}`);
console.log(`Model: ${model}`);
console.log(`HTTP status: ${response.status}`);
console.log('Full error response:');
console.log(responseText || '(empty response)');

if (!response.ok) {
  process.exitCode = 1;
}
