'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { appWithMock } = require('./fixture');
const { call } = require('../backend/app');

test('Farbschema: Warm wird gespeichert, unbekannte Werte werden ignoriert', async () => {
    const { app } = appWithMock();
    assert.strictEqual((await call(app, 'settings')).data.theme, 'nexus');
    assert.strictEqual((await call(app, 'saveSettings', [{ theme: 'warm' }])).data.theme, 'warm');
    assert.strictEqual((await call(app, 'saveSettings', [{ theme: '<script>' }])).data.theme, 'warm');
    app.store.set('theme', 'kaputt');
    assert.strictEqual((await call(app, 'settings')).data.theme, 'nexus');
});

test('Farbschema: Oberfläche kennt Warm, Startskript ohne Inline-JS, Schrift nur als Liste', () => {
    const r = p => fs.readFileSync(path.join(__dirname, '../renderer', p), 'utf8');
    assert.match(r('app.js'), /\['warm', 'Warm/);
    assert.match(r('theme-boot.js'), /warm/);
    assert.match(r('index.html'), /<script src="theme-boot\.js">/);
    assert.doesNotMatch(r('index.html'), /<script>[^<]/);
    const css = r('app.css');
    assert.match(css, /data-theme="warm"\][^}]*--bg: #faf9f5/);
    assert.match(css, /Poppins, Arial/); assert.match(css, /Lora, Georgia/);
    assert.doesNotMatch(css, /@font-face/);
});
