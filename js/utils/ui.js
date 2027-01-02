import { t, initI18n, toggleLanguage } from './i18n.js';
import { getCurrentAuth, logoutUser, getDashboardPath, resolvePage } from '../auth/auth.js';
import { initAiWidget } from './aiWidget.js';
import { submitSupportMessage } from '../services/supportService.js';
import { fetchInsights, markInsightRead, markAllInsightsRead } from '../services/insightsService.js';

if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
}

export function setAlert(el, message, type = 'error') {
  if (!el) return;
  if (!message) {
    el.hidden = true;
    el.textContent = '';
    el.className = 'alert';
    return;
  }
  el.textContent = message;
  el.className = `alert alert-${type}`;
  el.hidden = false;
}

export function setButtonLoading(btn, isLoading, loadingText, defaultText) {
  if (!btn) return;
  btn.disabled = isLoading;
  btn.textContent = isLoading ? loadingText : defaultText;
}

export function initPasswordToggles(root = document) {
  const toggles = root.querySelectorAll('.password-toggle');
  for (const btn of toggles) {
    const targetId = btn.getAttribute('aria-controls');
    const input = targetId ? document.getElementById(targetId) : null;
    if (!input) continue;

    const syncLabel = () => {
      const shown = input.type === 'text';
      btn.setAttribute('aria-pressed', String(shown));
      btn.textContent = shown ? t('auth.hidePassword', 'Hide') : t('auth.showPassword', 'Show');
    };

    syncLabel();
    btn.addEventListener('click', () => {
      input.type = input.type === 'password' ? 'text' : 'password';
      syncLabel();
    });
    document.addEventListener('languagechange', syncLabel);
  }
}

function createNavLink(href, labelKey, isCurrent = false) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'nav-link';
  a.href = href;
  a.setAttribute('data-i18n', labelKey);
  a.textContent = t(labelKey);
  if (isCurrent) {
    a.setAttribute('aria-current', 'page');
  }
  li.appendChild(a);
  return li;
}

function setupResponsiveNav(header, inner, menu) {
  let isWide = false;
  let lastCollapsedWidth = 0;

  const measure = () => {
    const currentWidth = header.clientWidth;
    if (!isWide && currentWidth <= lastCollapsedWidth) {
      return;
    }

    const wasOpen = !isWide && menu.matches(':popover-open');
    header.classList.add('is-measuring', 'is-wide');
    menu.removeAttribute('popover');

    const fits = inner.scrollWidth <= inner.clientWidth;

    if (fits) {
      isWide = true;
    } else {
      isWide = false;
      lastCollapsedWidth = currentWidth;
      header.classList.remove('is-wide');
      menu.setAttribute('popover', 'auto');
      if (wasOpen && typeof menu.showPopover === 'function') {
        menu.showPopover();
      }
    }

    requestAnimationFrame(() => {
      header.classList.remove('is-measuring');
    });
  };

  const observer = new ResizeObserver(measure);
  observer.observe(header);
  observer.observe(menu);
  measure();
}

export function initScrollReveal(root = document) {
  if (typeof IntersectionObserver === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const targets = [...root.querySelectorAll('[data-reveal]')];
  if (!targets.length) return;

  document.documentElement.classList.add('has-reveal');
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.12 });

  for (const el of targets) observer.observe(el);
}

export function animateCount(el, target, formatter = (v) => String(Math.round(v)), duration = 650) {
  if (!el) return;
  const end = Number(target) || 0;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || duration <= 0) {
    el.textContent = formatter(end);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const tNorm = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - tNorm, 3);
    el.textContent = formatter(end * eased);
    if (tNorm < 1) requestAnimationFrame(step);
    else el.textContent = formatter(end);
  };
  requestAnimationFrame(step);
}

