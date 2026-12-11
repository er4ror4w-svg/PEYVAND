/**
 * PG-01: Landing Page Dynamic Controller
 * Computes real-time system stats, Top Featured Papers (with transparent engagement ranking),
 * Newest Papers, Popular Categories, Active Researchers, Theme/Language toggles, and Demo Login.
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AuthService } from '../services/authService.js';
import { ThemeService } from '../core/theme.js';
import { I18n } from '../core/i18n.js';
import { Toast, Modal } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { AvatarService } from '../components/avatars.js';
import { initHeroNetwork } from '../components/heroNetwork.js';
import { SessionService } from '../core/session.js';
import { PermissionService } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { escapeHtml, getInitials, normalizeText } from '../utils/helpers.js';

export function computeTopPapers(papers, shares, comments, summaries) {
  const summarySet = new Set(summaries.map((s) => s.paper_id));
  return papers
    .map((p) => {
      const activeShares = shares.filter((s) => s.paper_id === p.id && !s.is_revoked).length;
      const paperComments = comments.filter((c) => c.paper_id === p.id);
      const rated = paperComments.filter((c) => typeof c.rating === 'number');
      const avgRating = rated.length ? rated.reduce((sum, c) => sum + c.rating, 0) / rated.length : 0;
      const hasSummary = summarySet.has(p.id);
      const score = activeShares * 3 + paperComments.length * 2 + Math.round(avgRating) + (hasSummary ? 2 : 0);
      return {
        ...p,
        activeShares,
        commentCount: paperComments.length,
        avgRating: rated.length ? Number(avgRating.toFixed(1)) : null,
        hasSummary,
        score
      };
    })
    .sort((a, b) => b.score - a.score || b.publication_year - a.publication_year);
}

(async function init() {
  ThemeService.init();
  I18n.init();

  const themeBtn = document.getElementById('landing-theme-toggle');
  const langBtn = document.getElementById('landing-lang-toggle');

  const syncButtons = () => {
    if (themeBtn) themeBtn.innerHTML = pvIcon(ThemeService.isDark() ? 'sun' : 'moon', 18);
    if (langBtn) langBtn.textContent = I18n.t('lang_toggle_label');
  };
  syncButtons();

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = ThemeService.toggle();
      syncButtons();
      Toast.info(I18n.t(next === 'dark' ? 'toast_theme_dark' : 'toast_theme_light'));
    });
  }

  if (langBtn) {
    langBtn.addEventListener('click', () => {
      I18n.toggle();
      syncButtons();
      Toast.info(I18n.t('toast_lang_changed'));
    });
  }

  await StorageService.init();

  const users = DataRepository.getAll('users');
  const categories = DataRepository.getAll('categories');
  const papers = DataRepository.getAll('papers');
  const summaries = DataRepository.getAll('summaries');
  const shares = DataRepository.getAll('shares');
  const comments = DataRepository.getAll('comments');
  const readingLists = DataRepository.getAll('readingLists');

  const userMap = new Map(users.map((u) => [u.id, u]));
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const activeResearchers = users.filter((u) => u.role === ROLES.USER && u.is_active);
  const activeSharesCount = shares.filter((s) => !s.is_revoked).length;


  // 0. Hero «چراغ راه دانش» — Authentic Quranic Verses & Hadiths Widget
  const wisdomMount = document.getElementById('hero-wisdom-mount');
  if (wisdomMount) {
    const HERO_WISDOM_QUOTES = [
  {
    id: 1, type: 'QURAN',
    arabic_text: 'قُلْ هَلْ يَسْتَوِي الَّذِينَ يَعْلَمُونَ وَالَّذِينَ لَا يَعْلَمُونَ ۗ إِنَّمَا يَتَذَكَّرُ أُولُو الْأَلْبَابِ',
    persian_translation: 'بگو: آیا کسانی که می‌دانند با کسانی که نمی‌دانند یکسانند؟ تنها خردمندان پند می‌گیرند.',
    source_reference: 'سوره زمر، آیه ۹',
    editorial_note: 'برتری اهل علم و پژوهش بر اساس تعقل و آگاهی'
  },
  {
    id: 2, type: 'QURAN',
    arabic_text: 'وَقُل رَّبِّ زِدْنِي عِلْمًا',
    persian_translation: 'و بگو: پروردگارا، دانش مرا بیفزای.',
    source_reference: 'سوره طه، آیه ۱۱۴',
    editorial_note: 'دعای همیشگی پژوهشگر در مسیر رشد پیوسته علمی'
  },
  {
    id: 3, type: 'QURAN',
    arabic_text: 'اقْرَأْ بِاسْمِ رَبِّكَ الَّذِي خَلَقَ ﴿١﴾ خَلَقَ الْإِنسَانَ مِنْ عَلَقٍ ﴿٢﴾ اقْرَأْ وَرَبُّكَ الْأَكْرَمُ ﴿٣﴾ الَّذِي عَلَّمَ بِالْقَلَمِ ﴿٤﴾',
    persian_translation: 'بخوان به نام پروردگارت که آفرید؛ انسان را از خون بسته آفرید؛ بخوان که پروردگارت کریم‌ترین است؛ همان‌که به وسیله قلم آموخت.',
    source_reference: 'سوره علق، آیات ۱ تا ۴',
    editorial_note: 'نخستین فرمان وحی بر خواندن، نوشتن و ثبت نظام‌مند دانش'
  },
  {
    id: 4, type: 'QURAN',
    arabic_text: 'يَرْفَعِ اللَّهُ الَّذِينَ آمَنُوا مِنكُمْ وَالَّذِينَ أُوتُوا الْعِلْمَ دَرَجَاتٍ',
    persian_translation: 'خداوند کسانی از شما را که ایمان آورده‌اند و کسانی را که به آنان دانش داده شده است، درجاتی بلند می‌بخشد.',
    source_reference: 'سوره مجادله، آیه ۱۱',
    editorial_note: 'جایگاه رفیع علم و پژوهشگران در فرهنگ اسلامی'
  },
  {
    id: 5, type: 'HADITH',
    arabic_text: 'طَلَبُ الْعِلْمِ فَرِيضَةٌ عَلَى كُلِّ مُسْلِمٍ، أَلَا إِنَّ اللَّهَ يُحِبُّ بُغَاةَ الْعِلْمِ',
    persian_translation: 'جست‌وجوی دانش بر هر مسلمانی واجب است؛ آگاه باشید که خداوند جویندگان دانش را دوست می‌دارد.',
    source_reference: 'الکافی، ج ۱، ص ۳۰ (امام صادق علیه‌السلام به نقل از پیامبر اکرم ﷺ)',
    editorial_note: 'پشتوانه روایی معتبر برای فرهنگ مطالعه و هم‌اندیشی علمی'
  }
];

    const quotes = HERO_WISDOM_QUOTES;
    if (quotes.length > 0) {
      let currentIdx = 0;
      let isPaused = false;
      let timerId = null;

      wisdomMount.innerHTML = `
        <section class="pv-wisdom-card" aria-label="چراغ راه دانش — آیات قرآن کریم و احادیث معتبر علمی">
          <div class="pv-wisdom-header">
            <div class="pv-wisdom-title-group">
              <span style="color:#E6C987;display:inline-flex;">${pvIcon('sparkle', 18)}</span>
              <h2 class="pv-wisdom-heading">چراغ راه دانش</h2>
              <span class="pv-wisdom-type-pill" id="wisdom-type-pill"></span>
            </div>
            <div class="pv-wisdom-controls">
              <button type="button" class="pv-wisdom-ctrl-btn" id="wisdom-catalog-btn" title="مشاهده فهرست کامل آیات قرآن کریم و حدیث علمی">فهرست کامل آیات (${quotes.length})</button>
              <button type="button" class="pv-wisdom-ctrl-btn" id="wisdom-prev-btn" aria-label="آیه یا حدیث قبلی" title="قبلی">‹ قبلی</button>
              <button type="button" class="pv-wisdom-ctrl-btn" id="wisdom-pause-btn" aria-pressed="false" title="توقف یا ادامه چرخش خودکار">توقف چرخش</button>
              <button type="button" class="pv-wisdom-ctrl-btn" id="wisdom-next-btn" aria-label="آیه یا حدیث بعدی" title="بعدی">بعدی ›</button>
            </div>
          </div>
          <div class="pv-wisdom-body" id="wisdom-body">
            <div class="pv-wisdom-arabic" id="wisdom-arabic" lang="ar" dir="rtl"></div>
            <div class="pv-wisdom-translation" id="wisdom-translation"></div>
          </div>
          <div class="pv-wisdom-footer">
            <div>
              <div class="pv-wisdom-source" id="wisdom-source"></div>
              <div class="pv-wisdom-note" id="wisdom-note"></div>
            </div>
            <div class="pv-wisdom-dots" id="wisdom-dots" role="tablist" aria-label="انتخاب آیه یا حدیث"></div>
          </div>
        </section>
      `;

      const typePill = document.getElementById('wisdom-type-pill');
      const bodyEl = document.getElementById('wisdom-body');
      const arabicEl = document.getElementById('wisdom-arabic');
      const transEl = document.getElementById('wisdom-translation');
      const sourceEl = document.getElementById('wisdom-source');
      const noteEl = document.getElementById('wisdom-note');
      const dotsEl = document.getElementById('wisdom-dots');
      const pauseBtn = document.getElementById('wisdom-pause-btn');

      const renderQuote = (idx, animate = true) => {
        const q = quotes[idx];
        if (!q) return;
        const applyContent = () => {
          const isHadith = q.type === 'HADITH';
          typePill.textContent = isHadith ? 'حدیث علمی' : `آیه قرآن کریم • ${q.title}`;
          arabicEl.textContent = `«${q.arabic_text}»`;
          if (isHadith) {
            // STRICT Section 3.3 Rule: Display ONLY exact Arabic text and exact book citation for Hadith
            transEl.textContent = '';
            transEl.style.display = 'none';
            noteEl.textContent = '';
            noteEl.style.display = 'none';
          } else {
            transEl.textContent = q.translation_fa ? `«${q.translation_fa}»` : '';
            transEl.style.display = q.translation_fa ? 'block' : 'none';
            noteEl.textContent = q.narrator_note || '';
            noteEl.style.display = q.narrator_note ? 'block' : 'none';
          }
          sourceEl.textContent = `منبع: ${q.source_citation}`;
          dotsEl.innerHTML = quotes
            .map(
              (item, i) =>
                `<button type="button" class="pv-wisdom-dot ${i === idx ? 'active' : ''}" data-widx="${i}" aria-label="${escapeHtml(item.title)}" title="${escapeHtml(item.title)}"></button>`
            )
            .join('');
          dotsEl.querySelectorAll('[data-widx]').forEach((d) => {
            d.addEventListener('click', () => {
              currentIdx = Number(d.dataset.widx);
              renderQuote(currentIdx, true);
              restartTimer();
            });
          });
        };
        if (animate && bodyEl) {
          bodyEl.classList.add('fading');
          setTimeout(() => {
            applyContent();
            bodyEl.classList.remove('fading');
          }, 180);
        } else {
          applyContent();
        }
      };

      const stepQuote = (delta) => {
        currentIdx = (currentIdx + delta + quotes.length) % quotes.length;
        renderQuote(currentIdx, true);
      };

      const stopTimer = () => {
        if (timerId && typeof clearInterval === 'function') {
          clearInterval(timerId);
          timerId = null;
        }
      };

      const restartTimer = () => {
        stopTimer();
        if (!isPaused && quotes.length > 1 && typeof setInterval === 'function') {
          timerId = setInterval(() => stepQuote(1), 9000);
        }
      };

      document.getElementById('wisdom-prev-btn').addEventListener('click', () => {
        stepQuote(-1);
        restartTimer();
      });
      document.getElementById('wisdom-next-btn').addEventListener('click', () => {
        stepQuote(1);
        restartTimer();
      });
      pauseBtn.addEventListener('click', () => {
        isPaused = !isPaused;
        pauseBtn.setAttribute('aria-pressed', String(isPaused));
        pauseBtn.textContent = isPaused ? 'ادامه چرخش' : 'توقف چرخش';
        if (isPaused) stopTimer();
        else restartTimer();
      });

      const catalogBtn = document.getElementById('wisdom-catalog-btn');
      if (catalogBtn) {
        catalogBtn.addEventListener('click', () => {
          const quranItems = quotes.filter((x) => x.type === 'QURAN');
          const hadithItems = quotes.filter((x) => x.type === 'HADITH');
          Modal.open({
            title: `فهرست کامل آیات قرآن کریم (${quranItems.length} آیه) و حدیث علمی`,
            bodyHtml: `
              <div class="mb-3">
                <input type="search" id="wisdom-catalog-search" class="pv-input" placeholder="جست‌وجو در سوره، متن عربی یا ترجمه آیات...">
              </div>
              <div class="pv-wisdom-catalog-list" id="wisdom-catalog-list"></div>
            `,
            footerHtml: '<button type="button" class="pv-btn pv-btn-primary" id="wisdom-catalog-close">بستن</button>',
            onMount(overlay) {
              const listHost = overlay.querySelector('#wisdom-catalog-list');
              const searchInp = overlay.querySelector('#wisdom-catalog-search');
              const renderCatalog = (term = '') => {
                const nq = normalizeText(term);
                const visible = quotes.filter((item) => {
                  if (!nq) return true;
                  return normalizeText(`${item.title} ${item.arabic_text} ${item.translation_fa || ''} ${item.source_citation || ''} ${item.surah_name || ''}`).includes(nq);
                });
                if (visible.length === 0) {
                  listHost.innerHTML = '<div class="text-center text-muted text-sm py-3">موردی با این عبارت یافت نشد.</div>';
                  return;
                }
                listHost.innerHTML = visible.map((item) => {
                  const isH = item.type === 'HADITH';
                  return `
                    <div class="pv-wisdom-catalog-item">
                      <div class="d-flex justify-between align-center flex-wrap gap-2 mb-2">
                        <span class="pv-badge ${isH ? 'pv-badge-gold' : 'pv-badge-primary'}">${isH ? 'حدیث علمی' : escapeHtml(item.surah_name ? `سوره ${item.surah_name} • آیه ${item.ayah_range || ''}` : 'آیه قرآن کریم')}</span>
                        ${!isH ? `<span class="text-xs fw-bold text-muted">${escapeHtml(item.title)}</span>` : ''}
                      </div>
                      <div lang="ar" dir="rtl" style="font-family:'Amiri','Vazirmatn',serif;font-size:1.18rem;line-height:2;color:var(--pv-heading-color);margin-bottom:0.35rem;">«${escapeHtml(item.arabic_text)}»</div>
                      ${!isH && item.translation_fa ? `<div class="text-sm mb-2" style="line-height:1.8;">«${escapeHtml(item.translation_fa)}»</div>` : ''}
                      <div class="text-xs fw-bold" style="color:var(--pv-primary);">منبع: ${escapeHtml(item.source_citation)}</div>
                    </div>
                  `;
                }).join('');
              };
              renderCatalog('');
              if (searchInp) searchInp.addEventListener('input', (e) => renderCatalog(e.target.value));
              overlay.querySelector('#wisdom-catalog-close').addEventListener('click', () => Modal.close());
            }
          });
        });
      }

      renderQuote(0, false);
      restartTimer();
    }
  }

  // 0.5 Accessible FAQ Accordion on Landing Page
  const faqRoot = document.getElementById('landing-faq-accordion');
  if (faqRoot) {
    faqRoot.querySelectorAll('.pv-accordion-trigger').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = btn.parentElement;
        const panelId = btn.getAttribute('aria-controls');
        const panel = panelId ? document.getElementById(panelId) : null;
        const isOpen = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!isOpen));
        if (item) item.classList.toggle('open', !isOpen);
        if (panel) {
          if (isOpen) panel.setAttribute('hidden', '');
          else panel.removeAttribute('hidden');
        }
      });
    });
  }

  // 1. Live Hero Preview & System Stats Bar
  const heroPapers = document.getElementById('hero-stat-papers');
  const heroLists = document.getElementById('hero-stat-lists');
  if (heroPapers) heroPapers.textContent = String(papers.length);
  if (heroLists) heroLists.textContent = String(readingLists.length);

  const statsEl = document.getElementById('landing-live-stats');
  if (statsEl) {
    statsEl.innerHTML = `
      <div class="pv-stat-card">
        <div class="pv-stat-icon primary">${pvIcon('books', 24)}</div>
        <div>
          <div class="pv-stat-value">${papers.length}</div>
          <div class="pv-stat-label">مقاله علمی نمایه‌شده</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon completed">${pvIcon('users-three', 24)}</div>
        <div>
          <div class="pv-stat-value">${activeResearchers.length}</div>
          <div class="pv-stat-label">پژوهشگر و استاد فعال</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon gold">${pvIcon('note-pencil', 24)}</div>
        <div>
          <div class="pv-stat-value">${summaries.length}</div>
          <div class="pv-stat-label">خلاصه ساختاریافته</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon queued">${pvIcon('chat-circle-dots', 24)}</div>
        <div>
          <div class="pv-stat-value">${activeSharesCount + comments.length}</div>
          <div class="pv-stat-label">تعامل اشتراک و دیدگاه</div>
        </div>
      </div>
    `;
  }

  // 2. Top & Featured Papers (Ranked transparently from real data)
  const ranked = computeTopPapers(papers, shares, comments, summaries);
  const topEl = document.getElementById('landing-top-papers');
  if (topEl) {
    topEl.innerHTML = ranked
      .slice(0, 6)
      .map((p, idx) => {
        const owner = userMap.get(p.owner_id);
        const cat = catMap.get(p.category_id);
        return `
          <article class="pv-paper-card">
            <div class="pv-paper-cover">
              <span class="pv-badge" style="background:rgba(168,213,184,0.18);color:#A8D5B8;border:1px solid rgba(168,213,184,0.28);">${escapeHtml(cat ? cat.name : 'عمومی')}</span>
              <span class="pv-badge" style="background:rgba(22,163,74,0.25);color:#FFFFFF;border:1px solid rgba(0,255,30,0.35);">رتبه #${idx + 1} • امتیاز ${p.score}</span>
            </div>
            <div class="pv-paper-card-body">
              <h3 class="pv-paper-title mb-0">${escapeHtml(p.title)}</h3>
              <div class="pv-paper-meta">
                <span>${escapeHtml(p.authors)}</span>
                <span>• ${p.publication_year}</span>
              </div>
              <div class="d-flex flex-wrap gap-1 mt-1">
                <span class="pv-badge pv-badge-primary">${pvIcon('share-network', 13)} ${p.activeShares} اشتراک</span>
                <span class="pv-badge pv-badge-queued">${pvIcon('chat-circle-dots', 13)} ${p.commentCount} دیدگاه</span>
                ${p.avgRating ? `<span class="pv-badge pv-badge-gold">${pvIcon('star-fill', 13)} ${p.avgRating} / 5</span>` : ''}
                ${p.hasSummary ? `<span class="pv-badge pv-badge-completed">${pvIcon('check-circle', 13)} دارای خلاصه</span>` : ''}
              </div>
              <div class="d-flex justify-between align-center mt-auto pt-2 text-xs text-muted" style="border-top:1px solid var(--pv-border);">
                <span>ثبت‌شده توسط: <strong>${escapeHtml(owner ? owner.full_name : '—')}</strong></span>
                <a href="./pages/public/auth.html?mode=login" class="fw-bold" style="color:var(--pv-primary);">ورود و مطالعه</a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // 3. Newest Papers
  const newestEl = document.getElementById('landing-newest-papers');
  if (newestEl) {
    const newest = [...papers].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 4);
    newestEl.innerHTML = newest
      .map((p) => {
        const cat = catMap.get(p.category_id);
        const owner = userMap.get(p.owner_id);
        return `
          <div class="pv-card">
            <div class="pv-card-body d-flex flex-column gap-2">
              <div class="d-flex justify-between align-center gap-2">
                <span class="pv-badge pv-badge-muted">${escapeHtml(cat ? cat.name : '—')}</span>
                <span class="text-xs fw-bold" style="color:var(--pv-primary);">${p.publication_year}</span>
              </div>
              <div class="fw-bold text-sm" style="color:var(--pv-heading-color);line-height:1.55;">${escapeHtml(p.title)}</div>
              <div class="text-xs text-muted">${escapeHtml(p.authors)}</div>
              <div class="text-xs text-muted mt-auto pt-2" style="border-top:1px solid var(--pv-border);">مالک: ${escapeHtml(owner ? owner.full_name : '—')}</div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  // 4. CS/CE/IT Scientific Domains (23 Major Domains + Subtopics Live Search)
  const catsEl = document.getElementById('landing-popular-categories');
  const catSearchInput = document.getElementById('landing-cat-search');
  if (catsEl) {
    const activeAll = categories.filter((c) => c.is_active);
    const rootDomains = activeAll.filter((c) => !c.parent_id);

    const getSubtreeIds = (rootId) => {
      const ids = new Set([Number(rootId)]);
      let changed = true;
      while (changed) {
        changed = false;
        activeAll.forEach((c) => {
          if (c.parent_id && ids.has(Number(c.parent_id)) && !ids.has(Number(c.id))) {
            ids.add(Number(c.id));
            changed = true;
          }
        });
      }
      return ids;
    };

    const enrichedRoots = rootDomains.map((r) => {
      const subIds = getSubtreeIds(r.id);
      const children = activeAll.filter((c) => Number(c.parent_id) === Number(r.id));
      const count = papers.filter(
        (p) =>
          subIds.has(Number(p.category_id)) ||
          (p.subtopic_id && subIds.has(Number(p.subtopic_id))) ||
          (Array.isArray(p.related_category_ids) && p.related_category_ids.some((rid) => subIds.has(Number(rid))))
      ).length;
      return { ...r, subCount: subIds.size - 1, sampleSubs: children.slice(0, 4), count };
    });

    const renderLandingDomains = (query = '') => {
      const q = normalizeText(query);
      let cards = enrichedRoots;
      if (q) {
        cards = enrichedRoots.filter((r) => {
          const subIds = getSubtreeIds(r.id);
          return activeAll.some(
            (c) => subIds.has(Number(c.id)) && normalizeText(`${c.name} ${c.name_en || ''} ${c.description || ''}`).includes(q)
          );
        });
      }
      if (cards.length === 0) {
        catsEl.innerHTML = `<div class="text-center text-muted text-sm" style="grid-column:1/-1;padding:1.5rem;">هیچ حوزه یا زیرموضوعی با عبارت «${escapeHtml(query)}» یافت نشد.</div>`;
        return;
      }
      const maxCount = Math.max(1, ...enrichedRoots.map((c) => c.count));
      catsEl.innerHTML = cards
        .map((c) => {
          const pct = Math.min(100, Math.max(8, Math.round((c.count / maxCount) * 100)));
          return `
            <div class="pv-card">
              <div class="pv-card-body d-flex flex-column">
                <div class="d-flex justify-between align-center gap-2 mb-1">
                  <div class="d-flex align-center gap-2" style="min-width:0;">
                    <span style="color:var(--pv-primary);display:inline-flex;flex-shrink:0;">${pvIcon(c.icon || 'tag', 18)}</span>
                    <strong class="text-sm">${escapeHtml(c.name)}</strong>
                  </div>
                  <span class="pv-badge pv-badge-primary" style="flex-shrink:0;">${c.count} مقاله</span>
                </div>
                ${c.name_en ? `<div class="text-xs text-muted mb-2" dir="ltr" style="text-align:start;">${escapeHtml(c.name_en)}</div>` : ''}
                <div class="d-flex flex-wrap gap-1 mb-2">
                  <span class="pv-badge pv-badge-muted">${c.subCount} زیرشاخه</span>
                  ${c.sampleSubs.slice(0, 3).map((sub) => `<span class="pv-badge pv-badge-neutral" style="font-size:0.7rem;">${escapeHtml(sub.name)}</span>`).join('')}
                </div>
                <div class="pv-progress mt-auto" style="height:5px;">
                  <div class="pv-progress-fill completed" style="width:${pct}%;"></div>
                </div>
              </div>
            </div>
          `;
        })
        .join('');
    };

    renderLandingDomains('');
    if (catSearchInput) {
      catSearchInput.addEventListener('input', (e) => renderLandingDomains(e.target.value));
    }
  }

  // 5. Active Researchers
  const resEl = document.getElementById('landing-active-researchers');
  if (resEl) {
    const rankedUsers = activeResearchers
      .map((u) => ({
        ...u,
        paperCount: papers.filter((p) => p.owner_id === u.id).length,
        summaryCount: summaries.filter((s) => s.author_id === u.id).length,
        commentCount: comments.filter((c) => c.user_id === u.id).length
      }))
      .sort((a, b) => (b.paperCount + b.summaryCount) - (a.paperCount + a.summaryCount))
      .slice(0, 6);

    resEl.innerHTML = rankedUsers
      .map(
        (u) => `
        <div class="pv-card">
          <div class="pv-card-body d-flex align-center gap-3">
            ${AvatarService.renderAvatar(u, 44)}
            <div style="min-width:0;flex:1;">
              <div class="fw-bold text-sm" style="color:var(--pv-heading-color);">${escapeHtml(u.full_name)}</div>
              <div class="text-xs text-muted mb-1" style="direction:ltr;text-align:start;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(u.email)}</div>
              <div class="d-flex flex-wrap gap-1">
                <span class="pv-badge pv-badge-primary">${u.paperCount} مقاله</span>
                <span class="pv-badge pv-badge-completed">${u.summaryCount} خلاصه</span>
                <span class="pv-badge pv-badge-muted">${u.commentCount} دیدگاه</span>
              </div>
            </div>
          </div>
        </div>
      `
      )
      .join('');
  }

  // Demo quick-login buttons
  document.querySelectorAll('[data-demo-login]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const res = AuthService.login(btn.dataset.demoLogin, btn.dataset.demoPw);
      if (!res.ok) {
        Toast.error(res.error);
        return;
      }
      window.location.href = res.user.role === ROLES.ADMIN
        ? './pages/admin/dashboard.html'
        : './pages/researcher/dashboard.html';
    });
  });

  // Mount living Knowledge-Network + subtle Islamic Girih canvas animation on Hero
  initHeroNetwork('pv-hero-network-canvas');

  // Show active signed-in user in Landing topbar with direct Dashboard / Admin Panel entry + Logout
  const authActions = document.getElementById('landing-auth-actions');
  const activeUser = SessionService.getCurrentUser();
  if (authActions && activeUser) {
    const canAdmin = PermissionService.canAccessAdminPanel(activeUser);
    authActions.innerHTML = `
      <a href="${canAdmin ? './pages/admin/dashboard.html' : './pages/researcher/dashboard.html'}" class="pv-btn pv-btn-primary pv-btn-sm d-flex align-center gap-2">
        ${AvatarService.renderAvatar(activeUser, 22)}
        <span>${escapeHtml(activeUser.full_name.split(' ')[0])} — ${canAdmin ? 'پنل مدیریت' : 'داشبورد'}</span>
      </a>
      <button type="button" class="pv-btn pv-btn-outline pv-btn-sm" id="landing-logout-btn">${pvIcon('sign-out', 15)} خروج</button>
    `;
    const lOut = document.getElementById('landing-logout-btn');
    if (lOut) {
      lOut.addEventListener('click', async () => {
        const ok = await Modal.confirm({
          title: 'خروج از حساب کاربری',
          message: 'آیا مطمئن هستید که می‌خواهید از حساب کاربری خود خارج شوید؟',
          confirmText: 'خروج از حساب',
          danger: false
        });
        if (!ok) return;
        AuthService.logout();
        window.location.replace('./pages/public/auth.html?logged_out=1');
      });
    }
  }

})();
