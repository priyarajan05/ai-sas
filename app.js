/**
 * ScriptForge AI - Interactive Client App
 * Core script generation engine, project storage, and user interactions.
 */

document.addEventListener('DOMContentLoaded', () => {
  // DOM Elements
  const topicInput = document.getElementById('topic-input');
  const styleSelect = document.getElementById('style-select');
  const toneSelect = document.getElementById('tone-select');
  const durationSelect = document.getElementById('duration-select');
  const toggleBroll = document.getElementById('toggle-broll');
  const toggleMeta = document.getElementById('toggle-meta');
  const generateBtn = document.getElementById('generate-btn');
  const saveBtn = document.getElementById('save-btn');
  const copyBtn = document.getElementById('copy-btn');
  const exportBtn = document.getElementById('export-btn');
  
  const scriptPlaceholder = document.getElementById('script-placeholder');
  const scriptDisplay = document.getElementById('script-display');
  const metaPlaceholder = document.getElementById('meta-placeholder');
  const metaDisplay = document.getElementById('meta-display');
  
  const tabMetaBtn = document.getElementById('tab-meta-btn');
  const tabButtons = document.querySelectorAll('.tab-btn');
  const tabPanels = document.querySelectorAll('.tab-panel');
  
  const projectsList = document.getElementById('projects-list');
  const clearAllBtn = document.getElementById('clear-all-btn');
  
  const ctaForm = document.getElementById('cta-form');
  const ctaEmail = document.getElementById('cta-email');
  const toast = document.getElementById('toast');

  // Application State
  let currentProject = {
    id: null,
    topic: '',
    style: 'educational',
    tone: 'professional',
    duration: 'medium',
    includeBroll: true,
    includeMeta: true,
    scriptHtml: '',
    metaHtml: '',
    scriptText: '',
    metaText: '',
    createdAt: null
  };
  
  let projects = JSON.parse(localStorage.getItem('scriptforge_projects')) || [];
  let isGenerating = false;

  // Initial render
  renderProjectsList();

  // Tab switching logic
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-tab');
      
      tabButtons.forEach(b => b.classList.remove('active'));
      tabPanels.forEach(p => p.classList.remove('active'));
      
      btn.classList.add('active');
      document.getElementById(`${targetTab}-tab-panel`).classList.add('active');
    });
  });

  // Toast helper
  function showToast(message, emoji = '✅') {
    toast.innerHTML = `<span class="toast-emoji">${emoji}</span> <span class="toast-text">${message}</span>`;
    toast.classList.remove('hidden');
    setTimeout(() => {
      toast.classList.add('hidden');
    }, 3000);
  }

  // CTA form submit
  if (ctaForm) {
    ctaForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = ctaEmail.value.trim();
      if (email) {
        showToast('Welcome to ScriptForge AI! Check your inbox soon.', '🎉');
        ctaEmail.value = '';
      }
    });
  }

  // Generator engine templates helper
  function generateMockScript(topic, style, tone, duration, includeBroll, includeMeta) {
    // Basic topic fallback
    const displayTopic = topic ? topic.charAt(0).toUpperCase() + topic.slice(1) : "Your chosen topic";
    
    // Capitalize style & tone names
    const styleLabel = styleSelect.options[styleSelect.selectedIndex].text;
    const toneLabel = toneSelect.options[toneSelect.selectedIndex].text;
    
    // Title ideas selector based on topic
    let titles = [
      `How I Solved "${displayTopic}" (And You Can Too!)`,
      `The Ultimate Guide to ${displayTopic} in 2026`,
      `I Tried ${displayTopic} For 30 Days. Here's What Happened.`,
      `Why 99% of Creators Fail at ${displayTopic}`,
      `The Mind-Bending Truth About ${displayTopic}`
    ];

    // Build parts of script based on style and tone
    let hookText = "";
    let introText = "";
    let bodyText = "";
    let ctaText = "";

    // Tone changes the emotional hook
    if (tone === 'energetic') {
      hookText = `Stop scrolling right now! If you've ever struggled with ${displayTopic}, you're not alone. In this video, we are stripping down the fluff and giving you the raw, high-speed secrets you need to master this instantly!`;
      introText = `What is up guys, welcome back! Today we are tackling ${displayTopic}. We're diving straight into the step-by-step framework that will take you from complete beginner to pro in record time. Let's roll!`;
    } else if (tone === 'professional') {
      hookText = `In today's landscape, understanding the mechanics of ${displayTopic} is no longer optional; it's a critical skill. Over the next few minutes, we will break down the structural elements of this concept so you can apply it with authority.`;
      introText = `Welcome. I'm your host, and today we're examining ${displayTopic}. Drawing from verified industry data and research-backed frameworks, we'll cover the fundamental pillars you need to succeed.`;
    } else if (tone === 'casual') {
      hookText = `Hey friends! So, I've been thinking a lot about ${displayTopic} lately, and to be honest, it's way simpler than most people make it out to be. Let me show you how it actually works over a cup of coffee.`;
      introText = `Hey everyone! Today we're just hanging out and talking about ${displayTopic}. No fancy terms, no boring presentations—just real talk and practical insights you can start using today.`;
    } else if (tone === 'dramatic') {
      hookText = `Almost everything you have been told about ${displayTopic} is wrong. A hidden reality exists beneath the surface, one that most experts refuse to discuss. Today, we expose the truth.`;
      introText = `Welcome back to the channel. Today, we embark on a journey behind the curtain of ${displayTopic}. What we are about to uncover might challenge everything you thought you knew. Let's begin.`;
    }

    // Style determines the storytelling layout & pacing
    if (style === 'viral') {
      bodyText = `Let's start with Phase 1: The Trap. Most people jump into this head first and immediately crash because they ignore the primary principle. Here is how you bypass that error... Now, Phase 2: The Acceleration. This is where the magic happens. Look at this visual diagram. By shifting your focus from the details to the core mechanism, your results double. Finally, Phase 3: The Secret Loop. This is the exact tool used by top 1% experts.`;
      ctaText = `If this tip just saved you hours of frustration, smash that subscribe button right now and hit the bell icon so you don't miss next week's breakthrough breakdown! Let's get to work.`;
    } else if (style === 'educational') {
      bodyText = `Let's break this down into three key learning modules. 
      
Module 1: The Core Definition. To understand this concept, we must look at how it interacts with external forces. 
      
Module 2: Practical Application. Let's walk through a live simulation. You take the base inputs, process them through the pipeline, and inspect the output parameters. Notice how the metrics shift.
      
Module 3: Common Pitfalls. Watch out for configuration discrepancies and syntax exceptions.`;
      ctaText = `That covers our overview of ${displayTopic}. I've put together a resource cheat sheet in the description below. If you found this educational, please leave a thumbs up and subscribe for more deep-dive analyses.`;
    } else if (style === 'storytelling') {
      bodyText = `It all started back when I was struggling to make sense of this very obstacle. Day after day, I faced the exact same issues, questioning if there was a better way. Then, one afternoon, I noticed a subtle pattern. When we look at this problem, it's not a matter of trying harder; it's a matter of looking at it from an entirely different angle. Once I implemented that single adjustment, everything changed. Let me tell you about the breakthrough moment.`;
      ctaText = `Every great journey starts with a single step, and your journey with ${displayTopic} is no different. Tell me your biggest struggle in the comments below. Don't forget to subscribe, and I'll see you in the next chapter.`;
    } else if (style === 'documentary') {
      bodyText = `To truly comprehend the depth of this issue, we must travel back to its origins. The evolution of this field reveals a series of critical inflection points. As we observe the data, we see a dramatic shift in how practitioners approach the subject. We interviewed top analysts, and the consensus is clear: the old paradigms are crumbling, paving the way for a dynamic, automated future where efficiency is king.`;
      ctaText = `The future of ${displayTopic} is being written as we speak. What role will you play in it? Subscribe to our channel to stay informed on the frontlines of technology and creative workflows. Thank you for watching.`;
    }

    // Build Script HTML & Text
    let scriptHtml = `<div class="script-section-block">
  <span class="section-tag">[00:00 - THE HOOK]</span>
  <p>${hookText}</p>`;
    
    if (includeBroll) {
      scriptHtml += `  <span class="broll-tip">[Visual: Dynamic text zoom showing "${displayTopic}" with neon glow particles floating. Fast background music beats start.]</span>
  <span class="retention-alert">*Audience retention peak point: Keep transition under 1.5 seconds here.*</span>`;
    }
    
    scriptHtml += `</div>

<div class="script-section-block">
  <span class="section-tag">[00:45 - THE INTRODUCTION]</span>
  <p>${introText}</p>`;
    
    if (includeBroll) {
      scriptHtml += `  <span class="broll-tip">[B-Roll: Camera cuts to a close-up of host speaking, transitioning to a clean mockup interface showcasing high productivity metrics.]</span>`;
    }
    
    scriptHtml += `</div>

<div class="script-section-block">
  <span class="section-tag">[02:00 - THE BODY EXPLORATION]</span>
  <p>${bodyText}</p>`;
    
    if (includeBroll) {
      scriptHtml += `  <span class="broll-tip">[Visual: Multi-step infographic slide showing progression of actions, highlighted with colored pointers.]</span>
  <span class="retention-alert">*Engagement check: Ask viewers a simple yes/no question on screen.*</span>`;
    }
    
    scriptHtml += `</div>

<div class="script-section-block">
  <span class="section-tag">[07:15 - THE CONCLUSION & CTA]</span>
  <p>${ctaText}</p>`;
    
    if (includeBroll) {
      scriptHtml += `  <span class="broll-tip">[Visual: Standard outro template showing recommended video and subscribe link overlay. Fade out music.]</span>`;
    }
    
    scriptHtml += `</div>`;

    // Plain Text Version (for exports/copying)
    let scriptText = `[00:00 - THE HOOK]\n${hookText}\n`;
    if (includeBroll) {
      scriptText += `[Visual: Dynamic text zoom showing "${displayTopic}". Fast background music.]\n[Retention Alert: Transition under 1.5s]\n`;
    }
    scriptText += `\n[00:45 - THE INTRODUCTION]\n${introText}\n`;
    if (includeBroll) {
      scriptText += `[B-Roll: Close-up of host, transitioning to metrics mockup dashboard.]\n`;
    }
    scriptText += `\n[02:00 - THE BODY EXPLORATION]\n${bodyText}\n`;
    if (includeBroll) {
      scriptText += `[Visual: Multi-step infographic slides highlighting process steps.]\n[Retention Alert: Engagement Question Overlay]\n`;
    }
    scriptText += `\n[07:15 - THE CONCLUSION & CTA]\n${ctaText}\n`;
    if (includeBroll) {
      scriptText += `[Visual: Outro screen showing subscribe links and next video overlay. Fade out music.]\n`;
    }

    // Build Metadata HTML & Text
    let metaHtml = `
<div class="meta-title-box">
  <span class="section-tag">AI Suggested Titles (High CTR)</span>
  <div class="meta-title-option">1. <span>${titles[0]}</span></div>
  <div class="meta-title-option">2. <span>${titles[1]}</span></div>
  <div class="meta-title-option">3. <span>${titles[2]}</span></div>
</div>

<div class="meta-desc-box">
  <span class="section-tag">Search Optimized Description</span>
  <p>Struggling to get results with ${displayTopic}? In this video, we break down the exact strategies you need to know to take full control of your content. Learn step-by-step from beginner basics to professional workflows.\n\nTimestamps:\n0:00 - Introduction\n2:00 - Core Strategy\n7:15 - Final Wrap Up\n\nAbout Us: ScriptForge AI enables creators to scale content workflows instantly. Try ScriptForge today!</p>
</div>

<div class="meta-tags-box">
  <span class="section-tag">Optimized Video Tags</span>
  <div>
    <span class="meta-tag-bubble">#${displayTopic.toLowerCase().replace(/\s+/g, '')}</span>
    <span class="meta-tag-bubble">#${style}style</span>
    <span class="meta-tag-bubble">#scriptwriting</span>
    <span class="meta-tag-bubble">#contentcreation</span>
    <span class="meta-tag-bubble">#youtubecreator</span>
    <span class="meta-tag-bubble">#scriptforgeai</span>
  </div>
</div>
`;

    let metaText = `SUGGESTED TITLES:\n1. ${titles[0]}\n2. ${titles[1]}\n3. ${titles[2]}\n\nOPTIMIZED DESCRIPTION:\nStruggling to get results with ${displayTopic}? In this video, we break down the exact strategies you need to know to take full control of your content. Learn step-by-step from beginner basics to professional workflows.\n\nTimestamps:\n0:00 - Introduction\n2:00 - Core Strategy\n7:15 - Final Wrap Up\n\nTAGS:\n#${displayTopic.toLowerCase().replace(/\s+/g, '')}, #${style}style, #scriptwriting, #contentcreation, #youtubecreator, #scriptforgeai`;

    return {
      scriptHtml,
      scriptText,
      metaHtml,
      metaText
    };
  }

  // Live Generator trigger
  generateBtn.addEventListener('click', () => {
    const topicVal = topicInput.value.trim();
    if (!topicVal) {
      showToast('Please enter a video topic first!', '⚠️');
      topicInput.focus();
      return;
    }

    if (isGenerating) return;
    
    isGenerating = true;
    generateBtn.disabled = true;
    generateBtn.querySelector('.btn-text-content').textContent = 'Generating Script...';
    generateBtn.querySelector('.loading-spinner').classList.remove('hidden');
    
    // Clear display panels and show generating/loading states
    scriptPlaceholder.innerHTML = `
      <div class="placeholder-icon">⚡</div>
      <h3>Forging Your Script...</h3>
      <p>Analyzing topic structure, tone curves, and drafting retention cues.</p>
      <div class="progress-bar-container" style="width: 200px; margin: 1rem auto 0;">
        <div class="progress-bar" id="generation-progress" style="width: 5%"></div>
      </div>
    `;
    scriptPlaceholder.classList.remove('hidden');
    scriptDisplay.classList.add('hidden');
    
    metaPlaceholder.innerHTML = `
      <div class="placeholder-icon">📈</div>
      <h3>Optimizing SEO Meta...</h3>
      <p>Generating clickable title concepts and search metadata briefs.</p>
    `;
    metaPlaceholder.classList.remove('hidden');
    metaDisplay.classList.add('hidden');
    
    // Disable utility buttons during generation
    saveBtn.disabled = true;
    copyBtn.disabled = true;
    exportBtn.disabled = true;

    // Simulate multi-stage progress
    let progress = 5;
    const progressEl = document.getElementById('generation-progress');
    const progressInterval = setInterval(() => {
      progress += Math.floor(Math.random() * 20) + 5;
      if (progress > 95) progress = 95;
      if (progressEl) progressEl.style.width = `${progress}%`;
    }, 150);

    setTimeout(() => {
      clearInterval(progressInterval);
      
      const styleVal = styleSelect.value;
      const toneVal = toneSelect.value;
      const durationVal = durationSelect.value;
      const includeBrollVal = toggleBroll.checked;
      const includeMetaVal = toggleMeta.checked;
      
      // Get output from engine
      const outputs = generateMockScript(topicVal, styleVal, toneVal, durationVal, includeBrollVal, includeMetaVal);
      
      // Update appState
      currentProject = {
        id: currentProject.id || Date.now(),
        topic: topicVal,
        style: styleVal,
        tone: toneVal,
        duration: durationVal,
        includeBroll: includeBrollVal,
        includeMeta: includeMetaVal,
        scriptHtml: outputs.scriptHtml,
        metaHtml: outputs.metaHtml,
        scriptText: outputs.scriptText,
        metaText: outputs.metaText,
        createdAt: currentProject.createdAt || new Date().toLocaleString()
      };

      // Stop button load states
      isGenerating = false;
      generateBtn.disabled = false;
      generateBtn.querySelector('.btn-text-content').textContent = 'Generate Script';
      generateBtn.querySelector('.loading-spinner').classList.add('hidden');

      // Hide placeholder and show content canvas
      scriptPlaceholder.classList.add('hidden');
      scriptDisplay.classList.remove('hidden');
      scriptDisplay.innerHTML = currentProject.scriptHtml;
      
      metaPlaceholder.classList.add('hidden');
      metaDisplay.classList.remove('hidden');
      metaDisplay.innerHTML = currentProject.metaHtml;
      
      // Enable action buttons
      saveBtn.disabled = false;
      copyBtn.disabled = false;
      exportBtn.disabled = false;
      
      showToast('YouTube script generated successfully!', '✨');
    }, 1800);
  });

  // Save project logic
  saveBtn.addEventListener('click', () => {
    if (!currentProject.topic) return;

    const existingIndex = projects.findIndex(p => p.id === currentProject.id);
    if (existingIndex > -1) {
      projects[existingIndex] = { ...currentProject };
      showToast('Project script updated!', '💾');
    } else {
      projects.unshift({ ...currentProject });
      showToast('Project script saved to storage!', '💾');
    }

    localStorage.setItem('scriptforge_projects', JSON.stringify(projects));
    renderProjectsList();
  });

  // Render local saved projects sidebar
  function renderProjectsList() {
    if (!projectsList) return;
    
    if (projects.length === 0) {
      projectsList.innerHTML = `
        <div class="empty-projects-state">
          <p>No saved scripts yet.</p>
          <small>Scripts you generate and save will appear here.</small>
        </div>
      `;
      return;
    }

    projectsList.innerHTML = '';
    projects.forEach(proj => {
      const item = document.createElement('div');
      item.classList.add('project-item');
      if (currentProject.id === proj.id) {
        item.classList.add('active');
      }
      
      item.innerHTML = `
        <div class="project-item-details" title="${proj.topic}">
          <div class="project-title">${proj.topic}</div>
          <div class="project-meta">${proj.createdAt} • ${proj.style}</div>
        </div>
        <button class="project-delete-btn" data-id="${proj.id}" title="Delete Saved Script">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      `;
      
      item.querySelector('.project-item-details').addEventListener('click', () => {
        loadProject(proj);
      });

      item.querySelector('.project-delete-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        deleteProject(proj.id);
      });

      projectsList.appendChild(item);
    });
  }

  // Load project configurations & generated values back into UI
  function loadProject(proj) {
    currentProject = { ...proj };
    
    // Fill configurations inputs
    topicInput.value = proj.topic;
    styleSelect.value = proj.style;
    toneSelect.value = proj.tone;
    durationSelect.value = proj.duration;
    toggleBroll.checked = proj.includeBroll;
    toggleMeta.checked = proj.includeMeta;

    // Display output panels
    scriptPlaceholder.classList.add('hidden');
    scriptDisplay.classList.remove('hidden');
    scriptDisplay.innerHTML = proj.scriptHtml;

    metaPlaceholder.classList.add('hidden');
    metaDisplay.classList.remove('hidden');
    metaDisplay.innerHTML = proj.metaHtml;

    // Enable buttons
    saveBtn.disabled = false;
    copyBtn.disabled = false;
    exportBtn.disabled = false;

    // Select first tab
    tabButtons[0].click();

    renderProjectsList();
    showToast('Loaded saved project: ' + proj.topic.substring(0, 15) + '...', '📂');
  }

  // Delete project function
  function deleteProject(id) {
    projects = projects.filter(p => p.id !== id);
    localStorage.setItem('scriptforge_projects', JSON.stringify(projects));
    
    if (currentProject.id === id) {
      // Reset workspace state
      currentProject = {
        id: null,
        topic: '',
        style: 'educational',
        tone: 'professional',
        duration: 'medium',
        includeBroll: true,
        includeMeta: true,
        scriptHtml: '',
        metaHtml: '',
        scriptText: '',
        metaText: '',
        createdAt: null
      };

      topicInput.value = '';
      scriptPlaceholder.classList.remove('hidden');
      scriptDisplay.classList.add('hidden');
      metaPlaceholder.classList.remove('hidden');
      metaDisplay.classList.add('hidden');
      
      saveBtn.disabled = true;
      copyBtn.disabled = true;
      exportBtn.disabled = true;
    }

    renderProjectsList();
    showToast('Saved script deleted.', '🗑️');
  }

  // Clear all projects helper
  clearAllBtn.addEventListener('click', () => {
    if (projects.length === 0) return;
    if (confirm('Are you sure you want to delete all saved scripts?')) {
      projects = [];
      localStorage.setItem('scriptforge_projects', JSON.stringify([]));
      
      currentProject = {
        id: null,
        topic: '',
        style: 'educational',
        tone: 'professional',
        duration: 'medium',
        includeBroll: true,
        includeMeta: true,
        scriptHtml: '',
        metaHtml: '',
        scriptText: '',
        metaText: '',
        createdAt: null
      };

      topicInput.value = '';
      scriptPlaceholder.classList.remove('hidden');
      scriptDisplay.classList.add('hidden');
      metaPlaceholder.classList.remove('hidden');
      metaDisplay.classList.add('hidden');
      
      saveBtn.disabled = true;
      copyBtn.disabled = true;
      exportBtn.disabled = true;

      renderProjectsList();
      showToast('All saved projects deleted.', '🗑️');
    }
  });

  // Copy to clipboard helper
  copyBtn.addEventListener('click', () => {
    const activeTab = document.querySelector('.tab-btn.active').getAttribute('data-tab');
    let textToCopy = '';
    
    if (activeTab === 'script') {
      textToCopy = currentProject.scriptText;
    } else {
      textToCopy = currentProject.metaText;
    }

    if (!textToCopy) return;

    navigator.clipboard.writeText(textToCopy).then(() => {
      showToast('Copied to clipboard!', '📋');
    }).catch(err => {
      console.error('Failed to copy text: ', err);
      showToast('Failed to copy to clipboard', '❌');
    });
  });

  // Export to text file helper
  exportBtn.addEventListener('click', () => {
    if (!currentProject.topic) return;

    const activeTab = document.querySelector('.tab-btn.active').getAttribute('data-tab');
    let fileContent = '';
    let fileName = '';

    if (activeTab === 'script') {
      fileContent = `SCRIPTFORGE AI GENERATED SCRIPT\n==============================\nTopic: ${currentProject.topic}\nStyle: ${currentProject.style}\nTone: ${currentProject.tone}\nCreated: ${currentProject.createdAt}\n==============================\n\n${currentProject.scriptText}`;
      fileName = `scriptforge_${currentProject.topic.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_script.txt`;
    } else {
      fileContent = `SCRIPTFORGE AI OPTIMIZED METADATA\n==============================\nTopic: ${currentProject.topic}\nCreated: ${currentProject.createdAt}\n==============================\n\n${currentProject.metaText}`;
      fileName = `scriptforge_${currentProject.topic.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_metadata.txt`;
    }

    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('File downloaded successfully!', '📥');
  });
});
