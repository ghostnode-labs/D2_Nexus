'use strict';
/*
 * Destiny-Manifest: lädt einzelne Definitions-Tabellen (JSON) von Bungie, behält nur benötigte Felder
 * und speichert sie verkleinert auf der Platte (je Manifest-Version und Sprache). Tabellen werden erst bei Bedarf geladen.
 */
const fs = require('fs');
const path = require('path');

const pick = (o, keys) => { const r = {}; for (const k of keys) if (o[k] !== undefined) r[k] = o[k]; return r; };
const dp = d => d && d.displayProperties ? { n: d.displayProperties.name || '', d: d.displayProperties.description || '', i: d.displayProperties.icon || '' } : { n: '', d: '', i: '' };

/** Verkleinerer je Tabelle – nur Felder, die die App wirklich anzeigt */
const SLIM = {
    DestinyInventoryItemLiteDefinition: d => ({
        ...dp(d), t: d.itemTypeDisplayName || '', tt: d.itemType, st: d.itemSubType, c: d.classType, tier: d.inventory && d.inventory.tierType,
        tn: d.inventory && d.inventory.tierTypeName || '', b: d.inventory && d.inventory.bucketTypeHash, dmg: d.defaultDamageType || 0,
        sh: d.screenshot || '', wm: d.iconWatermark || '', ex: d.inventory && d.inventory.tierType === 6 ? 1 : 0,
        eq: d.equippable ? 1 : 0, nt: d.nonTransferrable ? 1 : 0, pc: d.plug ? d.plug.plugCategoryIdentifier || '' : undefined,
        cat: d.itemCategoryHashes || undefined, stats: d.stats && d.stats.stats ? Object.fromEntries(Object.entries(d.stats.stats).map(([h, s]) => [h, s.value])) : undefined,
        cs: d.collectibleHash || undefined, sb: d.seasonHash || undefined, fl: d.flavorText ? d.flavorText.slice(0, 300) : undefined
    }),
    DestinyStatDefinition: d => ({ ...dp(d), cat: d.statCategory }),
    DestinyClassDefinition: d => ({ ...dp(d), ct: d.classType }),
    DestinyRaceDefinition: d => dp(d),
    DestinyInventoryBucketDefinition: d => ({ ...dp(d), cat: d.category, loc: d.location, cnt: d.itemCount, o: d.bucketOrder }),
    DestinyDamageTypeDefinition: d => ({ ...dp(d), col: d.color, ty: d.enumValue }),
    DestinyVendorDefinition: d => ({ ...dp(d), sub: d.displayProperties && d.displayProperties.subtitle || '', lg: d.displayProperties && d.displayProperties.largeIcon || '', grp: (d.groups || []).map(g => g.vendorGroupHash), cats: (d.displayCategories || []).map(c => (c.displayProperties && c.displayProperties.name) || '') }),
    DestinyActivityDefinition: d => ({ ...dp(d), pi: d.pgcrImage || '', at: d.activityTypeHash, ll: d.activityLightLevel, dest: d.destinationHash, mode: d.directActivityModeType, pl: d.originalDisplayProperties ? d.originalDisplayProperties.name : undefined }),
    DestinyActivityTypeDefinition: d => dp(d),
    DestinyActivityModeDefinition: d => ({ ...dp(d), mt: d.modeType }),
    DestinyDestinationDefinition: d => ({ ...dp(d), pl: d.placeHash }),
    DestinyPlaceDefinition: d => dp(d),
    DestinyMilestoneDefinition: d => ({ ...dp(d), img: d.image || '', mt: d.milestoneType, act: d.activities ? d.activities.map(a => a.activityHash) : undefined }),
    DestinyObjectiveDefinition: d => ({ n: d.progressDescription || (d.displayProperties && d.displayProperties.name) || '', cv: d.completionValue }),
    DestinyRecordDefinition: d => ({ ...dp(d), tt: d.titleInfo && d.titleInfo.hasTitle ? (d.titleInfo.titlesByGender && (d.titleInfo.titlesByGender.Male || d.titleInfo.titlesByGender.Female)) || '' : undefined, sc: d.completionInfo ? d.completionInfo.ScoreValue : undefined, obj: d.objectiveHashes || undefined }),
    DestinyPresentationNodeDefinition: d => ({ ...dp(d), ch: { n: (d.children && d.children.presentationNodes || []).map(c => c.presentationNodeHash), r: (d.children && d.children.records || []).map(c => c.recordHash), c: (d.children && d.children.collectibles || []).map(c => c.collectibleHash), m: (d.children && d.children.metrics || []).map(c => c.metricHash) }, cr: d.completionRecordHash || undefined }),
    DestinyCollectibleDefinition: d => ({ ...dp(d), it: d.itemHash, src: d.sourceString || '' }),
    DestinyMetricDefinition: d => ({ ...dp(d), tr: d.trackingObjectiveHash }),
    DestinySeasonDefinition: d => ({ ...dp(d), nr: d.seasonNumber, start: d.startDate, end: d.endDate, pass: d.seasonPassHash, prog: d.artifactItemHash }),
    DestinySeasonPassDefinition: d => ({ ...dp(d), rp: d.rewardProgressionHash, pp: d.prestigeProgressionHash }),
    DestinyProgressionDefinition: d => ({ ...dp(d), steps: (d.steps || []).length }),
    DestinyFactionDefinition: d => dp(d),
    DestinySandboxPerkDefinition: d => dp(d),
    DestinyEnergyTypeDefinition: d => dp(d),
    DestinyLoadoutNameDefinition: d => ({ n: d.name || '' }),
    DestinyLoadoutColorDefinition: d => ({ i: d.colorImagePath || '' }),
    DestinyLoadoutIconDefinition: d => ({ i: d.iconImagePath || '' }),
    DestinyItemCategoryDefinition: d => dp(d),
    DestinyLoreDefinition: d => ({ ...dp(d), sub: d.subtitle || '' }),
    DestinyTraitDefinition: d => dp(d)
};

