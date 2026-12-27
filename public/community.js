// Pages for code requests, collections and challenges.
import { t, lang } from './i18n.js';

export default function community(app) {
  const { state, view, $, api, esc, icon, ask, go, refresh, toast, login, needLogin, heading, grid, langIcon, langName, verified, date, num, options, languageOptions, highlight } = app;

  const author = (row) => `<a class="author" href="/u/${esc(row.author_id)}"><img src="${esc(row.avatar_url)}" alt=""><bdi>${esc(row.display_name)}</bdi></a>`;
  const empty = (iconName, text) => `<div class="empty">${icon(iconName, 'big')}<p>${text}</p></div>`;
  const solvedChip = (r) => (r.solution_id ? `<em class="chip on">${icon('circle-check-big')}${t('solved')}</em>` : `<em class="chip gold">${t('open')}</em>`);
  const mySnippets = async () => (await api(`/snippets?author=${encodeURIComponent(state.me.id)}&limit=30`)).items;
  const confirmDelete = () => ask(t('delete'), `<p>${t('confirm_delete')}</p>`, t('delete'), true);

  async function requests() {
    const status = new URLSearchParams(location.search).get('status') || '';
    const rows = await api(`/requests?status=${encodeURIComponent(status)}`);
    view.innerHTML = `<section class="narrow">${heading(t('requests'), 'circle-question-mark', `<button class="btn primary" data-action="new-request">${icon('plus')}${t('new_request')}</button>`)}
      <p class="muted">${t('requests_intro')}</p>
      <div class="tabs">${[['', 'all'], ['open', 'open'], ['solved', 'solved']].map(([k, label]) => `<a href="/requests${k ? `?status=${k}` : ''}" class="${status === k ? 'active' : ''}">${t(label)}</a>`).join('')}</div>
      <div class="table">${rows.map((r) => `<a class="line wrap" href="/r/${r.id}">${langIcon(r.language)}
        <span class="grow"><b>${esc(r.title)}</b><br><small class="muted"><bdi>${esc(r.display_name)}</bdi> · ${date(r.created_at)}</small></span>
        ${solvedChip(r)}<span class="counts">${icon('messages-square')}${num(r.answers)}</span></a>`).join('') || empty('circle-question-mark', t('no_requests'))}</div></section>`;
  }

  async function request(id) {
    const r = await api(`/requests/${id}`);
    const me = state.me;
    const own = me && (me.id === r.author_id || state.staff);
    const mine = me ? await mySnippets() : [];
    const answers = [...r.list].sort((a, b) => (b.id === r.solution_id) - (a.id === r.solution_id));
    view.innerHTML = `<section class="narrow">
      <div class="panel"><div class="row between"><div class="row">${langIcon(r.language)}<span>${esc(langName(r.language))}</span>${solvedChip(r)}</div>
        ${own ? `<button class="btn sm danger" data-action="delete-request" data-id="${r.id}">${icon('trash-2')}${t('delete')}</button>` : ''}</div>
        <h1>${esc(r.title)}</h1><p class="desc">${esc(r.body)}</p><div class="row">${author(r)}<span class="muted">${date(r.created_at)}</span></div></div>
      ${heading(`${t('answers')} (${answers.length})`, 'messages-square')}
      <div class="table">${answers.map((a) => `<div class="panel answer ${a.id === r.solution_id ? 'best' : ''}">
        <div class="row between"><div class="row">${author(a)}<span class="muted">${date(a.created_at)}</span></div>
          ${a.id === r.solution_id ? `<em class="chip on">${icon('circle-check-big')}${t('solution')}</em>` : own ? `<button class="btn sm" data-action="solve" data-id="${r.id}" data-answer="${a.id}">${icon('check')}${t('mark_solution')}</button>` : ''}</div>
        <p class="desc">${esc(a.body)}</p>
        ${a.snippet_title ? `<a class="chip" href="/s/${esc(a.snippet_id)}">${icon('file-code')}${esc(a.snippet_title)}</a>` : ''}</div>`).join('') || `<p class="muted">${t('no_answers')}</p>`}</div>
      ${me ? `<form class="panel form" data-form="answer" data-id="${r.id}"><label>${t('your_answer')}<textarea name="body" rows="3" maxlength="2000" required></textarea></label>
        <label>${t('attach')}<select name="snippet"><option value="">${t('none')}</option>${options(mine.map((s) => [s.id, s.title]))}</select></label>
        <div class="row end"><button class="btn primary">${icon('send')}${t('send')}</button></div></form>`
        : `<button class="btn discord" data-action="login">${icon('log-in')}${t('login')}</button>`}
    </section>`;
  }

  async function challenges() {
    const rows = await api('/challenges');
    const details = await Promise.all(rows.slice(0, 6).map((c) => api(`/challenges/${c.id}`)));
    const owner = state.me?.is_owner;
    view.innerHTML = `<section class="narrow">${heading(t('challenges'), 'target')}<p class="muted">${t('challenges_intro')}</p>
      ${details.map((c) => `<div class="panel challenge ${c.active ? 'live' : ''}">
        <div class="row between"><div class="row">${c.active ? `<em class="chip on">${icon('flame')}${t('running')}</em>` : `<em class="chip">${t('ended')}</em>`}
          ${c.language ? `<em class="chip">${langIcon(c.language)}${esc(langName(c.language))}</em>` : ''}<span class="muted">${t('ends_at')} ${date(c.ends_at)}</span></div>
          ${owner ? `<button class="icon-btn" data-action="delete-challenge" data-id="${c.id}" aria-label="${t('delete')}">${icon('trash-2')}</button>` : ''}</div>
        <h3>${esc(c.title)}</h3><p class="desc">${esc(c.description)}</p>
        ${c.list.length ? `<div class="table">${c.list.map((x, i) => `<div class="line wrap"><b class="rank">${i + 1}</b>${langIcon(x.language)}
          <a class="grow" href="/s/${esc(x.snippet_id)}">${esc(x.title)}</a>${author(x)}<span class="counts">${icon('heart')}${num(x.likes)}</span></div>`).join('')}</div>` : `<p class="muted">${t('no_entries')}</p>`}
        ${c.active ? `<div class="row end"><button class="btn primary" data-action="enter" data-id="${c.id}" data-language="${esc(c.language || '')}">${icon('target')}${t('enter')}</button></div>` : ''}
      </div>`).join('') || empty('target', t('no_challenges'))}
      ${owner ? `<form class="panel form" data-form="challenge">${heading(t('new_challenge'), 'plus')}
        <label>${t('f_title')}<input name="title" minlength="3" maxlength="100" required></label>
        <label>${t('f_task')}<textarea name="description" rows="3" maxlength="1000" required></textarea></label>
        <div class="cols"><label>${t('f_days')}<input type="number" name="days" min="1" max="60" value="7"></label>
          <label>${t('f_lang')}<select name="language"><option value="">${t('all_languages')}</option>${languageOptions()}</select></label></div>
        <div class="row end"><button class="btn primary">${icon('target')}${t('start')}</button></div></form>` : ''}
    </section>`;
  }

  async function collection(id) {
    const c = await api(`/collections/${id}`);
    const own = state.me && (state.me.id === c.owner_id || state.staff);
    view.innerHTML = `<section>${heading(c.name, 'folder', own ? `<button class="btn sm danger" data-action="delete-collection" data-id="${c.id}">${icon('trash-2')}${t('delete')}</button>` : '')}
      <p class="muted">${t('by')} <a href="/u/${esc(c.owner_id)}"><bdi>${esc(c.owner_name)}</bdi></a>${c.description ? ` · ${esc(c.description)}` : ''}</p>
      ${grid(c.items)}
      ${own && c.items.length ? `<div class="panel">${heading(t('manage'), 'sliders-horizontal')}<div class="table">${c.items.map((s) => `<div class="line">${langIcon(s.language)}<span class="grow">${esc(s.title)}</span>
        <button class="icon-btn" data-action="uncollect" data-id="${c.id}" data-snippet="${esc(s.id)}" aria-label="${t('remove')}">${icon('x')}</button></div>`).join('')}</div></div>` : ''}
    </section>`;
    highlight();
  }

  const collectionList = (rows) =>
    rows.length
      ? `<div class="folders">${rows.map((c) => `<a class="line" href="/c/${c.id}">${icon('folder')}<span class="grow">${esc(c.name)}</span><span class="counts">${num(c.size)} ${t('snippets')}</span></a>`).join('')}</div>`
      : `<p class="muted">${t('no_collections')}</p>`;

  const levelBar = (l) => `<div class="level"><b>${icon('trending-up')}${t('level')} ${l.level}</b>
    <div class="meter"><i style="width:${Math.round(((l.xp - l.floor) / (l.next - l.floor)) * 100)}%"></i></div>
    <small class="muted" dir="ltr">${num(l.xp)} / ${num(l.next)} XP</small></div>`;

  const actions = {
    async 'new-request'() {
      if (!state.me) return login();
      const form = await ask(t('new_request'), `<label>${t('f_title')}<input name="title" minlength="3" maxlength="120" required></label>
        <label>${t('f_lang')}<select name="language">${languageOptions('javascript')}</select></label>
        <label>${t('f_need')}<textarea name="body" rows="5" maxlength="1500" required></textarea></label>`, t('submit'));
      if (!form) return;
      const { id } = await api('/requests', { method: 'POST', body: form });
      go(`/r/${id}`);
    },
    async solve(el) {
      await api(`/requests/${el.dataset.id}/solve`, { method: 'POST', body: { answer: el.dataset.answer } });
      await refresh();
    },
    async 'delete-request'(el) {
      if (!(await confirmDelete())) return;
      await api(`/requests/${el.dataset.id}`, { method: 'DELETE' });
      go('/requests');
    },
    async enter(el) {
      if (!state.me) return login();
      const list = (await mySnippets()).filter((s) => s.visibility === 'public' && (!el.dataset.language || s.language === el.dataset.language));
      if (!list.length) return toast(t('e_entry_invalid'), true);
      const form = await ask(t('enter'), `<label>${t('pick_snippet')}<select name="snippet">${options(list.map((s) => [s.id, s.title]))}</select></label>`);
      if (!form) return;
      await api(`/challenges/${el.dataset.id}/enter`, { method: 'POST', body: form });
      toast(t('entered'));
      await refresh();
    },
    async 'delete-challenge'(el) {
      if (!(await confirmDelete())) return;
      await api(`/challenges/${el.dataset.id}`, { method: 'DELETE' });
      await refresh();
    },
    async collect(el) {
      if (!state.me) return login();
      const mine = await api(`/users/${state.me.id}/collections`);
      const form = await ask(t('collect'), `${mine.length ? `<label>${t('collection')}<select name="collection">${options(mine.map((c) => [c.id, c.name]))}</select></label>` : ''}
        <label>${t(mine.length ? 'or_new_collection' : 'new_collection')}<input name="name" minlength="2" maxlength="60" ${mine.length ? '' : 'required'}></label>`, t('save'));
      if (!form) return;
      const target = form.name ? (await api('/collections', { method: 'POST', body: { name: form.name } })).id : form.collection;
      if (!target) return;
      await api(`/collections/${target}/items`, { method: 'POST', body: { snippet: el.dataset.id } });
      toast(t('done'));
    },
    async uncollect(el) {
      await api(`/collections/${el.dataset.id}/items`, { method: 'POST', body: { snippet: el.dataset.snippet, add: false } });
      await refresh();
    },
    async 'delete-collection'(el) {
      if (!(await confirmDelete())) return;
      await api(`/collections/${el.dataset.id}`, { method: 'DELETE' });
      go('/dashboard?tab=collections');
    },
    async random() {
      const { id } = await api('/random');
      go(`/s/${id}`);
    },
  };

  const forms = {
    async answer(form) {
      await api(`/requests/${form.dataset.id}/answers`, { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      await refresh();
    },
    async challenge(form) {
      if (!state.me) return needLogin();
      await api('/challenges', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      toast(t('done'));
      await refresh();
    },
  };

  const routes = [
    [/^\/requests$/, requests], [/^\/r\/(\d+)$/, request], [/^\/challenges$/, challenges], [/^\/c\/(\d+)$/, collection],
  ];

  return { routes, actions, forms, collectionList, levelBar };
}
