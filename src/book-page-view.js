import { getBookPages, parseRichTextSegments } from './book-pages.js';
import { renderCoding } from './coding-view.js';
import { metricLabels } from './coding-data.js';
import './book-pages.css';
import referenceImage from '../landing_page_images/Gemini_Generated_Image_pezvzhpezvzhpezv.png';

const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

function appendRichText(parent, text) {
  for (const segment of parseRichTextSegments(text)) {
    if (segment.type === 'text') {
      parent.append(document.createTextNode(segment.text));
    } else {
      const link = document.createElement('a');
      link.className = 'book-inline-link';
      link.textContent = segment.text;
      link.href = segment.href;
      if (segment.external) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }
      parent.append(link);
    }
  }
}

const richEl = (tag, text, className) => {
  const node = el(tag, undefined, className);
  appendRichText(node, text);
  return node;
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function buildAchievementBullets(book, page) {
  const bullets = [];

  if (page.platform && book.coding) {
    const profile = book.coding.profiles?.find(p => p.platform === page.platform);
    if (profile) {
      bullets.push(`Active profile @${profile.username} (${profile.status === 'ok' ? 'verified public sync' : 'saved snapshot'}).`);
      if (profile.metrics) {
        for (const [key, value] of Object.entries(profile.metrics)) {
          if (value !== undefined && value !== null) {
            bullets.push(`${metricLabels[key] || key}: ${Number(value).toLocaleString('en-US')}`);
          }
        }
      }
      if (profile.difficulty?.length) {
        bullets.push(`Difficulty breakdown: ${profile.difficulty.map(d => `${d.value} ${d.label}`).join(' · ')}.`);
      }
      if (profile.detail) bullets.push(profile.detail);
      if (profile.snapshots?.length > 1) {
        bullets.push(`${profile.snapshots.length} historical progress snapshots recorded.`);
      }
    } else {
      bullets.push(`Platform focus: ${page.title} (${book.coding.group === 'dsa' ? 'Data Structures & Algorithms' : 'Competitive Programming'}).`);
      bullets.push('Public profile not connected yet — connect a handle in the admin studio to sync live metrics.');
      bullets.push('Tracks solved counts, difficulty distribution, and contest progression over time.');
    }
  }

  for (const section of page.sections || []) {
    if (section.detail) {
      for (const item of section.detail.split('·').map(s => s.trim()).filter(Boolean)) {
        bullets.push(item);
      }
    } else if (section.title && !page.platform) {
      bullets.push(`Focus area: ${section.title}`);
    }
    if (page.platform && section.text) {
      bullets.push(`${section.title ? `${section.title}: ` : ''}${section.text}`);
    }
  }

  if (!bullets.length) {
    bullets.push(`Key milestone in ${page.title || book.title}.`);
    bullets.push('Curated notes, takeaways, and supporting details for this chapter.');
  }

  return bullets;
}

// Draw without replacement so every three new books show all three emblems.
const emblems = new Map();
const remaining = [];
export function applyBookEmblem(element, id) {
  if (!emblems.has(id)) {
    if (!remaining.length) remaining.push('wings', 'unicorn', 'roses');
    const index = Math.floor(Math.random() * remaining.length);
    emblems.set(id, remaining.splice(index, 1)[0]);
  }
  element.dataset.emblem = emblems.get(id);
}

export function mountBookPages(container, book, { initialPage = 0, onChange = () => {} } = {}) {
  const pages = getBookPages(book);
  const totalSpreads = pages.length + 1; // Spread 0 = Intro & Contents, Spreads 1..N = Left & Right content
  let index = clamp(initialPage, 0, totalSpreads - 1);

  const readerEl = container.closest('.reader');
  if (readerEl) applyBookEmblem(readerEl, book.id);
  const readerPagesEl = container.closest('.reader-pages');
  const readerCoverEl = readerEl?.querySelector('.reader-cover');
  const useFullPageTurn = Boolean(readerEl && readerPagesEl && readerCoverEl);
  const fullStageEl = useFullPageTurn ? readerEl.querySelector('.reader-turn-stage') : null;
  const fullUnderneathEl = fullStageEl?.querySelector('.reader-turn-underneath');
  const fullLeafEl = fullStageEl?.querySelector('.reader-turn-leaf');
  const fullFrontEl = fullStageEl?.querySelector('.reader-turn-front');
  const fullBackEl = fullStageEl?.querySelector('.reader-turn-back');

  if (readerPagesEl?._pageTurnCleanup) {
    readerPagesEl._pageTurnCleanup();
    readerPagesEl._pageTurnCleanup = null;
  }

  const root = el('div', undefined, 'book-reading');
  const nav = el('nav', undefined, 'book-navigation');
  nav.setAttribute('aria-label', 'Book pages');
  const previous = el('button', '← Previous');
  const next = el('button', 'Next →');
  previous.type = next.type = 'button';
  previous.setAttribute('aria-label', 'Previous page');
  next.setAttribute('aria-label', 'Next page');
  const status = el('span', undefined, 'book-page-status');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const row = el('div', undefined, 'book-page-controls');
  row.append(previous, status, next);

  const picker = el('select');
  picker.setAttribute('aria-label', 'Go to page');
  const introOption = el('option', '01–02 · Introduction & Contents');
  introOption.value = 0;
  picker.append(introOption);
  pages.forEach((page, i) => {
    const leftNum = String((i + 1) * 2 + 1).padStart(2, '0');
    const rightNum = String((i + 1) * 2 + 2).padStart(2, '0');
    const option = el('option', `${leftNum}–${rightNum} · ${page.title || `Chapter ${i + 1}`}`);
    option.value = i + 1;
    picker.append(option);
  });
  nav.append(row, picker);

  const body = el('div', undefined, 'book-page-body');
  root.append(nav, body);
  container.replaceChildren(root);

  function buildLeftPageNodes(spreadIndex, { includeIds = false } = {}) {
    if (spreadIndex === 0) {
      const edition = el('span', 'THE PERSONAL COLLECTION', 'cover-edition');
      const symbol = el('span', undefined, 'cover-symbol');
      symbol.setAttribute('aria-hidden', 'true');
      const mid = el('div', undefined, 'cover-intro-block');
      const cat = el('p', book.category, includeIds ? undefined : 'cover-category');
      if (includeIds) cat.id = 'reader-category';
      const title = el('h2', book.title);
      if (includeIds) title.id = 'reader-title';
      mid.append(cat, title);
      if (book.heading) mid.append(el('p', book.heading, 'cover-heading'));
      if (book.lead || book.summary) mid.append(richEl('p', book.lead || book.summary, 'cover-lead'));
      const vol = el('span', `AKHIL / VOLUME ${book.number} · PAGE 01`);
      if (includeIds) vol.id = 'reader-volume';
      else vol.className = 'cover-volume-line';
      return [edition, symbol, mid, vol];
    }

    const page = pages[spreadIndex - 1];
    const leftNum = String(spreadIndex * 2 + 1).padStart(2, '0');
    const header = el('div', undefined, 'left-page-top');
    const runningTitle = el('span', book.title, 'left-running-title');
    if (includeIds) runningTitle.id = 'reader-title';
    header.append(runningTitle, el('span', `PAGE ${leftNum}`));

    const contentWrap = el('div', undefined, 'left-page-content');
    contentWrap.append(el('p', `${leftNum} / ${page.title || `Chapter ${spreadIndex}`}`, 'book-page-eyebrow'));
    contentWrap.append(el('h3', page.title || book.heading, 'content-heading'));

    if (page.platform && book.coding) {
      contentWrap.append(renderCoding(book.coding, page.platform));
    } else {
      for (const section of page.sections || []) {
        const block = el('section', undefined, 'content-section');
        block.append(el('h4', section.title), richEl('p', section.text));
        contentWrap.append(block);
      }
      if (book.id === 'resume' && page.id === 'page-3') {
        const file = 'Akhil_Yalamanchili_CV.pdf';
        const view = el('a', 'View résumé (PDF)', 'book-inline-link');
        view.href = import.meta.env.BASE_URL + file;
        view.target = '_blank';
        view.rel = 'noopener';
        const download = el('a', 'Download CV', 'book-inline-link');
        download.href = view.href;
        download.download = file;
        const actions = el('p', undefined, 'resume-actions');
        actions.append(view, download);
        contentWrap.append(actions);
      }
      if (!page.sections?.length) {
        contentWrap.append(el('p', 'This page is waiting for its story.', 'empty-page'));
      }
    }

    const footer = el('div', undefined, 'left-page-bottom');
    footer.append(el('span', `AKHIL / VOLUME ${book.number}`), el('span', `p. ${leftNum}`));
    return [header, contentWrap, footer];
  }

  function fillRightPageBody(target, spreadIndex, { interactive = true } = {}) {
    if (spreadIndex === 0) {
      target.replaceChildren(el('p', '02 / Introduction & Contents', 'book-page-eyebrow'));
      target.append(el('h3', 'Inside this volume', 'content-heading'));
      if (book.summary || book.lead) {
        target.append(richEl('p', book.summary || book.lead, 'content-lead'));
      }
      const toc = el('ol', undefined, 'book-toc');
      pages.forEach((page, i) => {
        const targetSpread = i + 1;
        const leftNum = String(targetSpread * 2 + 1).padStart(2, '0');
        const rightNum = String(targetSpread * 2 + 2).padStart(2, '0');
        const item = el('li', undefined, 'book-toc-item');
        if (interactive) {
          const btn = el('button', undefined, 'book-toc-link');
          btn.type = 'button';
          btn.append(
            el('span', `pp. ${leftNum}–${rightNum}`, 'book-toc-num'),
            el('span', page.title || `Chapter ${targetSpread}`, 'book-toc-title'),
            el('span', '→', 'book-toc-arrow'),
          );
          btn.onclick = () => go(targetSpread);
          item.append(btn);
        } else {
          const rowSpan = el('div', undefined, 'book-toc-link');
          rowSpan.append(
            el('span', `pp. ${leftNum}–${rightNum}`, 'book-toc-num'),
            el('span', page.title || `Chapter ${targetSpread}`, 'book-toc-title'),
            el('span', '→', 'book-toc-arrow'),
          );
          item.append(rowSpan);
        }
        toc.append(item);
      });
      target.append(toc);
      if (book.tags?.length) {
        const tags = el('div', undefined, 'content-tags');
        tags.append(...book.tags.map(tag => el('span', tag)));
        target.append(tags);
      }
      return;
    }

    const page = pages[spreadIndex - 1];
    const rightNum = String(spreadIndex * 2 + 2).padStart(2, '0');
    const title = page.platform ? 'Achievements & Highlights' : 'Key Highlights & Notes';
    target.replaceChildren(el('p', `${rightNum} / ${title}`, 'book-page-eyebrow'));
    target.append(el('h3', page.platform ? `${page.title} Milestones` : 'Highlights & Takeaways', 'content-heading'));

    const bullets = buildAchievementBullets(book, page);
    const list = el('ul', undefined, 'page-bullets');
    for (const item of bullets) {
      list.append(richEl('li', item));
    }
    target.append(list);

    if (spreadIndex === totalSpreads - 1) {
      if (book.showReference) {
        const figure = el('figure', undefined, 'reference-figure');
        const img = el('img');
        img.src = referenceImage;
        img.alt = 'The original room inspiration';
        img.loading = 'lazy';
        figure.append(img, el('figcaption', 'The original room reference, translated into a 3D scene.'));
        target.append(figure);
      }
      if (book.tags?.length) {
        const tags = el('div', undefined, 'content-tags');
        tags.append(...book.tags.map(tag => el('span', tag)));
        target.append(tags);
      }
      if (book.note) target.append(richEl('p', book.note, 'sample-note'));
    }
  }

  function renderLeftCover(spreadIndex) {
    if (!readerCoverEl) return;
    readerCoverEl.classList.toggle('is-content-left', spreadIndex > 0);
    readerCoverEl.replaceChildren(...buildLeftPageNodes(spreadIndex, { includeIds: true }));
  }

  function buildFullRightSnapshot(spreadIndex) {
    const rightNum = String(spreadIndex * 2 + 2).padStart(2, '0');
    const totalPagesCount = totalSpreads * 2;
    const pageTop = el('div', undefined, 'page-top');
    pageTop.append(
      el('span', 'FROM AKHIL’S BOOKSHELF'),
      el('span', `PAGE ${rightNum} / ${String(totalPagesCount).padStart(2, '0')}`),
    );

    const reading = el('div', undefined, 'book-reading');
    const snapNav = el('div', undefined, 'book-navigation');
    const snapRow = el('div', undefined, 'book-page-controls');
    const snapPrev = el('button', '← Previous');
    snapPrev.type = 'button';
    snapPrev.disabled = spreadIndex === 0;
    const snapNext = el('button', 'Next →');
    snapNext.type = 'button';
    snapNext.disabled = spreadIndex === totalSpreads - 1;
    const snapStatus = el('span', `Spread ${spreadIndex + 1} of ${totalSpreads}`, 'book-page-status');
    snapRow.append(snapPrev, snapStatus, snapNext);
    const snapSelect = el('select');
    const label = spreadIndex === 0
      ? '01–02 · Introduction & Contents'
      : `${String(spreadIndex * 2 + 1).padStart(2, '0')}–${rightNum} · ${pages[spreadIndex - 1].title || `Chapter ${spreadIndex}`}`;
    snapSelect.append(el('option', label));
    snapNav.append(snapRow, snapSelect);

    const snapBody = el('div', undefined, 'book-page-body');
    fillRightPageBody(snapBody, spreadIndex, { interactive: false });
    reading.append(snapNav, snapBody);

    const pageBottom = el('div', undefined, 'page-bottom');
    pageBottom.append(el('span', 'Every chapter starts with curiosity.'), el('span', `p. ${rightNum}`));

    return [pageTop, reading, pageBottom];
  }

  function updateTurnCursors() {
    if (!useFullPageTurn) return;
    if (index < totalSpreads - 1) readerPagesEl.dataset.canTurn = 'true';
    else delete readerPagesEl.dataset.canTurn;

    if (index > 0) readerCoverEl.dataset.canTurn = 'true';
    else delete readerCoverEl.dataset.canTurn;
  }

  function render() {
    const page = index === 0 ? { id: 'intro' } : pages[index - 1];
    root.dataset.page = page.id;
    status.textContent = `Spread ${index + 1} of ${totalSpreads}`;
    previous.disabled = index === 0;
    next.disabled = index === totalSpreads - 1;
    picker.value = index;
    renderLeftCover(index);
    fillRightPageBody(body, index, { interactive: true });
    updateTurnCursors();
    onChange(index, totalSpreads);
  }

  function scrollPageToTop() {
    const scroller = root.closest('.reader-pages, .reading-preview');
    if (scroller) scroller.scrollTop = 0;
    if (readerCoverEl) readerCoverEl.scrollTop = 0;
    if (root.closest('dialog')?.scrollTop) nav.scrollIntoView({ block: 'start' });
  }

  let drag = null;
  let activeSettleCleanup = null;

  function resetTurnVisuals() {
    activeSettleCleanup?.();
    activeSettleCleanup = null;
    drag = null;
    if (useFullPageTurn && fullStageEl) {
      readerEl.classList.remove('is-turning-page', 'is-holding-page', 'is-settling', 'turn-next', 'turn-prev');
      readerEl.style.removeProperty('--turn-progress');
      fullStageEl.style.removeProperty('top');
      fullStageEl.style.removeProperty('left');
      fullStageEl.style.removeProperty('width');
      fullStageEl.style.removeProperty('height');
      fullFrontEl.replaceChildren();
      fullUnderneathEl.replaceChildren();
      fullBackEl?.replaceChildren();
      fullBackEl?.classList.remove('is-content-left');
    }
  }

  function startTurnVisuals(direction, initialProgress = 0) {
    if (!useFullPageTurn || !fullStageEl) return false;
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= totalSpreads) return false;

    if (getComputedStyle(readerEl).display !== 'grid') {
      fullStageEl.style.top = `${readerPagesEl.offsetTop}px`;
      fullStageEl.style.left = `${readerPagesEl.offsetLeft}px`;
      fullStageEl.style.width = `${readerPagesEl.offsetWidth}px`;
      fullStageEl.style.height = `${readerPagesEl.offsetHeight}px`;
    }
    const frontIndex = direction > 0 ? index : targetIndex;
    const underIndex = direction > 0 ? targetIndex : index;
    const backIndex = direction > 0 ? targetIndex : index;

    fullFrontEl.replaceChildren(...buildFullRightSnapshot(frontIndex));
    fullUnderneathEl.replaceChildren(...buildFullRightSnapshot(underIndex));
    if (fullBackEl) {
      fullBackEl.classList.toggle('is-content-left', backIndex > 0);
      fullBackEl.replaceChildren(...buildLeftPageNodes(backIndex, { includeIds: false }));
    }
    if (direction < 0) {
      renderLeftCover(targetIndex);
    }

    readerEl.classList.remove('is-settling', 'turn-next', 'turn-prev');
    readerEl.classList.add('is-turning-page', direction > 0 ? 'turn-next' : 'turn-prev');
    readerEl.style.setProperty('--turn-progress', String(initialProgress));
    return true;
  }

  function finishTurn(commit, direction) {
    if (!useFullPageTurn || !readerEl.classList.contains('is-turning-page')) {
      resetTurnVisuals();
      return;
    }

    const targetProgress = commit ? 1 : 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    readerEl.classList.remove('is-holding-page');
    readerEl.classList.add('is-settling');
    readerEl.style.setProperty('--turn-progress', String(targetProgress));

    const complete = () => {
      activeSettleCleanup?.();
      activeSettleCleanup = null;
      if (commit) {
        index = clamp(index + direction, 0, totalSpreads - 1);
        render();
        scrollPageToTop();
      } else if (direction < 0) {
        renderLeftCover(index);
      }
      resetTurnVisuals();
    };

    if (reducedMotion) {
      complete();
      return;
    }

    const onEnd = event => {
      if (event.target !== fullLeafEl || event.propertyName !== 'transform') return;
      complete();
    };
    const timer = setTimeout(complete, 360);
    fullLeafEl.addEventListener('transitionend', onEnd);
    activeSettleCleanup = () => {
      clearTimeout(timer);
      fullLeafEl.removeEventListener('transitionend', onEnd);
    };
  }

  function go(nextIndex, control) {
    if (nextIndex < 0 || nextIndex >= totalSpreads || nextIndex === index) return;
    resetTurnVisuals();
    index = nextIndex;
    render();
    body.classList.remove('is-turning');
    void body.offsetWidth;
    body.classList.add('is-turning');
    scrollPageToTop();
    if (control?.disabled) (control === next ? previous : next).focus({ preventScroll: true });
  }

  if (useFullPageTurn && totalSpreads > 1) {
    const controller = new AbortController();
    const { signal } = controller;

    function attachSideDrag(surface, allowedDirection) {
      surface.addEventListener('pointerdown', event => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (event.target.closest('button, select, option, a, input, textarea, label')) return;
        if (drag || readerEl.classList.contains('is-settling')) {
          resetTurnVisuals();
        }
        if (index + allowedDirection < 0 || index + allowedDirection >= totalSpreads) return;

        const rect = surface.getBoundingClientRect();
        const relX = event.clientX - rect.left;
        const edgeZone = Math.min(54, rect.width * 0.14);
        const nearOuterEdge = allowedDirection > 0
          ? relX >= rect.width - edgeZone
          : relX <= edgeZone;

        drag = {
          surface,
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          startTime: performance.now(),
          width: Math.max(rect.width, 180),
          direction: allowedDirection,
          locked: false,
          progress: 0,
        };

        if (nearOuterEdge && startTurnVisuals(allowedDirection, 0.05)) {
          readerEl.classList.add('is-holding-page');
          drag.progress = 0.05;
        }
      }, { signal });
    }

    window.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;

      if (!drag.locked) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
          resetTurnVisuals();
          return;
        }
        const movedInDirection = drag.direction > 0 ? dx < -8 : dx > 8;
        if (movedInDirection && Math.abs(dx) > Math.abs(dy) * 1.15) {
          drag.locked = true;
          if (!readerEl.classList.contains('is-turning-page')) {
            startTurnVisuals(drag.direction, 0);
          }
          readerEl.classList.add('is-holding-page');
          window.getSelection()?.removeAllRanges();
        } else {
          return;
        }
      }

      const travel = drag.width * 0.72;
      const raw = drag.direction > 0 ? -dx / travel : dx / travel;
      const baseHold = drag.progress > 0 ? 0.05 : 0;
      const progress = clamp(Math.max(raw, baseHold * (raw >= 0 ? 1 : 0)), 0, 1);
      drag.progress = progress;
      readerEl.style.setProperty('--turn-progress', progress.toFixed(4));
    }, { signal });

    const handlePointerEnd = event => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const activeDrag = drag;
      drag = null;

      if (!readerEl.classList.contains('is-turning-page')) {
        resetTurnVisuals();
        return;
      }

      const dx = event.clientX - activeDrag.startX;
      const dt = Math.max(16, performance.now() - activeDrag.startTime);
      const vx = dx / dt;

      const passedThreshold = activeDrag.progress > 0.3;
      const fastFlick = (activeDrag.direction > 0 && vx < -0.35 && activeDrag.progress > 0.08)
        || (activeDrag.direction < 0 && vx > 0.35 && activeDrag.progress > 0.08);

      const shouldCommit = event.type !== 'pointercancel' && (passedThreshold || fastFlick);
      finishTurn(shouldCommit, activeDrag.direction);
    };

    window.addEventListener('pointerup', handlePointerEnd, { signal });
    window.addEventListener('pointercancel', handlePointerEnd, { signal });

    attachSideDrag(readerPagesEl, 1);
    attachSideDrag(readerCoverEl, -1);

    readerPagesEl._pageTurnCleanup = () => {
      resetTurnVisuals();
      controller.abort();
    };
  }

  previous.onclick = () => go(index - 1, previous);
  next.onclick = () => go(index + 1, next);
  picker.onchange = () => go(Number(picker.value));
  root.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target.closest('select, input, textarea')) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      go(index + (event.key === 'ArrowRight' ? 1 : -1), event.target);
    }
  });
  render();
}
