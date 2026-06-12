/**
 * ScriptForge AI - Backend AI router
 *
 * Users never configure providers or keys in the browser. The server owns
 * provider selection, health checks, retries, fallbacks, and detailed logging.
 */

require('dotenv').config();

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const USER_AI_UNAVAILABLE_MESSAGE = 'AI service is temporarily unavailable. Please try again later.';

const CONFIG = {
  providerPreference: (process.env.AI_PROVIDER || 'auto').toLowerCase(),
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    fallbackModels: (process.env.GEMINI_FALLBACK_MODELS || 'gemini-2.5-flash,gemini-2.5-flash-lite,gemini-2.0-flash')
      .split(',')
      .map(model => model.trim())
      .filter(Boolean)
  },
  ollama: {
    baseUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    model: process.env.OLLAMA_MODEL || 'llama3.1'
  },
  openaiCompatible: {
    baseUrl: (process.env.OPENAI_BASE_URL || process.env.OPENAI_COMPATIBLE_BASE_URL || '').replace(/\/+$/, ''),
    apiKey: process.env.OPENAI_API_KEY || process.env.OPENAI_COMPATIBLE_API_KEY || '',
    model: process.env.OPENAI_MODEL || process.env.OPENAI_COMPATIBLE_MODEL || 'gpt-4o-mini'
  }
};

const providerState = {
  gemini: { available: false, model: null, lastChecked: null, lastError: null, lastHttpStatus: null, lastHttpBody: null },
  ollama: { available: false, model: null, lastChecked: null, lastError: null },
  openai: { available: false, model: null, lastChecked: null, lastError: null }
};

app.use(express.json({ limit: '2mb' }));
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || `http://localhost:${PORT}`;
app.use(cors({ origin: FRONTEND_ORIGIN }));

const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: USER_AI_UNAVAILABLE_MESSAGE }
});

function logInfo(message, details = {}) {
  console.log(`[ScriptForge] ${message}`, details);
}

function logWarn(message, details = {}) {
  console.warn(`[ScriptForge] ${message}`, details);
}

function isGeminiConfigured() {
  const key = CONFIG.gemini.apiKey;
  return Boolean(key && key !== 'YOUR_GEMINI_API_KEY_HERE');
}

function getGeminiHeaders() {
  return {
    'Content-Type': 'application/json',
    'x-goog-api-key': CONFIG.gemini.apiKey
  };
}

function isOpenAICompatibleConfigured() {
  return Boolean(CONFIG.openaiCompatible.baseUrl && CONFIG.openaiCompatible.apiKey);
}

function updateProviderState(provider, available, model, error = null) {
  providerState[provider] = {
    available,
    model: available ? model : null,
    lastChecked: new Date().toISOString(),
    lastError: error ? String(error.message || error) : null,
    lastHttpStatus: error?.httpStatus ?? null,
    lastHttpBody: error?.httpBody ?? null
  };
}

function getProviderOrder() {
  const configured = CONFIG.providerPreference;
  if (configured === 'gemini') return ['gemini', 'ollama', 'openai'];
  if (configured === 'ollama') return ['ollama', 'gemini', 'openai'];
  if (configured === 'openai') return ['openai', 'gemini', 'ollama'];
  return ['gemini', 'ollama', 'openai'];
}

function getFirstAvailableProvider() {
  return getProviderOrder().find(provider => providerState[provider]?.available) || null;
}

function normalizeMessages(messages) {
  return messages
    .map(msg => ({
      role: msg.role === 'model' || msg.role === 'assistant' ? 'assistant' : 'user',
      content: String(msg.text || msg.content || '').trim()
    }))
    .filter(msg => msg.content);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 30000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function withRetry(label, fn, retries = 2) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      logWarn(`${label} attempt ${attempt + 1} failed`, { error: error.message });
      if (attempt < retries) await sleep(400 * (attempt + 1));
    }
  }
  throw lastError;
}

async function parseErrorResponse(response) {
  const text = await response.text();
  try {
    const parsed = JSON.parse(text);
    return parsed.error?.message || parsed.message || text;
  } catch (_) {
    return text || `HTTP ${response.status}`;
  }
}

async function listGeminiModels() {
  if (!isGeminiConfigured()) {
    throw new Error('Gemini API key is missing or still set to the placeholder.');
  }

  const response = await fetchWithTimeout(
    'https://generativelanguage.googleapis.com/v1beta/models',
    {
      method: 'GET',
      headers: {
        'x-goog-api-key': CONFIG.gemini.apiKey
      }
    },
    15000
  );

  if (!response.ok) {
    throw new Error(await parseErrorResponse(response));
  }

  const data = await response.json();
  return Array.isArray(data.models) ? data.models : [];
}

