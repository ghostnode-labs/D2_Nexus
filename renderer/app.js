'use strict';
/* D2 Nexus – Oberfläche. Kein Inline-JS (CSP): alle Klicks laufen über data-act. */
(function () {
    const $ = s => document.querySelector(s);
    const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const img = p => p ? (p.startsWith('http') ? p : 'https://www.bungie.net' + p) : '';
    const num = n => Number(n || 0).toLocaleString('de-DE');
    const dt = s => s ? new Date(s).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '–';
    const ago = s => { if (!s) return '–'; const m = Math.round((Date.now() - Date.parse(s)) / 60000); if (m < 60) return 'vor ' + m + ' min'; const h = Math.round(m / 60); if (h < 48) return 'vor ' + h + ' h'; return 'vor ' + Math.round(h / 24) + ' Tagen'; };
    const dur = sec => { const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return h ? h + ' h ' + m + ' min' : m + ' min'; };
    const until = s => { const ms = Date.parse(s) - Date.now(); if (ms <= 0) return 'jetzt'; const d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000), m = Math.floor(ms % 3600000 / 60000); return (d ? d + ' T ' : '') + h + ' h ' + m + ' min'; };

    let dragId = null;
    const S = { page: 'home', settings: null, me: null, chars: null, inv: null, tags: { tags: {}, notes: {}, list: [] }, sel: null, search: '', cache: {}, busy: false };
    const CLASS_NAMES = ['Titan', 'Jäger', 'Warlock', 'Alle'];
    const B = { kinetic: 1498876634, energy: 2465295065, power: 953998645, helmet: 3448274439, gauntlets: 3551918588, chest: 14239492, legs: 20886954, classItem: 1585787867, ghost: 4023194814, sparrow: 2025709351, ship: 284967655, subclass: 3284755031, emblem: 4274335291, postmaster: 215593132, vault: 138197802, consumables: 1469714392, modifications: 3313201758 };
    const ROWS = [
        ['Kinetisch', B.kinetic], ['Energie', B.energy], ['Schwer', B.power],
        ['Helm', B.helmet], ['Handschuhe', B.gauntlets], ['Brust', B.chest], ['Beine', B.legs], ['Klassen-Gegenstand', B.classItem],
        ['Geist', B.ghost], ['Sparrow', B.sparrow], ['Schiff', B.ship]
    ];

    const NAV = [
        ['Start', [['home', '🏠', 'Übersicht']]],
        ['Ausrüstung', [['inventory', '🎒', 'Inventar'], ['loadouts', '🧩', 'Loadouts'], ['optimizer', '📐', 'Rüstungs-Optimierer'], ['vaultclean', '🧹', 'Tresor aufräumen'], ['vaultstats', '📦', 'Tresor-Statistik'], ['exotics', '💠', 'Exotics'], ['compare', '⚖', 'Vergleich'], ['perks', '🔍', 'Perk-Suche'], ['tagged', '🏷', 'Tags & Notizen']]],
        ['Fortschritt', [['weekly', '📅', 'Woche & Meilensteine'], ['checklist', '✅', 'Wochen-Checkliste'], ['raids', '🏰', 'Raids & Dungeons'], ['season', '🌟', 'Saison'], ['triumphs', '🏆', 'Triumphe & Titel'], ['collections', '📚', 'Sammlungen'], ['gaps', '🧭', 'Sammlungs-Lücken'], ['near', '🎯', 'Fast geschafft'], ['pursuits', '📜', 'Kopfgelder & Quests'], ['reputation', '🎖', 'Ruf-Ränge'], ['power', '✦', 'Höchstes Licht']]],
        ['Welt', [['vendors', '🛒', 'Händler'], ['xur', '👁', 'Xûr']]],
        ['Gemeinschaft', [['clan', '🛡', 'Clan'], ['friends', '👥', 'Freunde'], ['search', '🔎', 'Spielersuche']]],
        ['Statistik', [['activities', '📜', 'Aktivitäten'], ['insights', '📈', 'Auswertung'], ['weapons', '🔫', 'Waffen-Nutzung'], ['stats', '📊', 'Statistik']]],
        ['Mehr', [['db', '🗃', 'Waffen-Datenbank'], ['plugins', '🧩', 'Plugins & Marktplatz'], ['card', '🪪', 'Hüter-Karte'], ['news', '📰', 'News'], ['settings', '⚙', 'Einstellungen']]]
    ];
    const NEED_LOGIN = new Set(['inventory', 'loadouts', 'optimizer', 'vaultclean', 'season', 'triumphs', 'collections', 'vendors', 'clan', 'friends', 'activities', 'stats', 'raids', 'card', 'vaultstats', 'exotics', 'perks', 'tagged', 'gaps', 'near', 'pursuits', 'reputation', 'power', 'insights', 'weapons']);

    /* ---------- Spielereien: Geist-Sprüche & Farbschemata ---------- */
    const GHOST = [
        'Hüter, dein Tresor ist kein Museum. Na ja … fast.', 'Ich habe nachgezählt: Du hast schon wieder zu viele Handfeuerwaffen.',
        'Kleiner Tipp: Sperr deine Lieblingswaffe, bevor du zerlegst.', 'Der Reset kommt dienstags. Ich zähle mit.',
        'Glimmer ist auch nur Glanz mit Zahlen.', 'Wenn du mich fragst: Der Raid geht heute noch.',
        'Ich habe deine Rüstung durchgerechnet. Sie mag dich.', 'Postmeister voll? Ich sag ja nur.',
        'Licht ist nicht alles. Aber es hilft.', 'Neue Woche, neue Rotation, neues Glück.',
        'Ich bin nur ein kleiner Geist – aber mit großem Inventar-Wissen.', 'Freitag ist Händler-Tag. Ich hab ein Auge drauf.',
        'Du hast heute schon eine Kugel geworfen? Gut so.', 'Doppelte Waffen? Ich markiere sie gern für dich.',
        'Klick mich ruhig noch mal an. Ich hab Zeit.'
    ];
    let ghostI = Math.floor(Math.random() * GHOST.length);
    function ghostSay(next) { if (next) ghostI = (ghostI + 1 + Math.floor(Math.random() * (GHOST.length - 1))) % GHOST.length; const g = document.getElementById('ghost'); if (g) g.textContent = GHOST[ghostI]; }
    const THEMES = [['nexus', 'Nexus (Cyan)'], ['solar', 'Solar'], ['arc', 'Arkus'], ['void', 'Leere'], ['stasis', 'Stasis'], ['strand', 'Strang'], ['prism', 'Prisma'], ['warm', 'Warm (hell)']];
    function applyTheme(t) { const v = THEMES.some(x => x[0] === t) ? t : 'nexus'; document.documentElement.dataset.theme = v; try { localStorage.setItem('d2n-theme', v); } catch (e) { /* ohne Speicher */ } }
    const dailyReset = () => { const n = new Date(); const d = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate(), 17)); if (d <= n) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString(); };

    async function api(name, ...args) {
        const r = await window.d2.call(name, ...args);
        if (!r || !r.ok) { const e = new Error(r && r.error || 'Fehler'); e.code = r && r.code; throw e; }
        return r.data;
    }
    function toast(msg, err) {
        const t = document.createElement('div'); t.className = 't' + (err ? ' err' : ''); t.textContent = msg;
        $('#toast').appendChild(t); setTimeout(() => t.remove(), err ? 7000 : 3500);
    }
    const view = html => { $('#view').innerHTML = html; };
    const loading = (t = 'Lade …') => view('<div class="loading">' + esc(t) + '</div>');
    const failed = e => {
        if (e.code === 'login') return view('<div class="panel empty"><p>' + esc(e.message) + '</p><button class="btn" data-act="login">Mit Bungie anmelden</button></div>');
        if (e.code === 'config') return view('<div class="panel empty"><p>' + esc(e.message) + '</p><button class="btn" data-act="go" data-p="settings">Zu den Einstellungen</button></div>');
        view('<div class="panel empty"><p class="bad">' + esc(e.message) + '</p><button class="btn ghost" data-act="reload">Erneut versuchen</button></div>');
    };

    /* ---------- Navigation ---------- */
    function renderNav() {
        $('#nav').innerHTML = NAV.map(([sec, items]) => '<div class="nav-sec">' + esc(sec) + '</div>' + items.map(([k, ic, n]) => '<div class="nav-i' + (S.page === k ? ' on' : '') + '" role="button" tabindex="0"' + (S.page === k ? ' aria-current="page"' : '') + ' data-act="go" data-p="' + k + '" data-tip="' + esc(NAV_TIPS[k] || '') + '"><span class="ic">' + ic + '</span>' + esc(n) + '</div>').join('')).join('');
        const m = S.me;
        const em = S.emblem;
        $('#me').classList.toggle('has-emblem', !!(m && em && em.bg));
        $('#me').style.backgroundImage = m && em && em.bg ? 'url(\'' + img(em.bg).replace(/'/g, '') + '\')' : '';
        $('#me').innerHTML = m ? '<div class="acc">' + (em && em.icon ? '<img src="' + esc(img(em.icon)) + '" alt="" title="' + esc(em.name || 'Abzeichen') + '">' : m.avatar ? '<img src="' + esc(img(m.avatar)) + '" alt="">' : '') + '<div><div class="n">' + esc(m.displayName) + '</div><div class="s">' + esc(m.bungieName) + '</div></div></div>'
            : (S.settings && S.settings.hasApiKey ? '<button class="btn" data-act="login" style="width:100%">Mit Bungie anmelden</button>' : '<div class="s muted small">Noch nicht eingerichtet</div>');
    }
    /** Abzeichen des zuletzt gespielten Charakters = Profilbild + Banner */
    function setEmblem(ch) {
        const c = ch && ch.characters && ch.characters[0];
        S.emblem = c && c.emblem ? { icon: c.emblem, bg: c.emblemBg, color: c.emblemColor, name: c.className } : null;
    }
    const newsFallback = () => S.emblem && S.emblem.bg ? ', url(\'' + img(S.emblem.bg).replace(/'/g, '') + '\')' : '';
    const NAV_TIPS = {
        home: 'Charaktere, Konto, Woche und News auf einen Blick', inventory: 'Alle Waffen & Rüstungen – ziehen zum Verschieben, Shift zum Ausrüsten',
        loadouts: 'Eigene und Spiel-Loadouts, Zufalls-Loadout 🎲', optimizer: 'Beste Rüstungs-Kombination für deine Wunschwerte',
        vaultclean: 'Doppelte und schwache Teile finden', weekly: 'Rotation, Meilensteine und dein Wochen-Fortschritt',
        checklist: 'Eigene Wochenliste – leert sich beim Reset', raids: 'Wie oft du welchen Raid/Dungeon geschafft hast',
        season: 'Saison-Rang und Fortschritt', triumphs: 'Triumph-Punkte, Siegel und Titel', collections: 'Was du schon gesammelt hast',
        vendors: 'Alle Händler mit Angeboten und Preisen', xur: 'Was Xûr diese Woche verkauft', clan: 'Clan-Mitglieder und wer gerade online ist',
        friends: 'Deine Bungie-Freunde', search: 'Andere Hüter per Bungie-Name finden', activities: 'Verlauf mit Spielberichten',
        stats: 'Lebenslange PvE/PvP-Statistik', db: 'Alle Waffen & Rüstungen mit möglichen Perks, Werten und empfohlenen Rolls', plugins: 'Erweiterungen installieren – gemeinsamer Marktplatz mit VRC Nexus', card: 'Teilbares Bild mit deinen Eckdaten', news: 'Neuigkeiten von Bungie', settings: 'Bungie-App, Updates, System und mehr',
        vaultstats: 'Wie voll der Tresor ist und was drin liegt', exotics: 'Alle Exotics je Klasse – was du hast und was fehlt', compare: 'Bis zu 4 Waffen nebeneinander vergleichen',
        perks: 'Welche deiner Waffen einen bestimmten Perk haben', tagged: 'Alle Gegenstände mit Tag oder Notiz', gaps: 'Was in den Sammlungen fehlt – nach Herkunft',
        near: 'Triumphe kurz vor dem Ziel und abholbereite Belohnungen', pursuits: 'Kopfgelder und Quests mit Fortschritt und Ablaufzeit', reputation: 'Ruf-Ränge bei den Händlern',
        power: 'Stärkster Gegenstand je Fach und mögliches Basis-Licht', insights: 'Auswertung deines Aktivitäts-Verlaufs, Wochenvergleich, CSV', weapons: 'Mit welchen Waffen du am meisten erledigt hast'
    };
    const titleOf = p => { if (p === 'player') return ['Gemeinschaft', S.player && S.player.name ? S.player.name : 'Hüter-Profil']; for (const [sec, items] of NAV) for (const [k, , n] of items) if (k === p) return [sec, n]; return ['', p]; };
    async function go(p) {
        S.page = p; closeDetail();
        const [sec, n] = titleOf(p);
        $('#crumb').textContent = 'D2 NEXUS // ' + sec.toUpperCase(); $('#title').textContent = n;
        $('#search').style.visibility = ['inventory', 'vaultclean'].includes(p) ? 'visible' : 'hidden';
        renderNav();
        if (NEED_LOGIN.has(p) && !S.settings.loggedIn) return failed(Object.assign(new Error(S.settings.hasApiKey ? 'Für diese Seite bitte mit Bungie anmelden.' : 'Zuerst API-Key und OAuth-Client-ID eintragen.'), { code: S.settings.hasApiKey ? 'login' : 'config' }));
        try { await (PAGES[p] || PAGES.home)(p === 'settings' && !S.settings.hasApiKey); } catch (e) { failed(e); }
    }

    /* ---------- Startseite ---------- */
    const PAGES = {};
    PAGES.home = async () => {
        if (!S.settings.hasApiKey) return PAGES.settings(true);
        loading();
        const h = await api('home');
        if (h.profile && !h.profile.error) { S.chars = h.profile; S.me = h.profile.account; setEmblem(h.profile); renderNav(); }
        let out = '';
        if (h.alerts && h.alerts.alerts && h.alerts.alerts.length) out += '<div class="panel" style="margin-bottom:14px;border-color:var(--warn)"><div class="ptitle">// Hinweise von Bungie</div>' + h.alerts.alerts.map(a => '<div>' + esc(a.html.replace(/<[^>]+>/g, '')) + '</div>').join('') + '</div>';
        if (h.profile && !h.profile.error) out += charsHtml(h.profile.characters, false) + '<div id="home-post"></div>';
        else if (!h.loggedIn) out += '<div class="panel" style="margin-bottom:14px"><div class="row" style="justify-content:space-between"><div><b>Nicht angemeldet.</b> <span class="muted">Ohne Anmeldung siehst du Woche, Händler-Rotation und News.</span></div><button class="btn" data-act="login">Mit Bungie anmelden</button></div></div>';
        out += '<div class="grid sm" style="margin-bottom:14px"><div class="panel"><div class="ptitle">// Täglicher Reset</div><div class="big" data-count="' + esc(dailyReset()) + '">' + esc(until(dailyReset())) + '</div></div>'
            + (h.milestones && h.milestones.resetAt ? '<div class="panel"><div class="ptitle">// Wochen-Reset</div><div class="big" data-count="' + esc(h.milestones.resetAt) + '">' + esc(until(h.milestones.resetAt)) + '</div></div>' : '')
            + '<div class="panel"><div class="ptitle">// Wochen-Checkliste</div><div id="home-check" class="muted small">…</div></div></div>';
        out += '<div class="grid">';
        if (h.profile && !h.profile.error) {
            const p = h.profile;
            out += '<div class="panel"><div class="ptitle">// Konto</div>'
                + kv('Hüter-Rang', p.guardianRank + ' (höchster ' + p.lifetimeGuardianRank + ')') + kv('Spielzeit gesamt', dur(p.minutesTotal * 60))
                + (h.season && h.season.season ? kv('Saison', h.season.season.name) + kv('Saison-Rang', h.season.rank) + (h.season.progress ? '<div class="bar" style="margin:6px 0"><i style="width:' + Math.round(h.season.progress.into / Math.max(1, h.season.progress.next) * 100) + '%"></i></div>' : '') : '')
                + '<div class="ptitle" style="margin-top:12px">// Währungen</div>' + p.currencies.slice(0, 8).map(c => '<div class="kv"><span>' + (c.icon ? '<img src="' + esc(img(c.icon)) + '" style="width:16px;vertical-align:-3px"> ' : '') + esc(c.name) + '</span><b>' + num(c.qty) + '</b></div>').join('') + '</div>';
        }
        if (h.milestones && !h.milestones.error) {
            out += '<div class="panel"><div class="ptitle">// Diese Woche <span class="muted small">Reset in ' + esc(until(h.milestones.resetAt)) + '</span></div><div class="list">'
                + h.milestones.milestones.slice(0, 10).map(m => '<div class="li">' + (m.icon ? '<img src="' + esc(img(m.icon)) + '" alt="">' : '') + '<div class="grow"><div class="n">' + esc(m.name) + '</div><div class="muted small">' + esc(m.activities.map(a => a.name).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join(' · ') || m.desc.slice(0, 80)) + '</div></div></div>').join('') + '</div></div>';
        }
        if (h.news && !h.news.error) out += '<div class="panel"><div class="ptitle">// Neuigkeiten</div><div class="list">' + h.news.articles.slice(0, 6).map(n => '<div class="li" style="cursor:pointer" data-act="open" data-url="' + esc(n.link) + '">' + (n.image ? '<img src="' + esc(img(n.image)) + '" style="width:64px;height:36px;object-fit:cover">' : '') + '<div class="grow"><div class="n">' + esc(n.title) + '</div><div class="muted small">' + esc(dt(n.date)) + '</div></div></div>').join('') + '</div></div>';
        out += '</div>';
        view(out);
        homePostmaster();
        api('checklist').then(c => { const el = $('#home-check'); if (el) el.innerHTML = '<div class="big">' + c.done.length + ' / ' + c.items.length + '</div><div class="bar" style="margin-top:6px"><i style="width:' + Math.round(c.done.length / Math.max(1, c.items.length) * 100) + '%"></i></div><a href="#" data-act="go" data-p="checklist" class="small">öffnen</a>'; }).catch(() => {});
    };
    const kv = (k, v) => '<div class="kv"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>';
    function charsHtml(chars, drop) {
        return '<div class="chars">' + chars.map(c => '<div class="char' + '" ' + (drop ? 'data-drop="' + esc(c.id) + '"' : '') + ' style="background-image:url(\'' + esc(img(c.emblemBg)) + '\')"><div><div class="cn">' + esc(c.className) + (c.titleName ? ' <span class="small" style="color:var(--gold)">„' + esc(c.titleName) + '“</span>' : '') + '</div><div class="cs">' + esc(c.race) + (c.activity && c.activity.name ? ' · ▶ ' + esc(c.activity.name) : ' · ' + esc(ago(c.lastPlayed))) + '</div></div><div class="pl" data-tip="Licht-Level (Durchschnitt der besten Ausrüstung)">✦' + esc(c.light) + '</div></div>').join('') + '</div>';
    }

    /* ---------- Inventar ---------- */
    async function loadInv(force) {
        const [chars, inv, tags] = await Promise.all([api('characters', !!force), api('inventory', !!force), api('tags')]);
        S.chars = chars; S.me = chars.account; S.inv = inv; S.tags = tags; setEmblem(chars); renderNav();
    }
    function itemTile(i, opts = {}) {
        const tag = S.tags.tags[i.id];
        const TAG_IC = { favorit: '★', behalten: '✔', pvp: '⚔', pve: '🛡', zerlegen: '✖', archiv: '🗄' };
        return '<div class="it t' + (i.tier || 5) + (i.roll && i.roll.kind === 'god' ? ' god' : '') + (i.equipped && opts.big ? ' eq' : '') + (i.masterwork ? ' mw' : '') + (opts.dim ? ' dim' : '') + (S.sel === i.id ? ' sel' : '') + '" draggable="' + (i.transferable ? 'true' : 'false') + '" data-act="item" data-id="' + esc(i.id) + '" data-hash="' + i.hash + '" title="' + esc(i.name + (i.power ? ' · ' + i.power : '') + (i.type ? ' · ' + i.type : '')) + '" style="background-image:url(\'' + esc(img(i.icon)) + '\')">'
            + (i.wm ? '<div class="wm" style="background-image:url(\'' + esc(img(i.wm)) + '\')"></div>' : '')
            + (i.power ? '<span class="pw">' + i.power + '</span>' : (i.qty > 1 ? '<span class="qty">' + i.qty + '</span>' : ''))
            + (i.locked ? '<span class="lk">🔒</span>' : '') + (tag ? '<span class="tg">' + (TAG_IC[tag] || '•') + '</span>' : '')
            + (i.roll ? '<span class="gr" title="' + esc(i.roll.why) + '">' + (i.roll.kind === 'god' ? '⭐' : '◆') + '</span>' : '') + '</div>';
    }
    PAGES.inventory = async () => {
        if (!S.inv) { loading('Inventar wird geladen … (beim ersten Mal lädt das Manifest, das dauert etwas)'); await loadInv(); }
        renderInventory();
    };
    function renderInventory() {
        const inv = S.inv, chars = S.chars.characters;
        const match = window.D2Filter.compile(S.search, { tags: S.tags.tags, notes: S.tags.notes, dupes: window.D2Filter.dupes(inv.items) });
        const cols = chars.length + 1;
        const tpl = 'grid-template-columns: repeat(' + chars.length + ', minmax(190px, 1fr)) minmax(320px, 2fr)';
        let out = '<div class="row" style="justify-content:flex-end;margin-bottom:8px"><span class="muted small">' + inv.items.filter(i => i.id && match(i)).length + ' Treffer</span>' + (S.compare ? '<span class="tag on">Vergleich: ' + esc(S.compare.name) + ' <a href="#" data-act="cmp-clear">✕</a></span>' : '') + '<button class="btn ghost small" data-act="csv" data-tip="Ganzes Inventar mit Tags, Notizen und Perks als Tabelle (Excel, LibreOffice)">⇩ Als CSV exportieren</button><button class="btn ghost small" data-act="help">⌨ Tastenkürzel</button></div>';
        out += charsHtml(chars, true);
        const post = chars.map(c => inv.items.filter(i => i.owner === c.id && i.location === B.postmaster));
        if (post.some(p => p.length)) out += '<div class="panel" style="margin-bottom:12px"><div class="ptitle">// Postmeister</div><div class="inv-head" style="' + tpl + '">' + post.map((p, k) => '<div class="inv-col"><div class="items">' + p.map(i => itemTile(i, { dim: !match(i) })).join('') + '</div>' + (p.length ? '<button class="btn ghost small" style="margin-top:6px" data-act="pull" data-c="' + esc(chars[k].id) + '">Alles abholen (' + p.length + ')</button>' : '') + '</div>').join('') + '<div></div></div></div>';
        out += '<div class="inv"><div class="inv-head" style="' + tpl + '">' + chars.map(c => '<div class="muted small">' + esc(c.className) + '</div>').join('') + '<div class="muted small">Tresor (' + inv.vaultCount + ' / 700)</div></div>';
        for (const [label, b] of ROWS) {
            out += '<div class="inv-row" style="' + tpl + '">';
            for (const c of chars) {
                const here = inv.items.filter(i => i.owner === c.id && i.bucket === b && i.location !== B.postmaster);
                const eq = here.find(i => i.equipped);
                out += '<div class="inv-col" data-drop="' + esc(c.id) + '" data-b="' + b + '"><h4>' + esc(label) + '</h4>' + (eq ? '<div class="equipped-slot">' + itemTile(eq, { big: true, dim: !match(eq) }) + '</div>' : '')
                    + '<div class="items">' + here.filter(i => !i.equipped).sort(sortItems).map(i => itemTile(i, { dim: !match(i) })).join('') + '</div></div>';
            }
            const v = inv.items.filter(i => i.owner === 'vault' && i.bucket === b).sort(sortItems);
            out += '<div class="inv-col" data-drop="vault" data-b="' + b + '"><h4>' + esc(label) + ' · ' + v.length + '</h4><div class="items">' + v.map(i => itemTile(i, { dim: !match(i) })).join('') + '</div></div></div>';
        }
        const other = inv.items.filter(i => i.owner === 'vault' && !ROWS.some(r => r[1] === i.bucket));
        if (other.length) out += '<div class="inv-row" style="' + tpl + '">' + chars.map(() => '<div></div>').join('') + '<div class="inv-col"><h4>Sonstiges im Tresor · ' + other.length + '</h4><div class="items">' + other.sort(sortItems).map(i => itemTile(i, { dim: !match(i) })).join('') + '</div></div></div>';
        out += '</div>';
        void cols;
        view(out);
    }
    const sortItems = (a, b) => (b.tier - a.tier) || (b.power - a.power) || a.name.localeCompare(b.name);

    /* ---------- Gegenstand-Detail ---------- */
    function closeDetail() { $('#detail').hidden = true; S.sel = null; }
    async function openItem(id) {
        const i = S.inv && S.inv.items.find(x => x.id === id);
        if (!i) return;
        S.sel = id;
        const chars = S.chars.characters;
        const owner = i.owner === 'vault' ? 'Tresor' : (chars.find(c => c.id === i.owner) || {}).className;
        const statNames = S.inv.statNames || {};
        let h = '<div class="dt-head t' + i.tier + '"><button class="x" data-act="close" aria-label="Schließen">✕</button><h3>' + esc(i.name) + '</h3><div class="small">' + esc(i.type) + ' · ' + esc(i.tierName) + (i.damageName ? ' · ' + esc(i.damageName) : '') + '</div>'
            + (i.power ? '<div style="font-size:1.8rem;font-weight:700;margin-top:4px">✦ ' + i.power + '</div>' : '') + '</div><div class="dt-body">';
        h += '<button class="btn small" style="margin-bottom:8px" data-act="ipop" data-hash="' + i.hash + '" data-iid="' + esc(i.id) + '">⤢ Großansicht · alle Perks</button>';
        h += '<div class="muted small">Ort: ' + esc(owner) + (i.equipped ? ' · ausgerüstet' : '') + (i.crafted ? ' · gefertigt' : '') + (i.masterwork ? ' · Meisterwerk' : '') + '</div>';
        h += '<h5>Verschieben</h5><div class="row">' + chars.map(c => '<button class="btn ghost small" data-act="move" data-id="' + esc(i.id) + '" data-t="' + esc(c.id) + '"' + (i.transferable ? '' : ' disabled') + '>→ ' + esc(c.className) + '</button>'
            + ((i.classType === 3 || i.classType === c.classType) && i.canEquip ? '<button class="btn small" data-act="equipto" data-id="' + esc(i.id) + '" data-t="' + esc(c.id) + '">Ausrüsten</button>' : '')).join('')
            + (i.owner !== 'vault' ? '<button class="btn ghost small" data-act="move" data-id="' + esc(i.id) + '" data-t="vault"' + (i.transferable ? '' : ' disabled') + '>→ Tresor</button>' : '') + '</div>';
        h += '<div class="row" style="margin-top:8px"><button class="btn ghost small" data-act="cmp" data-id="' + esc(i.id) + '">⇄ ' + (S.compare && S.compare.id !== i.id ? 'Mit „' + esc(S.compare.name) + '“ vergleichen' : 'Zum Vergleich merken') + '</button>' + ([B.kinetic, B.energy, B.power].includes(i.bucket) ? '<button class="btn ghost small" data-act="cmp-add" data-id="' + esc(i.id) + '" data-hash="' + i.hash + '" data-n="' + esc(i.name) + '">⚖ Zur Vergleichs-Seite</button>' : '') + '</div>';
        if (S.compare && S.compare.id !== i.id) h += compareHtml(S.compare, i);
        h += '<h5>Markieren</h5><div class="row"><button class="btn ghost small" data-act="lock" data-id="' + esc(i.id) + '" data-s="' + (i.locked ? 0 : 1) + '">' + (i.locked ? '🔓 Entsperren' : '🔒 Sperren') + '</button>'
            + '<select data-act="tag" data-id="' + esc(i.id) + '"><option value="">– Tag –</option>' + S.tags.list.map(t => '<option' + (S.tags.tags[i.id] === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div>'
            + '<textarea data-act="note" data-id="' + esc(i.id) + '" rows="2" style="width:100%;margin-top:6px" placeholder="Notiz …">' + esc(S.tags.notes[i.id] || '') + '</textarea>';
        if (i.stats && Object.keys(i.stats).length) {
            h += '<h5>Werte' + (i.total !== undefined ? ' · Summe ' + i.total : '') + '</h5>';
            const isArmor = i.total !== undefined;
            const keys = isArmor ? S.inv.armorStats.map(String) : Object.keys(i.stats);
            const det = isArmor ? null : await api('itemDetail', i.id).catch(() => null);
            const names = det ? Object.fromEntries(det.stats.map(s => [String(s.hash), s.name])) : {};
            for (const k of keys) {
                const n = (statNames[k] && statNames[k].n) || names[k]; if (!n) continue;
                const v = i.stats[k] || 0; const max = isArmor ? 45 : 100;
                h += '<div class="stat"><span class="muted">' + esc(n) + '</span><div class="bar"><i style="width:' + Math.min(100, v / max * 100) + '%"></i></div><b>' + v + '</b></div>';
            }
        }
        if (i.roll) h += '<h5>' + (i.roll.kind === 'god' ? '⭐ God-Roll' : '◆ Guter Roll') + '</h5><div class="small">' + esc(i.roll.why) + '</div>' + (i.roll.notes ? '<div class="muted small" style="margin-top:4px">' + esc(i.roll.notes) + '</div>' : '');
        if (i.rolled && i.rolled.length) h += '<h5>Gewürfelte Perks <span class="muted small">(Klick = Lieblings-Perk ♥)</span></h5><div id="rolled" class="rolled muted small">Lade …</div>';
        if (i.perks && i.perks.length) h += '<h5>Perks & Sockel</h5><div class="perks">' + i.perks.map(p => '<span class="perk">' + (p.icon ? '<img src="' + esc(img(p.icon)) + '" alt="">' : '') + esc(p.name) + '</span>').join('') + '</div>'
            + '<button class="btn ghost small" style="margin-top:8px" data-act="sockets" data-id="' + esc(i.id) + '">Sockel ändern …</button><div id="sockets"></div>';
        h += '</div>';
        $('#detail').innerHTML = h; $('#detail').hidden = false;
        if (i.rolled && i.rolled.length) api('rolledPerks', i.id).then(r => { const el = $('#rolled'); if (el) el.innerHTML = r.perks.map(p => '<span class="perk' + (p.fav ? ' fav' : '') + '" data-act="fav" data-n="' + esc(p.name) + '" title="Als Lieblings-Perk markieren">' + (p.icon ? '<img src="' + esc(img(p.icon)) + '">' : '') + esc(p.name) + (p.fav ? ' ♥' : '') + '</span>').join('') || 'keine'; }).catch(() => {});
        if (S.page === 'inventory') renderInventory();
    }
    function compareHtml(a, b) {
        const keys = [...new Set([...Object.keys(a.stats || {}), ...Object.keys(b.stats || {})])];
        const names = Object.fromEntries(Object.entries(S.inv.statNames || {}).map(([k, v]) => [k, v.n]));
        const rows = keys.map(k => { const x = (a.stats || {})[k] || 0, y = (b.stats || {})[k] || 0; if (!x && !y) return ''; const d = y - x;
            return '<tr><td class="muted">' + esc(names[k] || ('#' + k)) + '</td><td>' + x + '</td><td>' + y + '</td><td class="' + (d > 0 ? 'ok' : d < 0 ? 'bad' : 'muted') + '">' + (d > 0 ? '+' : '') + d + '</td></tr>'; }).join('');
        return '<h5>Vergleich</h5><table class="t"><tr><th>Wert</th><th>' + esc(a.name.slice(0, 14)) + '</th><th>' + esc(b.name.slice(0, 14)) + '</th><th>±</th></tr>' + (a.power || b.power ? '<tr><td class="muted">Licht</td><td>' + a.power + '</td><td>' + b.power + '</td><td class="' + (b.power > a.power ? 'ok' : b.power < a.power ? 'bad' : 'muted') + '">' + (b.power - a.power) + '</td></tr>' : '') + rows + '</table><div class="muted small">Grün = rechts besser. Namen unbekannter Werte erscheinen als #Nummer.</div>';
    }
    async function showSockets(id) {
        $('#sockets').innerHTML = '<div class="loading">Lade Sockel …</div>';
        const r = await api('plugOptions', id);
        $('#sockets').innerHTML = r.sockets.map(s => '<div class="sock"><div class="row">' + (s.currentIcon ? '<img src="' + esc(img(s.currentIcon)) + '" style="width:24px">' : '') + '<b class="small">' + esc(s.currentName || '(leer)') + '</b></div>'
            + (s.options.length ? '<div class="opts">' + s.options.slice(0, 60).map(o => '<img src="' + esc(img(o.icon)) + '" title="' + esc(o.name + (o.desc ? ' – ' + o.desc : '')) + '" data-act="plug" data-id="' + esc(id) + '" data-s="' + s.index + '" data-h="' + o.hash + '">').join('') + '</div>' : '') + '</div>').join('') || '<div class="muted small">Keine änderbaren Sockel.</div>';
    }
    async function action(label, fn, reloadInv = true) {
        if (S.busy) return toast('Einen Moment – vorherige Aktion läuft noch.');
        S.busy = true; document.body.style.cursor = 'progress';
        try { const r = await fn(); if (label) toast(label); if (reloadInv && S.inv) { await loadInv(true); if (S.page === 'inventory') renderInventory(); if (S.sel) openItem(S.sel); } return r; }
        catch (e) { toast(e.message, true); }
        finally { S.busy = false; document.body.style.cursor = ''; }
    }

    /* ---------- Info-Hover: Gegenstände (ausführlich) und alles mit data-tip ---------- */
    const hov = document.createElement('div'); hov.id = 'hover'; hov.hidden = true; document.body.appendChild(hov);
    let hovT = null, hovEl = null;
    function itemCard(i) {
        const chars = S.chars ? S.chars.characters : [];
        const where = i.owner === 'vault' ? 'Tresor' : ((chars.find(c => c.id === i.owner) || {}).className || '');
        const tag = S.tags.tags[i.id], note = S.tags.notes[i.id];
        const names = S.inv && S.inv.statNames || {};
        let h = '<div class="hv-head t' + (i.tier || 5) + '"><b>' + esc(i.name) + '</b><div class="small">' + esc(i.type || '') + (i.tierName ? ' · ' + esc(i.tierName) : '') + (i.damageName ? ' · ' + esc(i.damageName) : '') + '</div></div><div class="hv-body">';
        if (i.power) h += '<div class="hv-pw">✦ ' + i.power + (i.gearTier ? ' <span class="muted small">Stufe ' + i.gearTier + '</span>' : '') + '</div>';
        h += '<div class="muted small">' + esc(where) + (i.equipped ? ' · ausgerüstet' : '') + (i.locked ? ' · 🔒 gesperrt' : '') + (i.masterwork ? ' · Meisterwerk' : '') + (i.crafted ? ' · gefertigt' : '') + (i.location === B.postmaster ? ' · im Postmeister' : '') + (!i.transferable ? ' · nicht übertragbar' : '') + '</div>';
        if (i.total !== undefined) h += '<div class="hv-stats">' + (S.inv.armorStats || []).map(k => '<span>' + esc(((names[k] || {}).n || '').slice(0, 4)) + ' <b>' + ((i.stats || {})[k] || 0) + '</b></span>').join('') + '<span>Σ <b>' + i.total + '</b></span></div>';
        if (i.perks && i.perks.length) h += '<div class="hv-perks">' + i.perks.slice(0, 8).map(p => '<span>' + (p.icon ? '<img src="' + esc(img(p.icon)) + '">' : '') + esc(p.name) + '</span>').join('') + '</div>';
        if (i.energy) h += '<div class="muted small">Energie ' + i.energy.used + ' / ' + i.energy.cap + '</div>';
        if (i.roll) h += '<div class="small" style="margin-top:5px;color:' + (i.roll.kind === 'god' ? '#ffd84a' : 'var(--cyan)') + '">' + (i.roll.kind === 'god' ? '⭐ God-Roll' : '◆ Guter Roll') + ' – ' + esc(i.roll.why) + '</div>' + (i.roll.notes ? '<div class="muted small">' + esc(i.roll.notes.slice(0, 160)) + '</div>' : '');
        if (tag || note) h += '<div class="small" style="margin-top:4px">' + (tag ? '<span class="tag on">' + esc(tag) + '</span> ' : '') + esc(note || '') + '</div>';
        if (S.inv && window.D2Filter.dupes(S.inv.items).has(i.hash)) h += '<div class="warn small" style="margin-top:4px">Doppelt vorhanden</div>';
        h += '<div class="muted small hv-hint">Klick: Details · Ziehen: verschieben</div></div>';
        return h;
    }
    function placeHover(e) {
        const pad = 14, w = hov.offsetWidth, h = hov.offsetHeight;
        let x = e.clientX + pad, y = e.clientY + pad;
        if (x + w > innerWidth - 8) x = e.clientX - w - pad;
        if (y + h > innerHeight - 8) y = Math.max(8, innerHeight - h - 8);
        hov.style.left = Math.max(8, x) + 'px'; hov.style.top = y + 'px';
    }
    function hideHover() { clearTimeout(hovT); hovEl = null; hov.hidden = true; }
    document.addEventListener('mouseover', e => {
        const sys = S.settings && S.settings.system || {};
        if (sys.hover === false) return;
        const el = e.target.closest('.it[data-id], [data-tip]');
        if (el === hovEl) return;
        hideHover();
        if (!el || dragId) return;
        hovEl = el;
        hovT = setTimeout(() => {
            let html = '';
            if (el.matches('.it[data-id]') && S.inv) { const i = S.inv.items.find(x => x.id === el.dataset.id); if (i) html = itemCard(i); }
            else if (el.dataset.tip) html = '<div class="hv-tip">' + esc(el.dataset.tip) + '</div>';
            if (!html) return;
            hov.className = el.matches('.it') ? 'card-hv' : 'tip-hv'; hov.innerHTML = html; hov.hidden = false; placeHover(e);
        }, el.matches('.it') ? (sys.hoverDelay === undefined ? 250 : sys.hoverDelay) : 500);
    });
    document.addEventListener('mousemove', e => { if (!hov.hidden) placeHover(e); });
    document.addEventListener('mousedown', hideHover);
    document.addEventListener('scroll', hideHover, true);

    /* ---------- Rechte Leiste: Freunde & Chat ---------- */
    const SOC = { tab: 'friends', people: null, err: '', q: '', chans: null, chanErr: '', chan: null, msgs: [], lastId: 0, me: null, dm: null, sel: null, selInfo: null };
    const socEl = () => document.getElementById('social');
    function socUnread() { return (SOC.chans || []).reduce((n, c) => n + (c.unread || 0), 0); }
    function renderSocial() {
        const el = socEl(); if (!el) return;
        const on = SOC.people ? SOC.people.filter(p => p.online).length : 0;
        let h = '<div class="soc-tabs"><button class="' + (SOC.tab === 'friends' ? 'on' : '') + '" data-act="soc-tab" data-t="friends" data-tip="Bungie-Freunde und Clan">👥 Freunde' + (SOC.people ? ' (' + on + ')' : '') + '</button>'
            + '<button class="' + (SOC.tab === 'chat' ? 'on' : '') + '" data-act="soc-tab" data-t="chat" data-tip="Clan-Chat und Direktnachrichten mit D2-Nexus-Nutzern">💬 Chat' + (socUnread() ? '<span class="badge">' + socUnread() + '</span>' : '') + '</button>'
            + '<button style="flex:0 0 34px" data-act="soc-hide" aria-label="Leiste ausblenden" data-tip="Leiste ausblenden (Taste F)">»</button></div><div class="soc-body">';
        if (!S.settings || !S.settings.loggedIn) h += '<div class="empty small">Mit Bungie anmelden, um Freunde und Chat zu sehen.<br><br><button class="btn small" data-act="login">Anmelden</button></div>';
        else if (SOC.tab === 'friends') h += friendsHtml();
        else h += chatHtml();
        el.innerHTML = h + '</div>';
        if (SOC.tab === 'chat') { const m = el.querySelector('.chat-msgs'); if (m) m.scrollTop = m.scrollHeight; }
    }
    function friendsHtml() {
        if (!SOC.people) return '<div class="loading small">Lade Freunde …</div>';
        const q = SOC.q.toLowerCase();
        const list = SOC.people.filter(p => !q || String(p.name).toLowerCase().includes(q));
        const row = p => '<div class="pp' + (embOf(p) && embOf(p).b ? ' has-emb' : '') + '" data-act="soc-person" data-k="' + esc(p.bungieId || p.membershipId || p.name) + '"' + embBg(p) + '><span class="emb-w" data-emb="' + esc(p.membershipType + ':' + p.membershipId) + '">' + embIcon(p) + '<span class="dot' + (p.online ? ' on' : '') + '"></span></span><div class="grow"><div class="n">' + esc(p.name) + (p.code ? '<span class="muted">#' + String(p.code).padStart(4, '0') + '</span>' : '') + '</div><div class="s' + (p.online ? ' on' : '') + '">' + esc(p.online ? ((p.membershipId && ACT.get(p.membershipType + ':' + p.membershipId) || {}).text || p.title || 'online') : (p.lastOnline ? ago(p.lastOnline) : 'offline')) + '</div></div>' + (p.clan ? '<span class="tagx">Clan</span>' : '') + (p.friend ? '<span class="tagx">Freund</span>' : '') + '</div>'
            + (SOC.sel === (p.bungieId || p.membershipId || p.name) ? '<div class="panel small" style="margin:2px 4px 8px;padding:8px">' + (SOC.selInfo || '<span class="muted">…</span>') + '<div class="row" style="margin-top:6px">' + (p.membershipId ? '<button class="btn small" data-act="profile" data-t="' + esc(p.membershipType) + '" data-id="' + esc(p.membershipId) + '">👤 Profil</button>' : '') + (p.bungieId ? '<button class="btn small" data-act="soc-dm" data-id="' + esc(p.bungieId) + '" data-n="' + esc(p.name) + '">💬 Nachricht</button>' : '') + '</div></div>' : '');
        const online = list.filter(p => p.online), off = list.filter(p => !p.online);
        return '<input class="soc-search" placeholder="Suchen …" value="' + esc(SOC.q) + '" data-act="soc-q"><div class="soc-list">'
            + (SOC.err ? '<div class="warn small" style="padding:6px">' + esc(SOC.err) + '</div>' : '')
            + '<div class="soc-sec">Online · ' + online.length + '</div>' + (online.map(row).join('') || '<div class="muted small" style="padding:6px">Gerade niemand online.</div>')
            + '<div class="soc-sec">Offline · ' + off.length + '</div>' + off.slice(0, 150).map(row).join('') + '</div>';
    }
    function chatHtml() {
        if (SOC.chanErr) return '<div class="empty small">' + esc(SOC.chanErr) + '</div>';
        if (!SOC.chans) return '<div class="loading small">Verbinde mit dem Chat …</div>';
        const chans = [...SOC.chans];
        if (SOC.dm && !chans.some(c => c.with === SOC.dm.id)) chans.push({ chan: 'new:' + SOC.dm.id, name: SOC.dm.name, kind: 'dm', unread: 0 });
        let h = '<div class="chat-chans">' + (chans.map(c => '<button class="' + (SOC.chan === c.chan ? 'on' : '') + '" data-act="chat-chan" data-c="' + esc(c.chan) + '">' + (c.kind === 'clan' ? '🛡 ' : c.kind === 'news' ? '📢 ' : '@') + esc(c.name) + (c.unread ? '<span class="u">' + c.unread + '</span>' : '') + '</button>').join('') || '<span class="muted small">Noch keine Unterhaltung – bei „Freunde“ jemanden anschreiben.</span>') + '</div>';
        if (!SOC.chan) return h + '<div class="empty small">' + (chans.length ? 'Kanal wählen.' : 'Kein Clan gefunden. Direktnachrichten gehen an Freunde, die D2 Nexus nutzen.') + '</div>';
        h += '<div class="chat-msgs">' + (SOC.msgs.map(m => '<div class="msg' + (m.mine ? ' me' : '') + '">' + (m.mine ? '' : '<span class="who">' + esc(m.name) + '</span>') + esc(m.text) + '<span class="t">' + new Date(m.ts * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + '</span></div>').join('') || '<div class="muted small" style="text-align:center;margin-top:20px">Noch keine Nachrichten. Sag Hallo 👋</div>') + '</div>'
            + '<div class="chat-in"><textarea id="chat-text" placeholder="Nachricht … (Enter = senden)" maxlength="1000"></textarea><button class="btn" data-act="chat-send">➤</button></div>';
        return h;
    }
    async function loadPeople(silent) {
        if (!S.settings || !S.settings.loggedIn) return;
        try {
            const r = await api('people');
            SOC.people = r.people; SOC.err = r.errors.length ? r.errors.join(' · ') : '';
            fillActivities(SOC.people.filter(x => x.online && x.membershipId), () => { if (SOC.tab === 'friends') renderSocialKeep(); })
                .then(() => fillEmblems(SOC.people, () => { if (SOC.tab === 'friends') renderSocialKeep(); }));
            if (r.cameOnline.length && S.settings.notify && S.settings.notify.friends) toast('🟢 Online: ' + r.cameOnline.slice(0, 4).join(', '));
        } catch (e) { SOC.err = e.message; SOC.people = SOC.people || []; }
        if (!silent || SOC.tab === 'friends') renderSocialKeep();
    }
    async function loadChans() {
        if (!S.settings || !S.settings.loggedIn) return;
        try { SOC.chans = (await api('chatChans')).chans; SOC.chanErr = ''; if (!SOC.me) SOC.me = await api('chatMe').catch(() => null); }
        catch (e) { SOC.chanErr = e.message; }
        if (!SOC.chan && SOC.chans && SOC.chans[0] && SOC.tab === 'chat') await openChan(SOC.chans[0].chan);
        renderSocialKeep();
    }
    async function openChan(chan) {
        SOC.chan = chan; SOC.msgs = []; SOC.lastId = 0;
        if (!chan.startsWith('new:')) { try { SOC.msgs = (await api('chatMessages', chan, 0)).msgs; SOC.lastId = SOC.msgs.length ? SOC.msgs[SOC.msgs.length - 1].id : 0; const c = (SOC.chans || []).find(x => x.chan === chan); if (c) c.unread = 0; } catch (e) { toast(e.message, true); } }
        renderSocial();
    }
    async function pollChat() {
        if (!SOC.chan || SOC.chan.startsWith('new:') || SOC.tab !== 'chat' || document.hidden) return;
        try {
            const r = await api('chatMessages', SOC.chan, SOC.lastId);
            if (r.msgs.length) { SOC.msgs.push(...r.msgs); SOC.lastId = r.msgs[r.msgs.length - 1].id; renderSocialKeep(); }
        } catch (e) { /* nächstes Mal */ }
    }
    /** neu zeichnen, ohne die Eingabe (Text, Fokus) zu verlieren */
    function renderSocialKeep() {
        const ta = document.getElementById('chat-text'), q = document.querySelector('.soc-search');
        const txt = ta ? ta.value : null, foc = document.activeElement === ta ? 'chat' : document.activeElement === q ? 'q' : '';
        renderSocial();
        const ta2 = document.getElementById('chat-text'); if (ta2 && txt !== null) ta2.value = txt;
        if (foc === 'chat' && ta2) ta2.focus();
        if (foc === 'q') { const q2 = document.querySelector('.soc-search'); if (q2) { q2.focus(); q2.setSelectionRange(q2.value.length, q2.value.length); } }
    }
    async function chatSend() {
        const ta = document.getElementById('chat-text'); if (!ta) return;
        const text = ta.value.trim(); if (!text) return;
        const target = SOC.chan.startsWith('new:') ? SOC.chan.slice(4) : SOC.chan;
        try {
            await api('chatSend', target, text); ta.value = '';
            if (SOC.chan.startsWith('new:')) { await loadChans(); const c = (SOC.chans || []).find(x => x.with === target); SOC.dm = null; if (c) return openChan(c.chan); }
            await pollChat();
        } catch (e) { toast(e.message, true); }
    }
    function setSocialHidden(h) {
        document.getElementById('app').classList.toggle('no-social', h);
        try { localStorage.setItem('d2.socialHidden', h ? '1' : ''); } catch (e) { /* egal */ }
        if (!h) renderSocial();
    }

    /* ---------- Loadouts ---------- */
    PAGES.loadouts = async () => {
        loading();
        if (!S.inv) await loadInv();
        const [mine, game, chk] = await Promise.all([api('loadouts'), api('gameLoadouts').catch(e => ({ error: e.message })), api('loadoutCheck').catch(() => ({ check: [] }))]);
        const chkOf = id => (chk.check || []).find(x => x.id === id) || { missing: [], inVault: 0 };
        const chars = S.chars.characters;
        let out = '<div class="grid" style="margin-bottom:14px"><div class="panel"><div class="ptitle">// Aktuelle Ausrüstung speichern</div><div class="row">' + chars.map(c => '<button class="btn" data-act="lo-snap" data-c="' + esc(c.id) + '">＋ ' + esc(c.className) + '</button>').join('') + '</div></div>'
            + '<div class="panel"><div class="ptitle">// 🎲 Zufalls-Loadout</div><div class="muted small" style="margin-bottom:8px">Würfelt Waffen (und Rüstung) aus deinem ganzen Bestand und rüstet sie aus. Für mutige Hüter.</div><div class="row">' + chars.map(c => '<button class="btn gold" data-act="dice" data-c="' + esc(c.id) + '">🎲 ' + esc(c.className) + '</button>').join('') + '<label class="small"><input type="checkbox" id="dice-armor" checked> mit Rüstung</label></div><div id="dice-res"></div></div>'
            + '<div class="panel"><div class="ptitle">// 📥 Loadout importieren</div><div class="row"><input id="lo-code" placeholder="D2NL1:…" style="flex:1" autocomplete="off"><button class="btn" data-act="lo-import">Importieren</button></div><div class="muted small" style="margin-top:6px">Code von „Teilen“ einfügen. Fehlt dir ein Teil genau, nimmt D2 Nexus dein stärkstes Exemplar derselben Waffe/Rüstung.</div></div></div>';
        out += '<div class="ptitle">// Meine Loadouts (D2 Nexus)</div>';
        out += mine.length ? '<div class="grid">' + mine.map(l => '<div class="panel"><div class="ptitle"><span>' + esc(l.name) + '</span><span class="muted small">' + esc(CLASS_NAMES[l.classType]) + '</span></div><div class="items">' + l.items.map(i => '<div class="it' + (chkOf(l.id).missing.includes(i.name || String(i.hash)) ? ' missing' : '') + '" title="' + esc(i.name) + '" style="background-image:url(\'' + esc(img(i.icon)) + '\')"></div>').join('') + '</div>'
            + (chkOf(l.id).missing.length ? '<div class="small warn" style="margin-top:6px">⚠ Nicht mehr da: ' + esc(chkOf(l.id).missing.join(', ')) + '</div>' : '') + (chkOf(l.id).inVault ? '<div class="muted small">' + chkOf(l.id).inVault + ' Teil(e) liegen im Tresor</div>' : '') + '<div class="row" style="margin-top:10px">'
            + chars.filter(c => l.classType === 3 || c.classType === l.classType).map(c => '<button class="btn small" data-act="lo-apply" data-id="' + l.id + '" data-c="' + esc(c.id) + '">Anlegen: ' + esc(c.className) + '</button>').join('')
            + '<button class="btn ghost small" data-act="lo-share" data-id="' + l.id + '" title="Code zum Teilen kopieren">🔗 Teilen</button><button class="btn ghost small" data-act="lo-rename" data-id="' + l.id + '">Umbenennen</button><button class="btn bad small" data-act="lo-del" data-id="' + l.id + '">Löschen</button></div></div>').join('') + '</div>'
            : '<div class="panel empty">Noch keine Loadouts. Speichere die aktuelle Ausrüstung oben.</div>';
        out += '<div class="ptitle" style="margin-top:18px">// Loadouts im Spiel</div>';
        if (game.error) out += '<div class="panel muted">' + esc(game.error) + '</div>';
        else out += '<div class="grid">' + chars.map(c => '<div class="panel"><div class="ptitle">// ' + esc(c.className) + '</div><div class="list">' + (game.loadouts[c.id] || []).map(l => '<div class="li">' + (l.icon ? '<img src="' + esc(img(l.icon)) + '" style="background:url(\'' + esc(img(l.color)) + '\') center/cover">' : '<div style="width:36px"></div>') + '<div class="grow"><div class="n">' + esc(l.empty ? 'Leerer Platz ' + (l.index + 1) : (l.name || 'Loadout ' + (l.index + 1))) + '</div><div class="muted small">' + esc(l.items.slice(0, 4).map(i => i.name).join(', ')) + '</div></div>'
            + (l.empty ? '' : '<button class="btn small" data-act="glo-eq" data-c="' + esc(c.id) + '" data-i="' + l.index + '">Anlegen</button>') + '<button class="btn ghost small" data-act="glo-snap" data-c="' + esc(c.id) + '" data-i="' + l.index + '" title="Aktuelle Ausrüstung hier speichern">⤓</button>' + (l.empty ? '' : '<button class="btn ghost small" data-act="glo-clear" data-c="' + esc(c.id) + '" data-i="' + l.index + '" title="Leeren" aria-label="Leeren">✕</button>') + '</div>').join('') + '</div></div>').join('') + '</div>';
        view(out);
    };

    /* ---------- Optimierer ---------- */
    PAGES.optimizer = async () => {
        if (!S.inv) { loading(); await loadInv(); }
        const chars = S.chars.characters;
        const st = S.inv.armorStats.map(h => (S.inv.statNames[h] || {}).n || h);
        const o = S.cache.opt || { classType: chars[0] ? chars[0].classType : 0, min: [0, 0, 0, 0, 0, 0], weight: [1, 1, 1, 1, 1, 1], exotic: '', cap: 200, bonus: 0 };
        S.cache.opt = o;
        let out = '<div class="panel" style="margin-bottom:14px"><div class="row"><label>Klasse <select id="op-class">' + [0, 1, 2].map(c => '<option value="' + c + '"' + (o.classType === c ? ' selected' : '') + '>' + CLASS_NAMES[c] + '</option>').join('') + '</select></label>'
            + '<label>Exotic <select id="op-ex"><option value="">beliebig (max. 1)</option><option value="-1"' + (o.exotic === '-1' ? ' selected' : '') + '>keins</option></select></label>'
            + '<label>Obergrenze je Wert <input id="op-cap" type="number" value="' + o.cap + '" style="width:80px"></label>'
            + '<label>Zuschlag je Wert (Mods) <input id="op-bonus" type="number" value="' + o.bonus + '" style="width:70px"></label></div>'
            + '<table class="t" style="margin-top:10px"><tr><th>Wert</th><th>Mindestens</th><th>Gewichtung</th></tr>' + st.map((n, k) => '<tr><td>' + esc(n) + '</td><td><input type="number" class="op-min" data-k="' + k + '" value="' + o.min[k] + '" style="width:90px"></td><td><input type="number" class="op-w" data-k="' + k + '" value="' + o.weight[k] + '" step="0.5" style="width:90px"></td></tr>').join('') + '</table>'
            + '<div class="row" style="margin-top:10px"><button class="btn" data-act="opt-run">Beste Kombinationen suchen</button><span class="muted small" id="op-info"></span></div></div><div id="op-res"></div>';
        view(out);
        if (S.cache.optRes) renderOpt(S.cache.optRes);
    };
    async function runOpt() {
        const o = S.cache.opt;
        o.classType = Number($('#op-class').value); o.exotic = $('#op-ex').value; o.cap = Number($('#op-cap').value) || 200; o.bonus = Number($('#op-bonus').value) || 0;
        document.querySelectorAll('.op-min').forEach(i => { o.min[i.dataset.k] = Number(i.value) || 0; });
        document.querySelectorAll('.op-w').forEach(i => { o.weight[i.dataset.k] = Number(i.value) || 0; });
        $('#op-res').innerHTML = '<div class="loading">Rechne …</div>';
        const r = await api('optimize', { ...o, exotic: o.exotic === '' ? null : Number(o.exotic) });
        S.cache.optRes = r;
        const sel = $('#op-ex'); sel.innerHTML = '<option value="">beliebig (max. 1)</option><option value="-1">keins</option>' + r.exotics.map(x => '<option value="' + x.hash + '">' + esc(x.name) + '</option>').join(''); sel.value = o.exotic;
        renderOpt(r);
    }
    function renderOpt(r) {
        const names = r.armorStats.map(h => (r.statNames[h] || {}).n || h);
        $('#op-info') && ($('#op-info').textContent = r.checked.toLocaleString('de-DE') + ' Kombinationen geprüft in ' + r.ms + ' ms' + (r.note ? ' – ' + r.note : ''));
        $('#op-res').innerHTML = r.results.length ? '<div class="panel">' + r.results.map((x, k) => '<div class="opt-res">' + x.items.map(i => '<div class="it ' + (i.exotic ? 't6' : 't5') + '" title="' + esc(i.name + ' · ' + i.stats.join('/')) + '" data-act="item" data-id="' + esc(i.id) + '" style="background-image:url(\'' + esc(img(i.icon)) + '\')"></div>').join('')
            + '<div><div class="opt-stats">' + x.stats.map((v, j) => '<span>' + esc(names[j]) + ' <b>' + v + '</b></span>').join('') + '<span>Summe <b>' + x.total + '</b></span></div><div class="row" style="margin-top:6px">' + S.chars.characters.filter(c => c.classType === S.cache.opt.classType).map(c => '<button class="btn small" data-act="opt-apply" data-k="' + k + '" data-c="' + esc(c.id) + '">Anlegen: ' + esc(c.className) + '</button>').join('') + '<button class="btn ghost small" data-act="opt-save" data-k="' + k + '">Als Loadout speichern</button></div></div></div>').join('') + '</div>'
            : '<div class="panel empty">Keine Kombination erfüllt die Mindestwerte.</div>';
    }

    /* ---------- Tresor aufräumen ---------- */
    PAGES.vaultclean = async () => {
        if (!S.inv) { loading(); await loadInv(); }
        const [usage, bad] = await Promise.all([api('loadoutCheck').then(r => r.usage).catch(() => ({})), api('badRolls').catch(() => ({ enabled: false, items: [] }))]);
        const inLo = Object.keys(usage).filter(id => S.inv.items.some(i => i.id === id && !i.locked)).length;
        const items = S.inv.items.filter(i => i.id && !i.locked && !S.tags.tags[i.id] && !usage[i.id] && (i.total !== undefined || [B.kinetic, B.energy, B.power].includes(i.bucket)) && !i.equipped && !i.exotic);
        const byHash = new Map();
        for (const i of items) { if (!byHash.has(i.hash)) byHash.set(i.hash, []); byHash.get(i.hash).push(i); }
        const dupes = [...byHash.values()].filter(l => l.length > 1).map(l => l.sort((a, b) => (b.total || b.power) - (a.total || a.power)));
        const lowArmor = S.inv.items.filter(i => i.total !== undefined && i.total < 60 && !i.locked && !i.exotic && !i.equipped && !S.tags.tags[i.id] && !usage[i.id]);
        let out = '<div class="panel" style="margin-bottom:14px"><b>Vorschläge zum Zerlegen.</b> <span class="muted">D2 Nexus löscht nichts – zerlegen musst du im Spiel. Markiere hier mit dem Tag „zerlegen“ und suche im Spiel danach.</span>' + (inLo ? '<div class="muted small" style="margin-top:4px">🧩 ' + inLo + ' Teile aus deinen Loadouts sind geschützt und tauchen hier nicht auf.</div>' : '') + '</div>';
        const badIds = bad.items.map(i => i.id);
        out += '<div class="ptitle">// Schwache Rolls laut God-Roll-Liste – ' + bad.items.length + '</div><div class="panel" style="margin-bottom:14px">' + (bad.enabled ? (bad.items.length ? '<div class="muted small" style="margin-bottom:6px">Für diese Waffen gibt es Empfehlungen, aber dein Exemplar trifft keine davon (auch nicht zu ¾). Ungesperrt, ohne Tag, nicht ausgerüstet, nicht gefertigt.</div><div class="items">' + bad.items.map(i => itemTile(S.inv.items.find(x => x.id === i.id) || i)).join('') + '</div><button class="btn ghost small" style="margin-top:8px" data-act="tag-many" data-ids="' + esc(badIds.join(',')) + '">Alle als „zerlegen“ markieren</button>' : '<div class="muted small">Keine schwachen Rolls gefunden.</div>') : '<div class="muted small">God-Roll-Liste ist aus oder nicht geladen (Einstellungen → Allgemein).</div>') + '</div>';
        out += '<div class="ptitle">// Doppelte (ungesperrt, ohne Tag) – ' + dupes.length + '</div><div class="grid sm">' + dupes.map(l => '<div class="panel"><div class="small" style="margin-bottom:6px"><b>' + esc(l[0].name) + '</b> × ' + l.length + '</div><div class="items">' + l.map((i, k) => itemTile(i, { dim: k === 0 })).join('') + '</div><div class="muted small" style="margin-top:4px">Das beste (hell) bleibt.</div><button class="btn ghost small" style="margin-top:6px" data-act="tag-many" data-ids="' + esc(l.slice(1).map(i => i.id).join(',')) + '">Rest als „zerlegen“ markieren</button></div>').join('') + '</div>';
        out += '<div class="ptitle" style="margin-top:18px">// Rüstung mit Werte-Summe unter 60 – ' + lowArmor.length + '</div><div class="panel"><div class="items">' + lowArmor.map(i => itemTile(i)).join('') + '</div>' + (lowArmor.length ? '<button class="btn ghost small" style="margin-top:8px" data-act="tag-many" data-ids="' + esc(lowArmor.map(i => i.id).join(',')) + '">Alle als „zerlegen“ markieren</button>' : '') + '</div>';
        view(out);
    };

    /* ---------- Woche ---------- */
    PAGES.weekly = async () => {
        loading();
        const m = await api('milestones');
        if (S.settings.loggedIn && !S.chars) S.chars = await api('characters');
        let out = '<div class="panel" style="margin-bottom:14px"><b>Nächster Wochen-Reset:</b> ' + esc(dt(m.resetAt)) + ' <span class="muted">(in ' + esc(until(m.resetAt)) + ')</span></div><div class="grid">';
        out += m.milestones.map(x => '<div class="card"><div class="img" style="background-image:url(\'' + esc(img(x.image || (x.activities[0] && x.activities[0].image))) + '\')"><div class="ov">' + esc(x.name) + '</div></div><div class="body"><div class="muted small">' + esc(x.desc) + '</div>' + (x.activities.length ? '<div class="small" style="margin-top:6px">' + x.activities.slice(0, 6).map(a => '• ' + esc(a.name) + (a.light ? ' <span class="muted">(' + a.light + ')</span>' : '')).join('<br>') + '</div>' : '') + (x.end ? '<div class="muted small" style="margin-top:6px">bis ' + esc(dt(x.end)) + '</div>' : '') + '</div></div>').join('');
        out += '</div>';
        if (m.mine && S.chars) out += '<div class="ptitle" style="margin-top:18px">// Mein Fortschritt diese Woche</div><div class="grid">' + S.chars.characters.map(c => '<div class="panel"><div class="ptitle">// ' + esc(c.className) + '</div><div class="list">' + (m.mine[c.id] || []).filter(x => x.rewards.length).map(x => '<div class="li">' + (x.icon ? '<img src="' + esc(img(x.icon)) + '">' : '') + '<div class="grow n">' + esc(x.name) + '</div>' + (x.rewards.every(r => r.earned) ? '<span class="ok">✔</span>' : '<span class="muted">' + x.rewards.filter(r => r.earned).length + '/' + x.rewards.length + '</span>') + '</div>').join('') + '</div></div>').join('') + '</div>';
        view(out);
    };

    /* ---------- Wochen-Checkliste ---------- */
    PAGES.checklist = async () => {
        const c = await api('checklist');
        const done = new Set(c.done);
        view('<div class="panel"><div class="ptitle">// Diese Woche <span class="muted small">leert sich beim Reset (' + esc(until(c.week)) + ')</span></div><div class="list">'
            + c.items.map(i => '<label class="li" style="cursor:pointer"><input type="checkbox" data-act="ck-toggle" data-id="' + esc(i.id) + '"' + (done.has(i.id) ? ' checked' : '') + '><div class="grow n" style="' + (done.has(i.id) ? 'text-decoration:line-through;opacity:.6' : '') + '">' + esc(i.text) + '</div><button class="btn ghost small" data-act="ck-del" aria-label="Punkt löschen" data-id="' + esc(i.id) + '">✕</button></label>').join('')
            + '</div><div class="row" style="margin-top:10px"><input id="ck-new" placeholder="Neuer Punkt, z. B. „Dungeon mit Clan“" style="flex:1" maxlength="80"><button class="btn" data-act="ck-add" aria-label="Punkt hinzufügen">＋</button></div>'
            + (done.size === c.items.length && c.items.length ? '<div class="ok" style="margin-top:10px">🎉 Alles erledigt – gute Woche, Hüter!</div>' : '') + '</div>');
        if (done.size === c.items.length && c.items.length) confetti();
    };

    /* ---------- Raids & Dungeons ---------- */
    PAGES.raids = async () => {
        loading('Zähle Abschlüsse über alle Charaktere …');
        const r = await api('completions');
        const ms = n => { if (!n) return '–'; const s = Math.round(n / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
        const tbl = (list) => list.length ? '<table class="t"><tr><th>Aktivität</th><th>Abschlüsse</th><th>pro Klasse</th><th>Schnellste</th><th>Zeit gesamt</th><th>K / T</th></tr>' + list.map(x => '<tr><td>' + esc(x.name) + '</td><td><b>' + num(x.clears) + '</b></td><td class="muted small">' + esc(Object.entries(x.byClass).filter(([, n]) => n).map(([c, n]) => c + ' ' + n).join(' · ')) + '</td><td>' + ms(x.fastest) + '</td><td>' + esc(dur(x.seconds)) + '</td><td>' + num(x.kills) + ' / ' + num(x.deaths) + '</td></tr>').join('') + '</table>' : '<div class="empty">Noch nichts.</div>';
        view('<div class="grid sm" style="margin-bottom:14px"><div class="panel"><div class="ptitle">// Raid-Abschlüsse</div><div class="big">' + num(r.totalRaids) + '</div><div class="muted small">' + esc(raidRank(r.totalRaids)) + '</div></div><div class="panel"><div class="ptitle">// Dungeon-Abschlüsse</div><div class="big">' + num(r.totalDungeons) + '</div></div></div>'
            + '<div class="panel" style="margin-bottom:14px"><div class="ptitle">// Raids</div>' + tbl(r.raids) + '</div><div class="panel"><div class="ptitle">// Dungeons</div>' + tbl(r.dungeons) + '</div>');
    };
    const raidRank = n => n >= 500 ? 'Legende der Raids' : n >= 200 ? 'Raid-Veteran' : n >= 100 ? 'Erfahren' : n >= 25 ? 'Auf dem Weg' : n >= 1 ? 'Frischling' : 'Noch kein Raid – Zeit wird’s!';

    /* ---------- Hüter-Karte (PNG zum Teilen) ---------- */
    PAGES.card = async () => {
        loading();
        if (!S.chars) S.chars = await api('characters');
        const chars = S.chars.characters;
        const cid = S.cache.cardChar || chars[0].id;
        view('<div class="tabs">' + chars.map(c => '<button class="btn' + (c.id === cid ? ' on' : '') + '" data-act="card-char" data-c="' + esc(c.id) + '">' + esc(c.className) + '</button>').join('') + '</div><div class="panel" style="display:inline-block"><canvas id="cardc" width="1200" height="630" style="width:600px;max-width:100%;border-radius:6px"></canvas><div class="row" style="margin-top:10px"><button class="btn" data-act="card-save">⇩ Als PNG speichern</button><span class="muted small">Zum Teilen auf Discord & Co.</span></div></div>');
        const [rec, rd] = await Promise.all([api('records').catch(() => null), api('completions').catch(() => null)]);
        const c = chars.find(x => x.id === cid);
        const bg = c.emblemBg ? await api('imageData', c.emblemBg).catch(() => null) : null;
        await drawCard($('#cardc'), { c, me: S.chars.account, rank: S.chars.guardianRank, minutes: S.chars.minutesTotal, score: rec ? rec.score : null, seals: rec ? rec.seals.filter(x => x.complete).length : null, raids: rd ? rd.totalRaids : null, dungeons: rd ? rd.totalDungeons : null, bg });
    };
    function loadImg(src) { return new Promise(res => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
    async function drawCard(cv, d) {
        const g = cv.getContext('2d'), W = cv.width, H = cv.height;
        const acc = getComputedStyle(document.documentElement).getPropertyValue('--cyan').trim() || '#38d5e6';
        g.fillStyle = '#0a0d14'; g.fillRect(0, 0, W, H);
        const bg = await loadImg(d.bg);
        if (bg) { g.globalAlpha = .55; g.drawImage(bg, 0, 0, W, W * bg.height / bg.width); g.globalAlpha = 1; }
        const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, 'rgba(10,13,20,.2)'); grad.addColorStop(1, 'rgba(10,13,20,.96)'); g.fillStyle = grad; g.fillRect(0, 0, W, H);
        g.strokeStyle = acc; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
        g.fillStyle = acc; g.font = '700 26px Segoe UI, sans-serif'; g.fillText('D2 NEXUS · HÜTER-KARTE', 48, 64);
        g.fillStyle = '#fff'; g.font = '800 72px Segoe UI, sans-serif'; g.fillText(d.me.displayName || 'Hüter', 48, 170);
        g.fillStyle = '#c9d4e2'; g.font = '400 30px Segoe UI, sans-serif'; g.fillText(d.c.className + (d.c.race ? ' · ' + d.c.race : '') + (d.c.titleName ? ' · „' + d.c.titleName + '“' : ''), 48, 220);
        g.fillStyle = '#ceae33'; g.font = '800 110px Segoe UI, sans-serif'; g.textAlign = 'right'; g.fillText('✦' + d.c.light, W - 48, 175); g.textAlign = 'left';
        const box = [['Hüter-Rang', d.rank], ['Spielzeit', Math.round(d.minutes / 60) + ' h'], ['Triumph-Punkte', d.score === null ? '–' : num(d.score)], ['Titel', d.seals === null ? '–' : d.seals], ['Raids', d.raids === null ? '–' : num(d.raids)], ['Dungeons', d.dungeons === null ? '–' : num(d.dungeons)]];
        box.forEach(([k, v], i) => {
            const x = 48 + (i % 3) * 370, y = 300 + Math.floor(i / 3) * 140;
            g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x, y, 340, 112);
            g.fillStyle = acc; g.fillRect(x, y, 4, 112);
            g.fillStyle = '#8796ad'; g.font = '600 22px Segoe UI, sans-serif'; g.fillText(k.toUpperCase(), x + 22, y + 38);
            g.fillStyle = '#fff'; g.font = '800 46px Segoe UI, sans-serif'; g.fillText(String(v), x + 22, y + 92);
        });
        g.fillStyle = '#8796ad'; g.font = '400 20px Segoe UI, sans-serif'; g.fillText((d.me.bungieName || '') + ' · ' + new Date().toLocaleDateString('de-DE') + ' · ghostnode-labs.dev', 48, H - 30);
    }

    /* ---------- Konfetti (wenn alles erledigt ist) ---------- */
    function confetti() {
        const cv = document.createElement('canvas'); cv.width = innerWidth; cv.height = innerHeight; cv.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99';
        document.body.appendChild(cv); const g = cv.getContext('2d');
        const cols = ['#38d5e6', '#ceae33', '#f87171', '#4ade80', '#a78bfa'];
        const ps = Array.from({ length: 140 }, () => ({ x: Math.random() * cv.width, y: -20 - Math.random() * 200, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 3, r: Math.random() * 6, c: cols[Math.floor(Math.random() * cols.length)], a: Math.random() * 6 }));
        let t = 0; (function f() { g.clearRect(0, 0, cv.width, cv.height); for (const p of ps) { p.x += p.vx; p.y += p.vy; p.a += .1; g.fillStyle = p.c; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillRect(-4, -2, 8, 4); g.restore(); } if (++t < 180) requestAnimationFrame(f); else cv.remove(); })();
    }

    /* ---------- Tastenkürzel-Hilfe ---------- */
    function help() {
        const n = NAV.flatMap(([, items]) => items).slice(0, 9);
        const el = document.createElement('div');
        el.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:60';
        el.innerHTML = '<div class="panel" style="min-width:420px"><div class="ptitle">// Tastenkürzel</div>' + [['Alt + 1 … 9', n.map((x, i) => (i + 1) + ' ' + x[2]).join(', ')], ['Strg + K', 'Schnellsprung zu jeder Seite'], ['Strg + F oder /', 'Suche im Inventar'], ['F', 'Freunde & Chat ein-/ausblenden'], ['F5', 'Neu laden'], ['Esc', 'Detail schließen'], ['G', 'Geist sagt was'], ['?', 'Diese Hilfe']].map(([k, v]) => kv(k, v)).join('') + '<div class="muted small" style="margin-top:8px">Im Inventar: ziehen = verschieben, Shift beim Loslassen = auch ausrüsten.</div></div>';
        el.addEventListener('click', () => el.remove());
        document.body.appendChild(el);
    }

    /* ---------- Saison ---------- */
    PAGES.season = async () => {
        loading();
        const s = await api('season');
        if (!s.season) return view('<div class="panel empty">Keine Saison-Daten.</div>');
        const pct = s.progress ? Math.round(s.progress.into / Math.max(1, s.progress.next) * 100) : 0;
        view('<div class="panel"><div class="ptitle">// ' + esc(s.season.name) + '</div>' + kv('Saison-Nummer', s.season.number) + kv('Läuft bis', dt(s.season.end)) + kv('Noch', until(s.season.end)) + (s.pass ? kv('Saisonpass', s.pass.name) : '') + kv('Rang', s.rank)
            + (s.progress ? '<div class="small muted" style="margin-top:10px">Bis zum nächsten Rang: ' + num(s.progress.into) + ' / ' + num(s.progress.next) + ' XP</div><div class="bar gold" style="margin-top:4px"><i style="width:' + pct + '%"></i></div>' : '') + '</div>');
    };

    /* ---------- Triumphe & Sammlungen ---------- */
    PAGES.triumphs = async () => {
        loading('Triumphe werden geladen …');
        const r = await api('records');
        S.cache.records = r;
        let out = '<div class="grid sm" style="margin-bottom:14px"><div class="panel"><div class="ptitle">// Triumph-Punkte</div><div style="font-size:1.8rem;font-weight:700">' + num(r.score) + '</div><div class="muted small">Gesamt seit Start: ' + num(r.lifetimeScore) + '</div></div></div>';
        out += '<div class="ptitle">// Siegel & Titel</div><div class="grid sm">' + r.seals.map(s => '<div class="panel seal' + (s.complete ? ' done' : '') + '" data-act="node" data-h="' + s.hash + '" style="cursor:pointer">' + (s.icon ? '<img src="' + esc(img(s.icon)) + '">' : '') + '<div><b>' + esc(s.title) + '</b></div><div class="muted small">' + s.done + ' / ' + s.total + (s.gilded ? ' · vergoldet' : '') + '</div><div class="bar' + (s.complete ? ' gold' : '') + '" style="margin-top:6px"><i style="width:' + Math.round(s.done / Math.max(1, s.total) * 100) + '%"></i></div></div>').join('') + '</div>';
        if (r.rootNode) out += '<div style="margin-top:16px"><button class="btn" data-act="node" data-h="' + r.rootNode + '">Alle Triumph-Kategorien öffnen</button></div>';
        view(out);
    };
    PAGES.collections = async () => {
        loading('Sammlungen werden geladen …');
        const r = S.cache.records || await api('records');
        S.cache.records = r;
        if (!r.collectionRoot) return view('<div class="panel empty">Keine Sammlungsdaten.</div>');
        return openNode(r.collectionRoot, true);
    };
    async function openNode(hash, replaceTrail) {
        if (replaceTrail) S.cache.trail = [];
        S.cache.trail = (S.cache.trail || []).filter(t => t.hash !== hash);
        loading();
        const n = await api('node', hash);
        S.cache.trail.push({ hash, name: n.name });
        let out = '<div class="row small" style="margin-bottom:12px">' + S.cache.trail.map((t, k) => (k ? ' › ' : '') + '<a href="#" data-act="node" data-h="' + t.hash + '">' + esc(t.name || 'Start') + '</a>').join('') + '</div>';
        if (n.nodes.length) out += '<div class="grid sm">' + n.nodes.map(c => '<div class="panel" data-act="node" data-h="' + c.hash + '" style="cursor:pointer"><div class="row">' + (c.icon ? '<img src="' + esc(img(c.icon)) + '" style="width:36px">' : '') + '<b>' + esc(c.name) + '</b></div>' + (c.progress ? '<div class="muted small" style="margin-top:6px">' + c.progress.done + ' / ' + c.progress.total + '</div><div class="bar"><i style="width:' + Math.round(c.progress.done / Math.max(1, c.progress.total) * 100) + '%"></i></div>' : '') + '</div>').join('') + '</div>';
        if (n.records.length) out += '<div class="list" style="margin-top:12px">' + n.records.map(r => '<div class="li">' + (r.icon ? '<img src="' + esc(img(r.icon)) + '">' : '') + '<div class="grow"><div class="n">' + esc(r.name) + (r.done ? ' <span class="ok">✔</span>' : '') + '</div><div class="muted small">' + esc(r.desc) + '</div>' + r.objectives.map(o => '<div class="small">' + esc(o.name) + ' ' + num(o.progress) + ' / ' + num(o.total) + '</div><div class="bar"><i style="width:' + Math.min(100, Math.round(o.progress / Math.max(1, o.total) * 100)) + '%"></i></div>').join('') + '</div><div class="muted small">' + (r.score ? r.score + ' P.' : '') + '</div></div>').join('') + '</div>';
        if (n.collectibles.length) out += '<div class="muted small" style="margin:12px 0 6px">' + n.collectibles.filter(c => c.owned).length + ' / ' + n.collectibles.length + ' gesammelt</div><div class="coll">' + n.collectibles.map(c => '<div class="it t' + (c.tier || 5) + (c.owned ? '' : ' missing') + '"' + (c.item ? ' data-act="ipop" data-hash="' + c.item + '"' : '') + ' title="' + esc(c.name + (c.source ? ' – ' + c.source : '')) + '" style="background-image:url(\'' + esc(img(c.icon)) + '\')"></div>').join('') + '</div>';
        view(out);
    }

    /* ---------- Händler & Xûr ---------- */
    PAGES.vendors = async () => {
        loading('Händler werden geladen …');
        if (!S.chars) S.chars = await api('characters');
        const cid = S.cache.vendorChar || S.chars.characters[0].id;
        const r = await api('vendors', cid);
        let out = '<div class="tabs">' + S.chars.characters.map(c => '<button class="btn' + (c.id === cid ? ' on' : '') + '" data-act="vendor-char" data-c="' + esc(c.id) + '">' + esc(c.className) + '</button>').join('') + '</div>';
        out += '<div class="grid">' + r.vendors.filter(v => v.sales.length).map(vendorCard).join('') + '</div>';
        view(out);
    };
    const vendorCard = v => '<div class="panel"><div class="row" style="margin-bottom:8px">' + (v.icon ? '<img src="' + esc(img(v.icon)) + '" style="width:44px;border-radius:6px">' : '') + '<div><b>' + esc(v.name) + '</b><div class="muted small">' + esc(v.subtitle) + (v.refresh ? ' · neu in ' + esc(until(v.refresh)) : '') + '</div></div></div><div class="list">'
        + v.sales.slice(0, 30).map(s => '<div class="li" data-act="ipop" data-hash="' + s.hash + '" style="cursor:pointer"><img src="' + esc(img(s.icon)) + '" style="border:2px solid ' + (s.exotic ? 'var(--exotic)' : s.tier === 5 ? 'var(--legendary)' : 'var(--line)') + '"><div class="grow"><div class="n">' + esc(s.name) + (s.qty > 1 ? ' ×' + s.qty : '') + (s.isNew ? ' <span class="tag new" title="Fehlt noch in deiner Sammlung">NEU</span>' : s.owned ? ' <span class="tag" title="Hast du schon">✔ hast du</span>' : '') + '</div><div class="muted small">' + esc(s.type) + '</div></div><div class="small" style="text-align:right">' + s.costs.map(c => num(c.qty) + ' ' + esc(c.name)).join('<br>') + '</div></div>').join('') + '</div></div>';
    PAGES.xur = async () => {
        loading();
        const x = await api('xur');
        if (!x.here) return view('<div class="panel empty"><p>Xûr ist gerade nicht da.</p><p class="muted">Er kommt freitags um 18:00 Uhr (MEZ) und bleibt bis zum Wochen-Reset am Dienstag. D2 Nexus meldet sich, wenn er da ist (Einstellungen → Benachrichtigungen).</p></div>');
        view('<div class="grid">' + vendorCard(x.vendor) + '</div>');
    };

    /* ---------- Clan, Freunde, Suche ---------- */
    const ACT = new Map();   // "typ:id" → { text, at }
    /* Abzeichen anderer Hüter (Freundesliste, Clan) – 12 h im Browser-Speicher gemerkt */
    const EMB = (() => { try { return new Map(Object.entries(JSON.parse(localStorage.getItem('d2.emb') || '{}'))); } catch (e) { return new Map(); } })();
    let embSave = null;
    function putEmblem(k, e, b) {
        EMB.set(k, { e: e || '', b: b || '', at: Date.now() });
        clearTimeout(embSave);
        embSave = setTimeout(() => { try { const o = {}; for (const [kk, v] of EMB) if (Date.now() - v.at < 43200000) o[kk] = v; localStorage.setItem('d2.emb', JSON.stringify(o)); } catch (e2) { /* egal */ } }, 1000);
    }
    const embOf = p => p && p.membershipId ? EMB.get(p.membershipType + ':' + p.membershipId) : null;
    const embIcon = (p, size = 30) => { const m = embOf(p); return (m && m.e ? '<img class="emb" src="' + esc(img(m.e)) + '" alt="" style="width:' + size + 'px;height:' + size + 'px">' : '<span class="emb none" style="width:' + size + 'px;height:' + size + 'px"></span>'); };
    const embBg = p => { const m = embOf(p); return m && m.b ? ' style="background-image:linear-gradient(90deg, rgba(10,13,20,.35), rgba(10,13,20,.92) 70%), url(\'' + esc(img(m.b)).replace(/'/g, '') + '\')"' : ''; };
    /** Abzeichen in schon gezeichneten Listen nachtragen (Clan, Freunde-Seite) */
    function updateEmbDom() {
        document.querySelectorAll('.emb-w[data-emb]').forEach(w => {
            const m = EMB.get(w.dataset.emb); if (!m || !m.e) return;
            const ph = w.querySelector('.emb'); if (ph && ph.tagName !== 'IMG') { const i = document.createElement('img'); i.className = 'emb'; i.alt = ''; i.src = img(m.e); i.style.width = ph.style.width; i.style.height = ph.style.height; ph.replaceWith(i); }
            const row = w.closest('.li'); if (row && m.b && !row.style.backgroundImage) row.style.backgroundImage = 'linear-gradient(90deg, rgba(10,13,20,.35), rgba(10,13,20,.92) 70%), url("' + img(m.b) + '")';
        });
    }
    async function fillEmblems(list, done) {
        const q = list.filter(p => p.membershipId && p.membershipType && !(embOf(p) && Date.now() - embOf(p).at < 43200000)).slice(0, 80);
        if (!q.length) return;
        let changed = 0;
        const worker = async () => { while (q.length) { const p = q.shift(); try { const r = await api('playerEmblem', p.membershipType, p.membershipId); putEmblem(p.membershipType + ':' + p.membershipId, r.emblem, r.emblemBg); } catch (e) { putEmblem(p.membershipType + ':' + p.membershipId, '', ''); } if (++changed % 6 === 0) done(); } };
        await Promise.all([worker(), worker()]);
        done();
    }
    async function activityOf(t, id) {
        const k = t + ':' + id, c = ACT.get(k);
        if (c && Date.now() - c.at < 120000) return c.text;
        let text = '';
        try { const r = await api('playerActivity', t, id); text = r.activity && r.activity.name ? '▶ ' + r.activity.name : 'im Orbit / Menü'; if (r.emblem) putEmblem(k, r.emblem, r.emblemBg); }
        catch (e) { text = 'nicht sichtbar'; }
        ACT.set(k, { text, at: Date.now() });
        return text;
    }
    async function fillActivities(list, put) {
        const q = list.slice(0, 30);
        const worker = async () => { while (q.length) { const p = q.shift(); put(p, await activityOf(p.membershipType, p.membershipId)); } };
        await Promise.all([worker(), worker(), worker()]);
    }
    PAGES.clan = async () => {
        loading();
        const r = await api('clan');
        if (!r.clan) return view('<div class="panel empty">Du bist in keinem Clan.</div>');
        const on = r.members.filter(m => m.online).length;
        view('<div class="panel" style="margin-bottom:14px"><div class="ptitle">// ' + esc(r.clan.name) + ' ' + esc(r.clan.banner) + '</div><div class="muted">' + esc(r.clan.motto) + '</div>' + kv('Mitglieder', r.clan.members) + kv('Gerade online', on) + '</div>'
            + '<div class="panel"><table class="t"><tr><th></th><th>Name</th><th>Rang</th><th>Zuletzt</th><th>Macht gerade</th></tr>' + r.members.map(m => '<tr><td class="emb-cell" data-k="' + esc(m.membershipType + ':' + m.membershipId) + '"><span class="emb-w" data-emb="' + esc(m.membershipType + ':' + m.membershipId) + '">' + embIcon(m, 26) + '<span class="dot' + (m.online ? ' on' : '') + '"></span></span></td><td><a href="#" data-act="profile" data-t="' + esc(m.membershipType) + '" data-id="' + esc(m.membershipId) + '">' + esc(m.name) + '</a>' + (m.code ? '<span class="muted">#' + String(m.code).padStart(4, '0') + '</span>' : '') + '</td><td class="muted">' + esc(['', 'Anfänger', 'Mitglied', 'Admin', 'Akteur', 'Gründer'][m.rank] || m.rank) + '</td><td class="muted">' + (m.online ? '<span class="ok">online</span>' : esc(ago(m.lastOnline))) + '</td><td class="act-cell" data-k="' + esc(m.membershipType + ':' + m.membershipId) + '">' + (m.online ? '<span class="muted small">…</span>' : '') + '</td></tr>').join('') + '</table><div class="muted small" style="margin-top:6px">„Macht gerade“ wird für alle, die online sind, direkt bei Bungie abgefragt (alle 2 min neu).</div></div>');
        fillActivities(r.members.filter(m => m.online), (m, text) => { const c = document.querySelector('.act-cell[data-k="' + CSS.escape(m.membershipType + ':' + m.membershipId) + '"]'); if (c) c.innerHTML = text.startsWith('▶') ? '<b>' + esc(text) + '</b>' : '<span class="muted">' + esc(text) + '</span>'; }).then(() => fillEmblems(r.members, updateEmbDom));
    };
    PAGES.friends = async () => {
        loading();
        const r = await api('friends');
        view('<div class="panel"><div class="ptitle">// Bungie-Freunde · ' + r.friends.filter(f => f.online).length + ' online</div><div class="list">' + r.friends.map(f => '<div class="li"' + embBg(f) + '><span class="emb-w" data-emb="' + esc(f.membershipType + ':' + f.membershipId) + '">' + embIcon(f) + '<span class="dot' + (f.online ? ' on' : '') + '"></span></span><div class="grow"' + (f.membershipId ? ' data-act="profile" data-t="' + esc(f.membershipType) + '" data-id="' + esc(f.membershipId) + '" style="cursor:pointer"' : '') + '><div class="n">' + esc(f.name) + (f.code ? '<span class="muted">#' + String(f.code).padStart(4, '0') + '</span>' : '') + '</div><div class="muted small">' + esc(f.title || (f.online ? 'online' : 'offline')) + '</div></div></div>').join('') + '</div></div>');
        fillEmblems(r.friends, updateEmbDom);
    };
    PAGES.search = async () => {
        view('<div class="panel"><div class="row"><input id="ps-q" placeholder="Bungie-Name, z. B. Hüter#1234" style="flex:1"><button class="btn" data-act="ps-go">Suchen</button></div><div id="ps-res" style="margin-top:12px"></div></div>');
        $('#ps-q').focus();
    };
    async function playerSearch() {
        const q = $('#ps-q').value;
        $('#ps-res').innerHTML = '<div class="loading">Suche …</div>';
        try {
            const r = await api('searchPlayer', q);
            $('#ps-res').innerHTML = r.players.length ? '<div class="list">' + r.players.map(p => '<div class="li">' + (p.icon ? '<img src="' + esc(img(p.icon)) + '">' : '') + '<div class="grow n">' + esc(p.name) + '<span class="muted">#' + String(p.code).padStart(4, '0') + '</span></div><button class="btn ghost small" data-act="profile" data-t="' + p.membershipType + '" data-id="' + esc(p.membershipId) + '">👤 Profil</button></div>').join('') + '</div><div id="ps-prof" style="margin-top:12px"></div>' : '<div class="muted">Niemand gefunden.</div>';
        } catch (e) { $('#ps-res').innerHTML = '<div class="bad">' + esc(e.message) + '</div>'; }
    }
    async function whatDoing(t, id) {
        try {
            const r = await api('playerActivity', t, id);
            toast((r.name || 'Spieler') + ': ' + (r.activity && r.activity.name ? 'spielt gerade ' + r.activity.name : 'gerade in keiner Aktivität') + (r.characters.length ? ' · max. Licht ' + Math.max(...r.characters.map(c => c.light)) : ''));
        } catch (e) { toast(e.message, true); }
    }

    /* ---------- Hüter-Profil (wie die Profil-Ansicht in VRC Nexus) ---------- */
    const SLOT_NAMES = { 1498876634: 'Kinetisch', 2465295065: 'Energie', 953998645: 'Schwer', 3448274439: 'Helm', 3551918588: 'Arme', 14239492: 'Brust', 20886954: 'Beine', 1585787867: 'Klassen-Item', 3284755031: 'Fokus' };
    PAGES.player = async () => {
        if (!S.player) return go('friends');
        loading('Lade Profil …');
        const p = await api('playerProfile', S.player.t, S.player.id);
        S.player.name = p.name; S.player.bungieId = p.bungieId;
        $('#title').textContent = p.name || 'Hüter-Profil';
        if (p.emblem) putEmblem(p.membershipType + ':' + p.membershipId, p.emblem, p.emblemBg);
        const cur = p.characters.find(c => c.activity);
        const hours = Math.round(p.minutesTotal / 60);
        let out = '<div class="row" style="margin-bottom:10px"><button class="btn ghost small" data-act="profile-back">← Zurück</button></div>'
            + '<div class="prof-hero"' + (p.emblemBg ? ' style="background-image:linear-gradient(90deg, rgba(8,11,18,.15), rgba(8,11,18,.88) 62%), url(\'' + esc(img(p.emblemBg)).replace(/'/g, '') + '\')"' : '') + '>'
            + (p.emblem ? '<img class="prof-emb" src="' + esc(img(p.emblem)) + '" alt="">' : '<span class="prof-emb none"></span>')
            + '<div class="prof-main"><div class="prof-name">' + esc(p.name) + (p.code ? '<span class="muted">#' + String(p.code).padStart(4, '0') + '</span>' : '') + '</div>'
            + '<div class="prof-sub">' + (cur ? '<span class="ok">● ▶ ' + esc(cur.activity.name || 'in einer Aktivität') + '</span>' : '<span class="muted">zuletzt gespielt ' + esc(p.lastPlayed ? ago(p.lastPlayed) : '–') + '</span>')
            + (p.clan ? ' · 🛡 ' + esc(p.clan.name) : '') + '</div>'
            + '<div class="prof-badges"><span class="pb" data-tip="Hüterrang (höchster jemals)">🎖 Rang ' + p.guardianRank + (p.lifetimeGuardianRank > p.guardianRank ? ' <small>(max. ' + p.lifetimeGuardianRank + ')</small>' : '') + '</span>'
            + '<span class="pb" data-tip="Triumph-Punkte (aktiv / gesamt)">🏆 ' + num(p.triumphs) + (p.lifetimeTriumphs ? ' <small>/ ' + num(p.lifetimeTriumphs) + '</small>' : '') + '</span>'
            + '<span class="pb">⏱ ' + num(hours) + ' Std.</span>' + (p.characters.length ? '<span class="pb">✦ ' + Math.max(...p.characters.map(c => c.light)) + '</span>' : '') + '</div></div>'
            + '<div class="prof-act">' + (p.bungieId ? '<button class="btn small" data-act="soc-dm" data-id="' + esc(p.bungieId) + '" data-n="' + esc(p.name) + '">💬 Nachricht</button>' : '')
            + '<button class="btn ghost small" data-act="open" data-url="https://www.bungie.net/7/de/User/Profile/' + esc(p.membershipType) + '/' + esc(p.membershipId) + '">Bungie.net ↗</button>'
            + '<button class="btn ghost small" data-act="profile" data-t="' + esc(p.membershipType) + '" data-id="' + esc(p.membershipId) + '">⟳</button></div></div>';
        if (p.status || p.bio) out += '<div class="panel" style="margin-top:14px"><div class="ptitle">// Über</div>' + (p.status ? '<div style="margin-bottom:6px"><i>„' + esc(p.status) + '“</i></div>' : '') + (p.bio ? '<div class="small" style="white-space:pre-wrap">' + esc(p.bio) + '</div>' : '') + '</div>';
        out += '<div class="ptitle" style="margin:16px 0 8px">// Charaktere</div><div class="prof-chars">' + p.characters.map(c => '<div class="panel prof-char"><div class="char" style="background-image:url(\'' + esc(img(c.emblemBg)) + '\')"><div><div class="cn">' + esc(c.className) + (c.titleName ? ' <span class="small" style="color:var(--gold)">„' + esc(c.titleName) + '“</span>' : '') + '</div><div class="cs">' + esc(c.race) + ' · ' + (c.activity ? '▶ ' + esc(c.activity.name) : esc(ago(c.lastPlayed))) + '</div></div><div class="pl">✦' + esc(c.light) + '</div></div>'
            + (c.equipment.length ? '<div class="prof-eq">' + c.equipment.map(i => '<div class="prof-it' + (i.exotic ? ' ex' : '') + '" data-act="ipop" data-hash="' + i.hash + '" data-iid="' + esc(i.id || '') + '" data-t="' + esc(p.membershipType) + '" data-mid="' + esc(p.membershipId) + '" style="cursor:pointer" data-tip="' + esc((SLOT_NAMES[i.slot] || '') + ': ' + i.name + (i.type ? ' · ' + i.type : '')) + '"><img src="' + esc(img(i.icon)) + '" alt=""><span>' + esc(i.name) + '</span></div>').join('') + '</div>' : '<div class="muted small" style="padding:8px">Ausrüstung nicht öffentlich.</div>')
            + '<div class="muted small" style="padding:4px 8px 0">' + num(Math.round(c.minutes / 60)) + ' Std. gespielt</div></div>').join('') + '</div>';
        if (p.stats) {
            const L = [['activitiesCleared', 'Aktivitäten geschafft'], ['kills', 'Kills'], ['deaths', 'Tode'], ['killsDeathsRatio', 'K/D'], ['efficiency', 'Effizienz'], ['bestSingleGameKills', 'Beste Runde (Kills)'], ['longestKillSpree', 'Längste Serie'], ['secondsPlayed', 'Spielzeit']];
            out += '<div class="grid" style="margin-top:14px">' + [['pve', '// PvE'], ['pvp', '// PvP']].map(([k, n]) => '<div class="panel"><div class="ptitle">' + n + '</div>' + L.map(([key, lbl]) => kv(lbl, p.stats[k][key])).join('') + '</div>').join('')
                + (p.clan ? '<div class="panel"><div class="ptitle">// Clan</div><b>' + esc(p.clan.name) + '</b><div class="muted small">' + esc(p.clan.motto) + '</div>' + kv('Mitglieder', p.clan.members) + '</div>' : '') + '</div>';
        }
        if (p.privateParts.length) out += '<p class="muted small" style="margin-top:12px">Nicht öffentlich: ' + esc(p.privateParts.join(', ')) + ' (Privatsphäre-Einstellung auf Bungie.net).</p>';
        view(out);
    };

    /* ---------- Waffen- & Rüstungs-Popup ---------- */
    const DMG_IC = { 1: '⚪', 2: '⚡', 3: '🔥', 4: '🟣', 6: '❄', 7: '🟢' };
    const TIER_N = { 6: 'Exotisch', 5: 'Legendär', 4: 'Selten', 3: 'Ungewöhnlich', 2: 'Gewöhnlich' };
    async function openPop(hash, inst) {
        closePop();
        const back = document.createElement('div'); back.id = 'ipop'; back.className = 'ipop-back'; back.dataset.act = 'ipop-close';
        back.innerHTML = '<div class="ipop"><div class="loading" style="padding:60px">Lade Gegenstand …</div></div>';
        document.body.appendChild(back);
        let d;
        try { d = await api('itemFull', hash, inst || {}); } catch (e) { back.querySelector('.ipop').innerHTML = '<div class="panel empty bad">' + esc(e.message) + '</div>'; return; }
        if (!document.getElementById('ipop')) return;
        back.querySelector('.ipop').outerHTML = popHtml(d);
    }
    function closePop() { const x = document.getElementById('ipop'); if (x) x.remove(); }
    function popHtml(d) {
        const max = s => /Magazin|Magazine|Munition|Ammo|Ladezeit|Charge/i.test(s.name) ? Math.max(100, s.value) : 100;
        const sub = [d.type, TIER_N[d.tier] || d.tierName, d.damageName && (DMG_IC[d.damage] || '') + ' ' + d.damageName, d.ammo && '🔫 ' + d.ammo, d.armor && d.className].filter(Boolean).map(esc).join(' · ');
        let h = '<div class="ipop t' + (d.tier || 5) + '" role="dialog" aria-label="' + esc(d.name) + '">'
            + '<div class="ip-head"' + (d.screenshot ? ' style="background-image:linear-gradient(90deg, rgba(8,10,16,.95) 30%, rgba(8,10,16,.55)), url(\'' + esc(img(d.screenshot)).replace(/'/g, '') + '\')"' : '') + '>'
            + '<button class="x" data-act="ipop-close" title="Schließen (Esc)" aria-label="Schließen">✕</button>'
            + '<div class="ip-icon" style="background-image:url(\'' + esc(img(d.icon)) + '\')">' + (d.watermark ? '<i style="background-image:url(\'' + esc(img(d.watermark)) + '\')"></i>' : '') + '</div>'
            + '<div class="ip-title"><h2>' + esc(d.name) + '</h2><div class="ip-sub">' + sub + '</div>'
            + (d.power ? '<div class="ip-power">✦ ' + d.power + (d.instFrom === 'other' ? ' <small>(dieses Exemplar)</small>' : d.instFrom === 'mine' ? ' <small>(dein Exemplar)</small>' : '') + '</div>' : '')
            + (d.flavor ? '<div class="ip-flavor">„' + esc(d.flavor) + '“</div>' : '') + '</div></div><div class="ip-body"><div class="ip-left">';
        if (d.intrinsic) h += '<div class="ip-intr"><img src="' + esc(img(d.intrinsic.icon)) + '" alt=""><div><b>' + esc(d.intrinsic.name) + '</b><div class="small muted">' + esc(d.intrinsic.desc) + '</div></div></div>';
        if (d.stats.length) h += '<h5>Werte</h5>' + d.stats.map(st => '<div class="stat"><span class="muted">' + esc(st.name) + '</span><div class="bar"><i style="width:' + Math.min(100, st.value / max(st) * 100) + '%"></i></div><b>' + st.value + '</b></div>').join('')
            + (d.armor && d.stats.length ? '<div class="small muted" style="margin-top:4px">Summe ' + d.stats.reduce((a, x) => a + (x.value || 0), 0) + '</div>' : '');
        if (d.source || d.season) h += '<h5>Herkunft</h5><div class="small">' + esc(d.source || '–') + '</div>' + (d.season ? '<div class="small muted">' + esc(d.season) + '</div>' : '');
        if (d.desc && !d.columns.length) h += '<h5>Beschreibung</h5><div class="small">' + esc(d.desc) + '</div>';
        h += '</div><div class="ip-right">';
        if (d.columns.length) {
            h += '<h5>' + (d.columns.some(c => c.random) ? 'Mögliche Perks' : 'Perks') + ' <span class="muted small">' + (d.plugged.length ? '▣ = dieses Exemplar · ' : '') + (d.recommended && d.recommended.length ? '⭐ = empfohlen · ' : '') + '♥ = Lieblings-Perk</span></h5><div class="ip-cols">'
                + d.columns.map(c => '<div class="ip-col"><div class="ip-colh">' + esc(c.name) + '</div>' + c.perks.map(p => '<div class="ip-perk' + (p.cur ? ' cur' : '') + (p.god ? ' god' : '') + '" data-tip="' + esc(p.name + (p.desc ? ' – ' + p.desc : '')) + '">'
                    + '<img src="' + esc(img(p.icon)) + '" alt=""><span>' + esc(p.name) + '</span>' + (p.god ? '<em>⭐</em>' : '') + (p.fav ? '<em>♥</em>' : '') + '</div>').join('') + '</div>').join('') + '</div>';
        }
        if (d.recommended && d.recommended.length) h += '<h5>⭐ Empfohlene Rolls <span class="muted small">(Community-Wunschliste)</span></h5>' + d.recommended.map(r => '<div class="ip-rec"><b>' + r.perks.map(esc).join(' + ') + '</b>' + (r.notes ? '<div class="small muted">' + esc(r.notes) + '</div>' : '') + '</div>').join('');
        if (d.own && d.own.length) {
            const where = o => o.owner === 'vault' ? 'Tresor' : ((S.chars && S.chars.characters.find(c => c.id === o.owner)) || {}).className || 'Charakter';
            h += '<h5>🎒 Deine Exemplare (' + d.own.length + ')</h5><div class="ip-own">' + d.own.sort((a, b) => (b.match || 0) - (a.match || 0) || b.power - a.power).map(o => '<div class="li"><div class="grow"><b>✦ ' + o.power + '</b> <span class="muted small">' + esc(where(o)) + (o.equipped ? ' · ausgerüstet' : '') + (o.locked ? ' · 🔒' : '') + (o.total ? ' · Summe ' + o.total : '') + '</span>'
                + (o.match !== undefined ? '<div class="small ' + (o.match === 100 ? 'ok' : o.match >= 75 ? 'warn' : 'muted') + '">' + (o.match === 100 ? '⭐ God-Roll' : o.match + ' % eines empfohlenen Rolls') + '</div>' : '') + '</div>'
                + '<button class="btn ghost small" data-act="ipop" data-hash="' + d.hash + '" data-iid="' + esc(o.id) + '">Perks</button><button class="btn small" data-act="ipop-inv" data-id="' + esc(o.id) + '">Im Inventar</button></div>').join('') + '</div>';
        } else if (S.settings && S.settings.loggedIn && (d.weapon || d.armor)) h += '<h5>🎒 Deine Exemplare</h5><div class="small muted">Du besitzt diesen Gegenstand gerade nicht.</div>';
        h += '</div></div><div class="ip-foot"><button class="btn ghost small" data-act="ipop-db" data-q="' + esc(d.name) + '">🗃 In der Datenbank</button>' + (d.weapon ? '<button class="btn ghost small" data-act="cmp-add" data-hash="' + d.hash + '" data-n="' + esc(d.name) + '">⚖ Vergleichen</button>' : '')
            + (d.own && d.own.length ? '<button class="btn ghost small" data-act="ipop-search" data-q="' + esc(d.name) + '">🔎 Im Inventar filtern</button>' : '') + '<span class="muted small" style="margin-left:auto">Hash ' + d.hash + '</span></div></div>';
        return h;
    }

    /* ---------- 🗃 Waffen- & Rüstungs-Datenbank ---------- */
    S.db = { q: '', kind: 'all', tier: 'all', cls: '', dmg: '' };
    PAGES.db = async () => {
        const f = S.db;
        view('<div class="panel" style="margin-bottom:12px"><div class="row"><input id="db-q" placeholder="Name oder Typ, z. B. „Handfeuerwaffe“, „Gjallarhorn“ …" value="' + esc(f.q) + '" style="flex:3 1 260px">'
            + '<select id="db-kind"><option value="all">Alles</option><option value="weapon"' + (f.kind === 'weapon' ? ' selected' : '') + '>Waffen</option><option value="armor"' + (f.kind === 'armor' ? ' selected' : '') + '>Rüstung</option></select>'
            + '<select id="db-tier"><option value="all">Legendär + Exotisch</option><option value="exotic"' + (f.tier === 'exotic' ? ' selected' : '') + '>Nur Exotisch</option><option value="legendary"' + (f.tier === 'legendary' ? ' selected' : '') + '>Nur Legendär</option></select>'
            + '<select id="db-dmg"><option value="">Jedes Element</option>' + [[1, 'Kinetisch'], [2, 'Arkus'], [3, 'Solar'], [4, 'Leere'], [6, 'Stasis'], [7, 'Strang']].map(([k, n]) => '<option value="' + k + '"' + (String(f.dmg) === String(k) ? ' selected' : '') + '>' + DMG_IC[k] + ' ' + n + '</option>').join('') + '</select>'
            + '<select id="db-cls"><option value="">Jede Klasse</option>' + ['Titan', 'Jäger', 'Warlock'].map((n, k) => '<option value="' + k + '"' + (String(f.cls) === String(k) ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>'
            + '<button class="btn" data-act="db-go">Suchen</button></div><div class="muted small" style="margin-top:6px">Alle Waffen und Rüstungen aus dem Destiny-Manifest – Klick öffnet die Großansicht mit allen möglichen Perks, Werten, Herkunft und empfohlenen Rolls.</div></div><div id="db-res"><div class="loading">Suche …</div></div>');
        dbSearch();
    };
    async function dbSearch() {
        const el = $('#db-res'); if (!el) return;
        try {
            const r = await api('itemSearch', S.db.q, { kind: S.db.kind, tier: S.db.tier, cls: S.db.cls, dmg: S.db.dmg });
            el.innerHTML = r.items.length ? '<div class="muted small" style="margin-bottom:8px">' + (r.total > r.items.length ? r.items.length + ' von ' + r.total + '+ Treffern – genauer suchen' : r.items.length + ' Treffer') + '</div><div class="db-grid">'
                + r.items.map(i => '<div class="db-it t' + (i.tier || 5) + '" data-act="ipop" data-hash="' + i.hash + '"><div class="it t' + (i.tier || 5) + '" style="background-image:url(\'' + esc(img(i.icon)) + '\')">' + (i.wm ? '<div class="wm" style="background-image:url(\'' + esc(img(i.wm)) + '\')"></div>' : '') + '</div><div><div class="n">' + esc(i.name) + '</div><div class="muted small">' + (i.weapon && DMG_IC[i.dmg] ? DMG_IC[i.dmg] + ' ' : '') + esc(i.type) + '</div></div></div>').join('') + '</div>'
                : '<div class="panel empty">Nichts gefunden.</div>';
        } catch (e) { el.innerHTML = '<div class="panel bad">' + esc(e.message) + '</div>'; }
    }

    /* ---------- Aktivitäten & Statistik ---------- */
    const MODES = [[0, 'Alle'], [4, 'Raid'], [82, 'Dungeon'], [5, 'Schmelztiegel'], [63, 'Gambit'], [18, 'Strikes'], [46, 'Dämmerung'], [7, 'PvE']];
    PAGES.activities = async () => {
        loading();
        if (!S.chars) S.chars = await api('characters');
        const cid = S.cache.actChar || S.chars.characters[0].id, mode = S.cache.actMode || 0;
        const r = await api('activities', cid, { mode, count: 40 });
        view('<div class="tabs">' + S.chars.characters.map(c => '<button class="btn' + (c.id === cid ? ' on' : '') + '" data-act="act-char" data-c="' + esc(c.id) + '">' + esc(c.className) + '</button>').join('') + '<span style="width:20px"></span>' + MODES.map(([m, n]) => '<button class="btn' + (m === mode ? ' on' : '') + '" data-act="act-mode" data-m="' + m + '">' + n + '</button>').join('') + '</div>'
            + '<div class="panel"><table class="t"><tr><th>Datum</th><th>Aktivität</th><th>Dauer</th><th>K</th><th>T</th><th>A</th><th>K/T</th><th></th></tr>' + r.activities.map(a => '<tr class="click" data-act="pgcr" data-id="' + esc(a.id) + '"><td class="muted">' + esc(dt(a.date)) + '</td><td>' + esc(a.name) + '</td><td>' + esc(dur(a.seconds)) + '</td><td>' + a.kills + '</td><td>' + a.deaths + '</td><td>' + a.assists + '</td><td>' + Number(a.kd).toFixed(2) + '</td><td>' + (a.completed ? '<span class="ok">✔</span>' : esc(a.standing)) + '</td></tr>').join('') + '</table>' + (r.activities.length ? '' : '<div class="empty">Keine Aktivitäten.</div>') + '</div><div id="pgcr" style="margin-top:14px"></div>');
    };
    async function showPgcr(id) {
        $('#pgcr').innerHTML = '<div class="loading">Lade Bericht …</div>';
        try {
            const r = await api('pgcr', id);
            $('#pgcr').innerHTML = '<div class="card"><div class="img" style="background-image:url(\'' + esc(img(r.image)) + '\')"><div class="ov">' + esc(r.name) + ' · ' + esc(dt(r.date)) + '</div></div><div class="body"><table class="t"><tr><th>Spieler</th><th>Klasse</th><th>Licht</th><th>K</th><th>T</th><th>A</th><th>Punkte</th></tr>' + r.players.map(p => '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.className) + '</td><td>' + p.light + '</td><td>' + p.kills + '</td><td>' + p.deaths + '</td><td>' + p.assists + '</td><td>' + num(p.score) + '</td></tr>').join('') + '</table></div></div>';
        } catch (e) { $('#pgcr').innerHTML = '<div class="bad">' + esc(e.message) + '</div>'; }
    }
    PAGES.stats = async () => {
        loading();
        const r = await api('stats');
        const L = { activitiesCleared: 'Abgeschlossene Aktivitäten', kills: 'Besiegte Gegner', deaths: 'Tode', assists: 'Assists', killsDeathsRatio: 'K/T', efficiency: 'Effizienz', precisionKills: 'Präzisions-Kills', secondsPlayed: 'Spielzeit', longestKillSpree: 'Längste Serie', bestSingleGameKills: 'Meiste Kills (Spiel)', resurrectionsPerformed: 'Wiederbelebungen', publicEventsCompleted: 'Öffentliche Events', heroicPublicEventsCompleted: 'davon heroisch', orbsDropped: 'Kraftkugeln', longestKillDistance: 'Weitester Kill', highestLightLevel: 'Höchstes Licht' };
        const col = (t, o) => '<div class="panel"><div class="ptitle">// ' + t + '</div>' + Object.entries(L).filter(([k]) => o[k] && o[k] !== '–').map(([k, n]) => kv(n, o[k])).join('') + '</div>';
        view('<div class="grid">' + col('PvE', r.pve) + col('PvP', r.pvp) + col('Gesamt', r.total) + '</div>');
    };

    /* ---------- News ---------- */
    PAGES.news = async () => {
        loading();
        const r = await api('news', 0);
        view('<div class="grid">' + r.articles.map(n => '<div class="card" style="cursor:pointer" data-act="open" data-url="' + esc(n.link) + '"><div class="img news-img" style="background-image:' + (n.image ? 'url(\'' + esc(img(n.image)) + '\')' : 'none') + esc(newsFallback()) + '"></div><div class="body"><b>' + esc(n.title) + '</b><div class="muted small">' + esc(dt(n.date)) + '</div><div class="small" style="margin-top:6px">' + esc(n.desc) + '</div></div></div>').join('') + '</div>');
    };

    /* ================= 0.10: neue Seiten ================= */
    const SLOT_N = { [B.kinetic]: 'Kinetisch', [B.energy]: 'Energie', [B.power]: 'Schwer', [B.helmet]: 'Helm', [B.gauntlets]: 'Handschuhe', [B.chest]: 'Brust', [B.legs]: 'Beine', [B.classItem]: 'Klassen-Gegenstand' };
    const ownerName = o => o === 'vault' ? 'Tresor' : ((S.chars && S.chars.characters.find(c => c.id === o)) || {}).className || '';
    const pct = (a, b) => Math.round(Math.max(0, Math.min(1, b ? a / b : 0)) * 100);
    const barRow = (label, n, max, extra) => '<div class="brow"><span class="bl">' + esc(label) + '</span><div class="bar"><i style="width:' + pct(n, max) + '%"></i></div><b>' + num(n) + '</b>' + (extra ? '<span class="muted small">' + extra + '</span>' : '') + '</div>';
    const barList = (list, keyName = 'key', valName = 'n') => { const max = Math.max(1, ...list.map(x => x[valName])); return list.length ? list.map(x => barRow(x[keyName], x[valName], max)).join('') : '<div class="muted small">–</div>'; };
    /** kleines Symbol, Klick öffnet das Gegenstands-Popup */
    const popTile = (x, cls = '') => '<div class="it t' + (x.tier || 5) + ' ' + cls + '" data-act="ipop" data-hash="' + x.hash + '"' + (x.id ? ' data-iid="' + esc(x.id) + '"' : '') + ' title="' + esc(x.name + (x.power ? ' · ' + x.power : '') + (x.owner ? ' · ' + ownerName(x.owner) : '')) + '" style="background-image:url(\'' + esc(img(x.icon)) + '\')">' + (x.power ? '<span class="pw">' + x.power + '</span>' : '') + '</div>';
    const charTabs = (act, cur, all) => '<div class="tabs">' + (all ? '<button class="btn' + (!cur ? ' on' : '') + '" data-act="' + act + '" data-c="">Alle</button>' : '') + S.chars.characters.map(c => '<button class="btn' + (c.id === cur ? ' on' : '') + '" data-act="' + act + '" data-c="' + esc(c.id) + '">' + esc(c.className) + '</button>').join('') + '</div>';
    async function needChars() { if (!S.chars) S.chars = await api('characters'); return S.chars; }
    function download(text, name, type = 'text/csv;charset=utf-8') {
        const a2 = document.createElement('a'); a2.href = URL.createObjectURL(new Blob([text], { type })); a2.download = name; a2.click();
        setTimeout(() => URL.revokeObjectURL(a2.href), 5000);
    }

    /* ---------- Exotics pro Klasse ---------- */
    PAGES.exotics = async () => {
        loading('Exotics werden gesammelt …');
        const r = S.cache.exotics || (S.cache.exotics = await api('exotics'));
        const tab = S.cache.exTab === undefined ? 0 : S.cache.exTab;
        const g = tab === 3 ? r.weapons : r.classes[tab];
        let out = '<div class="tabs">' + [0, 1, 2, 3].map(k => { const x = k === 3 ? r.weapons : r.classes[k]; return '<button class="btn' + (k === tab ? ' on' : '') + '" data-act="ex-tab" data-t="' + k + '">' + (k === 3 ? 'Waffen' : esc(CLASS_NAMES[k])) + ' <span class="muted small">' + x.collected + '/' + x.total + '</span></button>'; }).join('') + '</div>';
        out += '<div class="panel" style="margin-bottom:14px"><div class="row"><div class="grow"><b>' + g.collected + ' von ' + g.total + '</b> exotischen ' + (tab === 3 ? 'Waffen' : 'Rüstungsteilen') + ' freigeschaltet · <b>' + g.owned + '</b> davon im Inventar/Tresor</div><span class="muted small">hell = im Besitz · ✔ = in der Sammlung (abholbar) · grau = fehlt</span></div><div class="bar gold" style="margin-top:8px"><i style="width:' + pct(g.collected, g.total) + '%"></i></div></div>';
        out += g.slots.map(s => '<div class="panel" style="margin-bottom:12px"><div class="ptitle">// ' + esc(SLOT_N[s.bucket] || '') + ' <span class="muted small">' + s.items.filter(i => i.collected).length + '/' + s.items.length + '</span></div><div class="coll">'
            + s.items.map(i => '<div class="it t6' + (i.collected ? '' : ' missing') + (i.collected && !i.owned ? ' coll-only' : '') + '" data-act="ipop" data-hash="' + i.hash + '" title="' + esc(i.name + (i.owned ? ' · im Besitz' : i.collected ? ' · in der Sammlung' : ' · fehlt noch')) + '" style="background-image:url(\'' + esc(img(i.icon)) + '\')">' + (i.collected && !i.owned ? '<span class="tg">✔</span>' : '') + '</div>').join('') + '</div></div>').join('');
        view(out);
    };

    /* ---------- Vergleich (bis zu 4) ---------- */
    S.cmpList = [];
    function addCompare(ref) {
        if (S.cmpList.some(x => (ref.id && x.id === ref.id) || (!ref.id && !x.id && x.hash === ref.hash))) return toast('Ist schon im Vergleich.');
        if (S.cmpList.length >= 4) S.cmpList.shift();
        S.cmpList.push(ref); toast('„' + (ref.name || 'Gegenstand') + '“ zum Vergleich hinzugefügt (' + S.cmpList.length + '/4).');
    }
    PAGES.compare = async () => {
        let out = '<div class="panel" style="margin-bottom:14px"><div class="row"><input id="cmp-q" placeholder="Waffe aus der Datenbank hinzufügen, z. B. „Fatebringer“" style="flex:1"><button class="btn" data-act="cmp-find">Suchen</button>' + (S.cmpList.length ? '<button class="btn ghost" data-act="cmp-reset">Alle entfernen</button>' : '') + '</div><div id="cmp-found"></div><div class="muted small" style="margin-top:6px">Auch über das Gegenstands-Popup („⚖ Vergleichen“) oder die Detail-Ansicht im Inventar. Bis zu 4 Gegenstände; der beste Wert je Zeile ist hervorgehoben.</div></div><div id="cmp-res"></div>';
        view(out);
        if (!S.cmpList.length) { $('#cmp-res').innerHTML = '<div class="panel empty">Noch nichts im Vergleich.</div>'; return; }
        $('#cmp-res').innerHTML = '<div class="loading">Vergleiche …</div>';
        const r = await api('compare', S.cmpList);
        const cols = r.items.length;
        $('#cmp-res').innerHTML = '<div class="panel" style="overflow:auto"><table class="t cmp"><tr><th></th>' + r.items.map((i, k) => '<th><div class="row" style="gap:8px">' + popTile({ ...i, tier: 5 }) + '<div><div class="n">' + esc(i.name) + '</div><div class="muted small">' + esc(i.type) + (i.power ? ' · ✦ ' + i.power : '') + (i.id ? ' · eigenes' : '') + '</div></div><button class="btn ghost small" data-act="cmp-rm" data-k="' + k + '" title="Entfernen" aria-label="Entfernen">✕</button></div></th>').join('') + '</tr>'
            + r.rows.map(row => '<tr><td class="muted">' + esc(row.name) + '</td>' + row.values.map(v => '<td>' + (v === null ? '<span class="muted">–</span>' : '<div class="cmp-v' + (row.best !== null && v === row.best ? ' best' : '') + '"><div class="bar"><i style="width:' + pct(v, row.max) + '%"></i></div><b>' + v + '</b></div>') + '</td>').join('') + '</tr>').join('')
            + (r.items.some(i => i.perks.length) ? '<tr><td class="muted">Perks</td>' + r.items.map(i => '<td class="small">' + esc(i.perks.join(' · ') || '–') + '</td>').join('') + '</tr>' : '')
            + '</table>' + (cols < 2 ? '<div class="muted small" style="margin-top:8px">Füge noch etwas hinzu, um zu vergleichen.</div>' : '') + '</div>';
    };
    async function compareFind() {
        const q = $('#cmp-q').value.trim(); if (q.length < 2) return;
        const r = await api('itemSearch', q, { kind: 'weapon', tier: 'all' });
        $('#cmp-found').innerHTML = '<div class="items" style="margin-top:8px">' + r.items.slice(0, 24).map(i => '<div class="it t' + (i.tier || 5) + '" data-act="cmp-add" data-hash="' + i.hash + '" data-n="' + esc(i.name) + '" title="' + esc(i.name) + ' – hinzufügen" style="background-image:url(\'' + esc(img(i.icon)) + '\')"></div>').join('') + '</div>';
    }

    /* ---------- Perk-Suche ---------- */
    PAGES.perks = async () => {
        view('<div class="panel" style="margin-bottom:14px"><div class="row"><input id="pk-q" placeholder="Perk-Name, z. B. „Kill-Clip“, „Unterbrechung“ …" value="' + esc(S.cache.pkQ || '') + '" style="flex:1"><button class="btn" data-act="pk-go">Suchen</button></div><div class="muted small" style="margin-top:6px">Durchsucht alle gewürfelten Perks deiner Waffen (auch nicht eingesetzte Optionen). <b>●</b> = gerade eingesetzt.</div></div><div id="pk-res"></div>');
        if (S.cache.pkQ) perkGo();
    };
    async function perkGo() {
        const q = ($('#pk-q') || {}).value || ''; S.cache.pkQ = q.trim();
        const el = $('#pk-res'); if (!el) return;
        if (S.cache.pkQ.length < 2) { el.innerHTML = '<div class="panel empty">Mindestens 2 Zeichen.</div>'; return; }
        el.innerHTML = '<div class="loading">Suche …</div>';
        if (!S.chars) await needChars();
        const r = await api('perkSearch', S.cache.pkQ);
        el.innerHTML = r.perks.length ? '<div class="muted small" style="margin-bottom:8px">' + r.total + ' passende Perks</div><div class="grid">' + r.perks.map(p => '<div class="panel"><div class="row" style="margin-bottom:8px">' + (p.icon ? '<img src="' + esc(img(p.icon)) + '" style="width:32px;height:32px;border-radius:50%;background:#2a2f3a">' : '') + '<div class="grow"><b>' + esc(p.name) + '</b> <span class="muted small">auf ' + p.items.length + ' Waffe' + (p.items.length === 1 ? '' : 'n') + '</span><div class="muted small">' + esc(p.desc.slice(0, 140)) + '</div></div></div><div class="items">'
            + p.items.map(i => '<div class="pk-i">' + popTile(i) + (i.active ? '<span class="pk-on" title="eingesetzt">●</span>' : '') + '</div>').join('') + '</div></div>').join('') + '</div>' : '<div class="panel empty">Kein Perk gefunden.</div>';
    }

    /* ---------- Tags & Notizen ---------- */
    PAGES.tagged = async () => {
        loading();
        await needChars();
        const r = await api('taggedItems');
        const f = S.cache.tagFilter || '';
        const rows = r.items.filter(x => !f || x.tag === f || (f === 'note' && x.note));
        let out = '<div class="tabs"><button class="btn' + (!f ? ' on' : '') + '" data-act="tag-filter" data-t="">Alle ' + r.items.length + '</button>' + r.list.map(t => '<button class="btn' + (f === t ? ' on' : '') + '" data-act="tag-filter" data-t="' + t + '">' + esc(t) + ' ' + (r.counts[t] || 0) + '</button>').join('') + '<button class="btn' + (f === 'note' ? ' on' : '') + '" data-act="tag-filter" data-t="note">mit Notiz</button>'
            + (r.orphans.length ? '<button class="btn bad small" data-act="tag-clean" style="margin-left:auto">🧹 ' + r.orphans.length + ' verwaiste entfernen</button>' : '') + '</div>';
        out += rows.length ? '<div class="panel"><table class="t"><tr><th></th><th>Gegenstand</th><th>Ort</th><th>Tag</th><th>Notiz</th></tr>' + rows.map(x => '<tr' + (x.missing ? ' style="opacity:.5"' : '') + '><td style="width:52px">' + (x.missing ? '<span class="muted small">weg</span>' : popTile(x)) + '</td><td>' + (x.missing ? '<span class="muted">nicht mehr vorhanden (ID ' + esc(x.id) + ')</span>' : '<b>' + esc(x.name) + '</b><div class="muted small">' + esc(x.type) + '</div>') + '</td><td class="muted small">' + esc(x.missing ? '' : ownerName(x.owner)) + '</td>'
            + '<td><select data-act="tag" data-id="' + esc(x.id) + '"><option value="">–</option>' + r.list.map(t => '<option' + (x.tag === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></td><td><textarea data-act="note" data-id="' + esc(x.id) + '" rows="1" maxlength="300" style="width:100%;min-width:180px">' + esc(x.note) + '</textarea></td></tr>').join('') + '</table></div>'
            : '<div class="panel empty">Noch keine Tags oder Notizen. Vergib sie in der Detail-Ansicht im Inventar.</div>';
        view(out);
    };

    /* ---------- Tresor-Statistik ---------- */
    PAGES.vaultstats = async () => {
        loading();
        const r = await api('vaultStats');
        const warn = r.pct >= 90 ? 'bad' : r.pct >= 75 ? 'warn' : '';
        let out = '<div class="grid sm" style="margin-bottom:14px"><div class="panel"><div class="ptitle">// Tresor</div><div class="big' + (warn ? ' ' + warn : '') + '">' + num(r.used) + ' / ' + num(r.size) + '</div><div class="bar' + (r.pct >= 90 ? ' gold' : '') + '" style="margin-top:6px"><i style="width:' + r.pct + '%"></i></div><div class="muted small" style="margin-top:4px">' + num(r.free) + ' Plätze frei (' + r.pct + ' % belegt)</div></div>'
            + '<div class="panel"><div class="ptitle">// Aufteilung</div>' + kv('Waffen', num(r.weapons)) + kv('Rüstung', num(r.armor)) + kv('Sonstiges', num(r.other)) + kv('Gesperrt', num(r.locked)) + kv('Gefertigte Waffen', num(r.crafted)) + '</div>'
            + '<div class="panel"><div class="ptitle">// Seltenheit</div>' + barList(r.byTier) + '</div></div>';
        out += '<div class="grid"><div class="panel"><div class="ptitle">// Waffen-Typen</div>' + barList(r.weaponTypes.slice(0, 14)) + '</div><div class="panel"><div class="ptitle">// Elemente</div>' + barList(r.damage) + '<div class="ptitle" style="margin-top:14px">// Rüstung nach Klasse</div>' + barList(r.armorClass) + '</div>'
            + '<div class="panel"><div class="ptitle">// Fächer</div>' + barList(r.byBucket.slice(0, 12)) + '</div><div class="panel"><div class="ptitle">// Am häufigsten doppelt</div>' + barList(r.duplicates) + '<button class="btn ghost small" style="margin-top:8px" data-act="go" data-p="vaultclean">🧹 Tresor aufräumen</button></div></div>';
        view(out);
    };

    /* ---------- Kopfgelder & Quests ---------- */
    PAGES.pursuits = async () => {
        loading('Aufträge werden geladen …');
        const r = await api('pursuits');
        const f = S.cache.purFilter || 'all';
        let out = '<div class="tabs">' + [['all', 'Alle'], ['bounty', 'Kopfgelder'], ['quest', 'Quests'], ['ready', 'Fertig']].map(([k, n]) => '<button class="btn' + (f === k ? ' on' : '') + '" data-act="pur-filter" data-t="' + k + '">' + n + '</button>').join('') + '</div><div class="grid">';
        out += r.characters.map(c => {
            const list = c.items.filter(i => f === 'all' || (f === 'ready' ? i.done : i.kind === f));
            return '<div class="panel"><div class="ptitle">// ' + esc(c.className) + ' <span class="muted small">' + c.bounties + ' Kopfgelder · ' + c.quests + ' Quests' + (c.ready ? ' · <span class="ok">' + c.ready + ' fertig</span>' : '') + '</span></div><div class="list">'
                + (list.length ? list.map(i => '<div class="li"><img src="' + esc(img(i.icon)) + '" alt=""><div class="grow"><div class="n">' + esc(i.name) + (i.done ? ' <span class="ok">✔ abgeben</span>' : '') + (i.tracked ? ' <span class="tag on">verfolgt</span>' : '') + '</div><div class="muted small">' + esc(i.type)
                    + (i.expires ? ' · ' + (i.expired ? '<span class="bad">abgelaufen</span>' : 'läuft ab in ' + esc(until(i.expires))) : '') + '</div>'
                    + i.objectives.slice(0, 4).map(o => '<div class="small" style="margin-top:3px">' + esc(o.name || 'Ziel') + ' <span class="muted">' + num(Math.min(o.progress, o.total)) + ' / ' + num(o.total) + '</span></div>').join('')
                    + (i.objectives.length ? '<div class="bar" style="margin-top:4px"><i style="width:' + i.pct + '%"></i></div>' : '') + '</div></div>').join('') : '<div class="muted small">Nichts hier.</div>') + '</div></div>';
        }).join('') + '</div>';
        view(out);
    };

    /* ---------- Fast geschafft / Abholbereit ---------- */
    PAGES.near = async () => {
        loading('Triumphe werden durchsucht …');
        const min = S.cache.nearMin || 0.6;
        const r = await api('nearRecords', { min });
        let out = '<div class="panel" style="margin-bottom:14px"><div class="row"><label>Ab Fortschritt <select id="near-min" data-act="near-min">' + [0.5, 0.6, 0.75, 0.9].map(v => '<option value="' + v + '"' + (v === min ? ' selected' : '') + '>' + Math.round(v * 100) + ' %</option>').join('') + '</select></label><span class="muted small">Triumphe, bei denen nicht mehr viel fehlt – und solche, deren Belohnung du nur noch abholen musst.</span></div></div>';
        out += '<div class="ptitle">// 🎁 Abholbereit – ' + r.claimTotal + '</div>' + (r.claim.length ? '<div class="grid sm" style="margin-bottom:16px">' + r.claim.map(x => '<div class="panel"><div class="row">' + (x.icon ? '<img src="' + esc(img(x.icon)) + '" style="width:32px">' : '') + '<div class="grow"><b>' + esc(x.name) + '</b>' + (x.score ? ' <span class="muted small">+' + x.score + '</span>' : '') + '<div class="muted small">' + esc(x.desc.slice(0, 100)) + '</div></div></div></div>').join('') + '</div>' : '<div class="panel muted" style="margin-bottom:16px">Nichts abzuholen.</div>');
        out += '<div class="ptitle">// 🎯 Fast geschafft – ' + r.nearTotal + '</div>' + (r.near.length ? '<div class="list">' + r.near.map(x => '<div class="li">' + (x.icon ? '<img src="' + esc(img(x.icon)) + '">' : '') + '<div class="grow"><div class="n">' + esc(x.name) + (x.score ? ' <span class="muted small">+' + x.score + '</span>' : '') + '</div><div class="muted small">' + esc(x.desc.slice(0, 140)) + '</div>'
            + x.objectives.map(o => '<div class="small">' + esc(o.name || 'Ziel') + ' <span class="muted">' + num(Math.min(o.progress, o.total)) + ' / ' + num(o.total) + '</span></div>').join('') + '<div class="bar gold" style="margin-top:4px"><i style="width:' + x.pct + '%"></i></div></div><b style="min-width:48px;text-align:right">' + x.pct + ' %</b></div>').join('') + '</div>' : '<div class="panel muted">Nichts in diesem Bereich.</div>');
        view(out);
    };

    /* ---------- Sammlungs-Lücken ---------- */
    PAGES.gaps = async () => {
        const f = S.cache.gaps || { q: '', kind: 'all' };
        view('<div class="panel" style="margin-bottom:14px"><div class="row"><input id="gp-q" placeholder="Name oder Quelle, z. B. „Raid“, „Xûr“, „Dämmerung“" value="' + esc(f.q) + '" style="flex:1"><select id="gp-kind">' + [['all', 'Alles'], ['weapon', 'Waffen'], ['armor', 'Rüstung'], ['exotic', 'Exotisch']].map(([k, n]) => '<option value="' + k + '"' + (f.kind === k ? ' selected' : '') + '>' + n + '</option>').join('') + '</select><button class="btn" data-act="gp-go">Anzeigen</button></div><div class="muted small" style="margin-top:6px">Was dir in den Sammlungen noch fehlt – sortiert nach Herkunft, damit du weißt, wo du hin musst.</div></div><div id="gp-res"><div class="loading">Sammlungen werden geladen …</div></div>');
        const r = await api('collectionGaps', f);
        const el = $('#gp-res'); if (!el) return;
        el.innerHTML = '<div class="muted small" style="margin-bottom:8px">' + num(r.missing) + ' fehlen von ' + num(r.total) + ' sichtbaren Sammlungs-Einträgen' + (r.truncated ? ' (Anzeige gekürzt – genauer filtern)' : '') + '</div>'
            + (r.groups.length ? r.groups.map(g => '<div class="panel" style="margin-bottom:12px"><div class="ptitle">// ' + esc(g.source) + ' <span class="muted small">' + g.count + '</span></div><div class="coll">' + g.items.map(i => '<div class="it t' + (i.tier || 5) + '"' + (i.item ? ' data-act="ipop" data-hash="' + i.item + '"' : '') + ' title="' + esc(i.name + (i.type ? ' · ' + i.type : '')) + '" style="background-image:url(\'' + esc(img(i.icon)) + '\')"></div>').join('') + '</div></div>').join('') : '<div class="panel empty">🎉 Hier fehlt nichts.</div>');
    };

    /* ---------- Ruf-Ränge ---------- */
    PAGES.reputation = async () => {
        loading();
        await needChars();
        const cid = S.cache.repChar || S.chars.characters[0].id;
        const r = await api('reputations', cid);
        view(charTabs('rep-char', cid) + (r.reputations.length ? '<div class="grid">' + r.reputations.map(x => '<div class="panel"><div class="row">' + (x.icon ? '<img src="' + esc(img(x.icon)) + '" style="width:44px;border-radius:6px">' : '') + '<div class="grow"><b>' + esc(x.vendor) + '</b><div class="muted small">' + esc(x.name || x.sub) + '</div></div><div style="text-align:right"><div class="big">' + x.level + (x.steps ? '<span class="muted small"> / ' + x.steps + '</span>' : '') + '</div>' + (x.resets ? '<div class="small" style="color:var(--gold)">' + x.resets + '× zurückgesetzt</div>' : '') + '</div></div>'
            + '<div class="small muted" style="margin-top:8px">Bis zum nächsten Rang: ' + num(x.into) + ' / ' + num(x.next) + '</div><div class="bar gold" style="margin-top:4px"><i style="width:' + pct(x.into, x.next) + '%"></i></div></div>').join('') + '</div>' : '<div class="panel empty">Keine Ruf-Daten von den Händlern.</div>'));
    };

    /* ---------- Höchstes Licht ---------- */
    PAGES.power = async () => {
        loading();
        await needChars();
        const r = await api('maxPower');
        view('<div class="panel muted small" style="margin-bottom:14px">Stärkster Gegenstand je Fach aus Inventar und Tresor – so siehst du, welches Fach dein Licht bremst. <span class="muted">Rot = schwächstes Fach.</span></div><div class="grid">' + r.characters.map(c => '<div class="panel"><div class="ptitle">// ' + esc(c.className) + ' <span class="muted small">aktuell ✦ ' + c.light + '</span></div>'
            + '<div class="row" style="margin-bottom:10px"><div class="big" style="color:var(--gold)">✦ ' + (c.complete ? c.base : '–') + '</div><div class="muted small">' + (c.complete ? 'mögliches Basis-Licht (Ø ' + c.avg.toLocaleString('de-DE') + ')' : 'nicht alle Fächer belegt') + '</div></div>'
            + '<div class="pw-grid">' + c.slots.map(s => '<div class="pw-s' + (c.lowest.includes(s.bucket) ? ' low' : '') + '">' + (s.id ? popTile({ ...s, hash: s.hash || 0 }) : '<div class="it"></div>') + '<div><div class="small">' + esc(SLOT_N[s.bucket]) + '</div><b>' + (s.power || '–') + '</b><div class="muted small">' + esc(s.name) + (s.owner ? ' · ' + esc(ownerName(s.owner)) : '') + '</div></div></div>').join('') + '</div></div>').join('') + '</div>');
    };

    /* ---------- Auswertung (Aktivitäten) ---------- */
    PAGES.insights = async () => {
        loading('Verlauf wird ausgewertet …');
        await needChars();
        const cid = S.cache.insChar || '', count = S.cache.insCount || 100;
        const r = await api('activitySummary', cid, { count });
        const t = r.total;
        const wk = (n, o) => '<div class="panel"><div class="ptitle">// ' + n + '</div>' + kv('Aktivitäten', num(o.count)) + kv('Spielzeit', dur(o.seconds)) + kv('Kills / Tode', num(o.kills) + ' / ' + num(o.deaths)) + kv('K/T', o.kd.toLocaleString('de-DE')) + kv('Abschlussquote', o.rate + ' %') + '</div>';
        let out = charTabs('ins-char', cid, true).replace('</div>', '<span style="width:20px"></span>' + [50, 100, 250].map(n => '<button class="btn' + (n === count ? ' on' : '') + '" data-act="ins-count" data-n="' + n + '">' + n + '</button>').join('') + '<button class="btn ghost" data-act="act-csv" style="margin-left:auto">⤓ Als CSV</button></div>');
        out += '<div class="muted small" style="margin-bottom:10px">' + num(r.count) + ' Aktivitäten' + (r.from ? ' vom ' + esc(dt(r.from)) + ' bis ' + esc(dt(r.to)) : '') + '</div>';
        out += '<div class="grid sm" style="margin-bottom:14px">' + wk('Gesamt', t) + wk('Diese Woche', r.thisWeek) + wk('Letzte Woche', r.lastWeek) + '</div>';
        const maxMode = Math.max(1, ...r.modes.map(m => m.count));
        out += '<div class="grid"><div class="panel"><div class="ptitle">// Nach Modus</div>' + (r.modes.length ? r.modes.map(m => barRow(m.mode, m.count, maxMode, dur(m.seconds) + ' · K/T ' + m.kd.toLocaleString('de-DE') + ' · ' + m.rate + ' %')).join('') : '<div class="muted small">–</div>') + '</div>'
            + '<div class="panel"><div class="ptitle">// Am häufigsten gespielt</div>' + barList(r.top, 'name', 'n') + '</div>'
            + '<div class="panel"><div class="ptitle">// Nach Wochentag</div>' + barList(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => r.weekdays.find(x => x.day === d)), 'day', 'count') + '</div></div>';
        view(out);
    };

    /* ---------- Waffen-Nutzung ---------- */
    PAGES.weapons = async () => {
        loading('Kills je Waffe werden geladen …');
        const r = await api('weaponUsage');
        view('<div class="grid" style="margin-bottom:14px"><div class="panel"><div class="ptitle">// Kills mit Waffen (alle Charaktere)</div><div class="big">' + num(r.total) + '</div><div class="muted small">Bungie zählt hier exotische und besondere Waffen einzeln.</div></div><div class="panel"><div class="ptitle">// Nach Waffen-Typ</div>' + barList(r.types, 'type', 'kills') + '</div></div>'
            + (r.weapons.length ? '<div class="panel"><table class="t"><tr><th></th><th>Waffe</th><th>Typ</th><th>Kills</th><th>Präzision</th></tr>' + r.weapons.map((w, k) => '<tr><td style="width:52px">' + popTile({ ...w, tier: w.exotic ? 6 : 5 }) + '</td><td><b>' + (k + 1) + '. ' + esc(w.name) + '</b></td><td class="muted">' + esc(w.type) + '</td><td><b>' + num(w.kills) + '</b></td><td>' + w.precisionPct + ' %</td></tr>').join('') + '</table></div>' : '<div class="panel empty">Keine Waffen-Statistik vorhanden.</div>'));
    };

    /* ---------- Schnellsprung (Strg + K) ---------- */
    function palette() {
        if (document.getElementById('pal')) return;
        const el = document.createElement('div'); el.id = 'pal'; el.className = 'pal-back'; el.dataset.act = 'pal-close';
        el.innerHTML = '<div class="pal"><input id="pal-q" placeholder="Seite suchen … (Enter öffnet)" autocomplete="off"><div id="pal-list"></div></div>';
        document.body.appendChild(el);
        palFilter(); $('#pal-q').focus();
    }
    function palItems() { const q = (($('#pal-q') || {}).value || '').trim().toLowerCase(); return NAV.flatMap(([sec, items]) => items.map(x => [...x, sec])).filter(([k, , n, sec]) => !q || n.toLowerCase().includes(q) || k.includes(q) || sec.toLowerCase().includes(q) || (NAV_TIPS[k] || '').toLowerCase().includes(q)); }
    function palFilter() { const l = $('#pal-list'); if (l) l.innerHTML = palItems().slice(0, 12).map(([k, ic, n, sec], i) => '<div class="pal-i' + (i === 0 ? ' on' : '') + '" data-act="pal-go" data-p="' + k + '"><span>' + ic + '</span><b>' + esc(n) + '</b><span class="muted small">' + esc(sec) + '</span></div>').join('') || '<div class="muted small" style="padding:8px">Nichts gefunden.</div>'; }
    function palClose() { const x = document.getElementById('pal'); if (x) x.remove(); }

    /* ---------- Startseite: Postmeister-Warnung ---------- */
    async function homePostmaster() {
        if (!S.settings.loggedIn) return;
        try {
            const r = await api('postmaster');
            const warn = r.characters.filter(c => c.level !== 'ok');
            const el = $('#home-post'); if (!el || !warn.length) return;
            el.innerHTML = '<div class="panel" style="margin-bottom:14px;border-color:var(--warn)"><div class="ptitle">// 📮 Postmeister fast voll</div>' + warn.map(c => '<div class="row" style="margin-top:4px"><b>' + esc(c.className) + '</b><span class="' + (c.level === 'full' ? 'bad' : 'muted') + '">' + c.count + ' / ' + c.size + (c.level === 'full' ? ' – voll, neue Gegenstände gehen verloren!' : '') + '</span>' + c.important.slice(0, 5).map(i => '<img src="' + esc(img(i.icon)) + '" title="' + esc(i.name) + '" style="width:26px;height:26px;border-radius:4px">').join('') + '<button class="btn small" data-act="pull" data-c="' + esc(c.id) + '" style="margin-left:auto">Abholen</button></div>').join('') + '</div>';
        } catch (e) { /* still */ }
    }

    /* ---------- Einstellungen (Tabs wie bei VRC Nexus) ---------- */
    const SET_TABS = [['bungie', '🔑 Bungie-Konto'], ['general', '🎨 Allgemein'], ['notify', '🔔 Benachrichtigungen'], ['gn', '◈ GhostNode-Konto'], ['system', '🖥 System & Updates'], ['about', 'ℹ Über']];
    PAGES.settings = async (first) => {
        const s = S.settings = await api('settings');
        renderNav();
        const tab = first === true ? 'bungie' : (S.cache.setTab || 'bungie');
        let out = '<div class="setup"><div class="tabs">' + SET_TABS.map(([k, n]) => '<button class="btn' + (k === tab ? ' on' : '') + '" data-act="set-tab" data-t="' + k + '">' + n + '</button>').join('') + '</div>';
        if (tab === 'bungie' && s.hasBuiltin) {
            out += '<div class="panel" style="border-color:var(--cyan)"><div class="ptitle">// Bungie-Konto</div>'
                + (s.loggedIn ? '<p>✔ Angemeldet' + (S.me ? ' als <b>' + esc(S.me.bungieName || S.me.displayName) + '</b>' : '') + '.</p><div class="row"><button class="btn ghost" data-act="logout">Abmelden</button>' + (S.me && S.me.memberships.length > 1 ? '<select data-act="membership">' + S.me.memberships.map(m => '<option value="' + esc(m.membershipId) + '"' + (m.membershipId === S.me.membershipId ? ' selected' : '') + '>' + esc(m.name) + ' (' + ({ 1: 'Xbox', 2: 'PlayStation', 3: 'Steam', 5: 'Stadia', 6: 'Epic' }[m.membershipType] || m.membershipType) + ')</option>').join('') + '</select>' : '') + '</div>'
                    : '<p>D2 Nexus ist fertig eingerichtet – einfach mit deinem Bungie-Konto anmelden (Steam, PlayStation, Xbox oder Epic).</p><button class="btn gold" data-act="login" style="font-size:1rem;padding:10px 18px">Mit Bungie anmelden</button>')
                + '<p class="muted small" style="margin-top:12px">Die Anmeldung läuft direkt bei Bungie. D2 Nexus sieht dein Passwort nie; die Anmeldung wird verschlüsselt auf deinem PC gespeichert. ' + (s.ownApp ? '' : 'Verbindung: eingebaute GhostNode-App.') + '</p></div>'
                + '<details style="margin-top:14px"' + (s.ownApp ? ' open' : '') + '><summary class="muted">Erweitert: eigene Bungie-App verwenden</summary><div class="panel" style="margin-top:8px">'
                + '<label><input type="checkbox" id="st-own"' + (s.ownApp ? ' checked' : '') + '> Eigene Bungie-App statt der eingebauten verwenden</label>'
                + '<label class="field">API-Key</label><input id="st-key" placeholder="' + esc(s.ownApiKey || '32 Zeichen') + '" autocomplete="off">'
                + '<label class="field">OAuth client_id</label><input id="st-cid" value="' + esc(s.ownClientId) + '" autocomplete="off">'
                + '<label class="field">OAuth client_secret ' + (s.ownHasSecret ? '<span class="ok">(gespeichert)</span>' : '<span class="muted">(nur bei „Confidential“)</span>') + '</label><input id="st-sec" type="password" autocomplete="off">'
                + '<label class="field">Redirect URL</label><input id="st-red" value="' + esc(s.ownRedirect) + '">'
                + '<div class="row" style="margin-top:12px"><button class="btn" data-act="st-save">Speichern</button></div><p class="muted small">Beim Wechsel der App musst du dich neu anmelden.</p></div></details>';
        } else if (tab === 'bungie') {
            if (first === true || !s.hasApiKey) out += '<div class="panel" style="margin-bottom:14px;border-color:var(--cyan)"><div class="ptitle">// Willkommen bei D2 Nexus</div><p>Damit D2 Nexus mit Destiny 2 sprechen darf, brauchst du einmalig eine eigene (kostenlose) Bungie-Anwendung:</p><ol>'
                + '<li>Auf <a href="#" data-act="open" data-url="https://www.bungie.net/en/Application">bungie.net/en/Application</a> anmelden → <b>Create New App</b>.</li>'
                + '<li><b>OAuth Client Type:</b> <code>Confidential</code> (bleibt länger angemeldet) – oder <code>Public</code> (dann alle 60 min neu anmelden).</li>'
                + '<li><b>Redirect URL:</b> <code>' + esc(s.redirect) + '</code> (die Seite muss nicht existieren – D2 Nexus fängt die Weiterleitung ab).</li>'
                + '<li><b>Scope:</b> „Read your Destiny 2 information“, „Move or equip Destiny gear“, „Read your BNet Messages / Friends“ anhaken.</li>'
                + '<li><b>Origin Header:</b> leer lassen. Speichern.</li>'
                + '<li>API-Key, OAuth client_id und (bei Confidential) client_secret unten eintragen.</li></ol><p class="muted small">Die Schlüssel bleiben auf deinem PC; Secret und Anmeldung werden mit der Verschlüsselung deines Betriebssystems gespeichert.</p></div>';
            out += '<div class="panel"><div class="ptitle">// Bungie-Anwendung</div>'
                + '<label class="field">API-Key</label><input id="st-key" placeholder="' + esc(s.apiKey || '32 Zeichen') + '" autocomplete="off">'
                + '<label class="field">OAuth client_id</label><input id="st-cid" value="' + esc(s.clientId) + '" autocomplete="off">'
                + '<label class="field">OAuth client_secret ' + (s.hasSecret ? '<span class="ok">(gespeichert)</span>' : '<span class="muted">(nur bei „Confidential“)</span>') + '</label><input id="st-sec" type="password" placeholder="' + (s.hasSecret ? '•••••• (leer lassen = behalten)' : '') + '" autocomplete="off">'
                + '<label class="field">Redirect URL (genau wie bei Bungie eingetragen)</label><input id="st-red" value="' + esc(s.redirect) + '">'
                + '<div class="row" style="margin-top:12px"><button class="btn" data-act="st-save">Speichern</button>' + (s.hasSecret ? '<button class="btn ghost small" data-act="st-clearsec">Secret entfernen</button>' : '') + '</div></div>'
                + '<div class="panel" style="margin-top:14px"><div class="ptitle">// Anmeldung</div>' + (s.loggedIn ? '<p>Angemeldet' + (S.me ? ' als <b>' + esc(S.me.bungieName || S.me.displayName) + '</b>' : '') + '.</p><div class="row"><button class="btn ghost" data-act="logout">Abmelden</button>' + (S.me && S.me.memberships.length > 1 ? '<select data-act="membership">' + S.me.memberships.map(m => '<option value="' + esc(m.membershipId) + '"' + (m.membershipId === S.me.membershipId ? ' selected' : '') + '>' + esc(m.name) + ' (' + ({ 1: 'Xbox', 2: 'PlayStation', 3: 'Steam', 5: 'Stadia', 6: 'Epic' }[m.membershipType] || m.membershipType) + ')</option>').join('') + '</select>' : '') + '</div>' : '<button class="btn" data-act="login"' + (s.hasApiKey ? '' : ' disabled') + '>Mit Bungie anmelden</button>') + '</div>';
        } else if (tab === 'general') {
            out += '<div class="panel"><div class="ptitle">// Aussehen & Sprache</div>'
                + '<label class="field">Farbschema</label><select id="st-theme">' + THEMES.map(([k, n]) => '<option value="' + k + '"' + (s.theme === k ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>'
                + '<label class="field">Sprache der Spieldaten (Namen von Waffen, Aktivitäten …)</label><select id="st-lang">' + [['de', 'Deutsch'], ['en', 'English'], ['fr', 'Français'], ['es', 'Español'], ['it', 'Italiano'], ['pl', 'Polski'], ['pt-br', 'Português'], ['ru', 'Русский'], ['ja', '日本語'], ['ko', '한국어']].map(([k, n]) => '<option value="' + k + '"' + (s.lang === k ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>'
                + '<label class="field">Startseite</label><select id="st-start">' + NAV.flatMap(([, items]) => items).filter(([k]) => k !== 'settings').map(([k, , n]) => '<option value="' + k + '"' + (s.startPage === k ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>'
                + '<div class="ptitle" style="margin-top:16px">// Info-Hover</div>'
                + '<label><input type="checkbox" id="sy-hover"' + (s.system.hover ? ' checked' : '') + '> Infokarte beim Überfahren von Gegenständen und Hinweise zu Knöpfen zeigen</label>'
                + '<label class="field">Verzögerung der Gegenstands-Infokarte: <b id="sy-hd-v">' + s.system.hoverDelay + ' ms</b></label><input type="range" id="sy-hd" min="0" max="1500" step="50" value="' + s.system.hoverDelay + '" style="width:100%">'
                + '<label class="field">Inventar automatisch neu laden</label><select id="sy-refresh">' + [[0, 'aus'], [1, 'jede Minute'], [2, 'alle 2 Minuten'], [5, 'alle 5 Minuten'], [10, 'alle 10 Minuten']].map(([v, n]) => '<option value="' + v + '"' + (s.system.refresh === v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>'
                + '<div class="row" style="margin-top:12px"><button class="btn" data-act="st-general">Speichern</button></div></div>'
                + '<div class="panel" style="margin-top:14px" id="gr-panel"><div class="ptitle">// ⭐ God-Rolls & gute Rolls</div><div class="muted small">Lade …</div></div>';
        } else if (tab === 'gn') {
            const g = await api('gnStatus').catch(() => ({ connected: false }));
            out += '<div class="panel"><div class="ptitle">// GhostNode-Konto</div>'
                + (g.connected ? '<p>✔ Verbunden als <b>' + esc(g.user ? g.user.name : '?') + '</b>' + (g.admin ? ' <span class="tag on">Admin</span>' : '') + '</p><div class="row"><button class="btn ghost" data-act="gn-refresh">⟳ Rechte neu prüfen</button><button class="btn bad" data-act="gn-logout">Abmelden</button></div>'
                    : '<p>Melde dich mit deinem Konto von <b>ghostnode-labs.dev</b> an – im Browser, mit dem normalen Login (inkl. Zwei-Faktor). Die Anmeldung bleibt verschlüsselt gespeichert, bis du dich abmeldest.</p><button class="btn gold" data-act="gn-login">◈ Mit GhostNode anmelden</button>')
                + '<p class="muted small" style="margin-top:12px">Wofür? Plugins mit dem Recht „GhostNode-Konto“ (z. B. das Admin-Panel) nutzen diese Anmeldung – in D2 Nexus und VRC Nexus gleich. Admin-Rechte prüft die Website bei jeder Anfrage selbst. Widerrufen geht auch auf der Website unter „API-Schlüssel“.</p></div>';
        } else if (tab === 'notify') {
            out += '<div class="panel"><div class="ptitle">// Benachrichtigungen</div>'
                + '<label><input type="checkbox" id="st-n-xur"' + (s.notify.xur ? ' checked' : '') + '> Xûr ist da (freitags)</label><br><label><input type="checkbox" id="st-n-reset"' + (s.notify.reset ? ' checked' : '') + '> Wochen-Reset (dienstags)</label><br><label><input type="checkbox" id="st-n-friends"' + (s.notify.friends ? ' checked' : '') + '> Freunde / Clan kommen online</label><br><label><input type="checkbox" id="st-n-daily"' + (s.notify.daily ? ' checked' : '') + '> Täglicher Reset (18:00 Uhr MEZ)</label><br><label><input type="checkbox" id="st-n-post"' + (s.notify.post ? ' checked' : '') + '> Postmeister fast voll (ab 15 von 21)</label>'
                + '<p class="muted small">Die Hinweise kommen auch, wenn D2 Nexus im Infobereich läuft.</p><div class="row"><button class="btn" data-act="st-notify">Speichern</button></div></div>';
        } else if (tab === 'system') {
            const u = s.update;
            out += '<div class="panel"><div class="ptitle">// Updates</div>'
                + kv('Installierte Version', u.current) + kv('Neueste Version', u.version ? u.version + (u.available ? ' – neu!' : ' ✔') : 'noch nicht geprüft') + (u.checked ? kv('Zuletzt geprüft', dt(u.checked)) : '')
                + '<div id="upd-prog"></div>'
                + '<div class="row" style="margin-top:10px"><button class="btn ghost" data-act="upd-check">⟳ Jetzt prüfen</button>' + (u.available ? (u.canInstall ? '<button class="btn gold" data-act="upd-install">⬆ Auf ' + esc(u.version) + ' aktualisieren</button>' : '<button class="btn gold" data-act="open" data-url="' + esc(u.page) + '">⬆ ' + esc(u.version) + ' herunterladen</button>') : '') + '</div>'
                + '<label class="field">Automatisch nach Updates suchen</label><label><input type="checkbox" id="up-check"' + (u.check ? ' checked' : '') + '> beim Start und alle 4 Stunden</label>'
                + '<label class="field">Wenn ein Update da ist</label><select id="up-mode"><option value="notify"' + (u.mode === 'notify' ? ' selected' : '') + '>nur Bescheid geben</option><option value="auto"' + (u.mode === 'auto' ? ' selected' : '') + '>automatisch installieren</option></select>'
                + (u.kind === 'manual' ? '<p class="muted small">Auf diesem System wird nur benachrichtigt (Installation von Hand).</p>' : '')
                + (u.available && u.notes ? '<details style="margin-top:10px"><summary>Was ist neu in ' + esc(u.version) + '?</summary><pre class="small" style="white-space:pre-wrap">' + esc(u.notes) + '</pre></details>' : '')
                + '<div class="row" style="margin-top:12px"><button class="btn" data-act="st-upd">Speichern</button></div></div>'
                + '<div class="panel" style="margin-top:14px"><div class="ptitle">// System</div>'
                + (window.d2.platform !== 'linux' ? '<label><input type="checkbox" id="sy-auto"' + (s.system.autostart ? ' checked' : '') + '> Mit dem System starten (im Infobereich)</label><br>' : '')
                + '<label><input type="checkbox" id="sy-tray"' + (s.system.tray ? ' checked' : '') + '> Beim Schließen im Infobereich weiterlaufen (für Xûr-/Reset-Hinweise)</label><br>'
                + '<label><input type="checkbox" id="sy-min"' + (s.system.startMin ? ' checked' : '') + '> Minimiert starten</label>'
                + '<div class="row" style="margin-top:12px"><button class="btn" data-act="st-system">Speichern</button><button class="btn ghost" data-act="datadir">📂 Datenordner öffnen</button><button class="btn ghost" data-act="restart">↻ Neu starten</button></div></div>';
        } else {
            out += '<div class="panel"><div class="ptitle">// Über D2 Nexus</div>' + kv('Version', s.version) + kv('Von', 'GhostNode') + kv('Webseite', 'ghostnode-labs.dev')
                + '<div class="row" style="margin-top:10px"><button class="btn ghost" data-act="open" data-url="https://github.com/ghostnode-labs/D2_Nexus/releases">Alle Versionen</button><button class="btn ghost" data-act="open" data-url="https://ghostnode-labs.dev/d2nexus.php">D2 Nexus im Web</button><button class="btn ghost" data-act="help">⌨ Tastenkürzel</button></div>'
                + '<p class="muted small" style="margin-top:14px">D2 Nexus ist nicht mit Bungie verbunden oder von Bungie unterstützt. Destiny ist eine Marke von Bungie, Inc. Alle Spieldaten kommen über die offizielle Bungie-API.</p></div>';
        }
        view(out + '</div>');
        if (tab === 'system' && s.update.busy) pollUpdate();
        if (tab === 'general') api('godStatus').then(g => { const el = $('#gr-panel'); if (!el) return; el.innerHTML = '<div class="ptitle">// ⭐ God-Rolls & gute Rolls</div>'
            + '<label><input type="checkbox" id="gr-on"' + (g.enabled ? ' checked' : '') + '> Waffen mit empfohlenen Rolls markieren (⭐ God-Roll, ◆ guter Roll)</label>'
            + '<label class="field">Liste</label><select id="gr-src"><option value="voltron"' + (g.source === 'voltron' ? ' selected' : '') + '>voltron – Community-Empfehlungen (Standard)</option><option value="choosy"' + (g.source === 'choosy' ? ' selected' : '') + '>choosy_voltron – strenger</option><option value="custom"' + (g.source === 'custom' ? ' selected' : '') + '>eigene Liste (URL)</option></select>'
            + '<label class="field">Eigene Listen-URL (gleiches Format, https)</label><input id="gr-url" value="' + esc(g.custom) + '" placeholder="https://…">'
            + kv('Stand', g.updated ? dt(g.updated) : 'noch nicht geladen') + kv('Empfohlene Rolls', num(g.rolls) + ' für ' + num(g.items) + ' Waffen') + kv('Lieblings-Perks', g.fav.length ? g.fav.join(', ') : 'keine (im Gegenstand auf einen Perk klicken)')
            + (g.error ? '<div class="warn small">' + esc(g.error) + '</div>' : '')
            + '<div class="row" style="margin-top:10px"><button class="btn" data-act="gr-save">Speichern</button><button class="btn ghost" data-act="gr-update">⟳ Liste jetzt aktualisieren</button></div>'
            + '<p class="muted small" style="margin-top:10px">Suche: <code>is:godroll</code> oder <code>is:gut</code>. Rüstung gilt als gut, wenn ihre Werte-Summe zu den besten 15 % deiner Teile im selben Fach gehört. Quelle der Empfehlungen: Community-Wunschliste „voltron“ von 48klocs und Mitwirkenden (github.com/48klocs/dim-wish-list-sources, MIT-Lizenz) – wird täglich auf Neues geprüft.</p>'; }).catch(() => {});
    };
    async function pollUpdate() {
        const st = await api('updateStatus').catch(() => null);
        const el = $('#upd-prog'); if (!st || !el) return;
        const p = st.prog || {};
        el.innerHTML = p.phase === 'error' ? '<div class="bad small">' + esc(p.error) + '</div>' : st.busy ? '<div class="small" style="margin-top:8px">' + (p.phase === 'install' ? 'Wird installiert – D2 Nexus startet gleich neu …' : 'Lade herunter … ' + (p.pct === null || p.pct === undefined ? '' : p.pct + ' %')) + '</div><div class="bar gold"><i style="width:' + (p.pct || 0) + '%"></i></div>' : '';
        if (st.busy) setTimeout(pollUpdate, 700);
    }

    /* ---------- Ereignisse ---------- */
    document.addEventListener('contextmenu', e => {
        const t = e.target.closest('[data-act="item"][data-hash]');
        if (!t) return;
        e.preventDefault(); hideHover();
        openPop(Number(t.dataset.hash), { iid: t.dataset.id });
    });
    document.addEventListener('click', async e => {
        const el = e.target.closest('[data-act]');
        if (!el || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return;
        const a = el.dataset.act;
        if (el.tagName === 'A') e.preventDefault();
        try {
            switch (a) {
                case 'go': return go(el.dataset.p);
                case 'reload': S.inv = null; S.cache = { opt: S.cache.opt }; return go(S.page);
                case 'open': return window.d2.open(el.dataset.url);
                case 'login': {
                    const r = await window.d2.login();
                    if (!r.ok) return toast(r.error, true);
                    S.me = r.data; S.settings = await api('settings'); renderSocial(); loadPeople(); loadPlugins(); api('characters').then(ch => { setEmblem(ch); renderNav(); }).catch(() => {}); toast('Angemeldet als ' + (r.data.bungieName || r.data.displayName)); S.inv = null; return go(S.page === 'settings' ? 'home' : S.page);
                }
                case 'logout': await api('logout'); S.me = null; S.emblem = null; S.inv = null; S.chars = null; SOC.people = null; SOC.chans = null; SOC.chan = null; S.settings = await api('settings'); renderSocial(); toast('Abgemeldet.'); return go('settings');
                case 'item': return openItem(el.dataset.id);
                case 'close': closeDetail(); if (S.page === 'inventory') renderInventory(); return;
                case 'move': return action('Verschoben.', () => api('move', el.dataset.id, el.dataset.t, false));
                case 'equipto': return action('Ausgerüstet.', () => api('equip', el.dataset.id, el.dataset.t));
                case 'lock': return action(el.dataset.s === '1' ? 'Gesperrt.' : 'Entsperrt.', () => api('lock', el.dataset.id, el.dataset.s === '1'));
                case 'pull': return action('Postmeister geleert.', () => api('pullPostmaster', el.dataset.c));
                case 'sockets': return showSockets(el.dataset.id);
                case 'plug': return action('Sockel geändert.', () => api('insertPlug', el.dataset.id, Number(el.dataset.s), Number(el.dataset.h)));
                case 'lo-snap': { const n = prompt('Name des Loadouts:', ''); if (n === null) return; await api('loadoutFromEquipped', el.dataset.c, n); toast('Loadout gespeichert.'); return go('loadouts'); }
                case 'lo-apply': { const r = await action('', () => api('applyLoadout', el.dataset.id, el.dataset.c)); if (r) toast('Loadout angelegt' + (r.missing.length ? ' – fehlt: ' + r.missing.join(', ') : '') + (r.results.some(x => !x.ok) ? ' (manches konnte nicht ausgerüstet werden)' : '.')); return; }
                case 'lo-del': if (!confirm('Loadout löschen?')) return; await api('deleteLoadout', el.dataset.id); return go('loadouts');
                case 'lo-rename': { const l = (await api('loadouts')).find(x => x.id === el.dataset.id); const n = prompt('Neuer Name:', l.name); if (!n) return; await api('saveLoadout', { ...l, name: n }); return go('loadouts'); }
                case 'glo-eq': await action('Spiel-Loadout angelegt.', () => api('gameLoadoutEquip', el.dataset.c, Number(el.dataset.i)), false); return;
                case 'glo-snap': if (!confirm('Aktuelle Ausrüstung in diesen Spiel-Loadout-Platz speichern?')) return; await action('Gespeichert.', () => api('gameLoadoutSnapshot', el.dataset.c, Number(el.dataset.i), {}), false); return go('loadouts');
                case 'glo-clear': if (!confirm('Diesen Spiel-Loadout-Platz leeren?')) return; await action('Geleert.', () => api('gameLoadoutClear', el.dataset.c, Number(el.dataset.i)), false); return go('loadouts');
                case 'opt-run': return runOpt();
                case 'pl-tab': PLUG.tab = el.dataset.t; return PAGES.plugins();
                case 'pl-bundled': { const r = await api('plug', 'inspect', { bundled: el.dataset.id }); return installDialog(r); }
                case 'pl-mget': { el.disabled = true; try { installDialog(await api('marketGet', el.dataset.id)); } finally { el.disabled = false; } return; }
                case 'pl-mreload': PLUG.q = ($('#pl-q') || {}).value || ''; return renderMarket(true);
                case 'pl-tag': PLUG.tag = PLUG.tag === el.dataset.t ? '' : el.dataset.t; return renderMarket(false);
                case 'pl-install': { const r = await api('plug', 'install', { token: el.dataset.t }); toast(r.msg); await loadPlugins(); return PAGES.plugins(); }
                case 'pl-cancel': { const d = document.getElementById('pl-dlg'); if (d) d.innerHTML = ''; return; }
                case 'pl-toggle': await api('plug', 'toggle', { id: el.dataset.id, on: el.checked }); await loadPlugins(); return;
                case 'pl-perm': await api('plug', 'perm', { id: el.dataset.id, perm: el.dataset.perm, on: el.checked }); toast(el.checked ? 'Recht erteilt.' : 'Recht entzogen.'); return;
                case 'pl-restart': await api('plug', 'restart', { id: el.dataset.id }); toast('Neu gestartet.'); return PAGES.plugins();
                case 'pl-remove': if (!confirm('Plugin entfernen? Seine Daten werden gelöscht.')) return; await api('plug', 'remove', { id: el.dataset.id }); await loadPlugins(); return PAGES.plugins();
                case 'pl-log': { const r = await api('plug', 'log', { id: el.dataset.id }); const d = document.getElementById('pl-log-' + el.dataset.id); if (d) d.innerHTML = '<pre class="small" style="white-space:pre-wrap;max-height:200px;overflow:auto">' + esc(r.logs.map(l => new Date(l.at).toLocaleTimeString('de-DE') + ' ' + l.level + ' ' + l.text).join('\n') || '(leer)') + '</pre>'; return; }
                case 'pl-ui': { await api('plug', 'ui', { id: el.dataset.p, el: el.dataset.el, type: 'click', values: plValues() }); return refreshPluginPage(true); }
                case 'gn-login': { el.disabled = true; toast('Browser geöffnet – dort anmelden …'); try { const g = await api('gnLogin'); toast('◈ Angemeldet als ' + (g.user ? g.user.name : '')); } catch (err) { toast(err.message, true); } return PAGES.settings(); }
                case 'gn-logout': await api('gnLogout'); toast('Abgemeldet.'); return PAGES.settings();
                case 'gn-refresh': await api('gnRefresh'); toast('Rechte geprüft.'); return PAGES.settings();
                case 'soc-tab': SOC.tab = el.dataset.t; renderSocial(); if (SOC.tab === 'chat') { await loadChans(); } else if (!SOC.people) loadPeople(); return;
                case 'soc-hide': return setSocialHidden(true);
                case 'soc-show': return setSocialHidden(false);
                case 'soc-toggle': return setSocialHidden(!document.getElementById('app').classList.contains('no-social'));
                case 'soc-person': {
                    const k = el.dataset.k; if (SOC.sel === k) { SOC.sel = null; return renderSocial(); }
                    SOC.sel = k; SOC.selInfo = null; renderSocial();
                    const p = SOC.people.find(x => (x.bungieId || x.membershipId || x.name) === k);
                    if (p && p.membershipId) { try { const r = await api('playerActivity', p.membershipType, p.membershipId); SOC.selInfo = (r.activity && r.activity.name ? '▶ <b>' + esc(r.activity.name) + '</b><br>' : '<span class="muted">In keiner Aktivität</span><br>') + r.characters.map(c => esc(CLASS_NAMES[c.classType]) + ' ✦' + c.light).join(' · '); } catch (e) { SOC.selInfo = '<span class="muted">' + esc(e.message) + '</span>'; } }
                    else SOC.selInfo = '<span class="muted">Kein Destiny-Profil sichtbar.</span>';
                    return renderSocial();
                }
                case 'soc-dm': SOC.dm = { id: el.dataset.id, name: el.dataset.n }; SOC.tab = 'chat'; await loadChans(); { const c = (SOC.chans || []).find(x => x.with === SOC.dm.id); return openChan(c ? c.chan : 'new:' + SOC.dm.id); }
                case 'chat-chan': return openChan(el.dataset.c);
                case 'chat-send': return chatSend();
                case 'fav': { await api('godFav', el.dataset.n); S.inv = null; await loadInv(true); if (S.page === 'inventory') renderInventory(); if (S.sel) openItem(S.sel); return; }
                case 'gr-update': { el.disabled = true; const st = await api('godUpdate'); toast('God-Roll-Liste: ' + num(st.rolls) + ' Rolls'); S.inv = null; return PAGES.settings(); }
                case 'gr-save': await api('godCfg', { enabled: $('#gr-on').checked, source: $('#gr-src').value, custom: $('#gr-url').value }); S.inv = null; toast('Gespeichert.'); return PAGES.settings();
                case 'dice': {
                    const r = await action('', () => api('randomLoadout', el.dataset.c, { armor: $('#dice-armor') ? $('#dice-armor').checked : true }));
                    if (r) { $('#dice-res').innerHTML = '<div class="items" style="margin-top:10px">' + r.items.map(i => '<div class="it ' + (i.exotic ? 't6' : 't5') + '" title="' + esc(i.name) + '" style="background-image:url(\'' + esc(img(i.icon)) + '\')"></div>').join('') + '</div><div class="muted small">' + (r.results.some(x => !x.ok) ? 'Manches ließ sich nicht ausrüsten (z. B. im Einsatz).' : 'Viel Glück da draußen!') + '</div>'; toast('🎲 Gewürfelt!'); }
                    return;
                }
                case 'cmp': { const i = S.inv.items.find(x => x.id === el.dataset.id); if (S.compare && S.compare.id !== i.id) return openItem(i.id); S.compare = i; toast('„' + i.name + '“ gemerkt – jetzt einen anderen Gegenstand öffnen.'); return openItem(i.id); }
                case 'cmp-clear': S.compare = null; return renderInventory();
                case 'csv': {
                    const csv = await api('exportCsv');
                    const a2 = document.createElement('a'); a2.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a2.download = 'd2-nexus-inventar-' + new Date().toISOString().slice(0, 10) + '.csv'; a2.click();
                    setTimeout(() => URL.revokeObjectURL(a2.href), 5000); return toast('CSV erstellt.');
                }
                case 'help': return help();
                case 'ex-tab': S.cache.exTab = Number(el.dataset.t); return PAGES.exotics();
                case 'cmp-add': { closePop(); addCompare({ id: el.dataset.id || '', hash: Number(el.dataset.hash) || 0, name: el.dataset.n || '' }); return S.page === 'compare' ? PAGES.compare() : null; }
                case 'cmp-rm': S.cmpList.splice(Number(el.dataset.k), 1); return PAGES.compare();
                case 'cmp-reset': S.cmpList = []; return PAGES.compare();
                case 'cmp-find': return compareFind();
                case 'pk-go': return perkGo();
                case 'tag-filter': S.cache.tagFilter = el.dataset.t; return PAGES.tagged();
                case 'tag-clean': { if (!confirm('Tags und Notizen von Gegenständen entfernen, die es nicht mehr gibt?')) return; const r = await api('cleanTags'); S.tags = await api('tags'); toast(r.removed + ' entfernt.'); return PAGES.tagged(); }
                case 'pur-filter': S.cache.purFilter = el.dataset.t; return PAGES.pursuits();
                case 'gp-go': S.cache.gaps = { q: $('#gp-q').value.trim(), kind: $('#gp-kind').value }; return PAGES.gaps();
                case 'rep-char': S.cache.repChar = el.dataset.c; return PAGES.reputation();
                case 'ins-char': S.cache.insChar = el.dataset.c; return PAGES.insights();
                case 'ins-count': S.cache.insCount = Number(el.dataset.n); return PAGES.insights();
                case 'act-csv': { toast('CSV wird erstellt …'); const csv = await api('exportActivitiesCsv', S.cache.insChar || '', { count: 250 }); download(csv, 'd2-nexus-aktivitaeten-' + new Date().toISOString().slice(0, 10) + '.csv'); return toast('CSV erstellt.'); }
                case 'pal-go': palClose(); return go(el.dataset.p);
                case 'pal-close': if (e.target === el) palClose(); return;
                case 'lo-share': {
                    const r = await api('loadoutCode', el.dataset.id);
                    try { await navigator.clipboard.writeText(r.code); toast('Loadout-Code kopiert – zum Teilen einfügen.'); } catch (err) { prompt('Loadout-Code (kopieren):', r.code); }
                    return;
                }
                case 'lo-import': {
                    const code = ($('#lo-code') || {}).value || ''; if (!code.trim()) return toast('Zuerst einen Code einfügen.', true);
                    const r = await api('importLoadout', code.trim());
                    toast('„' + r.loadout.name + '“ importiert' + (r.missing.length ? ' – nicht im Inventar: ' + r.missing.join(', ') : '') + '.');
                    return go('loadouts');
                }
                case 'ghost': return ghostSay(true);
                case 'ck-add': { const t = $('#ck-new').value.trim(); if (!t) return; const c = await api('checklist'); await api('saveChecklist', { items: [...c.items, { id: '', text: t }] }); return PAGES.checklist(); }
                case 'ck-del': { e.preventDefault(); const c = await api('checklist'); await api('saveChecklist', { items: c.items.filter(x => x.id !== el.dataset.id) }); return PAGES.checklist(); }
                case 'card-char': S.cache.cardChar = el.dataset.c; return go('card');
                case 'card-save': { const a2 = document.createElement('a'); a2.href = $('#cardc').toDataURL('image/png'); a2.download = 'hueter-karte.png'; a2.click(); return toast('Karte gespeichert.'); }
                case 'opt-apply': {
                    const x = S.cache.optRes.results[el.dataset.k];
                    await action('Rüstung angelegt.', async () => {
                        const l = await api('saveLoadout', { name: 'Optimierer (temporär)', classType: S.cache.opt.classType, items: x.items });
                        try { return await api('applyLoadout', l.id, el.dataset.c); } finally { await api('deleteLoadout', l.id); }
                    });
                    return;
                }
                case 'opt-save': { const x = S.cache.optRes.results[el.dataset.k]; const n = prompt('Name des Loadouts:', 'Optimierer ' + x.total); if (!n) return; await api('saveLoadout', { name: n, classType: S.cache.opt.classType, items: x.items }); return toast('Gespeichert.'); }
                case 'tag-many': { const ids = el.dataset.ids.split(',').filter(Boolean); for (const id of ids) await api('setTag', id, 'zerlegen'); S.tags = await api('tags'); toast(ids.length + ' markiert.'); return go(S.page); }
                case 'node': return openNode(Number(el.dataset.h), false);
                case 'vendor-char': S.cache.vendorChar = el.dataset.c; return go('vendors');
                case 'act-char': S.cache.actChar = el.dataset.c; return go('activities');
                case 'act-mode': S.cache.actMode = Number(el.dataset.m); return go('activities');
                case 'pgcr': return showPgcr(el.dataset.id);
                case 'whatdoing': return whatDoing(el.dataset.t, el.dataset.id);
                case 'ipop': { e.stopPropagation(); const inst = el.dataset.iid ? { iid: el.dataset.iid, t: el.dataset.t || 0, mid: el.dataset.mid || '' } : {}; return openPop(Number(el.dataset.hash), inst); }
                case 'ipop-close': if (e.target === el || el.classList.contains('x')) closePop(); return;
                case 'ipop-db': closePop(); S.db.q = el.dataset.q; return go('db');
                case 'ipop-search': closePop(); S.search = el.dataset.q; $('#search').value = el.dataset.q; return go('inventory');
                case 'ipop-inv': { closePop(); const id = el.dataset.id; await go('inventory'); return openItem(id); }
                case 'db-go': S.db = { q: $('#db-q').value.trim(), kind: $('#db-kind').value, tier: $('#db-tier').value, cls: $('#db-cls').value, dmg: $('#db-dmg').value }; return dbSearch();
                case 'profile': S.player = { t: el.dataset.t, id: el.dataset.id, back: S.page !== 'player' ? S.page : (S.player && S.player.back) || 'friends' }; return go('player');
                case 'profile-back': return go((S.player && S.player.back) || 'friends');
                case 'ps-go': return playerSearch();
                case 'st-save': {
                    await api('saveSettings', { apiKey: $('#st-key').value.trim(), clientId: $('#st-cid').value.trim(), clientSecret: $('#st-sec').value, redirect: $('#st-red').value.trim(), ...($('#st-own') ? { ownApp: $('#st-own').checked } : {}) });
                    S.me = null; S.inv = null; S.chars = null;
                    S.settings = await api('settings'); toast('Gespeichert.'); return PAGES.settings();
                }
                case 'st-clearsec': await api('saveSettings', { clearSecret: true }); return PAGES.settings();
                case 'set-tab': S.cache.setTab = el.dataset.t; return PAGES.settings();
                case 'st-general': {
                    const langChanged = $('#st-lang').value !== S.settings.lang;
                    applyTheme($('#st-theme').value);
                    await api('saveSettings', { theme: $('#st-theme').value, lang: $('#st-lang').value, startPage: $('#st-start').value });
                    await api('saveSystem', { hover: $('#sy-hover').checked, hoverDelay: Number($('#sy-hd').value), refresh: Number($('#sy-refresh').value) });
                    if (langChanged) { S.inv = null; S.cache = { setTab: 'general' }; }
                    toast('Gespeichert.'); setupRefresh(); return PAGES.settings();
                }
                case 'st-notify': await api('saveSettings', { notify: { xur: $('#st-n-xur').checked, reset: $('#st-n-reset').checked, friends: $('#st-n-friends').checked, daily: $('#st-n-daily').checked, post: $('#st-n-post').checked } }); toast('Gespeichert.'); return PAGES.settings();
                case 'st-system': await api('saveSystem', { autostart: $('#sy-auto') ? $('#sy-auto').checked : false, tray: $('#sy-tray').checked, startMin: $('#sy-min').checked }); toast('Gespeichert.'); return PAGES.settings();
                case 'st-upd': await api('updateCfg', { check: $('#up-check').checked, mode: $('#up-mode').value }); toast('Gespeichert.'); return PAGES.settings();
                case 'upd-check': { el.disabled = true; const st = await api('updateCheck'); toast(st.available ? 'Version ' + st.version + ' ist verfügbar!' : 'Du hast die neueste Version (' + st.current + ').'); return PAGES.settings(); }
                case 'upd-install': { const r = await api('updateInstall').catch(err => { toast(err.message, true); return null; }); if (r) toast(r.msg); pollUpdate(); return; }
                case 'datadir': return api('openDataDir');
                case 'restart': return api('restart');
            }
        } catch (err) { toast(err.message, true); }
    });
    document.addEventListener('change', async e => {
        const el = e.target;
        try {
            if (el.dataset.act === 'soc-q') { SOC.q = el.value; return renderSocialKeep(); }
            if (el.dataset.act === 'pl-change') { await api('plug', 'ui', { id: el.dataset.p, el: el.dataset.k, type: 'change', values: plValues() }); return refreshPluginPage(true); }
            if (el.id === 'pl-file' && el.files && el.files[0]) {
                const f = el.files[0]; if (f.size > 6 * 1024 * 1024) return toast('Paket zu groß (max. 6 MB).', true);
                const b64 = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = rej; fr.readAsDataURL(f); });
                return installDialog(await api('plug', 'inspect', { data: b64 }));
            }
            if (el.id === 'pl-q') { PLUG.q = el.value; return renderMarket(false); }
            if (el.dataset.act === 'ck-toggle') { await api('saveChecklist', { toggle: el.dataset.id }); return PAGES.checklist(); }
            if (el.dataset.act === 'tag') { await api('setTag', el.dataset.id, el.value); S.tags = await api('tags'); if (S.page === 'inventory') renderInventory(); if (S.page === 'tagged') PAGES.tagged(); }
            if (el.dataset.act === 'near-min') { S.cache.nearMin = Number(el.value) || 0.6; return PAGES.near(); }
            if (el.dataset.act === 'note') { await api('setNote', el.dataset.id, el.value); S.tags = await api('tags'); toast('Notiz gespeichert.'); }
            if (el.dataset.act === 'membership') { S.me = await api('chooseMembership', el.value); S.inv = null; toast('Plattform gewechselt.'); renderNav(); }
        } catch (err) { toast(err.message, true); }
    });
    document.addEventListener('keydown', e => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); return; }
        if (e.key === 'F5') { e.preventDefault(); $('#reload').click(); }
        const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
        if (e.altKey && /^[1-9]$/.test(e.key)) { const n = NAV.flatMap(([, items]) => items)[Number(e.key) - 1]; if (n) { e.preventDefault(); go(n[0]); } }
        if (!typing && e.key === '?') help();
        if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); return palette(); }
        if (document.getElementById('pal')) {
            if (e.key === 'Escape') { palClose(); return; }
            if (e.key === 'Enter' && e.target.id === 'pal-q') { const f = palItems()[0]; palClose(); if (f) go(f[0]); return; }
        }
        if (!typing && e.key === '/' && $('#search').style.visibility !== 'hidden') { e.preventDefault(); $('#search').focus(); }
        if (e.key === 'Enter' && e.target.id === 'pk-q') perkGo();
        if (e.key === 'Enter' && e.target.id === 'cmp-q') compareFind();
        if (e.key === 'Enter' && e.target.id === 'gp-q') { S.cache.gaps = { q: e.target.value.trim(), kind: $('#gp-kind').value }; PAGES.gaps(); }
        if (!typing && (e.key === 'g' || e.key === 'G') && !e.ctrlKey && !e.altKey) ghostSay(true);
        if (e.key === 'Escape' && document.getElementById('ipop')) { closePop(); return; }
        if (e.key === 'Escape') { hideHover(); closeDetail(); if (S.page === 'inventory') renderInventory(); }
        if (e.key === 'Enter' && e.target.id === 'ps-q') playerSearch();
        if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'chat-text') { e.preventDefault(); chatSend(); }
        if (!typing && (e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.altKey) setSocialHidden(!document.getElementById('app').classList.contains('no-social'));
        if ((e.ctrlKey || e.metaKey) && e.key === 'f' && S.page === 'inventory') { e.preventDefault(); $('#search').focus(); }
    });
    document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.act === 'soc-q') { SOC.q = e.target.value; renderSocialKeep(); } if (e.target.id === 'pal-q') palFilter(); });
    let st;
    $('#search').addEventListener('input', () => { clearTimeout(st); st = setTimeout(() => { S.search = $('#search').value; if (S.page === 'inventory' && S.inv) renderInventory(); }, 150); });

    /* Ziehen & Ablegen im Inventar */
    document.addEventListener('dragstart', e => { const t = e.target.closest('.it[data-id]'); if (t) { dragId = t.dataset.id; e.dataTransfer.effectAllowed = 'move'; } });
    document.addEventListener('dragover', e => { const d = e.target.closest('[data-drop]'); if (d && dragId) { e.preventDefault(); d.classList.add('drop'); } });
    document.addEventListener('dragleave', e => { const d = e.target.closest('[data-drop]'); if (d) d.classList.remove('drop'); });
    document.addEventListener('drop', e => {
        const d = e.target.closest('[data-drop]'); if (!d || !dragId) return;
        e.preventDefault(); d.classList.remove('drop');
        const id = dragId; dragId = null;
        const it = S.inv.items.find(i => i.id === id);
        if (!it || it.owner === d.dataset.drop) return;
        action('Verschoben.', () => api('move', id, d.dataset.drop, e.shiftKey));
    });

    /* ---------- Plugins (.nxp – gleiches Format wie VRC Nexus) ----------
     * Installierte Plugins mit Oberfläche bekommen einen Menüeintrag „Plugins → <Name>“; die App zeichnet ihre Bausteine selbst. */
    const PLUG = { items: [], tab: 'installed', market: null, marketErr: '', game: 'd2', q: '', tag: '', dlg: null, open: '', uiJson: '', poll: null };
    async function loadPlugins() {
        try { PLUG.items = (await api('plug', 'list')).items; } catch (e) { PLUG.items = []; }
        syncPluginNav();
    }
    function syncPluginNav() {
        let group = NAV.find(([sec]) => sec === 'Plugins');
        const entries = PLUG.items.filter(p => p.enabled).map(p => ['plug:' + p.id, p.icon || '🧩', p.name]);
        if (!entries.length) { if (group) NAV.splice(NAV.indexOf(group), 1); renderNav(); return; }
        if (!group) { group = ['Plugins', []]; NAV.splice(NAV.length - 1, 0, group); }
        group[1] = entries;
        for (const p of PLUG.items) { NAV_TIPS['plug:' + p.id] = p.description; PAGES['plug:' + p.id] = () => pluginPage(p.id); }
        renderNav();
    }
    /** Bausteine eines Plugins zeichnen (alles escaped, kein fremdes HTML) */
    function blocksHtml(id, ui) {
        return ui.map(x => {
            const lbl = x.label ? '<label class="field">' + esc(x.label) + '</label>' : '';
            switch (x.type) {
                case 'heading': return '<div class="ptitle" style="margin-top:14px">// ' + esc(x.text || x.label || '') + '</div>';
                case 'text': return '<div style="white-space:pre-wrap;margin:6px 0">' + esc(x.text || '') + '</div>';
                case 'divider': return '<hr style="border:0;border-top:1px solid var(--line);margin:12px 0">';
                case 'stat': return '<div class="kv"><span>' + esc(x.label || '') + '</span><b>' + esc(x.value === undefined ? x.text || '' : x.value) + '</b></div>';
                case 'list': return lbl + '<div class="list">' + (x.items || []).map(i => '<div class="li small">' + esc(i) + '</div>').join('') + '</div>';
                case 'button': return '<button class="btn ' + (x.style === 'gold' ? 'gold' : x.style === 'danger' ? 'bad' : '') + '" style="margin:4px 4px 4px 0" data-act="pl-ui" data-p="' + esc(id) + '" data-el="' + esc(x.id || '') + '">' + esc(x.label || x.text || 'OK') + '</button>';
                case 'input': return lbl + (x.multiline ? '<textarea class="pl-in" data-k="' + esc(x.id || '') + '" rows="3" style="width:100%" placeholder="' + esc(x.placeholder || '') + '">' + esc(x.secret ? '' : x.value || '') + '</textarea>'
                    : '<input class="pl-in" data-k="' + esc(x.id || '') + '" type="' + (x.secret ? 'password' : 'text') + '" style="width:100%" placeholder="' + esc(x.placeholder || '') + '" value="' + esc(x.secret ? '' : x.value || '') + '">');
                case 'toggle': return '<label style="display:block;margin:6px 0"><input type="checkbox" class="pl-in" data-k="' + esc(x.id || '') + '" data-act="pl-change" data-p="' + esc(id) + '"' + (x.value ? ' checked' : '') + '> ' + esc(x.label || '') + '</label>';
                case 'select': return lbl + '<select class="pl-in" data-k="' + esc(x.id || '') + '" data-act="pl-change" data-p="' + esc(id) + '">' + (x.options || []).map(([v, n]) => '<option value="' + esc(v) + '"' + (String(x.value) === String(v) ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
                default: return '';
            }
        }).join('');
    }
    function plValues() { const v = {}; document.querySelectorAll('.pl-in').forEach(el => { v[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; }); return v; }
    async function pluginPage(id) {
        PLUG.open = id; PLUG.uiJson = '';
        await refreshPluginPage(true);
        clearInterval(PLUG.poll);
        PLUG.poll = setInterval(() => { if (S.page !== 'plug:' + id) { clearInterval(PLUG.poll); return; } refreshPluginPage(false); }, 1500);
    }
    async function refreshPluginPage(force) {
        const id = PLUG.open;
        let p;
        try { PLUG.items = (await api('plug', 'list')).items; p = PLUG.items.find(x => x.id === id); } catch (e) { return; }
        if (!p) return view('<div class="panel empty">Plugin nicht gefunden.</div>');
        const j = JSON.stringify([p.status, p.error, p.ui]);
        if (!force && j === PLUG.uiJson) return;
        const a = document.activeElement;
        if (!force && a && a.classList && a.classList.contains('pl-in') && a.type !== 'checkbox') return;   // nicht beim Tippen neu zeichnen
        PLUG.uiJson = j;
        view('<div class="panel">' + (p.status !== 'running' ? '<div class="' + (p.error ? 'bad' : 'muted') + ' small" style="margin-bottom:8px">' + esc(p.error || ({ starting: 'startet …', stopped: 'gestoppt' }[p.status] || p.status)) + '</div>' : '')
            + (p.ui.length ? blocksHtml(id, p.ui) : '<div class="muted">Dieses Plugin zeigt keine Oberfläche.</div>') + '</div>');
    }

    /* Verwaltung: installiert · Marktplatz · aus Datei */
    PAGES.plugins = async () => {
        await loadPlugins();
        const tabs = [['installed', '📦 Installiert (' + PLUG.items.length + ')'], ['market', '🛒 Marktplatz'], ['file', '📂 Aus Datei']];
        let out = '<div class="tabs">' + tabs.map(([k, n]) => '<button class="btn' + (PLUG.tab === k ? ' on' : '') + '" data-act="pl-tab" data-t="' + k + '">' + n + '</button>').join('') + '</div>';
        if (PLUG.tab === 'installed') {
            const st = await api('plug', 'list').catch(() => ({ items: [], bundled: [] }));
            out += st.bundled.filter(b => !st.items.some(i => i.id === b)).map(b => '<div class="panel" style="margin-bottom:10px;border-color:var(--cyan)"><div class="row" style="justify-content:space-between"><span>Mitgeliefert: <b>' + esc(b) + '</b></span><button class="btn small" data-act="pl-bundled" data-id="' + esc(b) + '">Installieren …</button></div></div>').join('');
            out += st.items.length ? st.items.map(p => '<div class="panel" style="margin-bottom:10px"><div class="row" style="justify-content:space-between"><div><b>' + esc(p.icon + ' ' + p.name) + '</b> <span class="muted small">' + esc(p.version) + (p.author ? ' · ' + esc(p.author) : '') + '</span> '
                + '<span class="small ' + (p.status === 'running' ? 'ok' : p.error ? 'bad' : 'muted') + '">● ' + esc({ running: 'läuft', starting: 'startet', stopped: 'aus', error: 'Fehler' }[p.status] || p.status) + '</span><div class="muted small">' + esc(p.description) + '</div>'
                + '<div class="small" style="margin-top:4px">' + p.rights.map(r => '<label style="margin-right:10px"><input type="checkbox" data-act="pl-perm" data-id="' + esc(p.id) + '" data-perm="' + esc(r.id) + '"' + (r.on ? ' checked' : '') + '> ' + esc(r.icon + ' ' + r.label) + '</label>').join('') + (p.foreign && p.foreign.length ? '<span class="muted">· nur in VRC Nexus: ' + esc(p.foreign.join(', ')) + '</span>' : '') + '</div>'
                + (p.error ? '<div class="bad small">' + esc(p.error) + '</div>' : '') + '</div><div class="row">'
                + '<label class="small"><input type="checkbox" data-act="pl-toggle" data-id="' + esc(p.id) + '"' + (p.enabled ? ' checked' : '') + '> an</label>'
                + (p.enabled ? '<button class="btn small" data-act="go" data-p="plug:' + esc(p.id) + '">Öffnen</button>' : '') + '<button class="btn ghost small" data-act="pl-restart" data-id="' + esc(p.id) + '">↻</button><button class="btn ghost small" data-act="pl-log" data-id="' + esc(p.id) + '">Log</button><button class="btn bad small" data-act="pl-remove" data-id="' + esc(p.id) + '">Entfernen</button></div></div><div id="pl-log-' + esc(p.id) + '"></div></div>').join('')
                : '<div class="panel empty">Noch keine Plugins. Im Marktplatz stöbern oder eine .nxp-Datei installieren.</div>';
            out += '<p class="muted small">Plugins laufen abgeschottet in eigenen Prozessen und bekommen nur die Rechte, die du bestätigst. Gleiches Format wie VRC Nexus – Plugins mit „VRChat + Destiny 2“ laufen in beiden Apps.</p>';
        } else if (PLUG.tab === 'market') {
            out += '<div class="row" style="margin-bottom:10px"><input id="pl-q" placeholder="Suchen …" value="' + esc(PLUG.q) + '" style="flex:1"><button class="btn ghost" data-act="pl-mreload">⟳</button></div><div id="pl-market"><div class="loading">Lade Marktplatz …</div></div>';
        } else {
            out += '<div class="panel"><p>Eine <code>.nxp</code>-Datei auswählen – vor der Installation siehst du Name, Autor und die verlangten Rechte.</p><input type="file" id="pl-file" accept=".nxp,.zip"><p class="muted small">Plugins selbst bauen: Format und Schnittstelle wie bei VRC Nexus (docs/PLUGINS.md), mit <code>"apps": ["d2"]</code> oder <code>["vrc","d2"]</code>.</p></div>';
        }
        view(out + '<div id="pl-dlg"></div>');
        if (PLUG.tab === 'market') renderMarket(false);
    };
    async function renderMarket(force) {
        const el = document.getElementById('pl-market'); if (!el) return;
        try { PLUG.market = await api('marketList', !!force); PLUG.marketErr = ''; } catch (e) { PLUG.marketErr = e.message; }
        if (PLUG.marketErr) { el.innerHTML = '<div class="panel bad">' + esc(PLUG.marketErr) + '</div>'; return; }
        const tags = {}; PLUG.market.items.forEach(i => i.tags.forEach(t => { tags[t] = (tags[t] || 0) + 1; }));
        const q = PLUG.q.toLowerCase();
        const list = PLUG.market.items.filter(i => (!q || (i.name + ' ' + i.description + ' ' + i.tags.join(' ')).toLowerCase().includes(q)) && (!PLUG.tag || i.tags.includes(PLUG.tag)));
        el.innerHTML = '<div class="row small" style="margin-bottom:10px">' + Object.keys(tags).map(t => '<span class="tag' + (PLUG.tag === t ? ' on' : '') + '" style="cursor:pointer" data-act="pl-tag" data-t="' + esc(t) + '">#' + esc(t) + '</span>').join(' ') + '</div>'
            + (list.length ? '<div class="grid">' + list.map(i => '<div class="panel"><div class="row"><span style="font-size:1.6rem">' + esc(i.icon) + '</span><div class="grow"><b>' + esc(i.name) + '</b> <span class="muted small">' + esc(i.version) + (i.author ? ' · ' + esc(i.author) : '') + '</span><div class="small">' + i.apps.map(a => '<span class="tag on">' + (a === 'd2' ? '💠 Destiny 2' : '🥽 VRChat') + '</span>').join(' ') + '</div></div></div>'
                + '<div class="muted small" style="margin:6px 0">' + esc(i.description) + '</div>' + (i.tags.length ? '<div class="small muted">' + i.tags.map(t => '#' + esc(t)).join(' ') + '</div>' : '')
                + '<div class="row" style="margin-top:8px;justify-content:space-between"><span class="muted small">⬇ ' + num(i.downloads) + ' · Rechte: ' + esc(i.permissions.join(', ') || 'keine') + '</span>'
                + (!i.fits ? '<span class="warn small">braucht D2 Nexus ' + esc(i.d2nexus) + '</span>' : i.installed && !i.update ? '<span class="ok small">✔ installiert</span>' : '<button class="btn small" data-act="pl-mget" data-id="' + esc(i.id) + '">' + (i.update ? '⬆ Update ' + esc(i.version) : 'Installieren …') + '</button>') + '</div></div>').join('') + '</div>'
                : '<div class="panel empty">Noch keine Plugins für D2 Nexus im Marktplatz.</div>')
            + '<p class="muted small">Gemeinsamer Marktplatz von VRC Nexus und D2 Nexus (ghostnode-labs.dev/market.php) – hier nur Plugins für Destiny 2. Katalog signiert, Pakete per Prüfsumme gesichert.</p>';
    }
    function installDialog(r) {
        const el = document.getElementById('pl-dlg'); if (!el) return;
        const m = r.manifest;
        el.innerHTML = '<div class="panel" style="margin-top:14px;border-color:var(--gold)"><div class="ptitle">// ' + (r.update ? 'Update ' + esc(r.update) + ' → ' + esc(m.version) : 'Installieren') + '</div>'
            + '<div class="row"><span style="font-size:2rem">' + esc(m.icon) + '</span><div><b>' + esc(m.name) + '</b> ' + esc(m.version) + (m.author ? ' · von ' + esc(m.author) : '') + '<div class="muted small">' + esc(m.description) + '</div></div></div>'
            + '<h5 style="margin:12px 0 4px">Das Plugin möchte:</h5>' + (r.perms.length ? r.perms.map(p => '<div>' + esc(p.icon + ' ' + p.label) + '</div>').join('') : '<div class="ok">✔ keine besonderen Rechte</div>')
            + (r.foreign.length ? '<div class="muted small" style="margin-top:4px">Nur in VRC Nexus (hier nicht erteilt): ' + esc(r.foreign.map(f => f.id).join(', ')) + '</div>' : '')
            + '<div class="muted small" style="margin-top:6px">' + r.files + ' Dateien · ' + Math.round(r.size / 1024) + ' KB' + (r.market ? ' · aus dem Marktplatz (Prüfsumme ok)' : '') + '</div>'
            + '<div class="row" style="margin-top:10px"><button class="btn gold" data-act="pl-install" data-t="' + esc(r.token) + '">Erlauben & installieren</button><button class="btn ghost" data-act="pl-cancel">Abbrechen</button></div></div>';
        el.scrollIntoView({ behavior: 'smooth' });
    }

    /* ---------- Inventar automatisch neu laden ---------- */
    let refreshTimer = null;
    function setupRefresh() {
        clearInterval(refreshTimer);
        const m = S.settings && S.settings.system ? S.settings.system.refresh : 0;
        if (!m) return;
        refreshTimer = setInterval(async () => {
            if (S.busy || document.hidden || !S.settings.loggedIn || S.page !== 'inventory') return;
            try { await loadInv(true); renderInventory(); if (S.sel) openItem(S.sel); } catch (e) { /* nächstes Mal */ }
        }, m * 60000);
    }

    /* ---------- Start ---------- */
    (async () => {
        try { S.settings = await api('settings'); } catch (e) { S.settings = { hasApiKey: false, loggedIn: false }; }
        $('#ver').textContent = 'v' + (S.settings.version || '');
        applyTheme(S.settings.theme);
        const tb = Number(new URLSearchParams(location.search).get('titlebar')) || 0;
        if (tb) { document.documentElement.style.setProperty('--tb', tb + 'px'); document.body.classList.add('has-tb'); }
        window.D2Nav = p => go(p);
        try { if (localStorage.getItem('d2.socialHidden')) document.getElementById('app').classList.add('no-social'); } catch (e) { /* egal */ }
        renderSocial(); loadPeople(true);
        loadPlugins();
        setInterval(() => loadPeople(true), 60000);
        setInterval(pollChat, 4000);
        setInterval(() => { if (S.settings && S.settings.loggedIn && (SOC.tab === 'chat' || SOC.chans)) loadChans(); }, 30000);
        setupRefresh();
        ghostSay(false); setInterval(() => ghostSay(true), 60000);
        setInterval(() => document.querySelectorAll('[data-count]').forEach(el => { el.textContent = until(el.dataset.count); }), 30000);
        if (S.settings.loggedIn) api('me').then(m => { S.me = m; renderNav(); return api('characters'); }).then(ch => { if (ch) { setEmblem(ch); renderNav(); } }).catch(() => {});
        go(S.settings.hasApiKey ? (S.settings.startPage || 'home') : 'settings');
    })();
})();
