/**
 * Controller for PG-08: Sharing, Collaboration & Comments Hub
 * Covers FR-11 (Sharing/Revoke), FR-12 (General Comments), FR-16 (Bonus Section Comments),
 * BR-03, BR-05, BR-06, BR-09, BR-11.
 */

import { StorageService } from '../core/storage.js';
import { AccessControl, PermissionService } from '../core/permissions.js';
import { ROLES, PAPER_SECTIONS } from '../config/constants.js';
import { PaperService } from '../services/paperService.js';
import { UserService } from '../services/authService.js';
import { AvatarService } from '../components/avatars.js';
import { ReadingProgressService, SummaryService } from '../services/studyService.js';
import { SharingService, CommentService } from '../services/collaborationService.js';
import {
  renderAppShell,
  renderStatusBadge,
  renderEmptyState,
  Modal,
  Toast
} from '../components/ui.js';
import { getQueryParam, escapeHtml, formatPersianDateTime } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth(ROLES.USER);
  if (!user) return;

  renderAppShell({
    user,
    activeNav: 'collaboration',
    breadcrumbs: [
      { label: 'داشبورد', href: './dashboard.html' },
      { label: 'هم‌اندیشی، اشتراک‌گذاری و نظرات' }
    ]
  });

  const tabHub = document.getElementById('tab-hub');
  const tabShared = document.getElementById('tab-shared-with-me');
  const panelHub = document.getElementById('panel-hub');
  const panelShared = document.getElementById('panel-shared-with-me');

  const paperSelect = document.getElementById('collab-paper-select');
  const sectionSelect = document.getElementById('comment-target-section');
  const sectionFilter = document.getElementById('comment-section-filter');
  const commentSort = document.getElementById('comment-sort');
  const commentMode = document.getElementById('comment-mode');
  const sectionWrap = document.getElementById('section-target-wrap');

  // Populate FR-16 official sections
  PAPER_SECTIONS.forEach((sec) => {
    const o1 = document.createElement('option');
    o1.value = sec;
    o1.textContent = sec;
    sectionSelect.appendChild(o1);

    const o2 = document.createElement('option');
    o2.value = sec;
    o2.textContent = `بخش: ${sec}`;
    sectionFilter.appendChild(o2);
  });

  commentMode.addEventListener('change', () => {
    sectionWrap.classList.toggle('hidden', commentMode.value !== 'section');
  });

  tabHub.addEventListener('click', () => {
    tabHub.classList.add('active');
    tabShared.classList.remove('active');
    panelHub.classList.remove('hidden');
    panelShared.classList.add('hidden');
  });

  tabShared.addEventListener('click', () => {
    tabShared.classList.add('active');
    tabHub.classList.remove('active');
    panelShared.classList.remove('hidden');
    panelHub.classList.add('hidden');
    renderSharedWithMe();
  });

  const accessiblePapers = PaperService.getAccessiblePapers(user);
  if (accessiblePapers.length === 0) {
    panelHub.innerHTML = renderEmptyState({
      icon: 'share-network',
      title: 'هنوز مقاله‌ای برای اشتراک‌گذاری یا هم‌اندیشی ندارید',
      description: 'ابتدا یک مقاله ثبت کنید تا بتوانید آن را با استاد یا هم‌کلاسی‌ها به اشتراک بگذارید.',
      actionHtml: '<a href="./paper-form.html" class="pv-btn pv-btn-primary pv-btn-sm">ثبت مقاله جدید</a>'
    });
    renderSharedWithMe();
    return;
  }

  accessiblePapers.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.title} (${p.owner_id === user.id ? 'مقاله من' : 'اشتراکی'})`;
    paperSelect.appendChild(opt);
  });

  const urlPaperId = Number(getQueryParam('paperId'));
  if (urlPaperId && accessiblePapers.some((p) => p.id === urlPaperId)) {
    paperSelect.value = String(urlPaperId);
  }

  function getSelectedPaper() {
    return accessiblePapers.find((p) => p.id === Number(paperSelect.value)) || accessiblePapers[0];
  }

  function renderSharingPanel(paper) {
    const bodyEl = document.getElementById('sharing-panel-body');
    const isOwner = PermissionService.isPaperOwner(user, paper);
    const shares = SharingService.getSharesForPaper(paper.id);
    const shareableUsers = UserService.getShareableResearchers(user.id);

    if (!isOwner) {
      const owner = UserService.getUserById(paper.owner_id);
      const summary = SummaryService.getByPaperId(paper.id);
      bodyEl.innerHTML = `
        <div class="pv-alert pv-alert-info text-xs mb-3">
          <span>شما گیرنده اشتراک این مقاله هستید. طبق قانون BR-05، دسترسی شما شامل مشاهده مقاله، خواندن خلاصه صاحب مقاله و ثبت نظر است و امکان اشتراک‌گذاری مجدد با نفر سوم وجود ندارد.</span>
        </div>
        <p class="text-sm mb-2"><strong>صاحب مقاله:</strong> ${escapeHtml(owner?.full_name || '—')}</p>
        <p class="text-sm mb-2"><strong>خلاصه رسمی:</strong> ${summary ? 'موجود (فقط خواندنی)' : 'هنوز ثبت نشده'}</p>
        <a href="./paper-detail.html?id=${paper.id}" class="pv-btn pv-btn-secondary pv-btn-sm w-100">مطالعه مقاله و خلاصه در میز کار</a>
      `;
      return;
    }

    bodyEl.innerHTML = `
      <form id="share-form" class="mb-3" novalidate>
        <div class="pv-form-group mb-2">
          <label for="share-user-select" class="pv-label">انتخاب پژوهشگر یا استاد</label>
          <select id="share-user-select" class="pv-select">
            <option value="">انتخاب از فهرست کاربران فعال...</option>
            ${shareableUsers.map((u) => `<option value="${u.id}">${escapeHtml(u.full_name)} (${escapeHtml(u.email)})</option>`).join('')}
          </select>
        </div>
        <div class="pv-form-group mb-2">
          <label for="share-email-input" class="pv-label">یا وارد کردن مستقیم ایمیل کاربر</label>
          <input type="email" id="share-email-input" class="pv-input ltr-text" placeholder="ali.rezaei@peyvand.edu.ir">
        </div>
        <button type="submit" class="pv-btn pv-btn-gold w-100">ایجاد اشتراک (مشاهده و ثبت نظر)</button>
      </form>

      <h3 class="text-sm fw-bold text-primary mb-2">فهرست گیرندگان و تاریخچه اشتراک (${shares.length})</h3>
      ${
        shares.length === 0
          ? '<p class="text-xs text-muted mb-0">این مقاله هنوز با کاربری به اشتراک گذاشته نشده است.</p>'
          : shares
              .map((sh) => {
                const rec = UserService.getUserById(sh.recipient_id);
                return `
                  <div class="d-flex justify-between align-center flex-wrap gap-2" style="padding:0.6rem 0;border-bottom:1px solid var(--pv-border);">
                    <div>
                      <div class="fw-bold text-sm">${escapeHtml(rec?.full_name || 'کاربر')}</div>
                      <div class="text-xs text-muted ltr-text">${escapeHtml(rec?.email || '')}</div>
                      <div class="text-xs text-muted">${sh.is_revoked ? `لغوشده در ${formatPersianDateTime(sh.revoked_at)}` : `اشتراک در ${formatPersianDateTime(sh.shared_at)}`}</div>
                    </div>
                    <div class="d-flex align-center gap-1">
                      ${
                        sh.is_revoked
                          ? `<span class="pv-badge pv-badge-neutral">لغوشده</span>
                             <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-reactivate-share" data-uid="${sh.recipient_id}">فعال‌سازی مجدد</button>`
                          : `<span class="pv-badge pv-badge-completed">فعال</span>
                             <button type="button" class="pv-btn pv-btn-danger-outline pv-btn-sm btn-revoke-share" data-id="${sh.id}">لغو اشتراک</button>`
                      }
                    </div>
                  </div>
                `;
              })
              .join('')
      }
    `;

    document.getElementById('share-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const selVal = document.getElementById('share-user-select').value;
      const emailVal = document.getElementById('share-email-input').value.trim();
      const target = selVal || emailVal;
      if (!target) {
        Toast.error('لطفاً یک کاربر انتخاب کنید یا ایمیل گیرنده را وارد نمایید.');
        return;
      }
      const res = SharingService.createShare(user, paper.id, target);
      if (!res.ok) {
        Toast.error(res.error);
        return;
      }
      Toast.success(res.reactivated ? 'اشتراک قبلی این کاربر مجدداً فعال شد (قانون BR-06).' : 'مقاله با موفقیت به اشتراک گذاشته شد.');
      renderAll();
    });

    bodyEl.querySelectorAll('.btn-revoke-share').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await Modal.confirm({
          title: 'تأیید لغو اشتراک (قانون BR-09)',
          message: 'دسترسی گیرنده به مقاله و خلاصه فوراً قطع می‌شود، اما نظرات علمی قبلی او جهت حفظ پیوستگی بحث روی مقاله باقی می‌مانند. آیا ادامه می‌دهید؟',
          confirmText: 'بله، اشتراک لغو شود'
        });
        if (!ok) return;
        const res = SharingService.revokeShare(user, Number(btn.dataset.id));
        if (res.ok) {
          Toast.success('اشتراک با موفقیت لغو شد.');
          renderAll();
        } else {
          Toast.error(res.error);
        }
      });
    });

    bodyEl.querySelectorAll('.btn-reactivate-share').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = SharingService.createShare(user, paper.id, Number(btn.dataset.uid));
        if (res.ok) {
          Toast.success('اشتراک مجدداً فعال شد.');
          renderAll();
        } else {
          Toast.error(res.error);
        }
      });
    });
  }

  function renderComments(paper) {
    const listEl = document.getElementById('comments-list');
    const comments = CommentService.getCommentsForPaper(paper.id, {
      sectionFilter: sectionFilter.value,
      sort: commentSort.value
    });

    if (comments.length === 0) {
      listEl.innerHTML = renderEmptyState({
        icon: 'chat-circle-dots',
        title: 'هنوز نظری ثبت نشده است',
        description: 'اولین نظر علمی (کلی یا روی یک بخش مشخص مقاله) را ثبت کنید.'
      });
      return;
    }

    listEl.innerHTML = comments
      .map((c) => {
        const author = UserService.getUserById(c.user_id);
        const canEdit = PermissionService.canEditComment(user, c);
        const canDel = PermissionService.canDeleteComment(user, c, paper);
        const stars = c.rating ? '★'.repeat(c.rating) + '☆'.repeat(5 - c.rating) : '';

        return `
          <article style="padding:1rem;border:1px solid var(--pv-border);border-radius:var(--pv-radius-md);margin-bottom:0.85rem;background:var(--pv-surface);">
            <div class="d-flex justify-between align-center flex-wrap gap-2 mb-2">
              <div class="d-flex align-center gap-2 flex-wrap">
                ${AvatarService.renderAvatar(author || c.user_id, 28)}<strong class="text-sm text-primary">${escapeHtml(author?.full_name || 'کاربر')}</strong>
                ${
                  c.target_section
                    ? `<span class="pv-badge pv-badge-gold">بخش هدف: ${escapeHtml(c.target_section)}</span>`
                    : '<span class="pv-badge pv-badge-primary">نظر کلی مقاله</span>'
                }
                ${stars ? `<span style="color:#C87D20;font-size:0.85rem;" title="امتیاز ${c.rating} از ۵">${stars}</span>` : ''}
              </div>
              <span class="text-xs text-muted">${formatPersianDateTime(c.created_at)}${c.updated_at ? ' (ویرایش‌شده)' : ''}</span>
            </div>
            <p class="text-sm mb-2" style="white-space:pre-line;">${escapeHtml(c.comment_text)}</p>
            ${
              canEdit || canDel
                ? `
                  <div class="d-flex justify-end gap-1">
                    ${canEdit ? `<button type="button" class="pv-btn pv-btn-ghost pv-btn-sm btn-edit-comment" data-id="${c.id}">ویرایش</button>` : ''}
                    ${canDel ? `<button type="button" class="pv-btn pv-btn-danger-outline pv-btn-sm btn-del-comment" data-id="${c.id}">حذف</button>` : ''}
                  </div>
                `
                : ''
            }
          </article>
        `;
      })
      .join('');

    listEl.querySelectorAll('.btn-edit-comment').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = comments.find((x) => x.id === Number(btn.dataset.id));
        if (!target) return;
        Modal.open({
          title: 'ویرایش نظر علمی',
          bodyHtml: `
            <div class="pv-form-group mb-0">
              <label for="edit-comment-txt" class="pv-label">متن نظر</label>
              <textarea id="edit-comment-txt" class="pv-textarea">${escapeHtml(target.comment_text)}</textarea>
            </div>
          `,
          footerHtml: `
            <button type="button" class="pv-btn pv-btn-secondary" id="ec-cancel">انصراف</button>
            <button type="button" class="pv-btn pv-btn-primary" id="ec-save">ذخیره تغییرات</button>
          `,
          onMount(overlay) {
            overlay.querySelector('#ec-cancel').addEventListener('click', () => Modal.close());
            overlay.querySelector('#ec-save').addEventListener('click', () => {
              const res = CommentService.updateComment(user, target.id, {
                commentText: overlay.querySelector('#edit-comment-txt').value
              });
              if (res.ok) {
                Toast.success('متن نظر با موفقیت ویرایش شد.');
                Modal.close();
                renderComments(paper);
              } else {
                Toast.error(res.error);
              }
            });
          }
        });
      });
    });

    listEl.querySelectorAll('.btn-del-comment').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await Modal.confirm({
          title: 'حذف نظر',
          message: 'آیا از حذف این نظر اطمینان دارید؟',
          confirmText: 'حذف نظر'
        });
        if (!ok) return;
        const res = CommentService.deleteComment(user, Number(btn.dataset.id));
        if (res.ok) {
          Toast.success('نظر حذف شد.');
          renderComments(paper);
        } else {
          Toast.error(res.error);
        }
      });
    });
  }

  function renderSharedWithMe() {
    const container = document.getElementById('shared-with-me-container');
    const shared = SharingService.getPapersSharedWithMe(user.id);
    if (shared.length === 0) {
      container.innerHTML = renderEmptyState({
        icon: 'share-network',
        title: 'مقاله اشتراکی فعالی با شما وجود ندارد',
        description: 'مقالاتی که استاد یا هم‌کلاسی‌ها با شما به اشتراک بگذارند اینجا نمایش داده می‌شوند.'
      });
      return;
    }

    container.innerHTML = `
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead>
            <tr>
              <th>عنوان مقاله</th>
              <th>صاحب مقاله</th>
              <th>تاریخ اشتراک</th>
              <th>وضعیت مطالعه شما</th>
              <th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            ${shared
              .map(
                (item) => `
                <tr>
                  <td>
                    <a href="./paper-detail.html?id=${item.paper.id}" class="fw-bold">${escapeHtml(item.paper.title)}</a>
                    <div class="text-xs text-muted">${escapeHtml(item.paper.authors)}</div>
                  </td>
                  <td>${escapeHtml(item.ownerName)}</td>
                  <td class="text-xs text-muted">${formatPersianDateTime(item.share.shared_at)}</td>
                  <td>${renderStatusBadge(ReadingProgressService.getStatus(user.id, item.paper.id))}</td>
                  <td>
                    <div class="d-flex gap-1">
                      <a href="./paper-detail.html?id=${item.paper.id}" class="pv-btn pv-btn-primary pv-btn-sm">میز کار</a>
                      <a href="./collaboration.html?paperId=${item.paper.id}" class="pv-btn pv-btn-secondary pv-btn-sm">نظرات</a>
                    </div>
                  </td>
                </tr>
              `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderAll() {
    const paper = getSelectedPaper();
    document.getElementById('collab-paper-role').innerHTML = `<span class="pv-badge pv-badge-primary">${escapeHtml(
      PermissionService.getPaperRoleLabel(user, paper)
    )}</span>`;
    document.getElementById('collab-open-detail').href = `./paper-detail.html?id=${paper.id}`;
    renderSharingPanel(paper);
    renderComments(paper);
  }

  paperSelect.addEventListener('change', renderAll);
  sectionFilter.addEventListener('change', () => renderComments(getSelectedPaper()));
  commentSort.addEventListener('change', () => renderComments(getSelectedPaper()));

  document.getElementById('comment-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const paper = getSelectedPaper();
    const isSection = commentMode.value === 'section';
    const customRef = document.getElementById('comment-custom-ref').value.trim();
    const targetSection = isSection ? customRef || sectionSelect.value : null;

    const res = CommentService.createComment(user, paper.id, {
      commentText: document.getElementById('comment-text').value,
      rating: document.getElementById('comment-rating').value || null,
      targetSection
    });

    if (!res.ok) {
      Toast.error(res.error);
      return;
    }

    document.getElementById('comment-text').value = '';
    document.getElementById('comment-custom-ref').value = '';
    document.getElementById('comment-rating').value = '';
    Toast.success(targetSection ? `نظر بخشی روی «${targetSection}» ثبت شد.` : 'نظر کلی شما با موفقیت ثبت شد.');
    renderComments(paper);
  });

  renderAll();
})();