function ensureLucide() {
  if (window.lucide) {
    window.lucide.createIcons();
    return;
  }
  if (document.querySelector('script[data-nl-lucide]')) return;
  const s = document.createElement('script');
  s.src = 'https://unpkg.com/lucide@latest';
  s.setAttribute('data-nl-lucide', '1');
  s.onload = () => { if (window.lucide) window.lucide.createIcons(); };
  document.head.appendChild(s);
}

function getSidebarItems(auth) {
  const role = auth?.session && auth?.profile ? auth.profile.role : null;
  if (role === 'owner') {
    return [
      ['owner/dashboard.html', 'shop.dashboard', 'layout-dashboard'],
      ['owner/billing.html', 'shop.billing', 'receipt'],
      ['owner/products.html', 'shop.products', 'package'],
      ['owner/sales.html', 'shop.sales', 'file-text'],
      ['owner/udhaar.html', 'shop.udhaar', 'book-open'],
      ['owner/expenses.html', 'shop.expenses', 'wallet'],
      ['owner/day-summary.html', 'shop.day-summary', 'clipboard-list'],
      ['owner/analytics.html', 'shop.analytics', 'bar-chart-3'],
      ['owner/offers.html', 'shop.offers', 'tag'],
      ['owner/qr.html', 'shop.qr', 'qr-code'],
      ['owner/business-profile.html', 'business.formTitleEdit', 'store'],
      ['explore.html', 'explore.title', 'compass'],
    ];
  }
  if (role === 'admin') {
    return [
      ['admin/dashboard.html', 'admin.overview', 'layout-dashboard'],
      ['admin/applications.html', 'admin.applicationsTitle', 'clipboard-check'],
      ['admin/businesses.html', 'admin.businessesLink', 'store'],
      ['admin/users.html', 'admin.usersLink', 'users'],
      ['admin/categories.html', 'admin.categoriesLink', 'layers'],
      ['admin/reviews.html', 'admin.reviewsLink', 'message-square'],
      ['explore.html', 'explore.title', 'compass'],
    ];
  }
  if (role === 'customer') {
    return [
      ['index.html', 'nav.home', 'home'],
      ['explore.html', 'explore.title', 'compass'],
      ['customer/profile.html', 'nav.dashboard', 'user'],
    ];
  }
  return [
    ['index.html', 'nav.home', 'home'],
    ['explore.html', 'explore.title', 'compass'],
    ['login.html', 'nav.login', 'log-in'],
    ['register.html', 'nav.register', 'user-plus'],
  ];
}

