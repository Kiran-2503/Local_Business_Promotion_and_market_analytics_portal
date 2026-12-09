import { t, initI18n, toggleLanguage } from './i18n.js';
import { getCurrentAuth, logoutUser, getDashboardPath, resolvePage } from '../auth/auth.js';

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

const THEME_STORAGE_KEY = 'lbp_theme';

export function getTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function applyTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  if (document.body) {
    document.body.dataset.theme = next;
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Ignore storage access errors
  }
  document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: next } }));
  return next;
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
  const mark = document.createElement('span');
  mark.className = 'site-logo-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.setAttribute('data-i18n', 'app.shortName');
  mark.textContent = t('app.shortName', 'NL');
  const nameWrap = document.createElement('div');
  const titleEl = document.createElement('strong');
  titleEl.setAttribute('data-i18n', 'app.name');
  titleEl.textContent = t('app.name', 'NammaLocal');
  nameWrap.appendChild(titleEl);
  if (auth?.profile?.role) {
    const roleHint = document.createElement('div');
    roleHint.className = 'field-hint';
    roleHint.setAttribute('data-i18n', `roles.${auth.profile.role}`);
    roleHint.textContent = t(`roles.${auth.profile.role}`, auth.profile.role);
    nameWrap.appendChild(roleHint);
  }
  brand.append(mark, nameWrap);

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

  const sideTheme = document.createElement('button');
  sideTheme.type = 'button';
  sideTheme.className = 'lang-toggle';
  const syncSideTheme = () => {
    const dark = getTheme() === 'dark';
    const key = dark ? 'nav.themeLight' : 'nav.themeDark';
    sideTheme.setAttribute('aria-pressed', String(dark));
    sideTheme.setAttribute('data-i18n', key);
    sideTheme.textContent = t(key, dark ? 'Light' : 'Dark');
  };
  syncSideTheme();
  sideTheme.addEventListener('click', () => {
    applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
    syncSideTheme();
  });
  document.addEventListener('themechange', syncSideTheme);

  controls.append(sideLang, sideTheme);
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
  applyTheme(getTheme());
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

    const logoMark = document.createElement('span');
    logoMark.className = 'site-logo-mark';
    logoMark.setAttribute('aria-hidden', 'true');
    logoMark.textContent = t('app.shortName', 'LBP');

    const logoText = document.createElement('span');
    logoText.setAttribute('data-i18n', 'app.name');
    logoText.textContent = t('app.name', 'Local Business Portal');

    logo.append(logoMark, logoText);

    const actions = document.createElement('div');
    actions.className = 'header-actions';

    const themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.id = 'nav-theme-toggle';
    themeBtn.className = 'lang-toggle';
    const syncThemeBtn = () => {
      const dark = getTheme() === 'dark';
      const key = dark ? 'nav.themeLight' : 'nav.themeDark';
      themeBtn.setAttribute('aria-pressed', String(dark));
      themeBtn.setAttribute('data-i18n', key);
      themeBtn.textContent = t(key, dark ? 'Light' : 'Dark');
    };
    syncThemeBtn();
    themeBtn.addEventListener('click', () => {
      const next = getTheme() === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      syncThemeBtn();
    });
    document.addEventListener('themechange', syncThemeBtn);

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
    actions.append(themeBtn, langBtn, nav);
    inner.append(logo, actions);
    header.appendChild(inner);
    root.appendChild(header);

    setupResponsiveNav(header, inner, menu);
  };

  render();
  return auth;
}
