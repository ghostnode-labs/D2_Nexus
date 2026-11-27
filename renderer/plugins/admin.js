'use strict';
/*
 * Plugin „Admin-Panel“ – nur für Bungie-Konten, die auf dem GhostNode-Server als D2-Admin eingetragen sind
 * (Webseite → D2 Nexus → Admin). Der Server prüft jede Aktion selbst; dieses Plugin ist nur die Oberfläche.
 */
(function () {
    const st = { tab: 'stats', q: '', chan: '' };
    const TABS = [['stats', '📊 Übersicht'], ['msgs', '💬 Nachrichten'], ['users', '👥 Nutzer'], ['news', '📢 Ankündigung']];
    const time = (c, ts) => c.dt(new Date(ts * 1000).toISOString());

    async function render(c) {
        c.loading();
        let body = '';
        try {
            if (st.tab === 'stats') {
                const s = await c.api('chatAdmin', 'stats');
                const box = (k, v, sub) => '<div class="panel"><div class="ptitle">// ' + c.esc(k) + '</div><div class="big">' + c.esc(v) + '</div>' + (sub ? '<div class="muted small">' + c.esc(sub) + '</div>' : '') + '</div>';
                body = '<div class="grid sm">' + box('Nutzer', c.num(s.users), c.num(s.active24h) + ' heute · ' + c.num(s.active7d) + ' in 7 Tagen') + box('Nachrichten', c.num(s.msgs), c.num(s.msgs24h) + ' in 24 h · gespeichert ' + s.keepDays + ' Tage')
                    + box('Clans', c.num(s.clans)) + box('Gesperrt', c.num(s.blocked)) + box('Anmeldung (Server)', s.login, s.login === 'Public' ? 'stündlich neu anmelden – „Confidential“ empfohlen' : s.login === 'fehlt' ? 'ghostnode-root.sh bungie' : '') + '</div>';
            } else if (st.tab === 'msgs') {
                const r = await c.api('chatAdmin', 'msgs', st.chan ? { chan: st.chan } : {});
                body = '<div class="panel"><div class="row" style="margin-bottom:8px"><input id="adm-chan" placeholder="Kanal filtern, z. B. news oder clan:123" value="' + c.esc(st.chan) + '" style="flex:1"><button class="btn small" data-act="plugin" data-plugin="admin" data-a="chan">Filtern</button></div>'
                    + '<table class="t"><tr><th>Zeit</th><th>Kanal</th><th>Von</th><th>Text</th><th></th></tr>' + r.msgs.map(m => '<tr><td class="muted small">' + c.esc(time(c, m.ts)) + '</td><td class="small">' + c.esc(m.chan) + '</td><td>' + c.esc(m.name) + '</td><td>' + c.esc(m.text) + '</td><td style="white-space:nowrap">'
                        + (m.chan.startsWith('dm:') ? '' : '<button class="btn bad small" data-act="plugin" data-plugin="admin" data-a="del" data-id="' + m.id + '" title="Nachricht löschen">✕</button> ')
                        + '<button class="btn ghost small" data-act="plugin" data-plugin="admin" data-a="block" data-id="' + c.esc(m.from) + '" data-n="' + c.esc(m.name) + '" title="Absender sperren">⛔</button></td></tr>').join('') + '</table>'
                    + (r.msgs.length ? '' : '<div class="empty">Keine Nachrichten.</div>') + '<p class="muted small">Inhalte von Direktnachrichten bleiben privat und sind hier nicht lesbar.</p></div>';
            } else if (st.tab === 'users') {
                const r = await c.api('chatAdmin', 'users', { q: st.q });
                body = '<div class="panel"><div class="row" style="margin-bottom:8px"><input id="adm-q" placeholder="Name oder Bungie-ID" value="' + c.esc(st.q) + '" style="flex:1"><button class="btn small" data-act="plugin" data-plugin="admin" data-a="search">Suchen</button></div>'
                    + '<table class="t"><tr><th>Name</th><th>Bungie-ID</th><th>Clan</th><th>Zuletzt</th><th></th></tr>' + r.users.map(u => '<tr><td>' + c.esc(u.name) + (u.code ? '<span class="muted">#' + String(u.code).padStart(4, '0') + '</span>' : '') + (u.blocked ? ' <span class="bad small">gesperrt</span>' : '') + '</td><td class="muted small">' + c.esc(u.id) + '</td><td class="muted small">' + c.esc(u.clan || '–') + '</td><td class="muted small">' + (u.lastSeen ? c.esc(time(c, u.lastSeen)) : '–') + '</td><td>'
                        + (u.blocked ? '<button class="btn ghost small" data-act="plugin" data-plugin="admin" data-a="unblock" data-id="' + c.esc(u.id) + '" data-n="' + c.esc(u.name) + '">Entsperren</button>' : '<button class="btn bad small" data-act="plugin" data-plugin="admin" data-a="block" data-id="' + c.esc(u.id) + '" data-n="' + c.esc(u.name) + '">Sperren</button>') + '</td></tr>').join('') + '</table>'
                    + (r.users.length ? '' : '<div class="empty">Niemand gefunden.</div>') + '</div>';
            } else {
                const r = await c.api('chatMessages', 'news', 0).catch(() => ({ msgs: [] }));
                body = '<div class="panel" style="max-width:720px"><div class="ptitle">// Ankündigung an alle D2-Nexus-Nutzer</div><textarea id="adm-news" rows="4" maxlength="1000" style="width:100%" placeholder="z. B. „Wartung heute 22–23 Uhr“ oder „Neue Version 0.6 ist da!“"></textarea>'
                    + '<div class="row" style="margin-top:8px"><button class="btn gold" data-act="plugin" data-plugin="admin" data-a="announce">📢 Senden</button><span class="muted small">Erscheint bei allen im Chat unter „📢 Ankündigungen“.</span></div>'
                    + '<div class="ptitle" style="margin-top:16px">// Bisherige</div><div class="list">' + (r.msgs.slice().reverse().map(m => '<div class="li"><div class="grow"><div>' + c.esc(m.text) + '</div><div class="muted small">' + c.esc(m.name) + ' · ' + c.esc(time(c, m.ts)) + '</div></div></div>').join('') || '<div class="muted small">Noch keine.</div>') + '</div></div>';
            }
        } catch (e) { body = '<div class="panel empty bad">' + c.esc(e.message) + '</div>'; }
        c.view('<div class="tabs">' + TABS.map(([k, n]) => '<button class="btn' + (st.tab === k ? ' on' : '') + '" data-act="plugin" data-plugin="admin" data-a="tab" data-t="' + k + '">' + n + '</button>').join('') + '</div>' + body);
    }

    window.D2.register({
        id: 'admin', name: 'Admin-Panel', desc: 'Chat moderieren, Nutzer sperren, Statistik und 📢 Ankündigungen – nur für eingetragene Admins.',
        section: 'Admin', nav: [['admin', '🛡', 'Admin-Panel', 'Chat-Moderation, Nutzer, Statistik, Ankündigungen']],
        enabled: async c => { if (!c.state.settings || !c.state.settings.loggedIn) return false; const me = await c.api('chatMe'); return !!me.admin; },
        pages: { admin: c => render(c) },
        actions: {
            tab: (el, c) => { st.tab = el.dataset.t; return render(c); },
            chan: (el, c) => { st.chan = (document.getElementById('adm-chan').value || '').trim(); return render(c); },
            search: (el, c) => { st.q = (document.getElementById('adm-q').value || '').trim(); return render(c); },
            del: async (el, c) => { if (!confirm('Diese Nachricht löschen?')) return; try { await c.api('chatAdmin', 'delete', { id: Number(el.dataset.id) }); c.toast('Gelöscht.'); } catch (e) { c.toast(e.message, true); } return render(c); },
            block: async (el, c) => {
                if (!confirm(el.dataset.n + ' für den Chat sperren?')) return;
                const purge = confirm('Auch alle Clan-/Ankündigungs-Nachrichten von ' + el.dataset.n + ' löschen?');
                try { await c.api('chatAdmin', 'block', { id: el.dataset.id, blocked: true, purge }); c.toast(el.dataset.n + ' gesperrt.'); } catch (e) { c.toast(e.message, true); }
                return render(c);
            },
            unblock: async (el, c) => { try { await c.api('chatAdmin', 'block', { id: el.dataset.id, blocked: false }); c.toast(el.dataset.n + ' entsperrt.'); } catch (e) { c.toast(e.message, true); } return render(c); },
            announce: async (el, c) => {
                const t = (document.getElementById('adm-news').value || '').trim(); if (!t) return;
                if (!confirm('An alle D2-Nexus-Nutzer senden?\n\n' + t)) return;
                try { await c.api('chatAdmin', 'announce', { text: t }); c.toast('📢 Gesendet.'); } catch (e) { c.toast(e.message, true); }
                return render(c);
            }
        }
    });
})();