function renderSidebar(auth) {
  if (!document.body) return;
  const existing = document.querySelector('.nl-sidebar');
  if (existing) existing.remove();

  document.body.classList.add('nl-has-sidebar');

  const aside = document.createElement('aside');
  aside.className = 'nl-sidebar';
  aside.setAttribute('aria-label', 'Sidebar');

  const brand = document.createElement('a');
  brand.className = 'nl-sidebar-brand';
  brand.href = resolvePage('index.html');
  const logoWrap = document.createElement('span');
  logoWrap.className = 'nl-brand-logo-wrap';
  const logoImg = document.createElement('img');
  logoImg.className = 'nl-brand-logo';
  logoImg.src = resolvePage('assets/nammalocal-logo.png');
  logoImg.alt = t('app.name', 'NammaLocal');
  logoWrap.appendChild(logoImg);
  brand.appendChild(logoWrap);
  if (auth?.profile?.role) {
    const roleHint = document.createElement('div');
    roleHint.className = 'field-hint';
    roleHint.setAttribute('data-i18n', `roles.${auth.profile.role}`);
    roleHint.textContent = t(`roles.${auth.profile.role}`, auth.profile.role);
    brand.appendChild(roleHint);
  }

  const nav = document.createElement('nav');
  nav.className = 'nl-sidebar-nav';
  const curPath = window.location.pathname.replace(/\/+$/, '');
  for (const [relPath, key, iconName] of getSidebarItems(auth)) {
    const a = document.createElement('a');
    a.className = 'nl-sidebar-link';
    const href = resolvePage(relPath);
    a.href = href;
    const iconEl = document.createElement('i');
    iconEl.setAttribute('data-lucide', iconName);
    iconEl.setAttribute('aria-hidden', 'true');
    const textSpan = document.createElement('span');
    textSpan.setAttribute('data-i18n', key);
    textSpan.textContent = t(key);
    a.append(iconEl, textSpan);
    try {
      const targetPath = new URL(href, window.location.href).pathname.replace(/\/+$/, '');
      if (targetPath === curPath || (relPath === 'index.html' && curPath.endsWith('/'))) {
        a.setAttribute('aria-current', 'page');
      }
    } catch { /* ignore */ }
    nav.appendChild(a);
  }

  const sideSupport = document.createElement('button');
  sideSupport.type = 'button';
  sideSupport.className = 'nl-sidebar-link';
  sideSupport.style.width = '100%';
  sideSupport.style.background = 'transparent';
  sideSupport.style.border = '0';
  sideSupport.style.cursor = 'pointer';
  sideSupport.style.textAlign = 'left';
  const supIcon = document.createElement('i');
  supIcon.setAttribute('data-lucide', 'life-buoy');
  supIcon.setAttribute('aria-hidden', 'true');
  const supText = document.createElement('span');
  supText.setAttribute('data-i18n', 'support.title');
  supText.textContent = t('support.title', 'Contact & Support');
  sideSupport.append(supIcon, supText);
  sideSupport.addEventListener('click', () => openSupportModal(auth));
  nav.appendChild(sideSupport);

  const foot = document.createElement('div');
  foot.className = 'nl-sidebar-foot';

  const controls = document.createElement('div');
  controls.className = 'nl-sidebar-controls';

  const sideLang = document.createElement('button');
  sideLang.type = 'button';
  sideLang.className = 'lang-toggle';
  sideLang.setAttribute('data-i18n', 'nav.langSwitchLabel');
  sideLang.textContent = t('nav.langSwitchLabel', 'ಕನ್ನಡ');
  sideLang.addEventListener('click', () => toggleLanguage());

  controls.append(sideLang);
  foot.appendChild(controls);

  if (auth?.session && auth?.profile) {
    const userLabel = document.createElement('div');
    userLabel.className = 'field-hint';
    userLabel.textContent = auth.profile.full_name || auth.profile.email || '';
    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.className = 'btn btn-outline btn-sm btn-block';
    logoutBtn.setAttribute('data-i18n', 'nav.logout');
    logoutBtn.textContent = t('nav.logout', 'Logout');
    logoutBtn.addEventListener('click', () => {
      logoutBtn.disabled = true;
      logoutUser();
    });
    foot.append(userLabel, logoutBtn);
  }

  aside.append(brand, nav, foot);
  document.body.prepend(aside);
  ensureLucide();
}

