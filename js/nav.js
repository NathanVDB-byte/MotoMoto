/**
 * js/nav.js — MotoMoto
 * Menu burger mobile + drawer filtres
 */
export function initMobileNav(options = {}) {
  const burger = document.getElementById('burger');
  const mainNav = document.getElementById('mainNav');
  const overlay = document.getElementById('navOverlay');
  const closeBtn = document.getElementById('navClose');
  const mobileAuthBtn = document.getElementById('mobileAuthBtn');

  if (!burger || !mainNav) return;

  const close = () => {
    mainNav.classList.remove('open');
    burger.classList.remove('open');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Ouvrir le menu');
    overlay?.classList.remove('open');
    overlay?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('nav-open');
  };

  const open = () => {
    mainNav.classList.add('open');
    burger.classList.add('open');
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Fermer le menu');
    overlay?.classList.add('open');
    overlay?.setAttribute('aria-hidden', 'false');
    document.body.classList.add('nav-open');
  };

  burger.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (mainNav.classList.contains('open')) close();
    else open();
  });

  closeBtn?.addEventListener('click', close);
  overlay?.addEventListener('click', close);

  mainNav.querySelectorAll('a.nav-link').forEach((link) => {
    link.addEventListener('click', () => {
      // Laisser la navigation se faire, puis fermer
      setTimeout(close, 0);
    });
  });

  mobileAuthBtn?.addEventListener('click', () => {
    close();
    if (typeof options.onAuthClick === 'function') options.onAuthClick();
    else document.getElementById('authBtn')?.click();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mainNav.classList.contains('open')) close();
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 992 && mainNav.classList.contains('open')) close();
  });

  return { open, close };
}

export function initFiltersDrawer() {
  const toggle = document.getElementById('filtersToggle');
  const sidebar = document.getElementById('filtersSidebar');
  const overlay = document.getElementById('filtersOverlay');
  const closeBtn = document.getElementById('filtersClose');

  const close = () => {
    sidebar?.classList.remove('show');
    overlay?.classList.remove('open');
    document.body.classList.remove('filters-open');
  };

  const open = () => {
    sidebar?.classList.add('show');
    overlay?.classList.add('open');
    document.body.classList.add('filters-open');
  };

  toggle?.addEventListener('click', () => {
    if (sidebar?.classList.contains('show')) close();
    else open();
  });
  overlay?.addEventListener('click', close);
  closeBtn?.addEventListener('click', close);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });

  return { close, open };
}
