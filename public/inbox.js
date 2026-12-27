// Dashboard chat (direct and group) and support tickets.
import { t, lang } from './i18n.js';

export default function inbox(app) {
  const { state, $, api, esc, icon, ask, go, refresh, toast, verified, date, num, options, highlight, attempt } = app;

  const params = () => new URLSearchParams(location.search);
  const chatUrl = (id, panel) => `/dashboard?tab=chat&c=${id}${panel ? '&panel=info' : ''}`;
  const clock = (value) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-nu-latn-ca-gregory' : 'en-GB', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value));
  const face = (url, name, online) => `<span class="face">${url ? `<img src="${esc(url)}" alt="">` : `<i>${esc([...(name || '?')][0])}</i>`}${online ? '<b class="online"></b>' : ''}</span>`;
  const confirmIt = (title, text, label) => ask(title, `<p>${text}</p>`, label, true);

  /** Message text: fenced blocks become code, http links become links, everything else is escaped. */
  const rich = (body) =>
    body
      .split(/```(?:[\w+#-]*\n)?([\s\S]*?)```/)
      .map((part, i) =>
        i % 2
          ? `<pre dir="ltr"><code>${esc(part.replace(/\n$/, ''))}</code></pre>`
          : esc(i ? part.replace(/^\n/, '') : part).replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}" target="_blank" rel="noopener nofollow">${url}</a>`),
      )
      .join('');

  /* ---------- chat ---------- */

  let chat = { id: null, room: null, items: [], more: false, reply: null };

  const roomRow = (r, current) => `<a class="room ${r.id === current ? 'active' : ''}" href="${chatUrl(r.id)}">
    ${face(r.avatar_url, r.name, r.online)}<span class="grow"><b><bdi>${esc(r.name)}</bdi></b><small class="muted">${esc(r.last || (r.kind === 'group' ? `${r.members} ${t('members')}` : ''))}</small></span>
    ${r.unread ? `<i class="count">${Math.min(r.unread, 99)}</i>` : ''}</a>`;

  async function sidebar() {
    const box = $('#rooms');
    if (!box) return;
    const { rooms, groups } = await api('/chats');
    box.innerHTML = `${rooms.map((r) => roomRow(r, chat.id)).join('') || `<p class="muted">${t('no_chats')}</p>`}
      ${groups.length ? `<h4>${t('public_groups')}</h4>${groups.map((g) => `<div class="room">${face(null, g.name)}<span class="grow"><b>${esc(g.name)}</b><small class="muted">${g.members} ${t('members')}</small></span>
        <button class="btn sm" data-action="join-group" data-id="${g.id}">${t('join')}</button></div>`).join('')}` : ''}`;
  }

  const messageHtml = (m) => {
    const { can } = chat.room;
    const mine = m.user_id === state.me.id;
    if (m.system) return `<p class="system"><bdi>${esc(m.display_name)}</bdi> ${t(`sys_${m.body}`)}</p>`;
    const tool = (action, name, label) => `<button class="icon-btn" data-action="${action}" data-message="${m.id}" title="${label}" aria-label="${label}">${icon(name)}</button>`;
    return `<div class="msg ${mine ? 'mine' : ''}" id="m${m.id}">${face(m.avatar_url, m.display_name)}<div class="bubble">
      <header><a href="/u/${esc(m.user_id)}"><bdi>${esc(m.display_name)}</bdi></a>${verified(m)}<small class="muted">${clock(m.created_at)}</small></header>
      ${m.reply_to && m.reply_name ? `<blockquote><bdi>${esc(m.reply_name)}</bdi>: ${esc(m.reply_body) || t('deleted_message')}</blockquote>` : ''}
      <div class="text">${m.deleted ? `<em class="muted">${t('deleted_message')}</em>` : rich(m.body)}</div></div>
      ${m.deleted ? '' : `<div class="msg-tools">${can.send ? tool('reply', 'send', t('reply')) : ''}${can.pin ? tool('pin', 'star', t('pin')) : ''}${mine || can.delete ? tool('delete-message', 'trash-2', t('delete')) : ''}</div>`}</div>`;
  };

  function paint({ stick = false } = {}) {
    const list = $('#messages');
    if (!list) return;
    const atBottom = stick || list.scrollHeight - list.scrollTop - list.clientHeight < 80;
    const from = list.scrollHeight - list.scrollTop;
    list.innerHTML = `${chat.more ? `<button class="btn sm older" data-action="older">${t('older')}</button>` : ''}${chat.items.map(messageHtml).join('') || `<p class="system">${t('say_hello')}</p>`}`;
    list.scrollTop = atBottom ? list.scrollHeight : list.scrollHeight - from;
    highlight(list);
    const { pinned, can } = chat.room;
    $('#pinned').innerHTML = pinned
      ? `<div class="pinned">${icon('star')}<span class="grow"><b><bdi>${esc(pinned.display_name)}</bdi></b>: ${esc(pinned.body.slice(0, 120))}</span>${can.pin ? `<button class="icon-btn" data-action="unpin" aria-label="${t('unpin')}">${icon('x')}</button>` : ''}</div>`
      : '';
  }

  async function load() {
    const id = chat.id;
    const [room, page] = await Promise.all([api(`/chats/${id}`), api(`/chats/${id}/messages`)]);
    if (chat.id !== id) return;
    // Keep older pages that were already loaded.
    const first = page.items[0]?.id ?? Infinity;
    const older = chat.items.filter((m) => m.id < first);
    Object.assign(chat, { room, items: [...older, ...page.items], more: older.length ? chat.more : page.more });
  }

  const conversation = () => {
    const r = chat.room;
    const online = r.members.filter((m) => m.online && m.role !== 'banned').length;
    const peer = r.members.find((m) => m.user_id === r.peer);
    return `<header class="conv-head"><a class="icon-btn back" href="/dashboard?tab=chat" aria-label="${t('prev')}">${icon('x')}</a>
      ${face(peer?.avatar_url, r.name, peer?.online)}<div class="grow"><b><bdi>${esc(r.name)}</bdi></b>
      <small class="muted">${r.kind === 'group' ? `${r.members.filter((m) => m.role !== 'banned').length} ${t('members')} · ${online} ${t('online')}` : peer?.online ? t('online') : t('offline')}</small></div>
      ${r.kind === 'group' ? `<a class="btn sm" href="${chatUrl(r.id, params().get('panel') !== 'info')}">${icon('sliders-horizontal')}${t(params().get('panel') === 'info' ? 'back_chat' : 'group_info')}</a>` : ''}</header>`;
  };

  const composer = () =>
    chat.room.can.send
      ? `<div id="typing" class="typing muted"></div><div id="replying"></div>
        <form class="composer" data-form="message"><textarea name="body" rows="1" maxlength="4000" placeholder="${t('write_message')}" required></textarea>
        <button class="btn primary" aria-label="${t('send')}">${icon('send')}</button></form>`
      : `<p class="muted center-text">${icon('lock')} ${t('e_cannot_send')}</p>`;

  function groupPanel() {
    const r = chat.room;
    const { can } = r;
    const rank = { owner: 3, admin: 2, member: 1, banned: 0 };
    const act = (m, action, label, value = '', cls = '') => `<button class="btn sm ${cls}" data-action="member" data-user="${esc(m.user_id)}" data-do="${action}" data-value="${value}">${t(label)}</button>`;
    const rows = r.members.map((m) => {
      const lower = m.user_id !== state.me.id && rank[m.role] < rank[r.role];
      let tools = '';
      if (lower && m.role === 'banned') tools = can.remove ? act(m, 'unban', 'unban') : '';
      else if (lower) {
        tools = `${can.manage ? act(m, 'role', m.role === 'admin' ? 'remove_admin' : 'make_admin', m.role === 'admin' ? 'member' : 'admin') + act(m, 'transfer', 'transfer') : ''}
          ${can.mute ? act(m, 'mute', m.muted ? 'unmute' : 'mute', m.muted ? '' : '1') : ''}${can.remove ? act(m, 'remove', 'kick', '', 'danger') + act(m, 'ban', 'ban', '', 'danger') : ''}`;
      }
      return `<div class="line wrap">${face(m.avatar_url, m.display_name, m.online)}<a class="grow" href="/u/${esc(m.user_id)}"><bdi>${esc(m.display_name)}</bdi></a>
        <em class="chip ${m.role === 'owner' ? 'gold' : m.role === 'banned' ? 'bad' : ''}">${t(`role_${m.role}`)}</em>${m.muted ? `<em class="chip bad">${t('muted')}</em>` : ''}${tools}</div>`;
    });
    const toggles = (who, list) =>
      `<fieldset><legend>${t(who === 'admin' ? 'admin_perms' : 'member_perms')}</legend><div class="checks">${list
        .map((p) => `<label><input type="checkbox" name="${who}.${p}" ${r.perms[who][p] ? 'checked' : ''}>${t(`perm_${p}`)}</label>`).join('')}</div></fieldset>`;
    return `<div class="info">${r.description ? `<p class="desc">${esc(r.description)}</p>` : ''}
      ${can.invite ? `<div class="row"><button class="btn primary sm" data-action="add-member">${icon('user-plus')}${t('add_member')}</button>
        <button class="btn sm" data-action="copy-invite">${icon('link')}${t('copy_invite')}</button>
        ${can.manage ? `<button class="btn sm ghost" data-action="reset-invite">${t('reset_invite')}</button>` : ''}</div>` : ''}
      <div class="table">${rows.join('')}</div>
      ${can.edit ? `<form class="panel form" data-form="group">
        <label>${t('group_name')}<input name="name" value="${esc(r.name)}" minlength="2" maxlength="50" required></label>
        <label>${t('f_desc')}<input name="description" value="${esc(r.description)}" maxlength="200"></label>
        ${can.manage ? `<label>${t('f_vis')}<select name="visibility">${options([['private', t('private_group')], ['public', t('public_group')]], r.is_public ? 'public' : 'private')}</select></label>
          ${toggles('member', ['send', 'invite', 'pin'])}${toggles('admin', ['invite', 'pin', 'delete', 'mute', 'remove', 'edit'])}` : ''}
        <div class="row end"><button class="btn primary">${icon('check')}${t('save_changes')}</button></div></form>` : ''}
      <div class="row end">${can.manage ? `<button class="btn danger" data-action="delete-group">${icon('trash-2')}${t('delete_group')}</button>` : `<button class="btn danger" data-action="leave-group">${icon('log-out')}${t('leave_group')}</button>`}</div></div>`;
  }

  async function chatView(box) {
    const id = Number(params().get('c')) || null;
    if (id !== chat.id) chat = { id, room: null, items: [], more: false, reply: null };
    box.innerHTML = `<div class="chat ${id ? 'open' : ''}">
      <aside><div class="row"><button class="btn primary sm" data-action="new-group">${icon('plus')}${t('new_group')}</button>
        <button class="btn sm" data-action="new-dm">${icon('message-square')}${t('new_dm')}</button></div><div id="rooms"></div></aside>
      <div class="conv" id="conv">${id ? '' : `<div class="placeholder">${icon('messages-square', 'big')}<p class="muted">${t('pick_chat')}</p></div>`}</div></div>`;
    if (id) {
      await load();
      const info = params().get('panel') === 'info' && chat.room.kind === 'group';
      $('#conv').innerHTML = `${conversation()}${info ? groupPanel() : `<div id="pinned"></div><div class="messages" id="messages"></div>${composer()}`}`;
      paint({ stick: true });
    }
    await sidebar();
  }

  function replyBar() {
    const box = $('#replying');
    if (!box) return;
    box.innerHTML = chat.reply
      ? `<div class="pinned">${icon('send')}<span class="grow">${t('reply_to')} <bdi>${esc(chat.reply.display_name)}</bdi>: ${esc(chat.reply.body.slice(0, 80))}</span><button type="button" class="icon-btn" data-action="cancel-reply" aria-label="${t('cancel')}">${icon('x')}</button></div>`
      : '';
  }

  /* ---------- tickets ---------- */

  const statusChip = (s) => `<em class="chip ${s === 'open' ? 'gold' : s === 'answered' ? 'on' : ''}">${t(`st_${s}`)}</em>`;
  const priorityChip = (p) => (p === 'normal' ? '' : `<em class="chip ${p === 'high' ? 'bad' : ''}">${t(`pr_${p}`)}</em>`);
  const categories = ['support', 'report', 'suggestion', 'other'];

  async function ticketsView(box) {
    const id = Number(params().get('t'));
    if (id) return ticketView(box, id);
    const all = state.staff && params().get('mine') !== '1';
    const status = params().get('status') || '';
    const rows = await api(`/tickets?all=${all ? 1 : ''}&status=${encodeURIComponent(status)}`);
    const url = (changes) => {
      const p = params();
      for (const [k, v] of Object.entries(changes)) v ? p.set(k, v) : p.delete(k);
      return `/dashboard?${esc(p)}`;
    };
    box.innerHTML = `<div class="row between"><div class="row">
        ${['', 'open', 'answered', 'closed'].map((s) => `<a class="chip ${status === s ? 'on' : ''}" href="${url({ status: s })}">${t(s ? `st_${s}` : 'all')}</a>`).join('')}
        ${state.staff ? `<a class="chip ${all ? 'on' : ''}" href="${url({ mine: all ? '1' : '' })}">${icon('shield')}${t('all_tickets')}</a>` : ''}</div>
        <button class="btn primary" data-action="new-ticket">${icon('plus')}${t('new_ticket')}</button></div>
      <div class="table spaced">${rows.map((x) => `<a class="line wrap" href="${url({ t: x.id })}"><b class="muted">#${x.id}</b>
        <span class="grow"><b>${esc(x.subject)}</b><br><small class="muted">${t(`cat_${x.category}`)} · <bdi>${esc(x.display_name)}</bdi> · ${clock(x.updated_at)}</small></span>
        ${priorityChip(x.priority)}${statusChip(x.status)}</a>`).join('') || `<div class="empty">${icon('flag', 'big')}<p>${t('no_tickets')}</p></div>`}</div>`;
  }

  async function ticketView(box, id) {
    const x = await api(`/tickets/${id}`);
    const closed = x.status === 'closed';
    box.innerHTML = `<div class="ticket"><a class="chip" href="/dashboard?tab=tickets">${icon('x')}${t('all_back')}</a>
      <div class="panel"><div class="row between"><div class="row"><b class="muted">#${x.id}</b>${statusChip(x.status)}${priorityChip(x.priority)}<em class="chip">${t(`cat_${x.category}`)}</em></div>
        <button class="btn sm ${closed ? '' : 'danger'}" data-action="ticket-set" data-id="${x.id}" data-status="${closed ? 'open' : 'closed'}">${icon(closed ? 'history' : 'check')}${t(closed ? 'reopen' : 'close_ticket')}</button></div>
        <h2>${esc(x.subject)}</h2><p class="muted"><a href="/u/${esc(x.user_id)}"><bdi>${esc(x.display_name)}</bdi></a> · ${clock(x.created_at)}${x.assignee ? ` · ${t('assigned')}: <bdi>${esc(x.assignee)}</bdi>` : ''}</p>
        ${state.staff ? `<div class="row"><select data-ticket-priority="${x.id}" aria-label="${t('priority')}">${options(['low', 'normal', 'high'].map((p) => [p, `${t('priority')}: ${t(`pr_${p}`)}`]), x.priority)}</select>
          <button class="btn sm" data-action="ticket-assign" data-id="${x.id}" data-value="${x.assignee_id === state.me.id ? '' : '1'}">${icon('user-check')}${t(x.assignee_id === state.me.id ? 'unassign' : 'assign_me')}</button></div>` : ''}</div>
      <div id="ticket-messages">${x.messages.map((m) => `<div class="panel reply ${m.from_staff ? 'staff' : ''} ${m.internal ? 'internal' : ''}">
        <div class="row">${face(m.avatar_url, m.display_name)}<b><bdi>${esc(m.display_name)}</bdi></b>${m.from_staff ? `<em class="chip on">${icon('shield')}${t('team')}</em>` : ''}${m.internal ? `<em class="chip bad">${icon('lock')}${t('internal')}</em>` : ''}<small class="muted">${clock(m.created_at)}</small></div>
        <div class="text">${rich(m.body)}</div></div>`).join('')}</div>
      ${closed ? `<p class="muted">${t('e_ticket_closed')}</p>` : `<form class="panel form" data-form="ticket-reply" data-id="${x.id}">
        <label>${t('your_answer')}<textarea name="body" rows="4" maxlength="3000" required></textarea></label>
        <div class="row between">${state.staff ? `<label class="switch"><input type="checkbox" name="internal"><span></span>${t('internal_note')}</label>` : '<span></span>'}<button class="btn primary">${icon('send')}${t('send')}</button></div></form>`}</div>`;
    highlight(box);
  }

  /* ---------- live updates ---------- */

  let typingTimer;
  async function onEvent(event) {
    const tab = params().get('tab');
    if (location.pathname !== '/dashboard') return;
    if (tab === 'tickets' && event.type === 'ticket') {
      // Never redraw over a reply that is being typed.
      if (![...document.querySelectorAll('#view textarea')].some((el) => el.value)) await refresh();
      return;
    }
    if (tab !== 'chat') return;
    if (event.type === 'typing') {
      const box = $('#typing');
      if (box && event.room === chat.id) {
        box.textContent = `${event.name} ${t('is_typing')}`;
        clearTimeout(typingTimer);
        typingTimer = setTimeout(() => (box.textContent = ''), 3000);
      }
      return;
    }
    if (event.room === chat.id) {
      try {
        const could = chat.room?.can.send;
        await load();
        if (could !== chat.room.can.send && params().get('panel') !== 'info') return refresh();
        if ($('#typing')) $('#typing').textContent = '';
        paint();
      } catch {
        // Removed from the room, or it was deleted.
        chat = { id: null, room: null, items: [], more: false, reply: null };
        return go('/dashboard?tab=chat');
      }
    }
    await sidebar();
  }

  /* ---------- actions and forms ---------- */

  async function pickUser(title) {
    const form = await ask(title, `<input type="search" data-people placeholder="${t('search_people')}" autocomplete="off"><div class="people"></div>`);
    return form?.user;
  }

  let peopleTimer;
  document.addEventListener('input', (event) => {
    const el = event.target;
    if (el.matches('[data-people]')) {
      clearTimeout(peopleTimer);
      peopleTimer = setTimeout(() => attempt(async () => {
        const list = await api(`/people?q=${encodeURIComponent(el.value)}`);
        el.nextElementSibling.innerHTML = list.map((u) => `<label><input type="radio" name="user" value="${esc(u.user_id)}">${face(u.avatar_url, u.display_name)}<bdi>${esc(u.display_name)}</bdi><small class="muted" dir="ltr">@${esc(u.username)}</small></label>`).join('')
          || (el.value.length > 1 ? `<p class="muted">${t('empty_people')}</p>` : '');
      }), 250);
    }
    if (el.closest('[data-form="message"]')) {
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
      if (Date.now() - (chat.typed || 0) > 2500) {
        chat.typed = Date.now();
        api(`/chats/${chat.id}/typing`, { method: 'POST' }).catch(() => {});
      }
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.target.closest('[data-form="message"]')) {
      event.preventDefault();
      event.target.form.requestSubmit();
    }
  });
  document.addEventListener('change', (event) => {
    const id = event.target.dataset.ticketPriority;
    if (id) attempt(async () => {
      await api(`/tickets/${id}`, { method: 'PUT', body: { priority: event.target.value } });
      await refresh();
    });
  });

  const openRoom = async (path, body) => {
    const { id } = await api(path, { method: 'POST', body });
    go(chatUrl(id));
  };

  const actions = {
    async 'new-group'() {
      const form = await ask(t('new_group'), `<label>${t('group_name')}<input name="name" minlength="2" maxlength="50" required></label>
        <label>${t('f_desc')}<input name="description" maxlength="200"></label>
        <label>${t('f_vis')}<select name="visibility">${options([['private', t('private_group')], ['public', t('public_group')]])}</select></label>`, t('create'));
      if (form) await openRoom('/chats', form);
    },
    async 'new-dm'() {
      const user = await pickUser(t('new_dm'));
      if (user) await openRoom('/chats/dm', { user });
    },
    async message(el) {
      if (!state.me) return app.login();
      await openRoom('/chats/dm', { user: el.dataset.id });
    },
    'join-group': (el) => openRoom('/chats/join', { room: el.dataset.id }),
    async 'add-member'() {
      const user = await pickUser(t('add_member'));
      if (!user) return;
      await api(`/chats/${chat.id}/members`, { method: 'POST', body: { user } });
      toast(t('done'));
      await refresh();
    },
    async 'copy-invite'() {
      await navigator.clipboard.writeText(`${location.origin}/join/${chat.room.invite_code}`);
      toast(t('link_copied'));
    },
    async 'reset-invite'() {
      await api(`/chats/${chat.id}/invite`, { method: 'POST' });
      toast(t('done'));
      await refresh();
    },
    async member(el) {
      const { user, do: action, value } = el.dataset;
      if (['remove', 'ban', 'transfer'].includes(action) && !(await confirmIt(t(action === 'remove' ? 'kick' : action), t('are_you_sure'), t('confirm')))) return;
      await api(`/chats/${chat.id}/members/${user}`, { method: 'POST', body: { action, value } });
      await refresh();
    },
    async 'delete-group'() {
      if (!(await confirmIt(t('delete_group'), t('confirm_delete'), t('delete')))) return;
      await api(`/chats/${chat.id}`, { method: 'DELETE' });
      go('/dashboard?tab=chat');
    },
    async 'leave-group'() {
      if (!(await confirmIt(t('leave_group'), t('are_you_sure'), t('confirm')))) return;
      await api(`/chats/${chat.id}/leave`, { method: 'POST' });
      go('/dashboard?tab=chat');
    },
    reply(el) {
      chat.reply = chat.items.find((m) => m.id === Number(el.dataset.message));
      replyBar();
      $('[data-form="message"] textarea')?.focus();
    },
    'cancel-reply'() {
      chat.reply = null;
      replyBar();
    },
    async pin(el) {
      await api(`/chats/${chat.id}/pin`, { method: 'POST', body: { message: el.dataset.message } });
    },
    async unpin() {
      await api(`/chats/${chat.id}/pin`, { method: 'POST', body: {} });
    },
    async 'delete-message'(el) {
      if (!(await confirmIt(t('delete'), t('confirm_delete'), t('delete')))) return;
      await api(`/chats/${chat.id}/messages/${el.dataset.message}`, { method: 'DELETE' });
    },
    async older() {
      const page = await api(`/chats/${chat.id}/messages?before=${chat.items[0].id}`);
      chat.items = [...page.items, ...chat.items];
      chat.more = page.more;
      paint();
    },
    async 'new-ticket'() {
      const form = await ask(t('new_ticket'), `<label>${t('f_subject')}<input name="subject" minlength="3" maxlength="100" required></label>
        <label>${t('f_category')}<select name="category">${options(categories.map((c) => [c, t(`cat_${c}`)]))}</select></label>
        <label>${t('f_need')}<textarea name="body" rows="5" maxlength="3000" required></textarea></label>`, t('send'));
      if (!form) return;
      const { id } = await api('/tickets', { method: 'POST', body: form });
      go(`/dashboard?tab=tickets&t=${id}`);
    },
    async 'ticket-set'(el) {
      await api(`/tickets/${el.dataset.id}`, { method: 'PUT', body: { status: el.dataset.status } });
      await refresh();
    },
    async 'ticket-assign'(el) {
      await api(`/tickets/${el.dataset.id}`, { method: 'PUT', body: { assign: !!el.dataset.value } });
      await refresh();
    },
  };

  const forms = {
    async message(form) {
      const area = form.elements.body;
      const body = area.value.trim();
      if (!body) return;
      const reply = chat.reply?.id;
      area.value = '';
      area.style.height = 'auto';
      try {
        await api(`/chats/${chat.id}/messages`, { method: 'POST', body: { body, reply } });
      } catch (err) {
        area.value = body;
        throw err;
      }
      chat.reply = null;
      replyBar();
      await load();
      paint({ stick: true });
      await sidebar();
    },
    async group(form) {
      const data = new FormData(form);
      const perms = { member: {}, admin: {} };
      form.querySelectorAll('input[type=checkbox]').forEach((el) => {
        const [who, name] = el.name.split('.');
        perms[who][name] = el.checked;
      });
      await api(`/chats/${chat.id}`, { method: 'PUT', body: { name: data.get('name'), description: data.get('description'), visibility: data.get('visibility'), perms } });
      toast(t('profile_saved_short'));
      await refresh();
    },
    async 'ticket-reply'(form) {
      await api(`/tickets/${form.dataset.id}/messages`, { method: 'POST', body: { body: form.elements.body.value, internal: form.elements.internal?.checked } });
      await refresh();
    },
  };

  async function joinByCode(code) {
    if (!state.me) return app.needLogin();
    const { id } = await api('/chats/join', { method: 'POST', body: { code } });
    history.replaceState({}, '', chatUrl(id));
    await refresh();
  }

  return { chatView, ticketsView, actions, forms, onEvent, routes: [[/^\/join\/([\w-]+)$/, joinByCode]] };
}
