// chat.js – the chat screen shared by the admin console and the artist portal.
// Rules live in the database (supabase/chat.sql): a message is private to its sender and recipient, text only,
// 1000 characters, and gone after 24 hours. This file only draws it and polls for new messages.
import { auth, db } from './api.js';
import { esc } from './ui.js';

const POLL_MS = 5000;        // while a chat is open
const WATCH_MS = 30000;      // background check for the unread badge

/* ---------------------------------------------------------------- data */
const me = () => auth.session()?.user_id;
export const loadMessages = () => db.list('chat_messages', { order: 'created_at.asc' }); // RLS: only my last-24h messages
export const loadContacts = () => db.rpc('chat_contacts');

// "Seen" is remembered on this device only (localStorage), so the database stays light.
const seenKey = () => `ff-chat-seen-${me()}`;
const getSeen = () => { try { return JSON.parse(localStorage.getItem(seenKey()) || '{}'); } catch { return {}; } };
function markSeen(contactId, messages) {
  const last = messages.filter((m) => m.sender_id === contactId).at(-1);
  if (!last) return;
  const seen = getSeen();
  if (seen[contactId] === last.created_at) return;
  seen[contactId] = last.created_at;
  try { localStorage.setItem(seenKey(), JSON.stringify(seen)); } catch { /* storage full: badge just stays */ }
  window.dispatchEvent(new Event('chat-seen'));
}
export function unreadBy(messages) {
  const seen = getSeen(), out = {};
  messages.forEach((m) => { if (m.recipient_id === me() && m.created_at > (seen[m.sender_id] || '')) out[m.sender_id] = (out[m.sender_id] || 0) + 1; });
  return out;
}

/** Keeps a small unread number up to date for the menu. Call once after sign-in. */
export function watchUnread(onCount) {
  let stop = false;
  const tick = async () => {
    if (stop || document.hidden) return;
    try { onCount(Object.values(unreadBy(await loadMessages())).reduce((a, b) => a + b, 0)); } catch { /* offline: try again later */ }
  };
  tick();
  const id = setInterval(tick, WATCH_MS);
  window.addEventListener('chat-seen', tick);
  document.addEventListener('visibilitychange', tick);
  return () => { stop = true; clearInterval(id); };
}