function selectGeminiModel(models) {
  const generateModels = models
    .filter(model => Array.isArray(model.supportedGenerationMethods) && model.supportedGenerationMethods.includes('generateContent'))
    .map(model => String(model.name || '').replace(/^models\//, ''))
    .filter(Boolean);

  const candidates = [CONFIG.gemini.model, ...CONFIG.gemini.fallbackModels];
  return candidates.find(candidate => generateModels.includes(candidate)) || generateModels[0] || null;
}

async function probeGeminiModel(model) {
  const payload = {
    contents: [
      {
        role: 'user',
        parts: [{ text: 'Reply with a single word: ready' }]
      }
    ],
    generationConfig: {
      temperature: 0,
      topK: 1,
      topP: 1,
      maxOutputTokens: 8
    }
  };

  const response = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: 'POST',
      headers: getGeminiHeaders(),
      body: JSON.stringify(payload)
    },
    30000
  );

  const bodyText = await response.text();
  let bodyJson = null;
  try { bodyJson = JSON.parse(bodyText); } catch (_) {}
  if (!response.ok) {
    const error = new Error(bodyJson?.error?.message || bodyJson?.message || bodyText || `HTTP ${response.status}`);
    error.httpStatus = response.status;
    error.httpBody = bodyJson || bodyText;
    throw error;
  }

  return { status: response.status, ok: true, body: bodyJson || bodyText };
}

async function checkGeminiHealth() {
  try {
    const models = await listGeminiModels();
    const model = selectGeminiModel(models);
    if (!model) {
      throw new Error('No Gemini model with generateContent support is available to this key.');
    }
    const probe = await probeGeminiModel(model);
    updateProviderState('gemini', true, model);
    providerState.gemini.lastHttpStatus = probe.status;
    providerState.gemini.lastHttpBody = probe.body;
    return true;
  } catch (error) {
    updateProviderState('gemini', false, null, error);
    logWarn('Gemini health check failed', { error: error.message });
    return false;
  }
}

async function checkOllamaHealth() {
  try {
    const response = await fetchWithTimeout(`${CONFIG.ollama.baseUrl}/api/tags`, { method: 'GET' }, 5000);
    if (!response.ok) throw new Error(await parseErrorResponse(response));
    const data = await response.json();
    const models = Array.isArray(data.models) ? data.models.map(model => model.name || model.model) : [];
    const model = models.find(name => String(name).startsWith(CONFIG.ollama.model)) || models[0];
    if (!model) throw new Error('Ollama is running but no local models are installed.');
    updateProviderState('ollama', true, model);
    return true;
  } catch (error) {
    updateProviderState('ollama', false, null, error);
    logWarn('Ollama health check failed', { error: error.message });
    return false;
  }
}

async function checkOpenAICompatibleHealth() {
  try {
    if (!isOpenAICompatibleConfigured()) {
      throw new Error('OpenAI-compatible provider is not configured.');
    }

    updateProviderState('openai', true, CONFIG.openaiCompatible.model);
    return true;
  } catch (error) {
    updateProviderState('openai', false, null, error);
    logWarn('OpenAI-compatible health check failed', { error: error.message });
    return false;
  }
}

async function refreshProviderHealth() {
  await Promise.all([
    checkGeminiHealth(),
    checkOllamaHealth(),
    checkOpenAICompatibleHealth()
  ]);
}

async function callGemini(messages, systemInstruction) {
  if (!providerState.gemini.available) await checkGeminiHealth();
  if (!providerState.gemini.available) throw new Error(providerState.gemini.lastError || 'Gemini unavailable.');

  const model = providerState.gemini.model;
  const contents = messages.map(msg => ({
    role: msg.role === 'model' || msg.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(msg.text || msg.content || '') }]
  }));

  const payload = {
    contents,
    systemInstruction: { parts: [{ text: systemInstruction }] },
    generationConfig: {
      temperature: 0.85,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 8192
    }
  };

  return withRetry('Gemini generation', async () => {
    const response = await fetchWithTimeout(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: getGeminiHeaders(),
        body: JSON.stringify(payload)
      },
      45000
    );

    const bodyText = await response.text();
    let bodyJson = null;
    try { bodyJson = JSON.parse(bodyText); } catch (_) {}
    if (!response.ok) {
      const error = new Error(bodyJson?.error?.message || bodyJson?.message || bodyText || `HTTP ${response.status}`);
      error.httpStatus = response.status;
      error.httpBody = bodyJson || bodyText;
      throw error;
    }
    const data = bodyJson || JSON.parse(bodyText || '{}');
    const candidate = data.candidates?.[0];
    const text = candidate?.content?.parts?.map(part => part.text || '').join('').trim();
    if (!text) throw new Error(`Gemini returned no text. Finish reason: ${candidate?.finishReason || 'unknown'}`);
    return { provider: 'gemini', model, text };
  });
}

