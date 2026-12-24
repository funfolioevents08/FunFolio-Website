// chat.js (view) – private messages between the team and the artists. Owner and managers only.
import { MODE } from '../api.js';
import { loadContacts, mountChat } from '../chat.js';

export async function render(main) {
  main.innerHTML = `<header class="page-head"><div><h1>Chat</h1>
    <p class="muted">Private messages with your artists. Only you and the artist can read a message, and it is deleted after 24 hours.</p></div></header>
    <div data-chat></div>`;
  const box = main.querySelector('[data-chat]');
  if (MODE !== 'live') { box.innerHTML = '<div class="empty"><h2>Chat needs live mode</h2><p>It works once Supabase is connected.</p></div>'; return; }
  const contacts = await loadContacts();
  if (!contacts.length) {
    box.innerHTML = `<div class="empty"><h2>No artist can chat yet</h2><p>An artist appears here once they have a login. Add one in Settings → Team and access.</p></div>`;
    return;
  }
  mountChat(box, contacts);
}