export async function initNavbar(activeKey = '') {
  await initI18n();
  initScrollReveal();

  const root = document.getElementById('navbar-root');
  if (!root) return null;
  root.classList.add('nl-mobile-bar');

  renderSidebar(null);
  let auth = { session: null, user: null, profile: null, error: null };
  try {
    auth = await getCurrentAuth();
  } catch {
    // Keep guest sidebar if auth check fails
  }
  renderSidebar(auth);

  const render = () => {
    root.textContent = '';

    const header = document.createElement('header');
    header.className = 'site-header';

    const inner = document.createElement('div');
    inner.className = 'header-inner';

    const logo = document.createElement('a');
    logo.className = 'site-logo';
    logo.href = resolvePage('index.html');

    const logoWrap = document.createElement('span');
    logoWrap.className = 'nl-brand-logo-wrap';
    const logoImg = document.createElement('img');
    logoImg.className = 'nl-brand-logo nl-brand-logo-sm';
    logoImg.src = resolvePage('assets/nammalocal-logo.png');
    logoImg.alt = t('app.name', 'NammaLocal');
    logoWrap.appendChild(logoImg);

    logo.append(logoWrap);

    const actions = document.createElement('div');
    actions.className = 'header-actions';

    const langBtn = document.createElement('button');
    langBtn.type = 'button';
    langBtn.className = 'lang-toggle';
    langBtn.setAttribute('data-i18n', 'nav.langSwitchLabel');
    langBtn.textContent = t('nav.langSwitchLabel', 'ಕನ್ನಡ');
    langBtn.addEventListener('click', () => {
      toggleLanguage();
    });

    const nav = document.createElement('nav');
    nav.className = 'site-nav';
    nav.setAttribute('aria-label', 'Primary');

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'menu-button';
    menuBtn.setAttribute('popovertarget', 'site-menu');
    menuBtn.setAttribute('popovertargetaction', 'toggle');
    menuBtn.setAttribute('aria-controls', 'site-menu');

    const menuLabel = document.createElement('span');
    menuLabel.setAttribute('data-i18n', 'nav.menu');
    menuLabel.textContent = t('nav.menu', 'Menu');
    menuBtn.appendChild(menuLabel);

    const menu = document.createElement('ul');
    menu.id = 'site-menu';
    menu.className = 'site-menu';
    menu.setAttribute('popover', 'auto');

    menu.appendChild(createNavLink(resolvePage('index.html'), 'nav.home', activeKey === 'home'));

    if (auth.session && auth.profile) {
      const dashHref = resolvePage(getDashboardPath(auth.profile.role));
      menu.appendChild(createNavLink(dashHref, 'nav.dashboard', activeKey === 'dashboard'));

      const userLi = document.createElement('li');
      const userBadge = document.createElement('span');
      userBadge.className = 'nav-user-badge';
      userBadge.textContent = auth.profile.full_name || auth.profile.email || '';
      userLi.appendChild(userBadge);
      menu.appendChild(userLi);

      const logoutLi = document.createElement('li');
      const logoutBtn = document.createElement('button');
      logoutBtn.type = 'button';
      logoutBtn.className = 'nav-btn';
      logoutBtn.setAttribute('data-i18n', 'nav.logout');
      logoutBtn.textContent = t('nav.logout', 'Logout');
      logoutBtn.addEventListener('click', () => {
        logoutBtn.disabled = true;
        logoutUser();
      });
      logoutLi.appendChild(logoutBtn);
      menu.appendChild(logoutLi);
    } else {
      menu.appendChild(createNavLink(resolvePage('login.html'), 'nav.login', activeKey === 'login'));
      menu.appendChild(createNavLink(resolvePage('register.html'), 'nav.register', activeKey === 'register'));
    }

    nav.append(menuBtn, menu);
    actions.append(langBtn);

    if (auth?.session?.access_token) {
      actions.append(createNotificationBell(auth));
    }

    actions.append(nav);
    inner.append(logo, actions);
    header.appendChild(inner);
    root.appendChild(header);

    setupResponsiveNav(header, inner, menu);
  };

  render();
  if (auth?.session?.access_token && !document.querySelector('.nl-desktop-notif')) {
    const desktopNotif = document.createElement('div');
    desktopNotif.className = 'nl-desktop-notif';
    desktopNotif.append(createNotificationBell(auth));
    document.body.append(desktopNotif);
  }
  if (window.lucide) window.lucide.createIcons();
  initAiWidget(auth);
  return auth;
}

