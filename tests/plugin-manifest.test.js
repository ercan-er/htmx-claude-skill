#!/usr/bin/env node

/**
 * Plugin Manifest Tests
 * Claude Code installs the plugin from .claude-plugin/. A plugin whose version does not change is never updated on
 * people's machines, so its version has to move with the package.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf-8'));

console.log('Running plugin manifest tests...\n');

const plugin = readJson('.claude-plugin/plugin.json');
const marketplace = readJson('.claude-plugin/marketplace.json');
const entry = marketplace.plugins.find((p) => p.name === plugin.name);

assert.strictEqual(plugin.version, readJson('package.json').version, 'plugin.json and package.json need the same version');
assert.ok(entry, `marketplace.json does not list ${plugin.name}`);
assert.strictEqual(entry.source, './', 'the plugin is this repository');
for (const dir of plugin.skills) {
  assert.ok(fs.existsSync(path.join(ROOT, dir, 'SKILL.md')), `${dir} has no SKILL.md`);
}

console.log(`✅ ${plugin.name} ${plugin.version} can be installed from ${marketplace.name}`);
