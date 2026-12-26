import './styles.css';
import { books } from './content.js';
import { createRoom } from './scene.js';
import { mountBookPages } from './book-page-view.js';
import { createBookChat } from './book-chat.js';
import { BOOKS_PER_SHELF, parseRichTextSegments } from './book-pages.js';

const room = document.getElementById('room');
const targets = document.getElementById('book-targets');
const preview = document.getElementById('book-preview');
const reader = document.getElementById('reader');
const content = document.getElementById('reader-content');
const closeButton = document.querySelector('.close-reader');
const openCoverButton = document.querySelector('.open-cover');
const readerPages = document.querySelector('.reader-pages');
const readerCover = document.querySelector('.reader-cover');
let scene, activeButton, flight;
const canHover = window.matchMedia('(hover: hover)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const themeToggle = document.getElementById('theme-toggle');
const lampToggle = document.getElementById('lamp-toggle');
const desktopToggle = document.getElementById('desktop-toggle');
const curtainToggle = document.getElementById('curtain-toggle');
let theme = document.documentElement.dataset.theme;
let lampOn = true;
const desktop = document.getElementById('desktop');
let zoom, wallpaperZoom;
let curtainsClosed = false;

function applyTheme(nextTheme) {
  theme = nextTheme;
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-pressed', String(theme === 'dark'));
  themeToggle.title = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  document.getElementById('theme-label').textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#181e1b' : '#f3efe6';
  scene?.setTheme(theme);
}
applyTheme(theme);
themeToggle.addEventListener('click', () => {
  applyTheme(theme === 'dark' ? 'light' : 'dark');
  try { localStorage.setItem('portfolio-theme', theme); } catch {}
});
lampToggle.addEventListener('click', () => {
  lampOn = !lampOn;
  scene?.setLamp(lampOn);
  lampToggle.setAttribute('aria-pressed', String(lampOn));
  hidePreview();
});
function animateDesktop(opening) {
  const wallpaper = scene.wallpaper;
  const start = opening ? null : getComputedStyle(desktop).transform;
  const crop = opening ? null : getComputedStyle(wallpaper).transform;
  zoom?.cancel();
  wallpaperZoom?.cancel();
  if (reducedMotion.matches) return null;

  const monitor = scene.desktopTransform(desktop.offsetWidth, desktop.offsetHeight);
  // Undo object-fit: cover at monitor size, then ease into the viewport crop.
  const ratio = (desktop.clientWidth / desktop.clientHeight) / (wallpaper.width / wallpaper.height);
  const fullImage = `scale(${Math.min(1, ratio)}, ${Math.min(1, 1 / ratio)})`;
  const timing = {
    duration: opening ? 650 : 520,
    easing: opening ? 'cubic-bezier(.22, .48, .25, 1)' : 'cubic-bezier(.32, 0, .12, 1)',
    fill: opening ? 'backwards' : 'both',
  };
  wallpaperZoom = wallpaper.animate({
    transform: opening ? [fullImage, 'none'] : [crop, fullImage],
  }, timing);
  return desktop.animate({
    transform: opening ? [monitor, 'none'] : [start, monitor],
  }, timing);
}

desktopToggle.addEventListener('click', () => {
  hidePreview();
  scene.setDesktop(true);
  if (!scene.wallpaper.isConnected) desktop.prepend(scene.wallpaper);
  desktop.showModal();
  zoom = animateDesktop(true);
});

const askBooks = createBookChat();
const desktopInput = document.getElementById('desktop-input');
const desktopHistory = document.getElementById('desktop-history');
document.getElementById('desktop-prompt').addEventListener('submit', async event => {
  event.preventDefault();
  const question = desktopInput.value.trim();
  if (!question || desktopHistory.hasAttribute('aria-busy')) return;
  const turn = element('article', '', 'chat-turn');
  const answer = element('div', 'Thinking…', 'chat-answer pending');
  turn.append(element('p', `> ${question}`, 'chat-question'), answer);
  desktopHistory.append(turn);
  desktopHistory.scrollTop = desktopHistory.scrollHeight;
  desktopHistory.setAttribute('aria-busy', 'true');
  desktopInput.value = '';
  desktopInput.placeholder = 'Waiting for a reply…';
  try {
    const reply = await askBooks(question);
    answer.replaceChildren();
    let list;
    for (const line of (reply.error || reply.answer).split(/\r?\n/)) {
      if (!line.trim()) continue;
      const bullet = line.match(/^\s*[•*-]\s+(.+)/);
      if (bullet && !list) {
        list = document.createElement('ul');
        answer.append(list);
      }
      if (!bullet) list = null;
      const row = document.createElement(bullet ? 'li' : 'p');
      (list || answer).append(row);
      for (const segment of parseRichTextSegments(bullet ? bullet[1] : line)) {
        if (segment.type === 'text') row.append(segment.text);
        else {
          const link = element('a', segment.text);
          link.href = segment.href;
          if (segment.external) {
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
          }
          row.append(link);
        }
      }
    }
    if (reply.sources?.length) turn.append(element('small', reply.sources.join(' · '), 'chat-source'));
    if (reply.error && !desktopInput.value) desktopInput.value = question;
  } catch {
    answer.textContent = 'Chat couldn’t connect. Please try again.';
    if (!desktopInput.value) desktopInput.value = question;
  } finally {
    answer.classList.remove('pending');
    desktopHistory.removeAttribute('aria-busy');
    desktopHistory.scrollTop = desktopHistory.scrollHeight;
    desktopInput.placeholder = 'Ask another question…';
  }
});

function closeDesktop(powerOff = false) {
  if (desktop.classList.contains('closing')) return;
  desktop.classList.add('closing');
  function finish() {
    desktop.close();
    desktop.classList.remove('closing');
    if (powerOff) scene?.setDesktop(false);
  }
  zoom = animateDesktop(false);
  if (zoom) zoom.onfinish = finish;
  else finish();
}
document.getElementById('desktop-back').addEventListener('click', () => closeDesktop());
document.getElementById('desktop-power').addEventListener('click', () => closeDesktop(true));
desktop.addEventListener('cancel', event => {
  event.preventDefault();
  closeDesktop();
});
curtainToggle.addEventListener('click', () => {
  curtainsClosed = !curtainsClosed;
  scene?.setCurtains(curtainsClosed);
  curtainToggle.setAttribute('aria-pressed', String(curtainsClosed));
  hidePreview();
});

// Use text nodes for portfolio copy so edits are never interpreted as HTML.
function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function showPreview(book, button) {
  if (reader.open) return;
  scene?.hover(book.id);
  preview.replaceChildren();
  preview.style.setProperty('--book-color', book.color);
  const meta = element('div', '', 'preview-meta');
  meta.append(element('span', book.category), element('span', book.number));
  const action = element('div', '', 'preview-action');
  action.append(element('span', 'Open this chapter'), element('span', '↗'));
  preview.append(meta, element('h2', book.title), element('p', book.summary), action);
  preview.hidden = false;
  const rect = button.getBoundingClientRect(), parent = room.getBoundingClientRect();
  let left = rect.left - parent.left + rect.width / 2 - preview.offsetWidth / 2;
  left = Math.max(12, Math.min(left, parent.width - preview.offsetWidth - 12));
  let top = rect.top - parent.top - preview.offsetHeight - 17;
  if (top < 10) top = rect.bottom - parent.top + 16;
  preview.style.left = `${left}px`; preview.style.top = `${top}px`;
}
function hidePreview() {
  preview.hidden = true;
  scene?.hover(null);
}
function openBook(book, button) {
  flight?.cancel();
  activeButton = button;
  hidePreview();
  scene?.setOpen(book.id);
  reader.style.setProperty('--book-color', book.color);
  reader.classList.toggle('long-title', book.title.length > 22);
  document.getElementById('anim-cover-volume').textContent = `VOL. ${book.number}`;
  document.getElementById('anim-cover-title').textContent = book.title;
  document.getElementById('anim-cover-category').textContent = book.category;
  openCoverButton.setAttribute('aria-label', `Open cover of ${book.title}`);
  reader.setAttribute('aria-label', book.title);
  reader.removeAttribute('aria-labelledby');
  mountBookPages(content, book, { onChange: (index, total) => {
    const rightNum = String(index * 2 + 2).padStart(2, '0');
    const totalPages = String(total * 2).padStart(2, '0');
    document.getElementById('page-number').textContent = `PAGE ${rightNum} / ${totalPages}`;
  } });
  reader.classList.remove('is-opening', 'is-closing');
  reader.classList.add('is-closed');
  readerPages.inert = readerCover.inert = true;
  if (!reader.open) reader.showModal();
  reader.scrollTop = 0;
  readerPages.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  openCoverButton.focus({ preventScroll: true });
  if (!reducedMotion.matches) flyCover(false);
}

// The closed cover occupies the right half of the desktop spread, but all of a phone.
function flyCover(returning) {
  const shelf = activeButton.getBoundingClientRect();
  const cover = openCoverButton.getBoundingClientRect();
  const dx = shelf.x + shelf.width / 2 - cover.x - cover.width / 2;
  const dy = shelf.y + shelf.height / 2 - cover.y - cover.height / 2;
  const scale = Math.max(.06, shelf.height / cover.height);
  const center = getComputedStyle(reader).transform;
  const offset = center === 'none' ? '' : center;
  const frames = [
    { transform: `${offset} translate(${dx}px, ${dy}px) scale(${scale}) rotateY(68deg)`, opacity: 0 },
    { transform: `${offset} translate(${dx * .32}px, ${dy * .32 - 16}px) scale(.72) rotateY(22deg)`, opacity: 1, offset: .67 },
    { transform: center, opacity: 1 },
  ];
  flight = reader.animate(frames, {
    duration: returning ? 340 : 470,
    direction: returning ? 'reverse' : 'normal', easing: 'cubic-bezier(.25,.55,.25,1)',
    fill: returning ? 'forwards' : 'none',
  });
  if (returning) flight.onfinish = () => reader.close();
}

function openCover() {
  if (!reader.open || !reader.classList.contains('is-closed') || reader.classList.contains('returning')) return;
  flight?.cancel();
  const width = reader.offsetWidth, height = reader.offsetHeight;
  reader.classList.remove('is-closed');
  const ready = () => {
    if (reader.classList.contains('returning')) return;
    reader.classList.remove('is-opening');
    readerPages.inert = readerCover.inert = false;
  };
  if (reducedMotion.matches) ready();
  else {
    reader.style.setProperty('--cover-x', width / reader.offsetWidth);
    reader.style.setProperty('--cover-y', height / reader.offsetHeight);
    reader.classList.add('is-opening');
    afterSwing(ready);
  }
  closeButton.focus({ preventScroll: true });
}
function afterSwing(callback) {
  const swing = reader.getAnimations().find(a => ['spread', 'mobile-spread'].includes(a.animationName));
  if (swing) swing.finished.then(callback, () => {});
  else callback();
}
openCoverButton.addEventListener('click', openCover);
function closeBook() {
  if (!reader.open || reader.matches('.is-closing, .returning')) return;
  if (reducedMotion.matches) return reader.close();
  if (flight?.playState === 'running') {
    reader.classList.add('returning');
    flight.reverse();
    flight.onfinish = () => reader.close();
    return;
  }
  function returnToShelf() {
    reader.classList.remove('is-opening', 'is-closing');
    reader.classList.add('is-closed', 'returning');
    scene?.setOpen(null);
    flyCover(true);
  }
  if (reader.classList.contains('is-closed')) return returnToShelf();
  readerPages.inert = readerCover.inert = true;
  reader.classList.remove('is-turning-page', 'is-holding-page', 'is-settling', 'turn-next', 'turn-prev');
  reader.style.removeProperty('--turn-progress');
  reader.scrollTop = 0;
  if (reader.classList.contains('is-opening')) {
    // Reverse in place, including leaves that are still waiting to turn.
    const animations = reader.getAnimations({ subtree: true }).filter(a => a instanceof CSSAnimation);
    reader.classList.add('returning');
    for (const animation of animations) animation.reverse();
    Promise.allSettled(animations.map(a => a.finished)).then(returnToShelf);
    return;
  }
  reader.classList.add('is-closing');
  afterSwing(returnToShelf);
}
for (const book of books) {
  const button = element('button', '', 'book-hit');
  button.type = 'button'; button.dataset.book = book.id;
  button.setAttribute('aria-label', `Open ${book.title}`);
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', 'reader');
  button.style.setProperty('--book-color', book.color);
  button.append(element('span', book.title));
  button.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch' && canHover.matches) showPreview(book, button); });
  button.addEventListener('pointerleave', () => { if (document.activeElement !== button) hidePreview(); });
  button.addEventListener('focus', () => { if (button.matches(':focus-visible')) showPreview(book, button); });
  button.addEventListener('blur', hidePreview);
  button.addEventListener('click', () => openBook(book, button));
  targets.append(button);
}
let shelfPage = 0;
function showShelf(page, control) {
  const total = Math.ceil(books.length / BOOKS_PER_SHELF);
  if (page < 0 || page >= total) return;
  shelfPage = page; hidePreview();
  const start = page * BOOKS_PER_SHELF, end = Math.min(start + BOOKS_PER_SHELF, books.length);
  [...targets.children].forEach((button, index) => { button.hidden = index < start || index >= end; });
  document.getElementById('shelf-navigation').hidden = total <= 1;
  document.getElementById('shelf-status').textContent = `Shelf ${page + 1} of ${total} · Books ${start + 1}–${end}`;
  const previous = document.getElementById('previous-shelf'), next = document.getElementById('next-shelf');
  previous.disabled = page === 0; next.disabled = page === total - 1;
  scene?.setShelfPage(page);
  if (control?.disabled) (control === next ? previous : next).focus({ preventScroll: true });
}
document.getElementById('previous-shelf').onclick = event => showShelf(shelfPage - 1, event.currentTarget);
document.getElementById('next-shelf').onclick = event => showShelf(shelfPage + 1, event.currentTarget);
document.querySelector('.guide-count').replaceChildren(document.createTextNode(`${books.length} BOOKS`), document.createElement('br'), document.createTextNode('ENDLESS CURIOSITY'));
showShelf(0);
closeButton.addEventListener('click', closeBook);
reader.addEventListener('cancel', event => {
  event.preventDefault();
  closeBook();
});
reader.addEventListener('keydown', event => {
  if (event.key !== 'Tab') return;
  const focusable = [...reader.querySelectorAll('button:not(:disabled), select, a[href], summary, [tabindex="0"]')].filter(el => el.getClientRects().length && !el.closest('[inert]'));
  const first = focusable[0], last = focusable.at(-1);
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault(); last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault(); first.focus();
  }
});
reader.addEventListener('click', event => {
  const rect = reader.getBoundingClientRect();
  if (event.target === reader && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) closeBook();
});
reader.addEventListener('close', () => {
  flight?.cancel();
  reader.classList.remove('is-closed', 'is-opening', 'is-closing', 'returning');
  readerPages.inert = readerCover.inert = false;
  scene?.setOpen(null);
  document.body.style.overflow = '';
  activeButton?.focus({ preventScroll: true });
  hidePreview();
});
window.addEventListener('keydown', event => { if (event.key === 'Escape' && !reader.open) hidePreview(); });
window.addEventListener('resize', hidePreview);
document.getElementById('year').textContent = new Date().getFullYear();