function openSupportModal(auth) {
  let dialog = document.getElementById('nl-support-dialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'nl-support-dialog';
    dialog.className = 'app-dialog nl-support-dialog';

    const head = document.createElement('div');
    head.className = 'app-card-header';
    const title = document.createElement('h2');
    title.className = 'card-title';
    title.setAttribute('data-i18n', 'support.title');
    title.textContent = t('support.title', 'Contact & Support');
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn-outline btn-sm';
    closeBtn.setAttribute('aria-label', t('ai.close', 'Close'));
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => dialog.close());
    head.append(title, closeBtn);

    const sub = document.createElement('p');
    sub.className = 'card-subtitle';
    sub.setAttribute('data-i18n', 'support.subtitle');
    sub.textContent = t('support.subtitle', 'Have a question, need help, or want to share feedback? Reach out to us directly.');

    const alertEl = document.createElement('div');
    alertEl.id = 'nl-support-alert';
    alertEl.className = 'alert';
    alertEl.setAttribute('role', 'status');
    alertEl.hidden = true;

    const form = document.createElement('form');
    form.noValidate = true;

    const mkField = (labelKey, fallback, inputEl) => {
      const wrap = document.createElement('div');
      wrap.className = 'field';
      const lbl = document.createElement('label');
      lbl.setAttribute('data-i18n', labelKey);
      lbl.textContent = t(labelKey, fallback);
      wrap.append(lbl, inputEl);
      return wrap;
    };

    const nameIn = document.createElement('input');
    nameIn.type = 'text';
    nameIn.required = true;
    if (auth?.profile?.full_name) nameIn.value = auth.profile.full_name;

    const emailIn = document.createElement('input');
    emailIn.type = 'email';
    emailIn.required = true;
    if (auth?.profile?.email || auth?.user?.email) emailIn.value = auth.profile.email || auth.user.email;

    const topicSel = document.createElement('select');
    topicSel.required = true;
    const topics = [
      ['Business Listings & Approval', 'support.topicListings', 'Business Listings & Approval'],
      ['Tech Support', 'support.topicTech', 'Tech Support'],
      ['Feedback & Suggestions', 'support.topicFeedback', 'Feedback & Suggestions'],
    ];
    for (const [val, key, fb] of topics) {
      const opt = new Option(t(key, fb), val);
      opt.setAttribute('data-i18n', key);
      topicSel.append(opt);
    }

    const msgIn = document.createElement('textarea');
    msgIn.rows = 3;
    msgIn.required = true;

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'btn btn-primary btn-block';
    submitBtn.setAttribute('data-i18n', 'support.sendBtn');
    submitBtn.textContent = t('support.sendBtn', 'Send Message');

    form.append(
      mkField('support.nameLabel', 'Your Name', nameIn),
      mkField('support.emailLabel', 'Your Email', emailIn),
      mkField('support.topicLabel', 'Topic', topicSel),
      mkField('support.messageLabel', 'Message', msgIn),
      submitBtn
    );

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (submitBtn.disabled) return;
      setAlert(alertEl, '');
      if (!form.reportValidity()) return;
      submitBtn.disabled = true;
      try {
        const { error } = await submitSupportMessage({
          name: nameIn.value.trim(),
          email: emailIn.value.trim(),
          topic: topicSel.value,
          message: msgIn.value.trim(),
        });
        if (error) throw error;
        msgIn.value = '';
        setAlert(alertEl, t('support.sentSuccess', 'Message sent! We will get back to you soon.'), 'success');
      } catch {
        setAlert(alertEl, t('support.sentError', 'Could not send message. Please try again.'), 'error');
      } finally {
        submitBtn.disabled = false;
      }
    });

    dialog.append(head, sub, alertEl, form);
    document.body.appendChild(dialog);
  }
  dialog.showModal();
}

