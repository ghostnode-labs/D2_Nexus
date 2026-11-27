'use strict';
/*
 * Rüstungs-Optimierer: sucht aus Helm, Handschuhen, Brust, Beinen und Klassengegenstand die besten Kombinationen.
 * - höchstens ein Exotic (oder ein fest gewähltes)
 * - Mindestwerte je Wert, Obergrenze je Wert (Punkte darüber zählen nicht)
 * - pro Fach werden „dominierte“ Teile vorab aussortiert (mindestens gleich gut in allen Werten ⇒ das schwächere fliegt)
 */
const SLOTS = 5;

/** a dominiert b, wenn a in allen Werten >= b ist */
const dominates = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] < b[i]) return false; return true; };

function pareto(pieces) {
    const out = [];
    const sorted = [...pieces].sort((x, y) => y.sum - x.sum);
    for (const p of sorted) {
        if (out.some(q => q.exotic === p.exotic && dominates(q.v, p.v))) continue;
        out.push(p);
    }
    return out;
}

/**
 * @param {Array<Array<{id:string, exotic:boolean, hash:number, v:number[]}>>} slots  5 Listen (Fach-Reihenfolge egal)
 * @param {object} o
 * @param {number[]} [o.min]   Mindestwerte (je Wert)
 * @param {number[]} [o.weight] Gewichtung je Wert (0 = egal)
 * @param {number}   [o.cap]   Obergrenze je Wert
 * @param {number|null} [o.exotic]  Hash des Pflicht-Exotics, -1 = kein Exotic, null = beliebig (max. 1)
 * @param {number}   [o.bonus] fester Zuschlag je Wert (z. B. Mods)
 * @param {number}   [o.limit] Anzahl Ergebnisse
 * @param {number}   [o.maxPerSlot] Kappung pro Fach, damit es schnell bleibt
 */
function optimize(slots, o = {}) {
    if (slots.length !== SLOTS) throw new Error('Es werden genau 5 Rüstungsfächer erwartet.');
    const n = (slots.find(s => s.length) || [{ v: [] }])[0].v.length || 6;
    const min = o.min || new Array(n).fill(0);
    const weight = o.weight || new Array(n).fill(1);
    const cap = o.cap || 200;
    const bonus = o.bonus || 0;
    const limit = o.limit || 30;
    const maxPer = o.maxPerSlot || 40;
    const ex = o.exotic === undefined ? null : o.exotic;
    const t0 = Date.now();

    const lists = slots.map(list => {
        let l = list.map(p => ({ ...p, sum: p.v.reduce((s, x) => s + x, 0) }));
        if (ex === -1) l = l.filter(p => !p.exotic);
        else if (ex) l = l.filter(p => !p.exotic || p.hash === ex);
        l = pareto(l);
        // Exotics und Legendäre getrennt kappen, damit beide Arten vertreten bleiben
        const exo = l.filter(p => p.exotic).slice(0, Math.ceil(maxPer / 2));
        const leg = l.filter(p => !p.exotic).slice(0, maxPer);
        return [...leg, ...exo];
    });
    if (ex && ex !== -1 && !lists.some(l => l.some(p => p.hash === ex))) return { results: [], checked: 0, ms: Date.now() - t0, note: 'Das gewählte Exotic ist für diese Klasse nicht vorhanden.' };

    // maximal erreichbare Restwerte je Fach (für frühes Abbrechen bei Mindestwerten)
    const maxRest = new Array(SLOTS + 1).fill(null).map(() => new Array(n).fill(0));
    for (let s = SLOTS - 1; s >= 0; s--) for (let i = 0; i < n; i++) maxRest[s][i] = maxRest[s + 1][i] + Math.max(0, ...lists[s].map(p => p.v[i]));

    const best = [];
    let worst = -Infinity, checked = 0;
    const acc = new Array(n).fill(0);
    const pick = new Array(SLOTS);
    const rec = (s, exoticUsed) => {
        if (s === SLOTS) {
            checked++;
            if (ex && ex !== -1 && !pick.some(p => p.hash === ex)) return;
            let score = 0; const tot = new Array(n);
            for (let i = 0; i < n; i++) {
                const v = acc[i] + bonus; tot[i] = v;
                if (v < min[i]) return;
                score += Math.min(v, cap) * weight[i];
            }
            if (best.length >= limit && score <= worst) return;
            best.push({ score, stats: tot, total: tot.reduce((a, b) => a + b, 0), items: pick.map(p => p.id) });
            best.sort((a, b) => b.score - a.score || b.total - a.total);
            if (best.length > limit) best.pop();
            worst = best.length >= limit ? best[best.length - 1].score : -Infinity;
            return;
        }
        for (let i = 0; i < n; i++) if (acc[i] + maxRest[s][i] + bonus < min[i]) return;
        for (const p of lists[s]) {
            if (p.exotic && exoticUsed) continue;
            for (let i = 0; i < n; i++) acc[i] += p.v[i];
            pick[s] = p;
            rec(s + 1, exoticUsed || p.exotic);
            for (let i = 0; i < n; i++) acc[i] -= p.v[i];
        }
    };
    rec(0, false);
    return { results: best, checked, ms: Date.now() - t0, perSlot: lists.map(l => l.length) };
}

module.exports = { optimize, pareto, dominates };
