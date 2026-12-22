import { categoryIcon, escapeHtml, icon } from '../icons.js';
import { getLang, t } from '../i18n.js';

const CATS = ['all', 'general', 'routine', 'medicine', 'health', 'diet'];

export function renderHabitsView(habits, templates, { filter = 'all', search = '', showPaused = false } = {}) {
  const lang = getLang();
  const q = search.trim().toLowerCase();

  const filtered = habits.filter((h) => {
    if (!showPaused && h.status === 'paused') return false;
    if (filter !== 'all' && h.category !== filter) return false;
    if (q && !h.title.toLowerCase().includes(q) && !(h.notes || '').toLowerCase().includes(q)) return false;
    return true;
  });

  const filteredTemplates = templates.filter((tp) => filter === 'all' || tp.category === filter);

  return `
    <div class="page-head">
      <div>
        <h2>${escapeHtml(t('habits.title'))}</h2>
        <p>${escapeHtml(t('habits.subtitle'))}</p>
      </div>
      <button class="btn btn-primary" data-open-add="1">${icon('plus', 18)} ${escapeHtml(t('habits.new'))}</button>
    </div>

    <div class="filter-bar">
      ${CATS.map((c) => `
        <button class="filter-pill ${filter === c ? 'active' : ''}" data-habit-filter="${c}">
          ${c !== 'all' ? icon(categoryIcon(c), 13) + ' ' : ''}${escapeHtml(t(`cat.${c}`))}
        </button>
      `).join('')}
    </div>

    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:16px">
      <input id="habit-search-input" type="search" class="input" style="max-width:300px;min-height:40px"
        placeholder="${escapeHtml(t('habits.search'))}" value="${escapeHtml(search)}" />
      <label class="checkbox-row">
        <input type="checkbox" id="toggle-show-paused" ${showPaused ? 'checked' : ''} />
        <span>${escapeHtml(t('habits.show_paused'))}</span>
      </label>
    </div>

    <div class="habit-list" style="margin-bottom:28px">
      ${filtered.length === 0 ? `
        <div class="card empty-state">
          ${icon('checkSquare', 38)}
          <p>${escapeHtml(t('habits.empty'))}</p>
        </div>
      ` : filtered.map((h) => `
        <div class="habit-row" style="${h.status === 'paused' ? 'opacity:0.65' : ''}">
          <div style="width:44px;height:44px;border-radius:14px;background:${escapeHtml(h.color)}1A;color:${escapeHtml(h.color)};display:grid;place-items:center;flex-shrink:0">
            ${icon(categoryIcon(h.category), 21)}
          </div>
          <div class="habit-body">
            <div class="habit-title-line">
              <span class="habit-title">${escapeHtml(h.title)}</span>
              <span class="chip chip-${escapeHtml(h.category)}">${escapeHtml(t(`cat.${h.category}`))}</span>
              <span class="chip chip-muted">${escapeHtml(t(`freq.${h.frequency}`))}</span>
              ${h.isCritical ? `<span class="chip chip-critical">${escapeHtml(t('dash.critical_med'))}</span>` : ''}
              ${h.shareWithMentor === false ? `<span class="chip chip-muted">${icon('eyeOff', 11)} ${escapeHtml(t('privacy.private_badge'))}</span>` : ''}
              ${h.inventory ? `<span class="chip ${h.inventory.lowStock ? 'chip-warning' : 'chip-muted'}">${escapeHtml(t('inv.left', { n: h.inventory.remainingCount, unit: h.inventory.unitLabel }))}</span>` : ''}
              ${h.status === 'paused' ? `<span class="chip chip-warning">${escapeHtml(t('status.paused'))}</span>` : ''}
              ${h.encrypted ? `<span class="chip chip-success" title="AES-256-GCM encrypted at rest">${icon('lock', 11)} E2E</span>` : ''}
            </div>
            <div class="habit-meta">
              <span>${icon('clock', 13)} ${h.timesOfDay.map(escapeHtml).join(', ')}</span>
              ${h.anchorHabitId ? `<span>${icon('link', 12)} ${escapeHtml(t('stack.after', { title: (habits.find((x) => x.id === h.anchorHabitId)?.title || 'Routine') }))}</span>` : ''}
              <span>${icon('bell', 13)} ${escapeHtml(t('habits.reminder_info', { pre: h.preReminderMin, post: h.postFollowupMin }))}</span>
              ${h.frequency === 'custom' || h.frequency === 'weekly'
                ? `<span>${h.daysOfWeek.map((d) => escapeHtml(t(`day.${d}`))).join(', ')}</span>`
                : h.frequency === 'monthly' ? `<span>Day ${h.dayOfMonth}</span>` : ''}
            </div>
            ${h.notes ? `<div style="font-size:12.5px;color:var(--text-secondary);margin-top:5px">${escapeHtml(h.notes)}</div>` : ''}
          </div>
          <div class="habit-actions" style="flex-wrap:wrap">
            ${h.category === 'medicine' ? `<button class="btn btn-secondary btn-sm" data-refill-habit="${escapeHtml(h.id)}">${escapeHtml(t('inv.refill_btn'))}</button>` : ''}
            <button class="icon-btn" data-edit-habit="${escapeHtml(h.id)}" title="${escapeHtml(t('habits.edit'))}">${icon('edit', 17)}</button>
            <button class="icon-btn" data-toggle-pause="${escapeHtml(h.id)}" data-next-status="${h.status === 'paused' ? 'active' : 'paused'}" title="${escapeHtml(h.status === 'paused' ? t('habits.resume') : t('habits.pause'))}">
              ${icon(h.status === 'paused' ? 'play' : 'pause', 17)}
            </button>
            <button class="icon-btn" data-delete-habit="${escapeHtml(h.id)}" title="${escapeHtml(t('habits.delete'))}" style="color:var(--danger)">${icon('trash', 17)}</button>
          </div>
        </div>
      `).join('')}
    </div>

    <div class="card">
      <div class="card-header">
        <div>
          <h3 class="card-title">${icon('sparkle', 18)} ${escapeHtml(t('habits.templates'))}</h3>
          <p class="card-sub">${escapeHtml(t('cat.general'))} · ${escapeHtml(t('cat.routine'))} · ${escapeHtml(t('cat.medicine'))} · ${escapeHtml(t('cat.health'))} · ${escapeHtml(t('cat.diet'))}</p>
        </div>
      </div>
      <div class="grid-3">
        ${filteredTemplates.map((tp) => `
          <div style="border:1px solid var(--border);border-radius:var(--r-md);padding:14px;display:flex;flex-direction:column;gap:8px;background:var(--bg)">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <span class="chip chip-${escapeHtml(tp.category)}">${icon(categoryIcon(tp.category), 12)} ${escapeHtml(t(`cat.${tp.category}`))}</span>
              <span style="font-size:11.5px;color:var(--text-muted);font-weight:600">${escapeHtml(t(`freq.${tp.frequency}`))}</span>
            </div>
            <strong style="font-size:14.5px">${escapeHtml(tp.title[lang] || tp.title.en)}</strong>
            <span style="font-size:12.5px;color:var(--text-secondary);flex:1">${escapeHtml(tp.notes[lang] || tp.notes.en)}</span>
            <button class="btn btn-secondary btn-sm btn-block" data-use-template="${escapeHtml(tp.id)}">
              ${icon('plus', 14)} ${escapeHtml(t('habits.use_template'))}
            </button>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