const LANGS = ['de', 'en', 'fr', 'es', 'it', 'ja', 'pl', 'pt-br', 'ru', 'ko', 'zh-cht', 'zh-chs', 'es-mx'];

class Manifest {
    constructor({ bungie, dir, lang = 'de', log = () => {} }) {
        this.bungie = bungie; this.dir = dir; this.lang = LANGS.includes(lang) ? lang : 'de'; this.log = log;
        this.meta = null; this.metaAt = 0; this.tables = new Map(); this.loading = new Map();
    }
    setLang(l) { if (LANGS.includes(l) && l !== this.lang) { this.lang = l; this.tables.clear(); } }

    async info(force = false) {
        if (!force && this.meta && Date.now() - this.metaAt < 3600000) return this.meta;
        try { this.meta = await this.bungie.req('/Destiny2/Manifest/'); this.metaAt = Date.now(); }
        catch (e) {
            // offline: letzte bekannte Version weiterbenutzen
            const f = path.join(this.dir, 'manifest-meta.json');
            if (!this.meta && fs.existsSync(f)) { this.meta = JSON.parse(fs.readFileSync(f, 'utf8')); return this.meta; }
            if (!this.meta) throw e;
            return this.meta;
        }
        try { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(path.join(this.dir, 'manifest-meta.json'), JSON.stringify(this.meta)); } catch (e) { /* egal */ }
        return this.meta;
    }
    version() { return this.meta ? this.meta.version : ''; }

    async table(name) {
        if (!SLIM[name]) throw new Error('Unbekannte Tabelle ' + name);
        const key = this.lang + ':' + name;
        if (this.tables.has(key)) return this.tables.get(key);
        if (this.loading.has(key)) return this.loading.get(key);
        const p = (async () => {
            const m = await this.info();
            const file = path.join(this.dir, String(m.version).replace(/[^\w.-]/g, '_'), this.lang, name + '.json');
            let data = null;
            if (fs.existsSync(file)) { try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { data = null; } }
            if (!data) {
                const paths = m.jsonWorldComponentContentPaths && m.jsonWorldComponentContentPaths[this.lang];
                if (!paths || !paths[name]) throw new Error('Tabelle ' + name + ' fehlt im Manifest');
                this.log('Manifest: lade ' + name + ' (' + this.lang + ')');
                const raw = await this.bungie.getJson(paths[name]);
                data = {};
                const slim = SLIM[name];
                for (const [h, d] of Object.entries(raw)) { if (d && !d.redacted) data[h] = slim(d); }
                try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data)); } catch (e) { /* nur Cache */ }
                this.cleanup(m.version);
            }
            this.tables.set(key, data);
            return data;
        })().finally(() => this.loading.delete(key));
        this.loading.set(key, p);
        return p;
    }

    async get(name, hash) { const t = await this.table(name); return t[String(hash >>> 0)] || t[String(hash)] || null; }

    /** alte Manifest-Versionen von der Platte löschen */
    cleanup(current) {
        try {
            const keep = String(current).replace(/[^\w.-]/g, '_');
            for (const d of fs.readdirSync(this.dir)) {
                const full = path.join(this.dir, d);
                if (d !== keep && fs.statSync(full).isDirectory()) fs.rmSync(full, { recursive: true, force: true });
            }
        } catch (e) { /* egal */ }
    }
}

module.exports = { Manifest, SLIM, LANGS, pick };
