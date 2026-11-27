'use strict';
/*
 * Suchfilter für das Inventar (eigene Syntax, deutsch + englisch):
 *   Text            Name, Typ oder Perk enthält Text
 *   is:exotic / ist:exotisch, is:legendary, is:weapon/waffe, is:armor/rüstung, is:locked/gesperrt, is:unlocked,
 *   is:equipped/ausgerüstet, is:dupe/doppelt, is:masterwork/meisterwerk, is:crafted/gefertigt, is:vault/tresor,
 *   is:titan / is:hunter|jäger / is:warlock, is:kinetic|arc|solar|void|stasis|strand
 *   power:>2000  total:>=65  tag:favorit  note:text  perk:name   -wort = nicht
 */
(function (root) {
    const DMG = { kinetic: 1, kinetisch: 1, arc: 2, arkus: 2, solar: 3, void: 4, leere: 4, stasis: 6, strand: 7, strang: 7 };
    const W = [1498876634, 2465295065, 953998645];
    const A = [3448274439, 3551918588, 14239492, 20886954, 1585787867];
    const CLS = { titan: 0, hunter: 1, jäger: 1, jaeger: 1, warlock: 2 };

    function tokens(q) {
        const out = []; const re = /(-?)(?:(\w+):)?("([^"]*)"|(\S+))/g; let m;
        while ((m = re.exec(q))) out.push({ not: m[1] === '-', key: (m[2] || '').toLowerCase(), val: (m[4] !== undefined ? m[4] : m[5] || '').toLowerCase() });
        return out;
    }
    const cmp = (v, expr) => {
        const m = String(expr).match(/^(>=|<=|>|<|=)?(\d+)$/); if (!m) return false;
        const n = Number(m[2]); switch (m[1]) { case '>': return v > n; case '<': return v < n; case '>=': return v >= n; case '<=': return v <= n; default: return v === n; }
    };

    /** liefert eine Prüffunktion item => bool; ctx = { tags, notes, dupes:Set(hash) } */
    function compile(q, ctx = {}) {
        const ts = tokens(String(q || '').trim());
        if (!ts.length) return () => true;
        const tags = ctx.tags || {}, notes = ctx.notes || {}, dupes = ctx.dupes || new Set();
        const tests = ts.map(t => {
            let f;
            const v = t.val;
            if (t.key === 'is' || t.key === 'ist') {
                f = {
                    exotic: i => i.exotic, exotisch: i => i.exotic, legendary: i => i.tier === 5, legendär: i => i.tier === 5,
                    weapon: i => W.includes(i.bucket), waffe: i => W.includes(i.bucket), armor: i => A.includes(i.bucket), rüstung: i => A.includes(i.bucket), ruestung: i => A.includes(i.bucket),
                    locked: i => i.locked, gesperrt: i => i.locked, unlocked: i => !i.locked, offen: i => !i.locked,
                    equipped: i => i.equipped, ausgerüstet: i => i.equipped, dupe: i => dupes.has(i.hash), doppelt: i => dupes.has(i.hash),
                    masterwork: i => i.masterwork, meisterwerk: i => i.masterwork, crafted: i => i.crafted, gefertigt: i => i.crafted,
                    vault: i => i.owner === 'vault', tresor: i => i.owner === 'vault', postmaster: i => i.location === 215593132, post: i => i.location === 215593132,
                    tagged: i => !!tags[i.id],
                    godroll: i => !!(i.roll && i.roll.kind === 'god'), gottroll: i => !!(i.roll && i.roll.kind === 'god'),
                    goodroll: i => !!i.roll, gut: i => !!i.roll, guterroll: i => !!i.roll
                }[v];
                if (!f && DMG[v]) f = i => i.damage === DMG[v];
                if (!f && CLS[v] !== undefined) f = i => i.classType === CLS[v];
                if (!f) f = () => false;
            } else if (t.key === 'power' || t.key === 'licht' || t.key === 'light') f = i => cmp(i.power || 0, v);
            else if (t.key === 'total' || t.key === 'summe') f = i => i.total !== undefined && cmp(i.total, v);
            else if (t.key === 'tag') f = i => (v === 'none' || v === 'keiner') ? !tags[i.id] : tags[i.id] === v;
            else if (t.key === 'note' || t.key === 'notiz') f = i => (notes[i.id] || '').toLowerCase().includes(v);
            else if (t.key === 'perk') f = i => (i.perks || []).some(p => p.name.toLowerCase().includes(v));
            else if (t.key === 'name') f = i => i.name.toLowerCase().includes(v);
            else f = i => i.name.toLowerCase().includes(v) || (i.type || '').toLowerCase().includes(v) || (i.perks || []).some(p => p.name.toLowerCase().includes(v));
            return t.not ? i => !f(i) : f;
        });
        return i => tests.every(f => f(i));
    }

    /** Hashes, die mehrfach vorkommen (nur Waffen/Rüstung) */
    function dupes(items) {
        const c = new Map();
        for (const i of items) if (i.id && (W.includes(i.bucket) || A.includes(i.bucket))) c.set(i.hash, (c.get(i.hash) || 0) + 1);
        return new Set([...c].filter(([, n]) => n > 1).map(([h]) => h));
    }

    const api = { compile, dupes, tokens };
    if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.D2Filter = api;
})(typeof window !== 'undefined' ? window : globalThis);
