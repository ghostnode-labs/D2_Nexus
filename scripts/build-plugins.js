'use strict';
/* Mitgelieferte Plugins aus plugins/src/<id>/ als plugins/<id>.nxp packen (gleiches Format wie VRC Nexus). */
const fs = require('fs');
const path = require('path');
const { writeZip } = require('../backend/nxp');
const src = path.join(__dirname, '..', 'plugins', 'src');
for (const id of fs.readdirSync(src)) {
    const dir = path.join(src, id), files = {};
    const walk = (d, pre) => { for (const f of fs.readdirSync(d)) { const full = path.join(d, f); if (fs.statSync(full).isDirectory()) walk(full, pre + f + '/'); else files[pre + f] = fs.readFileSync(full); } };
    walk(dir, '');
    fs.writeFileSync(path.join(__dirname, '..', 'plugins', id + '.nxp'), writeZip(files));
    console.log('gepackt: plugins/' + id + '.nxp (' + Object.keys(files).length + ' Dateien)');
}
