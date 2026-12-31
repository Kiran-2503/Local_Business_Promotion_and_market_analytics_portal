import { t, getLang } from './i18n.js';
import { resolvePage } from '../auth/auth.js';
import { renderMarkdown } from './markdown.js';

const STORAGE_KEY = 'nl_ai_history';

function loadHistory(role) {
  try {
    const raw = sessionStorage.getItem(`${STORAGE_KEY}_${role}`);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const cleaned = [];
    for (const m of parsed) {
      if (!m || (m.role !== 'user' && m.role !== 'assistant') || typeof m.text !== 'string' || !m.text.trim()) {
        continue;
      }
      const prev = cleaned[cleaned.length - 1];
      if (prev && prev.role === m.role && prev.text === m.text) continue;
      cleaned.push({
        role: m.role,
        text: m.text,
        toolsUsed: Array.isArray(m.toolsUsed) ? m.toolsUsed : undefined,
      });
    }
    return cleaned.slice(-20);
  } catch {
    return [];
  }
}

function saveHistory(role, messages) {
  try {
    sessionStorage.setItem(`${STORAGE_KEY}_${role}`, JSON.stringify(messages.slice(-20)));
  } catch {
    // Ignore storage errors
  }
}

function getSuggestedPrompts(role) {
  if (role === 'owner') {
    return [
      t('ai.promptOwnerSales', 'Generate my weekly business report'),
      t('ai.promptOwnerImprove', 'Compare this week vs last week sales'),
      t('ai.promptOwnerUdhaar', 'Show Udhaar ageing analysis'),
      t('ai.promptOwnerStock', 'Which products are slow-moving or out of stock?'),
    ];
  }
  if (role === 'admin') {
    return [
      t('ai.promptAdminSummary', 'Show platform overview'),
      t('ai.promptAdminPending', 'Analyse pending business applications'),
      t('ai.promptAdminReviews', 'Review recent reports'),
    ];
  }
  return [
    t('ai.promptCustShops', 'Find businesses near me'),
    t('ai.promptCustSearch', 'Find products within my budget'),
    t('ai.promptCustOffers', 'Show businesses offering discounts'),
  ];
}

