/**
 * ScriptForge AI — Conversational AI Assistant
 * Powered by Gemini through the private backend.
 * Every response is dynamically generated — zero templates or fallbacks.
 */

document.addEventListener('DOMContentLoaded', () => {
  const API_BASE_URL = window.SCRIPTFORGE_API_BASE_URL
    ? String(window.SCRIPTFORGE_API_BASE_URL).replace(/\/+$/, '')
    : '';

  // ─── DOM Elements ────────────────────────────────────────────────────────────
  const styleSelect     = document.getElementById('style-select');
  const toneSelect      = document.getElementById('tone-select');
  const durationSelect  = document.getElementById('duration-select');
  const toggleBroll     = document.getElementById('toggle-broll');
  const toggleMeta      = document.getElementById('toggle-meta');
  const saveBtn         = document.getElementById('save-btn');
  const copyBtn         = document.getElementById('copy-btn');
  const exportBtn       = document.getElementById('export-btn');
  const metaPlaceholder = document.getElementById('meta-placeholder');
  const metaDisplay     = document.getElementById('meta-display');
  const tabButtons      = document.querySelectorAll('.tab-btn');
  const tabPanels       = document.querySelectorAll('.tab-panel');
  const projectsList    = document.getElementById('projects-list');
  const clearAllBtn     = document.getElementById('clear-all-btn');
  const newChatBtn      = document.getElementById('new-chat-btn');
  const chatDisplay     = document.getElementById('chat-display');
  const chatInput       = document.getElementById('chat-input');
  const sendMsgBtn      = document.getElementById('send-msg-btn');
  const ctaForm         = document.getElementById('cta-form');
  const ctaEmail        = document.getElementById('cta-email');
  const aiStatusBadge   = document.getElementById('ai-status-badge');
  const aiStatusText    = document.getElementById('ai-status-text');
  const aiSetupCard     = document.getElementById('ai-setup-card');
  const testAiBtn       = document.getElementById('test-ai-btn');
  const aiDiagnosticOutput = document.getElementById('ai-diagnostic-output');
  const toast           = document.getElementById('toast');

  // ─── Application State ───────────────────────────────────────────────────────
  let activeChatId  = null;
  let chats         = JSON.parse(localStorage.getItem('scriptforge_chats')) || [];
  let isGenerating  = false;

  chats = chats.map(chat => ({
    ...chat,
    messages: (chat.messages || []).filter(msg => {
      const text = String(msg.text || '');
      return !/Ollama\s+is\s+not\s+available/i.test(text) && !text.includes('backend server.');
    })
  }));
  saveChatsToLocalStorage();

  // ─── Toast helper ────────────────────────────────────────────────────────────
  function showToast(message, emoji = '✅') {
    toast.innerHTML = `<span class="toast-emoji">${emoji}</span> <span class="toast-text">${message}</span>`;
    toast.classList.remove('hidden');
    setTimeout(() => toast.classList.add('hidden'), 3500);
  }

  function setAIStatus(kind, title, detail, showSetup = false) {
    if (aiStatusBadge) {
      aiStatusBadge.className = `ai-status-badge ${kind}`;
      aiStatusBadge.textContent = title;
    }
    if (aiStatusText) aiStatusText.textContent = detail;
    if (aiSetupCard) aiSetupCard.classList.toggle('hidden', !showSetup);
  }

  async function loadAIStatus() {
    try {
      const res = await fetch(`${API_BASE_URL}/api/status`, { cache: 'no-store' });
      if (!res.ok) throw new Error('status');
      const data = await res.json();

      if (data.ready && data.activeProvider) {
        const providerLabel = data.activeProvider === 'gemini'
          ? 'Gemini'
          : data.activeProvider === 'openai'
            ? 'OpenAI-compatible'
            : 'Ollama';
        const modelLabel = data.providers?.[data.activeProvider]?.model ? ` ${data.providers[data.activeProvider].model}` : '';
        setAIStatus('ok', 'Connected', `Connected to ${providerLabel}${modelLabel}.`, false);
        return;
      }

      if (!data.ready) {
        const detail = data.configured
          ? 'The AI provider is configured, but the connection could not be verified.'
          : 'Add or verify your AI key in the backend .env file, then restart the server.';
        setAIStatus('setup', data.configured ? 'Needs attention' : 'Setup needed', detail, true);
        return;
      }
    } catch (_) {
      setAIStatus('degraded', 'Checking', 'Checking the AI connection.', false);
    }
  }

  function renderDiagnosticOutput(payload) {
    if (!aiDiagnosticOutput) return;

    const connectionOk = Boolean(payload && payload.httpStatus >= 200 && payload.httpStatus < 300 && !payload.errorMessage);
    const lines = [
      `API Key Loaded: ${payload?.apiKeyLoaded ? 'Yes' : 'No'}`,
      `Provider: ${payload?.providerSelected ? 'Active' : 'Inactive'}`,
      `Model: ${payload?.modelSelected ? 'Active' : 'Unavailable'}`,
      `Connection Status: ${connectionOk ? 'Connected' : 'Failed'}`
    ];

    if (payload?.httpStatus !== null && payload?.httpStatus !== undefined) {
      lines.push(`HTTP Status: ${payload.httpStatus}`);
    }
    if (payload?.errorMessage) {
      lines.push(`Error: ${payload.errorMessage}`);
    }
    if (payload?.responseBody) {
      lines.push('Response Body:');
      lines.push(typeof payload.responseBody === 'string' ? payload.responseBody : JSON.stringify(payload.responseBody, null, 2));
    }

    aiDiagnosticOutput.textContent = lines.join('\n');
    aiDiagnosticOutput.classList.remove('hidden');
  }

  async function testAIConnection() {
    if (aiDiagnosticOutput) {
      aiDiagnosticOutput.textContent = 'Running AI connection test...';
      aiDiagnosticOutput.classList.remove('hidden');
    }

    try {
      const statusRes = await fetch(`${API_BASE_URL}/api/status`, { cache: 'no-store' });
      const statusData = statusRes.ok ? await statusRes.json() : null;
      const active = Boolean(statusData?.ready && statusData?.activeProvider);

      renderDiagnosticOutput({
        apiKeyLoaded: Boolean(statusData?.configured),
        providerSelected: Boolean(statusData?.providerPreference),
        modelSelected: Boolean(statusData?.providers?.gemini?.model || statusData?.providers?.ollama?.model || statusData?.providers?.openai?.model),
        httpStatus: active ? 200 : 503,
        errorMessage: active ? null : 'AI service is temporarily unavailable. Please try again later.',
        responseBody: null
      });

      const diagRes = await fetch(`${API_BASE_URL}/api/diagnostics/gemini`, { cache: 'no-store' });
      const diagType = diagRes.headers.get('content-type') || '';
      if (diagRes.ok && diagType.includes('application/json')) {
        const data = await diagRes.json();
        renderDiagnosticOutput(data);
      }
      await loadAIStatus();
    } catch (_) {
      renderDiagnosticOutput({
        apiKeyLoaded: false,
        providerSelected: false,
        modelSelected: false,
        httpStatus: 0,
        errorMessage: 'AI service is temporarily unavailable. Please try again later.',
        responseBody: null
      });
    }
  }

  ctaForm?.addEventListener('submit', e => {
    e.preventDefault();
    const email = ctaEmail?.value.trim();
    if (!email) return;
    showToast('Thanks for reaching out. We will be in touch soon.', '🎉');
    if (ctaEmail) ctaEmail.value = '';
  });

  // ─── Escape HTML ─────────────────────────────────────────────────────────────
  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ─── Save / Load ─────────────────────────────────────────────────────────────
  function saveChatsToLocalStorage() {
    localStorage.setItem('scriptforge_chats', JSON.stringify(chats));
  }

  function startNewChat() {
    activeChatId = Date.now();
    const newChat = {
      id: activeChatId,
      title: 'New Conversation',
      messages: [],
      settings: {
        style: styleSelect.value,
        tone: toneSelect.value,
        duration: durationSelect.value,
        includeBroll: toggleBroll.checked,
        includeMeta: toggleMeta.checked
      },
      compiledDocHtml: '',
      compiledDocText: '',
      createdAt: new Date().toLocaleString()
    };
    chats.unshift(newChat);
    saveChatsToLocalStorage();
    loadChat(activeChatId);
    renderChatsList();
    chatInput.focus();
  }

  function loadChat(chatId) {
    activeChatId = chatId;
    const chat = chats.find(c => c.id === chatId);
    if (!chat) return;

    styleSelect.value    = chat.settings.style    || 'assistant';
    toneSelect.value     = chat.settings.tone     || 'professional';
    durationSelect.value = chat.settings.duration || 'medium';
    toggleBroll.checked  = chat.settings.includeBroll !== false;
    toggleMeta.checked   = chat.settings.includeMeta  !== false;

    renderChatMessages(chat.messages);

    if (chat.compiledDocHtml) {
      metaPlaceholder.classList.add('hidden');
      metaDisplay.classList.remove('hidden');
      metaDisplay.innerHTML = chat.compiledDocHtml;
    } else {
      metaPlaceholder.innerHTML = `
        <div class="placeholder-icon">📄</div>
        <h3>Document Canvas</h3>
        <p>When the assistant compiles scripts, code, reports, or articles, they appear here as standalone documents.</p>
      `;
      metaPlaceholder.classList.remove('hidden');
      metaDisplay.classList.add('hidden');
    }

    const hasMessages = chat.messages.length > 0;
    saveBtn.disabled   = false;
    copyBtn.disabled   = !hasMessages;
    exportBtn.disabled = !hasMessages;

    renderChatsList();
  }

  // ─── Welcome Screen ──────────────────────────────────────────────────────────
  function renderWelcomeScreen() {
    chatDisplay.innerHTML = `
      <div class="welcome-screen">
        <div class="welcome-logo">
          <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M12 2L2 22H22L12 2Z" fill="url(#wl-grad)" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>
            <path d="M12 8V16" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
            <path d="M9.5 12H14.5" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
            <defs>
              <linearGradient id="wl-grad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                <stop stop-color="#8B5CF6"/>
                <stop offset="1" stop-color="#EC4899"/>
              </linearGradient>
            </defs>
          </svg>
        </div>
        <h2 class="welcome-title">How can I help you today?</h2>
        <p class="welcome-subtitle">Start a conversation and I’ll respond with real AI-generated answers.</p>
      </div>
    `;
  }

  // ─── Render Chat Messages ─────────────────────────────────────────────────────
  function renderChatMessages(messages) {
    if (messages.length === 0) {
      renderWelcomeScreen();
      return;
    }

    chatDisplay.innerHTML = '';
    messages.forEach(msg => appendMessageBubble(msg.role, msg.text, false));
    chatDisplay.scrollTop = chatDisplay.scrollHeight;
  }

  function appendMessageBubble(role, text, animate = true) {
    const wrapper = document.createElement('div');
    wrapper.classList.add('chat-bubble-wrapper', role === 'user' ? 'user' : 'assistant');
    if (animate) wrapper.classList.add('animating');

    const avatar = document.createElement('div');
    avatar.classList.add('chat-avatar', role === 'user' ? 'user-avatar' : 'assistant-avatar');
    if (role === 'user') {
      avatar.textContent = 'U';
    } else {
      avatar.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="10" rx="2" ry="2"></rect><path d="M12 2v4"></path><path d="M8 5h8"></path><circle cx="8" cy="15" r="1"></circle><circle cx="16" cy="15" r="1"></circle></svg>`;
    }

    const bubble = document.createElement('div');
    bubble.classList.add('chat-bubble');
    bubble.innerHTML = formatMarkdown(text);

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    chatDisplay.appendChild(wrapper);
    chatDisplay.scrollTop = chatDisplay.scrollHeight;
    return wrapper;
  }

  // ─── Render Chats List ────────────────────────────────────────────────────────
  function renderChatsList() {
    if (!projectsList) return;

    if (chats.length === 0) {
      projectsList.innerHTML = `
        <div class="empty-projects-state">
          <p>No saved conversations.</p>
          <small>Your conversations will appear here.</small>
        </div>
      `;
      return;
    }

    projectsList.innerHTML = '';
    chats.forEach(chat => {
      const item = document.createElement('div');
      item.classList.add('project-item');
      if (activeChatId === chat.id) item.classList.add('active');

      item.innerHTML = `
        <div class="project-item-details" title="${escHtml(chat.title)}">
          <div class="project-title">${escHtml(chat.title || 'New Conversation')}</div>
          <div class="project-meta">${escHtml((chat.createdAt || '').split(',')[0])} • ${chat.messages.length} msgs</div>
        </div>
        <button class="project-delete-btn" data-id="${chat.id}" title="Delete">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      `;
      item.querySelector('.project-item-details').addEventListener('click', () => loadChat(chat.id));
      item.querySelector('.project-delete-btn').addEventListener('click', e => {
        e.stopPropagation();
        deleteChat(chat.id);
      });
      projectsList.appendChild(item);
    });
  }

  function deleteChat(chatId) {
    chats = chats.filter(c => c.id !== chatId);
    saveChatsToLocalStorage();
    if (activeChatId === chatId) {
      chats.length > 0 ? loadChat(chats[0].id) : startNewChat();
    } else {
      renderChatsList();
    }
    showToast('Conversation deleted.', '🗑️');
  }

  // ─── System Instruction Builder ───────────────────────────────────────────────
  function buildSystemInstruction(style, tone, duration, includeBroll) {
    const roles = {
      assistant: 'You are a brilliant, general-purpose AI assistant similar to ChatGPT. You answer questions, write content, summarize, brainstorm, and assist with a wide variety of tasks.',
      developer: 'You are a senior software engineer with deep expertise across multiple programming languages and frameworks. You provide accurate, optimized, and well-explained code. You debug issues step-by-step, explain technical concepts clearly, and offer best practices.',
      writer: 'You are an elite creative content writer. You craft compelling articles, YouTube scripts, social media captions, marketing copy, and stories. You focus on strong hooks, vivid language, narrative flow, and emotional resonance.',
      tutor: 'You are an expert educational tutor who can simplify any concept for any audience. You use real-world analogies, clear examples, structured explanations, and Socratic questioning to help users deeply understand topics.'
    };

    const tones = {
      professional: 'Write in a confident, polished, authoritative, and data-informed tone.',
      casual: 'Write in a warm, friendly, conversational, and approachable tone — as if talking to a close friend.',
      energetic: 'Write in an upbeat, highly enthusiastic, engaging, and motivational tone that grabs attention.',
      dramatic: 'Write in a thoughtful, narrative-driven, suspenseful, and deeply human tone that evokes emotion.'
    };

    const lengths = {
      short: 'Provide concise, focused, and direct answers. No unnecessary elaboration.',
      medium: 'Provide thorough yet focused answers. Balance depth and brevity.',
      long: 'Provide highly detailed, in-depth, comprehensive answers with examples, edge cases, and extensive context.'
    };

    const suggestionsBlock = includeBroll
      ? "After your main response, add a section titled '===SUGGESTIONS===' with 3 specific, actionable follow-up suggestions related to the topic."
      : '';

    return `${roles[style] || roles.assistant}
${tones[tone] || tones.professional}
${lengths[duration] || lengths.medium}
${suggestionsBlock}

CRITICAL RULES — follow these exactly:
1. NEVER output placeholder text, sample data, generic templates, debug messages, system prompt text, or hardcoded examples.
2. EVERY response must be completely original, context-specific, and dynamically generated based on what the user actually asked.
3. Use markdown formatting where appropriate: headers (##), bullet lists (-), bold (**text**), inline code (\`code\`), and code blocks (\`\`\`lang).
4. If the user asks for a structured document (script, code project, full article, report, plan) — place the full document after a separator line containing exactly "===DOCUMENT===" on its own line. Before the separator, give a brief conversational response.
5. For YouTube scripts, use this exact structure for each section:
   [TIMESTAMP - SECTION NAME]
   (spoken script text)
   [B-Roll: visual direction here]
   [Retention Tip: audience retention strategy here]
6. Maintain full context of the entire conversation. Reference earlier messages when relevant.
7. If a question is ambiguous, ask ONE clarifying question before answering.
8. Respond in the same language the user writes in.`.trim();
  }

  // ─── Markdown Formatter ───────────────────────────────────────────────────────
  function formatMarkdown(text) {
    let html = escHtml(text);

    // Code blocks
    const codeBlockRegex = /`{3}([\s\S]*?)`{3}/g;
    html = html.replace(codeBlockRegex, (match, content) => {
      const lines = content.split('\n');
      let lang = '';
      if (lines[0] && /^[a-zA-Z0-9+#\-]+$/.test(lines[0].trim())) {
        lang = lines.shift().trim();
      }
      const code = lines.join('\n').trim();
      return `<div class="code-block-wrapper"><div class="code-lang-tag">${lang || 'code'}</div><pre><code class="language-${lang}">${code}</code></pre></div>`;
    });

    // Inline code
    html = html.replace(/`([^`\n]+?)`/g, '<code>$1</code>');

    // Bold
    html = html.replace(/\*\*([^\n]+?)\*\*/g, '<strong>$1</strong>');

    // Italic
    html = html.replace(/(?<!\*)\*([^\n*]+?)\*(?!\*)/g, '<em>$1</em>');

    // Headers
    html = html.replace(/^### (.*?)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.*?)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.*?)$/gm, '<h1>$1</h1>');

    // Horizontal rule
    html = html.replace(/^---+$/gm, '<hr>');

    // Lists
    const lineArr = html.split('\n');
    let inList = false, listType = '', result = [];
    lineArr.forEach(line => {
      const trimmed = line.trim();
      const isBullet   = /^[-*]\s+/.test(trimmed);
      const isNumered  = /^\d+\.\s+/.test(trimmed);
      if (isBullet) {
        if (!inList || listType !== 'ul') { if (inList) result.push(`</${listType}>`); result.push('<ul>'); inList = true; listType = 'ul'; }
        result.push(`<li>${trimmed.substring(2)}</li>`);
      } else if (isNumered) {
        if (!inList || listType !== 'ol') { if (inList) result.push(`</${listType}>`); result.push('<ol>'); inList = true; listType = 'ol'; }
        result.push(`<li>${trimmed.replace(/^\d+\.\s+/, '')}</li>`);
      } else {
        if (inList) { result.push(`</${listType}>`); inList = false; listType = ''; }
        if (trimmed && !trimmed.startsWith('<h') && !trimmed.startsWith('<pre') && !trimmed.startsWith('<ul') && !trimmed.startsWith('<ol') && !trimmed.startsWith('<li') && !trimmed.startsWith('</') && !trimmed.startsWith('<hr') && !trimmed.startsWith('<div')) {
          result.push(`<p>${line}</p>`);
        } else {
          result.push(line);
        }
      }
    });
    if (inList) result.push(`</${listType}>`);
    html = result.join('\n');

    // Blockquotes
    html = html.replace(/^&gt;\s*(.*?)$/gm, '<blockquote>$1</blockquote>');

    // Clean empty paragraphs
    html = html.replace(/<p>\s*<\/p>/g, '');

    return html;
  }

  // ─── Backend AI Call ─────────────────────────────────────────────────────────
  async function callAIBackend(messages, systemInstructionText, onChunk) {
    const res = await fetch(`${API_BASE_URL}/api/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages,
        systemInstruction: systemInstructionText
      })
    });

    if (!res.ok) {
      throw new Error('AI service is temporarily unavailable. Please try again later.');
    }

    if (!res.body) {
      throw new Error('AI service is temporarily unavailable. Please try again later.');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let fullText = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      fullText += decoder.decode(value, { stream: true });
      onChunk?.(fullText);
    }

    fullText += decoder.decode();
    if (!fullText?.trim()) throw new Error('AI service is temporarily unavailable. Please try again later.');

    return fullText;
  }

  // ─── Streaming-style text reveal ─────────────────────────────────────────────
  async function revealTextStreamEffect(bubble, fullText) {
    bubble.innerHTML = '';
    const html = formatMarkdown(fullText);
    bubble.innerHTML = html;
    bubble.classList.add('stream-reveal');
    await new Promise(r => setTimeout(r, 50));
    bubble.classList.remove('stream-reveal');
  }

  // ─── Send Message ─────────────────────────────────────────────────────────────
  async function sendMessage() {
    const messageText = chatInput.value.trim();
    if (!messageText || isGenerating) return;

    const chat = chats.find(c => c.id === activeChatId);
    if (!chat) return;

    isGenerating = true;
    chatInput.disabled   = true;
    sendMsgBtn.disabled  = true;
    chatInput.value      = '';
    chatInput.style.height = 'auto';
    sendMsgBtn.classList.add('sending');

    // Auto-title from first message
    if (chat.messages.length === 0) {
      const words = messageText.split(/\s+/);
      chat.title = words.slice(0, 5).join(' ') + (words.length > 5 ? '...' : '');
    }

    // Snapshot settings
    chat.settings = {
      style: styleSelect.value,
      tone: toneSelect.value,
      duration: durationSelect.value,
      includeBroll: toggleBroll.checked,
      includeMeta: toggleMeta.checked
    };

    // Add user message
    chat.messages.push({ role: 'user', text: messageText });
    saveChatsToLocalStorage();

    // Clear welcome screen, render all messages
    renderChatMessages(chat.messages);

    // Show typing indicator
    const typingWrapper = document.createElement('div');
    typingWrapper.id = 'temp-typing-bubble';
    typingWrapper.classList.add('chat-bubble-wrapper', 'assistant', 'animating');
    typingWrapper.innerHTML = `
      <div class="chat-avatar assistant-avatar">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="10" rx="2" ry="2"></rect><path d="M12 2v4"></path><path d="M8 5h8"></path><circle cx="8" cy="15" r="1"></circle><circle cx="16" cy="15" r="1"></circle></svg>
      </div>
      <div class="chat-bubble">
        <div class="typing-indicator"><span></span><span></span><span></span></div>
        <span class="typing-label">ScriptForge AI is thinking...</span>
      </div>
    `;
    chatDisplay.appendChild(typingWrapper);
    chatDisplay.scrollTop = chatDisplay.scrollHeight;

    try {
      const sysInstruction = buildSystemInstruction(
        chat.settings.style,
        chat.settings.tone,
        chat.settings.duration,
        chat.settings.includeBroll
      );

      let assistantWrapper = null;
      let assistantBubble = null;
      let streamVisible = false;
      const rawResponse = await callAIBackend(chat.messages, sysInstruction, streamedText => {
        if (!streamVisible) {
          document.getElementById('temp-typing-bubble')?.remove();
          assistantWrapper = appendMessageBubble('model', '', true);
          assistantBubble = assistantWrapper.querySelector('.chat-bubble');
          streamVisible = true;
        }
        if (assistantBubble) assistantBubble.innerHTML = formatMarkdown(streamedText);
      });

      // Remove typing bubble
      document.getElementById('temp-typing-bubble')?.remove();

      // Parse out ===DOCUMENT=== section if present
      let chatResponse   = rawResponse;
      let compiledDocText = '';
      let compiledDocHtml = '';

      const docSepIdx = rawResponse.indexOf('===DOCUMENT===');
      if (docSepIdx !== -1 && chat.settings.includeMeta) {
        chatResponse    = rawResponse.substring(0, docSepIdx).trim();
        compiledDocText = rawResponse.substring(docSepIdx + '===DOCUMENT==='.length).trim();
        compiledDocHtml = `<div class="compiled-document">${formatMarkdown(compiledDocText)}</div>`;
      }

      // Also strip ===SUGGESTIONS=== from chat response if present
      const suggestSepIdx = chatResponse.indexOf('===SUGGESTIONS===');
      let suggestionsText = '';
      if (suggestSepIdx !== -1) {
        suggestionsText = chatResponse.substring(suggestSepIdx + '===SUGGESTIONS==='.length).trim();
        chatResponse    = chatResponse.substring(0, suggestSepIdx).trim();
      }

      // Push assistant message
      chat.messages.push({ role: 'model', text: chatResponse });

      // Update compiled doc
      if (compiledDocText) {
        chat.compiledDocHtml = compiledDocHtml;
        chat.compiledDocText = compiledDocText;
      }

      saveChatsToLocalStorage();

      if (!streamVisible) {
        assistantWrapper = appendMessageBubble('model', '', true);
        assistantBubble = assistantWrapper.querySelector('.chat-bubble');
      }

      if (assistantBubble) {
        assistantBubble.innerHTML = formatMarkdown(chatResponse);
        assistantBubble.classList.add('stream-reveal');
        await new Promise(r => setTimeout(r, 50));
        assistantBubble.classList.remove('stream-reveal');
      }

      // Render suggestions as chips
      if (suggestionsText) {
        const tips = suggestionsText
          .split('\n')
          .filter(l => l.trim())
          .slice(0, 3);

        if (tips.length > 0) {
          const suggestDiv = document.createElement('div');
          suggestDiv.classList.add('response-suggestions');
          suggestDiv.innerHTML = `<div class="sugg-label">💡 Follow-up ideas</div>` +
            tips.map((t, i) => {
              const clean = t.replace(/^[\d\-\*\.]+\s*/, '').trim();
              return `<button class="sugg-chip" data-tip="${escHtml(clean)}">${escHtml(clean)}</button>`;
            }).join('');
          chatDisplay.appendChild(suggestDiv);
          suggestDiv.querySelectorAll('.sugg-chip').forEach(chip => {
            chip.addEventListener('click', () => {
              chatInput.value = chip.dataset.tip;
              chatInput.dispatchEvent(new Event('input'));
              chatInput.focus();
            });
          });
        }
      }

      // Auto-switch to doc tab if document compiled
      if (compiledDocText && chat.settings.includeMeta) {
        metaPlaceholder.classList.add('hidden');
        metaDisplay.classList.remove('hidden');
        metaDisplay.innerHTML = compiledDocHtml;
        const docTabBtn = document.getElementById('tab-meta-btn');
        if (docTabBtn) {
          docTabBtn.click();
          showToast('Document compiled to canvas!', '📄');
        }
      }

      copyBtn.disabled   = false;
      exportBtn.disabled = false;
      renderChatsList();

    } catch (error) {
      document.getElementById('temp-typing-bubble')?.remove();

      const errText = 'AI service is temporarily unavailable. Please try again later.';
      showToast(errText, '!');
      appendMessageBubble('model', errText, true);
    } finally {
      isGenerating = false;
      chatInput.disabled  = false;
      sendMsgBtn.disabled = false;
      sendMsgBtn.classList.remove('sending');
      chatInput.focus();
      renderChatsList();
    }
  }

  // ─── Input Event Listeners ────────────────────────────────────────────────────
  sendMsgBtn?.addEventListener('click', sendMessage);
  testAiBtn?.addEventListener('click', testAIConnection);

  chatInput?.addEventListener('input', () => {
    chatInput.style.height = 'auto';
    chatInput.style.height = Math.min(chatInput.scrollHeight, 180) + 'px';
    sendMsgBtn.classList.toggle('has-content', chatInput.value.trim().length > 0);
  });

  chatInput?.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  newChatBtn?.addEventListener('click', startNewChat);

  clearAllBtn?.addEventListener('click', () => {
    if (!confirm('Clear all conversations? This cannot be undone.')) return;
    chats = [];
    saveChatsToLocalStorage();
    startNewChat();
    showToast('All conversations cleared.', '🗑️');
  });

  // ─── Save / Rename ────────────────────────────────────────────────────────────
  saveBtn?.addEventListener('click', () => {
    const chat = chats.find(c => c.id === activeChatId);
    if (!chat) return;
    const newTitle = prompt('Rename conversation:', chat.title);
    if (newTitle?.trim()) {
      chat.title = newTitle.trim();
      saveChatsToLocalStorage();
      renderChatsList();
      showToast('Conversation renamed!', '📝');
    }
  });

  // ─── Copy ─────────────────────────────────────────────────────────────────────
  copyBtn?.addEventListener('click', () => {
    const activeTab = document.querySelector('.tab-btn.active')?.getAttribute('data-tab');
    const chat = chats.find(c => c.id === activeChatId);
    if (!chat) return;

    let textToCopy = activeTab === 'script'
      ? chat.messages.map(m => `${m.role === 'user' ? 'USER' : 'ASSISTANT'}:\n${m.text}`).join('\n\n---\n\n')
      : (chat.compiledDocText || 'No compiled document yet.');

    navigator.clipboard.writeText(textToCopy)
      .then(() => showToast('Copied to clipboard!', '📋'))
      .catch(() => showToast('Failed to copy.', '❌'));
  });

  // ─── Export ───────────────────────────────────────────────────────────────────
  exportBtn?.addEventListener('click', () => {
    const activeTab = document.querySelector('.tab-btn.active')?.getAttribute('data-tab');
    const chat = chats.find(c => c.id === activeChatId);
    if (!chat) return;

    let content = '', fileName = '';
    if (activeTab === 'script') {
      content  = `SCRIPTFORGE AI — CONVERSATION\n${'='.repeat(50)}\nID: ${chat.id}\nCreated: ${chat.createdAt}\n${'='.repeat(50)}\n\n` +
        chat.messages.map(m => `${m.role === 'user' ? 'USER' : 'SCRIPTFORGE AI'}:\n${m.text}\n${'-'.repeat(40)}`).join('\n\n');
      fileName = `chat_${chat.id}.txt`;
    } else {
      content  = `SCRIPTFORGE AI — DOCUMENT\n${'='.repeat(50)}\nConversation: ${chat.title}\nCreated: ${chat.createdAt}\n${'='.repeat(50)}\n\n${chat.compiledDocText}`;
      fileName = `document_${chat.id}.txt`;
    }

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('File downloaded!', '📥');
  });

  // ─── Tab Switching ────────────────────────────────────────────────────────────
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-tab');
      tabButtons.forEach(b => b.classList.remove('active'));
      tabPanels.forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`${target}-tab-panel`)?.classList.add('active');
    });
  });

  // ─── Scroll-reveal on page ────────────────────────────────────────────────────
  const fadeEls = document.querySelectorAll('.fade-up');
  const observer = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('visible'); observer.unobserve(e.target); } });
  }, { threshold: 0.1 });
  fadeEls.forEach(el => observer.observe(el));

  // ─── Init ─────────────────────────────────────────────────────────────────────
  loadAIStatus();
  setInterval(loadAIStatus, 60000);

  if (chats.length === 0) {
    startNewChat();
  } else {
    activeChatId = chats[0].id;
    loadChat(activeChatId);
  }
});