function showFallback() {
  zoom?.cancel();
  desktop.close();
  scene = undefined;
  lampToggle.hidden = true;
  desktopToggle.hidden = true;
  curtainToggle.hidden = true;
  room.classList.add('fallback', 'is-ready');
  document.getElementById('room-loading').hidden = true;
  if (!room.querySelector('.fallback-label')) room.append(element('p', 'Your collection, in a lighter view. Select any book to explore.', 'fallback-label'));
  hidePreview();
}
try {
  scene = createRoom(room, books, () => {
    room.classList.add('is-ready');
    document.getElementById('room-loading').hidden = true;
    lampToggle.hidden = room.classList.contains('fallback');
    desktopToggle.hidden = room.classList.contains('fallback');
    curtainToggle.hidden = room.classList.contains('fallback');
  }, showFallback);
  scene.setTheme(theme);
  scene.setLamp(lampOn);
} catch (error) {
  console.warn('3D rendering is unavailable; using the accessible bookshelf.', error);
  showFallback();
}

if (import.meta.hot) {
  import.meta.hot.on('books-updated', () => window.location.reload());
}

// Let visitors interact immediately, even during the staggered entrance.
function skipEntrance() {
  for (const animation of document.getElementById('app').getAnimations({ subtree: true })) {
    if (['settle-type', 'settle-title', 'extend-rule', 'draw-arrow'].includes(animation.animationName)) {
      animation.cancel();
    }
  }
  window.removeEventListener('pointerdown', skipEntrance);
  window.removeEventListener('keydown', skipEntrance);
}
window.addEventListener('pointerdown', skipEntrance);
window.addEventListener('keydown', skipEntrance);