export function initAiWidget(auth) {
  if (!auth?.session?.access_token || !auth?.profile?.role) return;
  if (document.getElementById('nl-ai-root')) return;

  const role = auth.profile.role;
  const root = document.createElement('div');
  root.id = 'nl-ai-root';
  root.className = 'nl-ai-root';

  const fab = document.createElement('button');
  fab.type = 'button';
  fab.className = 'nl-ai-fab';
  fab.setAttribute('aria-expanded', 'false');
  fab.setAttribute('aria-controls', 'nl-ai-panel');
  const fabIcon = document.createElement('i');
  fabIcon.setAttribute('data-lucide', 'sparkles');
  fabIcon.setAttribute('aria-hidden', 'true');
  const fabLabel = document.createElement('span');
  fabLabel.setAttribute('data-i18n', 'ai.title');
  fabLabel.textContent = t('ai.title', 'Namma AI');
  fab.append(fabIcon, fabLabel);

  const panel = document.createElement('section');
  panel.id = 'nl-ai-panel';
  panel.className = 'nl-ai-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', t('ai.title', 'Namma AI'));

  // Header
  const header = document.createElement('header');
  header.className = 'nl-ai-header';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'nl-ai-title-wrap';
  const hIcon = document.createElement('i');
  hIcon.setAttribute('data-lucide', 'sparkles');
  hIcon.setAttribute('aria-hidden', 'true');
  const hTitle = document.createElement('strong');
  hTitle.setAttribute('data-i18n', 'ai.title');
  hTitle.textContent = t('ai.title', 'Namma AI');
  const roleBadge = document.createElement('span');
  roleBadge.className = 'badge';
  roleBadge.setAttribute('data-i18n', `roles.${role}`);
  roleBadge.textContent = t(`roles.${role}`, role);
  titleWrap.append(hIcon, hTitle, roleBadge);

  const hActions = document.createElement('div');
  hActions.className = 'nl-ai-header-actions';
  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn btn-outline btn-sm';
  clearBtn.setAttribute('title', t('ai.clear', 'Clear'));
  const clearIc = document.createElement('i');
  clearIc.setAttribute('data-lucide', 'trash-2');
  clearIc.setAttribute('aria-hidden', 'true');
  clearBtn.append(clearIc);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-outline btn-sm';
  closeBtn.setAttribute('aria-label', t('ai.close', 'Close'));
  const closeIc = document.createElement('i');
  closeIc.setAttribute('data-lucide', 'x');
  closeIc.setAttribute('aria-hidden', 'true');
  closeBtn.append(closeIc);
  hActions.append(clearBtn, closeBtn);
  header.append(titleWrap, hActions);

  // Messages area
  const body = document.createElement('div');
  body.className = 'nl-ai-messages';

  // Suggested prompts
  const promptsWrap = document.createElement('div');
  promptsWrap.className = 'nl-ai-prompts';

  // Input form
  const form = document.createElement('form');
  form.className = 'nl-ai-form';
  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 2000;
  input.setAttribute('data-i18n-placeholder', 'ai.placeholder');
  input.placeholder = t('ai.placeholder', 'Ask Namma AI...');
  const sendBtn = document.createElement('button');
  sendBtn.type = 'submit';
  sendBtn.className = 'btn btn-primary btn-sm';
  const sendIc = document.createElement('i');
  sendIc.setAttribute('data-lucide', 'send');
  sendIc.setAttribute('aria-hidden', 'true');
  sendBtn.append(sendIc);
  form.append(input, sendBtn);

  panel.append(header, body, promptsWrap, form);
  root.append(panel, fab);
  document.body.appendChild(root);

  let messages = loadHistory(role);
  let busy = false;

  function renderPrompts() {
    promptsWrap.textContent = '';
    if (messages.length > 0) {
      promptsWrap.hidden = true;
      return;
    }
    promptsWrap.hidden = false;
    for (const p of getSuggestedPrompts(role)) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'nl-ai-prompt-chip';
      chip.textContent = p;
      chip.addEventListener('click', () => sendMessage(p));
      promptsWrap.append(chip);
    }
  }

  function appendBubble(msg, options = {}) {
    const { isLatestAssistant = false, isGreeting = false, onRetry = null } = options;
    const bubble = document.createElement('div');
    bubble.className = `nl-ai-msg nl-ai-msg-${msg.role}${msg.isError ? ' nl-ai-msg-error' : ''}`;

    if (msg.role === 'assistant') {
      const content = document.createElement('div');
      content.className = 'nl-ai-markdown';
      content.appendChild(renderMarkdown(msg.text));
      bubble.append(content);
    } else {
      const text = document.createElement('div');
      text.textContent = msg.text;
      bubble.append(text);
    }

    if (msg.toolsUsed?.length) {
      const meta = document.createElement('div');
      meta.className = 'nl-ai-tool-meta';
      meta.textContent = `${t('ai.usedTools', 'Checked')}: ${msg.toolsUsed.join(', ')}`;
      bubble.append(meta);
    }

    if (msg.role === 'assistant' && !isGreeting) {
      const actions = document.createElement('div');
      actions.className = 'nl-ai-msg-actions';

      if (!msg.isError && navigator.clipboard) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'nl-ai-action-btn';
        copyBtn.textContent = t('ai.copy', 'Copy');
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(msg.text);
            copyBtn.textContent = t('ai.copied', 'Copied');
            setTimeout(() => { copyBtn.textContent = t('ai.copy', 'Copy'); }, 1500);
          } catch {
            // Ignore clipboard errors
          }
        });
        actions.append(copyBtn);
      }

      if (isLatestAssistant && !msg.isError && messages.some((m) => m.role === 'user')) {
        const regenBtn = document.createElement('button');
        regenBtn.type = 'button';
        regenBtn.className = 'nl-ai-action-btn';
        regenBtn.textContent = t('ai.regenerate', 'Regenerate');
        regenBtn.addEventListener('click', () => regenerateLastResponse());
        actions.append(regenBtn);
      }

      if (msg.isError && typeof onRetry === 'function') {
        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'nl-ai-action-btn';
        retryBtn.textContent = t('ai.retry', 'Retry');
        retryBtn.addEventListener('click', () => {
          bubble.remove();
          onRetry();
        });
        actions.append(retryBtn);
      }

      if (actions.childElementCount > 0) {
        bubble.append(actions);
      }
    }

    body.append(bubble);
    body.scrollTop = body.scrollHeight;
  }

  function renderMessages() {
    body.textContent = '';
    if (!messages.length) {
      appendBubble(
        {
          role: 'assistant',
          text: t(`ai.greeting_${role}`, t('ai.greeting', 'Hello! How can I help you today?')),
        },
        { isGreeting: true }
      );
    } else {
      const lastAssistantIdx = messages.map((m) => m.role).lastIndexOf('assistant');
      messages.forEach((m, idx) => {
        appendBubble(m, { isLatestAssistant: idx === lastAssistantIdx });
      });
    }
    renderPrompts();
  }

  function showTyping() {
    const el = document.createElement('div');
    el.id = 'nl-ai-typing';
    el.className = 'nl-ai-msg nl-ai-msg-assistant nl-ai-typing';
    el.textContent = t('ai.thinking', 'Thinking...');
    body.append(el);
    body.scrollTop = body.scrollHeight;
    return el;
  }

  function showConfirmationCard(action) {
    const card = document.createElement('div');
    card.className = 'nl-ai-confirm-card';
    const title = document.createElement('strong');
    title.textContent = t('ai.confirmTitle', 'Confirm Action');
    const summary = document.createElement('p');
    summary.textContent = action.summary;
    const row = document.createElement('div');
    row.className = 'actions-row';
    row.style.marginTop = 'var(--space-2)';

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'btn btn-primary btn-sm';
    okBtn.textContent = t('ai.confirmBtn', 'Confirm');

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn btn-outline btn-sm';
    cancelBtn.textContent = t('ai.cancelBtn', 'Cancel');

    okBtn.addEventListener('click', async () => {
      okBtn.disabled = true;
      cancelBtn.disabled = true;
      const typing = showTyping();
      try {
        const res = await fetch(resolvePage('api/ai'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${auth.session.access_token}`,
          },
          body: JSON.stringify({ confirmAction: action, lang: getLang() }),
        });
        const data = await res.json();
        typing.remove();
        card.remove();
        const replyText = data.reply || data.error || t('ai.errorGeneric', 'Something went wrong.');
        messages.push({ role: 'assistant', text: replyText });
        saveHistory(role, messages);
        renderMessages();
      } catch {
        typing.remove();
        okBtn.disabled = false;
        cancelBtn.disabled = false;
      }
    });

    cancelBtn.addEventListener('click', () => {
      card.remove();
      messages.push({ role: 'assistant', text: t('ai.cancelled', 'Action cancelled.') });
      saveHistory(role, messages);
      renderMessages();
    });

    row.append(okBtn, cancelBtn);
    card.append(title, summary, row);
    body.append(card);
    body.scrollTop = body.scrollHeight;
  }

  async function requestAiReply() {
    busy = true;
    input.disabled = true;
    sendBtn.disabled = true;
    const typing = showTyping();

    try {
      const res = await fetch(resolvePage('api/ai'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.session.access_token}`,
        },
        body: JSON.stringify({ messages, lang: getLang() }),
      });
      const data = await res.json();
      typing.remove();

      if (!res.ok) {
        appendBubble(
          { role: 'assistant', text: data.error || t('ai.errorGeneric', 'Could not reach Namma AI.'), isError: true },
          { onRetry: () => requestAiReply() }
        );
      } else if (data.type === 'confirmation_required' && data.action) {
        showConfirmationCard(data.action);
      } else {
        messages.push({
          role: 'assistant',
          text: data.reply || t('ai.errorGeneric', 'No response.'),
          toolsUsed: data.toolsUsed,
        });
        saveHistory(role, messages);
        renderMessages();
      }
    } catch {
      typing.remove();
      appendBubble(
        { role: 'assistant', text: t('ai.errorGeneric', 'Network error. Please try again.'), isError: true },
        { onRetry: () => requestAiReply() }
      );
    } finally {
      busy = false;
      input.disabled = false;
      sendBtn.disabled = false;
      input.focus();
    }
  }

  async function regenerateLastResponse() {
    if (busy) return;
    if (messages.length && messages[messages.length - 1].role === 'assistant') {
      messages.pop();
      saveHistory(role, messages);
      renderMessages();
    }
    if (messages.length && messages[messages.length - 1].role === 'user') {
      await requestAiReply();
    }
  }

  async function sendMessage(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed || busy) return;
    input.value = '';
    messages.push({ role: 'user', text: trimmed });
    saveHistory(role, messages);
    renderMessages();
    await requestAiReply();
  }

  fab.addEventListener('click', () => {
    const open = panel.hidden;
    panel.hidden = !open;
    fab.setAttribute('aria-expanded', String(open));
    if (open) {
      renderMessages();
      input.focus();
    }
  });

  closeBtn.addEventListener('click', () => {
    panel.hidden = true;
    fab.setAttribute('aria-expanded', 'false');
  });

  clearBtn.addEventListener('click', () => {
    messages = [];
    saveHistory(role, messages);
    renderMessages();
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(input.value);
  });

  document.addEventListener('languagechange', () => {
    input.placeholder = t('ai.placeholder', 'Ask Namma AI...');
    renderMessages();
  });

  renderMessages();
  if (window.lucide) window.lucide.createIcons();
}