/* ---------------------------------------------------------------- screen */
const time = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const dayLabel = (iso) => {
  const d = new Date(iso), t = new Date();
  return d.toDateString() === t.toDateString() ? 'Today' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

/**
 * Draws the chat into `root`. contacts = [{ user_id, label, role }].
 * Starts on the list; if there is only one contact it opens straight into that conversation.
 */
export function mountChat(root, contacts) {
  let current = contacts.length === 1 ? contacts[0].user_id : null;
  let messages = [];
  let timer = null;

  root.innerHTML = `<div class="chat">
    <aside class="chat__list" data-list></aside>
    <section class="chat__pane" data-pane></section>
  </div>`;
  const list = root.querySelector('[data-list]'), pane = root.querySelector('[data-pane]');
  const chatEl = root.querySelector('.chat');

  const nameOf = (id) => contacts.find((c) => c.user_id === id)?.label || 'Unknown';

  function paintList() {
    const unread = unreadBy(messages);
    list.hidden = contacts.length === 1;
    list.innerHTML = contacts.map((c) => {
      const last = messages.filter((m) => m.sender_id === c.user_id || m.recipient_id === c.user_id).at(-1);
      const n = unread[c.user_id];
      return `<button type="button" class="chat__contact${c.user_id === current ? ' is-on' : ''}"${c.user_id === current ? ' aria-current="true"' : ''} data-open="${esc(c.user_id)}">
        <span class="chat__avatar" aria-hidden="true">${esc((c.label || '?')[0].toUpperCase())}</span>
        <span class="chat__who"><b>${esc(c.label)}</b><small>${last ? esc(last.body.slice(0, 48)) : (c.role === 'artist' ? 'Artist' : c.role === 'owner' ? 'Owner' : 'Manager')}</small></span>
        ${n ? `<span class="chat__dot"><span aria-hidden="true">${n}</span><span class="visually-hidden">, ${n} unread</span></span>` : ''}</button>`;
    }).join('');
    list.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => { current = b.dataset.open; paintList(); paintPane(true); }));
  }

  function bubbles() {
    const mine = me();
    const thread = messages.filter((m) => m.sender_id === current || m.recipient_id === current);
    if (!thread.length) return '<p class="chat__empty">No messages yet. Say hello below.</p>';
    let day = '';
    return thread.map((m) => {
      const d = dayLabel(m.created_at);
      const head = d !== day ? `<p class="chat__day">${esc(d)}</p>` : '';
      day = d;
      return `${head}<div class="chat__msg ${m.sender_id === mine ? 'is-me' : 'is-them'}"><p><span class="visually-hidden">${m.sender_id === mine ? 'You' : esc(nameOf(m.sender_id))}: </span>${esc(m.body)}</p><time datetime="${esc(m.created_at)}">${time(m.created_at)}</time></div>`;
    }).join('');
  }

  function paintPane(fresh = false) {
    chatEl.classList.toggle('is-open', Boolean(current));
    if (!current) { pane.innerHTML = '<p class="chat__empty chat__empty--big">Pick someone to chat with.</p>'; return; }
    if (fresh || !pane.querySelector('[data-msgs]')) {
      pane.innerHTML = `<header class="chat__head">${contacts.length > 1 ? '<button type="button" class="icon-btn chat__back" data-back aria-label="Back to the list">‹</button>' : ''}<b>${esc(nameOf(current))}</b></header>
        <p class="chat__note">Messages are private and are deleted after 24 hours.</p>
        <div class="chat__msgs" data-msgs role="log" aria-label="Messages with ${esc(nameOf(current))}" tabindex="0"></div>
        <p class="visually-hidden" aria-live="polite" data-announce></p>
        <form class="chat__form" data-send novalidate>
          <label class="visually-hidden" for="chat-input">Message</label>
          <textarea id="chat-input" name="body" rows="1" maxlength="1000" placeholder="Write a message" required></textarea>
          <button class="btn btn--primary btn--sm" type="submit">Send</button>
        </form>`;
      pane.querySelector('[data-back]')?.addEventListener('click', () => { current = null; paintList(); paintPane(); });
      const form = pane.querySelector('[data-send]'), box = form.querySelector('textarea');
      box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
      form.onsubmit = async (e) => {
        e.preventDefault();
        const body = box.value.trim();
        if (!body) return;
        const btn = form.querySelector('button'); btn.disabled = true;
        try {
          const row = await db.insert('chat_messages', { sender_id: me(), recipient_id: current, body });
          messages.push(row); box.value = ''; paintMsgs(true); paintList();
        } catch (ex) {
          const note = pane.querySelector('.chat__note'); note.textContent = ex.message || 'Could not send.'; note.classList.add('is-error');
        } finally { btn.disabled = false; box.focus(); }
      };
    }
    paintMsgs(fresh);
    markSeen(current, messages);
  }

  function paintMsgs(stick) {
    const box = pane.querySelector('[data-msgs]'); if (!box) return;
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    box.innerHTML = bubbles();
    if (stick || nearBottom) box.scrollTop = box.scrollHeight;
  }

  async function poll() {
    if (!root.isConnected) { clearInterval(timer); return; }   // the user moved to another screen
    if (document.hidden) return;
    try {
      const fresh = await loadMessages();
      const changed = fresh.length !== messages.length || fresh.at(-1)?.id !== messages.at(-1)?.id;
      messages = fresh;
      if (changed) {
        paintList();
        if (current) { paintMsgs(false); markSeen(current, messages); }
        // announce only the newest incoming message, not the whole thread again
        const last = fresh.at(-1), say = pane.querySelector('[data-announce]');
        if (say && last && last.sender_id !== me()) say.textContent = `New message from ${nameOf(last.sender_id)}: ${last.body}`;
      }
    } catch { /* keep the screen as it is; next tick tries again */ }
  }

  // when a conversation is marked seen, the unread dot in the list should disappear straight away
  const onSeen = () => { if (!root.isConnected) { window.removeEventListener('chat-seen', onSeen); return; } paintList(); };
  window.addEventListener('chat-seen', onSeen);

  (async () => {
    try { messages = await loadMessages(); } catch (e) { root.innerHTML = `<p class="chat__empty chat__empty--big">${esc(e.message || 'Could not load the chat.')}</p>`; return; }
    paintList(); paintPane(true);
    timer = setInterval(poll, POLL_MS);
  })();
}