function createNotificationBell(auth) {
  const token = auth.session.access_token;
  const wrap = document.createElement('div');
  wrap.className = 'nl-notif-wrap';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'nl-notif-btn';
  btn.setAttribute('aria-label', t('insights.title', 'AI Insights'));
  btn.setAttribute('aria-expanded', 'false');

  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('width', '18');
  icon.setAttribute('height', '18');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '2');
  icon.setAttribute('stroke-linecap', 'round');
  icon.setAttribute('stroke-linejoin', 'round');
  icon.setAttribute('aria-hidden', 'true');
  const p1 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p1.setAttribute('d', 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9');
  const p2 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p2.setAttribute('d', 'M13.73 21a2 2 0 0 1-3.46 0');
  icon.append(p1, p2);

  const badge = document.createElement('span');
  badge.className = 'nl-notif-badge';
  badge.hidden = true;
  btn.append(icon, badge);

  const drawer = document.createElement('section');
  drawer.className = 'nl-notif-drawer';
  drawer.hidden = true;
  drawer.setAttribute('aria-label', t('insights.title', 'AI Insights'));

  const head = document.createElement('div');
  head.className = 'nl-notif-header';
  const title = document.createElement('strong');
  title.textContent = t('insights.title', 'AI Insights');

  const markAllBtn = document.createElement('button');
  markAllBtn.type = 'button';
  markAllBtn.className = 'nl-ai-action-btn';
  markAllBtn.textContent = t('insights.markAllRead', 'Mark all read');
  head.append(title, markAllBtn);

  const list = document.createElement('div');
  list.className = 'nl-notif-list';
  drawer.append(head, list);

  let state = { insights: [], unreadCount: 0 };

  function renderList() {
    list.textContent = '';
    if (state.unreadCount > 0) {
      badge.textContent = String(state.unreadCount > 9 ? '9+' : state.unreadCount);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }

    if (!state.insights.length) {
      const empty = document.createElement('p');
      empty.className = 'card-subtitle';
      empty.style.padding = '1rem';
      empty.textContent = t('insights.empty', 'No insights yet.');
      list.append(empty);
      return;
    }

    for (const item of state.insights) {
      const card = document.createElement('article');
      card.className = `nl-notif-item${item.is_read ? '' : ' is-unread'}`;

      const itemHead = document.createElement('div');
      itemHead.className = 'nl-notif-item-head';
      const itemTitle = document.createElement('strong');
      itemTitle.textContent = item.title;
      const sev = document.createElement('span');
      sev.className = `badge badge-${item.severity === 'critical' ? 'rejected' : item.severity === 'warning' ? 'pending' : 'approved'}`;
      sev.textContent = item.severity;
      itemHead.append(itemTitle, sev);

      const summary = document.createElement('p');
      summary.style.margin = '0';
      summary.style.fontSize = '0.85rem';
      summary.textContent = item.summary;

      const actionsRow = document.createElement('div');
      actionsRow.className = 'nl-notif-item-actions';

      if (item.action_url) {
        const link = document.createElement('a');
        link.className = 'nl-ai-action-btn';
        link.href = resolvePage(item.action_url);
        link.textContent = t('insights.openLink', 'View');
        actionsRow.append(link);
      }

      if (!item.is_read) {
        const readBtn = document.createElement('button');
        readBtn.type = 'button';
        readBtn.className = 'nl-ai-action-btn';
        readBtn.textContent = t('insights.markRead', 'Mark read');
        readBtn.addEventListener('click', async () => {
          const { ok } = await markInsightRead(token, item.id);
          if (ok) {
            item.is_read = true;
            state.unreadCount = Math.max(0, state.unreadCount - 1);
            renderList();
          }
        });
        actionsRow.append(readBtn);
      }

      card.append(itemHead, summary);
      if (actionsRow.childElementCount > 0) card.append(actionsRow);
      list.append(card);
    }
  }

  markAllBtn.addEventListener('click', async () => {
    const { ok } = await markAllInsightsRead(token);
    if (ok) {
      state.insights.forEach((i) => { i.is_read = true; });
      state.unreadCount = 0;
      renderList();
    }
  });

  btn.addEventListener('click', () => {
    const open = drawer.hidden;
    drawer.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  });

  wrap.append(btn, drawer);

  fetchInsights(token).then((res) => {
    if (!res.error) {
      state = { insights: res.insights, unreadCount: res.unreadCount };
      renderList();
    }
  });

  return wrap;
}