async function callOllama(messages, systemInstruction) {
  if (!providerState.ollama.available) await checkOllamaHealth();
  if (!providerState.ollama.available) throw new Error(providerState.ollama.lastError || 'Ollama unavailable.');

  const model = providerState.ollama.model || CONFIG.ollama.model;
  const payload = {
    model,
    stream: false,
    options: { temperature: 0.85, top_p: 0.95, num_predict: 8192 },
    messages: [
      { role: 'system', content: systemInstruction },
      ...normalizeMessages(messages)
    ]
  };

  return withRetry('Ollama generation', async () => {
    const response = await fetchWithTimeout(`${CONFIG.ollama.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 45000);

    if (!response.ok) throw new Error(await parseErrorResponse(response));
    const data = await response.json();
    const text = String(data.message?.content || data.response || '').trim();
    if (!text) throw new Error('Ollama returned an empty response.');
    return { provider: 'ollama', model, text };
  });
}

async function callOpenAICompatible(messages, systemInstruction) {
  if (!providerState.openai.available) await checkOpenAICompatibleHealth();
  if (!providerState.openai.available) throw new Error(providerState.openai.lastError || 'OpenAI-compatible provider unavailable.');

  const model = providerState.openai.model || CONFIG.openaiCompatible.model;
  const payload = {
    model,
    temperature: 0.85,
    messages: [
      { role: 'system', content: systemInstruction },
      ...normalizeMessages(messages)
    ]
  };

  return withRetry('OpenAI-compatible generation', async () => {
    const response = await fetchWithTimeout(`${CONFIG.openaiCompatible.baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${CONFIG.openaiCompatible.apiKey}`
      },
      body: JSON.stringify(payload)
    }, 45000);

    if (!response.ok) throw new Error(await parseErrorResponse(response));
    const data = await response.json();
    const text = String(data.choices?.[0]?.message?.content || '').trim();
    if (!text) throw new Error('OpenAI-compatible provider returned an empty response.');
    return { provider: 'openai', model, text };
  });
}

async function generateAIResponse(messages, systemInstruction) {
  const attempts = [];

  for (const provider of getProviderOrder()) {
    try {
      if (provider === 'gemini') return await callGemini(messages, systemInstruction);
      if (provider === 'ollama') return await callOllama(messages, systemInstruction);
      if (provider === 'openai') return await callOpenAICompatible(messages, systemInstruction);
    } catch (error) {
      attempts.push({ provider, error: error.message });
      logWarn(`${provider} provider failed`, { error: error.message });
    }
  }

  const combinedError = new Error('All AI providers failed.');
  combinedError.attempts = attempts;
  throw combinedError;
}

async function streamPlainText(res, text, intervalMs = 12) {
  const chunks = String(text || '').match(/.{1,24}(\s|$)/g) || [String(text || '')];
  for (const chunk of chunks) {
    res.write(chunk);
    // Give the UI a real streaming feel without exposing provider internals.
    // eslint-disable-next-line no-await-in-loop
    await sleep(intervalMs);
  }
}

app.post('/api/chat', chatLimiter, async (req, res) => {
  try {
    const { messages, systemInstruction } = req.body;

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: USER_AI_UNAVAILABLE_MESSAGE });
    }

    if (typeof systemInstruction !== 'string') {
      return res.status(400).json({ error: USER_AI_UNAVAILABLE_MESSAGE });
    }

    const result = await generateAIResponse(messages, systemInstruction);
    logInfo('AI response generated', { provider: result.provider, model: result.model });
    return res.json({ text: result.text });
  } catch (error) {
    logWarn('AI generation failed for all providers', {
      error: error.message,
      attempts: error.attempts || []
    });
    return res.status(503).json({ error: USER_AI_UNAVAILABLE_MESSAGE });
  }
});

app.post('/api/chat/stream', chatLimiter, async (req, res) => {
  try {
    const { messages, systemInstruction } = req.body;

    if (!Array.isArray(messages) || messages.length === 0 || typeof systemInstruction !== 'string') {
      return res.status(400).json({ error: USER_AI_UNAVAILABLE_MESSAGE });
    }

    const result = await generateAIResponse(messages, systemInstruction);
    logInfo('AI response generated for streaming', { provider: result.provider, model: result.model });

    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    await streamPlainText(res, result.text);
    return res.end();
  } catch (error) {
    logWarn('Streaming AI generation failed', {
      error: error.message,
      attempts: error.attempts || []
    });
    return res.status(503).json({ error: USER_AI_UNAVAILABLE_MESSAGE });
  }
});

app.get('/api/health', (_req, res) => {
  const activeProvider = getFirstAvailableProvider();
  const anyProviderAvailable = Boolean(activeProvider);
  res.json({
    status: anyProviderAvailable ? 'ok' : 'degraded',
    configurationReady: anyProviderAvailable,
    activeProvider,
    providerPreference: CONFIG.providerPreference,
    providers: {
      gemini: { available: providerState.gemini.available, model: providerState.gemini.model },
      ollama: { available: providerState.ollama.available, model: providerState.ollama.model },
      openai: { available: providerState.openai.available, model: providerState.openai.model }
    },
    time: new Date().toISOString()
  });
});

app.get('/api/status', (_req, res) => {
  const activeProvider = getFirstAvailableProvider();
  const hasConfiguredKey = isGeminiConfigured() || isOpenAICompatibleConfigured() || providerState.ollama.available;
  res.json({
    configured: hasConfiguredKey,
    ready: Boolean(activeProvider),
    activeProvider,
    providerPreference: CONFIG.providerPreference,
    providers: {
      gemini: { available: providerState.gemini.available, model: providerState.gemini.model },
      ollama: { available: providerState.ollama.available, model: providerState.ollama.model },
      openai: { available: providerState.openai.available, model: providerState.openai.model }
    }
  });
});

app.get('/api/diagnostics/gemini', async (_req, res) => {
  try {
    const keyLoaded = isGeminiConfigured();
    const models = keyLoaded ? await listGeminiModels() : [];
    const model = keyLoaded ? (selectGeminiModel(models) || CONFIG.gemini.model) : null;

    if (!keyLoaded) {
      return res.status(200).json({
        apiKeyLoaded: false,
        providerSelected: CONFIG.providerPreference,
        modelSelected: CONFIG.gemini.model,
        httpStatus: null,
        errorMessage: 'Gemini API key is missing or still set to the placeholder.',
        responseBody: null
      });
    }

    if (!model) {
      return res.status(200).json({
        apiKeyLoaded: true,
        providerSelected: 'gemini',
        modelSelected: null,
        httpStatus: 200,
        errorMessage: 'No Gemini model with generateContent support is available to this key.',
        responseBody: { models: models.map(m => m.name).filter(Boolean) }
      });
    }

    const probe = await probeGeminiModel(model);
    return res.status(200).json({
      apiKeyLoaded: true,
      providerSelected: 'gemini',
      modelSelected: model,
      httpStatus: probe.status,
      errorMessage: null,
      responseBody: probe.body
    });
  } catch (error) {
    logWarn('Gemini diagnostics failed', {
      error: error.message,
      httpStatus: error.httpStatus || null,
      httpBody: error.httpBody || null
    });
    return res.status(200).json({
      apiKeyLoaded: isGeminiConfigured(),
      providerSelected: 'gemini',
      modelSelected: CONFIG.gemini.model,
      httpStatus: error.httpStatus || 0,
      errorMessage: error.message || 'Gemini diagnostic failed.',
      responseBody: error.httpBody || null
    });
  }
});

app.use(express.static(path.join(__dirname)));

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

async function startServer() {
  logInfo('Checking AI providers before startup...');
  await refreshProviderHealth();

  const availableProviders = Object.entries(providerState)
    .filter(([, state]) => state.available)
    .map(([provider, state]) => `${provider}:${state.model}`)
    .join(', ');

  if (availableProviders) {
    logInfo('AI providers ready', { providers: availableProviders });
  } else {
    logWarn('No AI providers are currently available. The app will run in degraded mode.');
  }

  app.listen(PORT, () => {
    console.log('\nScriptForge AI backend is running.');
    console.log(`Open your browser: http://localhost:${PORT}`);
    console.log(`Provider preference: ${CONFIG.providerPreference}`);
    console.log(`Available providers: ${availableProviders || 'none'}\n`);
  });
}

startServer().catch(error => {
  console.error('[ScriptForge] Server startup failed:', error);
  process.exit(1);
});
