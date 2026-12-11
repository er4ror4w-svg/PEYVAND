/**
 * PEYVAND Reusable Searchable Hierarchical Tree Topic Picker
 * Replaces unwieldy long <select> dropdowns across Paper Form, Papers Library,
 * Advanced Search, Profile Research Interests, and Admin modals.
 * Supports:
 * - Expandable/collapsible unlimited-depth tree (starts collapsed to 23 major CS/CE/IT domains)
 * - Instant Persian/Arabic normalized + English live search with auto-expand
 * - Single-select (Primary Topic) and Multi-select (Related Topics / Interests / Filters)
 * - Selected breadcrumb chips with one-click removal
 */

import { CategoryService } from '../services/paperService.js';
import { pvIcon } from './icons.js';
import { escapeHtml, normalizeText } from '../utils/helpers.js';

export const TopicPicker = {
  mount(container, options = {}) {
    if (!container) return null;

    const cfg = {
      mode: options.mode || 'single', // 'single' | 'multi'
      activeOnly: options.activeOnly !== false,
      includeIds: Array.isArray(options.includeIds) ? options.includeIds.map(Number) : [],
      excludeIds: Array.isArray(options.excludeIds) ? options.excludeIds.map(Number) : [],
      placeholder: options.placeholder || 'جست‌وجوی حوزه علمی یا زیرموضوع (فارسی / انگلیسی)...',
      emptyLabel: options.emptyLabel || 'موضوعی انتخاب نشده است',
      maxHeight: options.maxHeight || '240px',
      compact: Boolean(options.compact),
      onChange: typeof options.onChange === 'function' ? options.onChange : () => {}
    };

    let selectedSet = new Set(
      cfg.mode === 'multi'
        ? (Array.isArray(options.selected) ? options.selected.map(Number).filter(Boolean) : [])
        : options.selected
        ? [Number(options.selected)]
        : []
    );

    let searchQuery = '';
    const expandedIds = new Set();
    let isPanelOpen = !cfg.compact;

    container.classList.add('pv-topic-picker');

    function buildAllowedTree() {
      const includeSet = new Set(cfg.includeIds);
      const excludeSet = new Set(cfg.excludeIds);
      const all = CategoryService.getAll({ activeOnly: false }).filter((c) => {
        if (excludeSet.has(Number(c.id))) return false;
        if (cfg.activeOnly && !c.is_active && !includeSet.has(Number(c.id))) return false;
        return true;
      });
      const map = new Map();
      all.forEach((c) => map.set(Number(c.id), { ...c, children: [] }));
      const roots = [];
      map.forEach((node) => {
        if (node.parent_id && map.has(Number(node.parent_id))) {
          map.get(Number(node.parent_id)).children.push(node);
        } else {
          roots.push(node);
        }
      });
      return { roots, map };
    }

    function filterTree(nodes, normQ) {
      if (!normQ) return nodes;
      const out = [];
      for (const node of nodes) {
        const selfMatch =
          normalizeText(node.name).includes(normQ) ||
          normalizeText(node.name_en || '').includes(normQ);
        const matchedChildren = filterTree(node.children || [], normQ);
        if (selfMatch || matchedChildren.length > 0) {
          out.push({
            ...node,
            children: selfMatch && matchedChildren.length === 0 ? node.children : matchedChildren,
            _forceExpand: matchedChildren.length > 0
          });
        }
      }
      return out;
    }

    function renderSelectedChips() {
      const ids = Array.from(selectedSet);
      if (ids.length === 0) {
        return `<span class="text-xs text-muted">${escapeHtml(cfg.emptyLabel)}</span>`;
      }
      return ids
        .map((id) => {
          const path = CategoryService.getPath(id);
          const label = path.length > 0 ? path.map((p) => p.name).join(' ← ') : `#${id}`;
          return `
            <span class="pv-tp-chip">
              <span>${escapeHtml(label)}</span>
              <button type="button" class="pv-tp-chip-rm" data-tp-rm="${id}" aria-label="حذف موضوع">&times;</button>
            </span>
          `;
        })
        .join('');
    }

    function renderNodes(nodes, depth = 0, isSearching = false) {
      return nodes
        .map((node) => {
          const hasChildren = node.children && node.children.length > 0;
          const isOpen = isSearching ? Boolean(node._forceExpand) : expandedIds.has(Number(node.id));
          const isSelected = selectedSet.has(Number(node.id));
          return `
            <div class="pv-tp-node" style="padding-right:${depth * 16}px;">
              <div class="pv-tp-row ${isSelected ? 'selected' : ''}">
                ${
                  hasChildren
                    ? `<button type="button" class="pv-tp-toggle" data-tp-toggle="${node.id}" aria-label="باز یا بسته کردن زیرموضوع‌ها">${isOpen ? '▾' : '▸'}</button>`
                    : `<span class="pv-tp-leaf-dot"></span>`
                }
                <button type="button" class="pv-tp-item" data-tp-select="${node.id}">
                  <span class="pv-tp-check">${isSelected ? pvIcon('check-circle', 15) : pvIcon(node.icon || 'tag', 14)}</span>
                  <span class="pv-tp-name">${escapeHtml(node.name)}</span>
                  ${node.name_en ? `<span class="pv-tp-en" dir="ltr">${escapeHtml(node.name_en)}</span>` : ''}
                  ${!node.is_active ? `<span class="pv-badge pv-badge-neutral" style="font-size:0.65rem;">بایگانی</span>` : ''}
                  ${hasChildren ? `<span class="pv-tp-count">${node.children.length}</span>` : ''}
                </button>
              </div>
              ${hasChildren && isOpen ? `<div class="pv-tp-children">${renderNodes(node.children, depth + 1, isSearching)}</div>` : ''}
            </div>
          `;
        })
        .join('');
    }

    function emitChange() {
      if (cfg.mode === 'multi') {
        cfg.onChange(Array.from(selectedSet));
      } else {
        const first = Array.from(selectedSet)[0] || null;
        cfg.onChange(first);
      }
    }

    function render() {
      const { roots } = buildAllowedTree();
      const normQ = normalizeText(searchQuery);
      const filtered = filterTree(roots, normQ);

      container.innerHTML = `
        <div class="pv-tp-selected-bar">
          <div class="pv-tp-chips">${renderSelectedChips()}</div>
          ${
            cfg.compact
              ? `<button type="button" class="pv-btn pv-btn-secondary pv-btn-sm" data-tp-panel-toggle style="flex-shrink:0;">${isPanelOpen ? 'بستن درخت' : 'انتخاب از درخت حوزه‌ها'}</button>`
              : ''
          }
        </div>
        ${
          isPanelOpen
            ? `<div class="pv-tp-panel">
                <div class="pv-tp-search-row">
                  <input type="search" class="pv-input pv-tp-search" value="${escapeHtml(searchQuery)}" placeholder="${escapeHtml(cfg.placeholder)}">
                  ${searchQuery ? `<button type="button" class="pv-btn pv-btn-ghost pv-btn-sm" data-tp-clear-search>پاک‌سازی</button>` : ''}
                </div>
                <div class="pv-tp-tree" style="max-height:${cfg.maxHeight};">
                  ${
                    filtered.length > 0
                      ? renderNodes(filtered, 0, Boolean(normQ))
                      : `<div class="text-xs text-muted p-3 text-center">موضوعی با عبارت «${escapeHtml(searchQuery)}» یافت نشد.</div>`
                  }
                </div>
              </div>`
            : ''
        }
      `;

      // Bind remove chips
      container.querySelectorAll('[data-tp-rm]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          selectedSet.delete(Number(btn.dataset.tpRm));
          emitChange();
          render();
        });
      });

      const panelToggle = container.querySelector('[data-tp-panel-toggle]');
      if (panelToggle) {
        panelToggle.addEventListener('click', () => {
          isPanelOpen = !isPanelOpen;
          render();
        });
      }

      const searchEl = container.querySelector('.pv-tp-search');
      if (searchEl) {
        searchEl.addEventListener('input', (e) => {
          const pos = e.target.selectionStart;
          searchQuery = e.target.value;
          render();
          const nextInput = container.querySelector('.pv-tp-search');
          if (nextInput) {
            nextInput.focus();
            if (typeof pos === 'number') nextInput.setSelectionRange(pos, pos);
          }
        });
      }

      const clearBtn = container.querySelector('[data-tp-clear-search]');
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          searchQuery = '';
          render();
        });
      }

      container.querySelectorAll('[data-tp-toggle]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = Number(btn.dataset.tpToggle);
          if (expandedIds.has(id)) expandedIds.delete(id);
          else expandedIds.add(id);
          render();
        });
      });

      container.querySelectorAll('[data-tp-select]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = Number(btn.dataset.tpSelect);
          if (cfg.mode === 'multi') {
            if (selectedSet.has(id)) selectedSet.delete(id);
            else selectedSet.add(id);
          } else {
            selectedSet = new Set([id]);
            if (cfg.compact) isPanelOpen = false;
          }
          emitChange();
          render();
        });
      });
    }

    render();

    return {
      getValue() {
        return cfg.mode === 'multi' ? Array.from(selectedSet) : Array.from(selectedSet)[0] || null;
      },
      setValue(val) {
        selectedSet = new Set(
          cfg.mode === 'multi'
            ? (Array.isArray(val) ? val.map(Number).filter(Boolean) : [])
            : val
            ? [Number(val)]
            : []
        );
        render();
      },
      setExcludeIds(ids) {
        cfg.excludeIds = (Array.isArray(ids) ? ids : []).map(Number);
        cfg.excludeIds.forEach((id) => selectedSet.delete(id));
        render();
      },
      refresh() {
        render();
      }
    };
  }
};
