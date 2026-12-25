import process from 'node:process'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { unzipSync, strFromU8 } from 'fflate'
import pkg from '../package.json' with { type: 'json' }
import features from '../starter.config.json' with { type: 'json' }

// Verify the actual store archive, then use those same bytes for local testing.
const archive = '.output/' + pkg.name + '-' + pkg.version + '-chrome.zip'
const files = unzipSync(readFileSync(archive))
function file(name) {
  assert.ok(Object.hasOwn(files, name) && files[name].length, 'Missing ' + name)
  return files[name]
}

const manifest = JSON.parse(strFromU8(file('manifest.json')))
assert.equal(manifest.manifest_version, 3)
assert.equal(manifest.version, pkg.version)
const modules = new Set(
  features.modules ?? [
    'popup',
    'background',
    'storage',
    'i18n',
    ...(features.toolbarBadge ? ['options'] : []),
  ],
)
const expected = []
if (modules.has('storage')) expected.push('storage')
if (modules.has('sidepanel')) expected.push('sidePanel')
assert.deepEqual((manifest.permissions ?? []).toSorted(), expected.toSorted())
for (const field of [
  'host_permissions',
  'optional_host_permissions',
  'optional_permissions',
  'externally_connectable',
  'web_accessible_resources',
]) {
  assert.equal(manifest[field], undefined, 'Review new manifest field ' + field)
}
for (const [module, name, actual] of [
  ['popup', 'popup.html', manifest.action?.default_popup],
  ['background', 'background.js', manifest.background?.service_worker],
  ['options', 'options.html', manifest.options_ui?.page],
  ['sidepanel', 'sidepanel.html', manifest.side_panel?.default_path],
]) {
  assert.equal(actual, modules.has(module) ? name : undefined, module)
  assert.equal(Object.hasOwn(files, name), modules.has(module), name)
  if (actual) file(actual)
}
const matches = modules.has('content') ? [[features.site + '/*']] : []
assert.deepEqual(
  (manifest.content_scripts ?? []).map((script) => script.matches),
  matches,
)
for (const script of manifest.content_scripts ?? []) {
  assert.ok(script.js?.length)
  script.js.forEach(file)
}
file(manifest.icons[128])
file('THIRD_PARTY_NOTICES.txt')
if (modules.has('i18n')) {
  assert.equal(manifest.default_locale, 'en')
  for (const locale of ['en', 'de']) file('_locales/' + locale + '/messages.json')
} else {
  assert.equal(manifest.default_locale, undefined)
  assert.equal(manifest.name, features.title)
  assert.equal(manifest.short_name, features.name)
}

const output = resolve('dist')
for (const path of Object.keys(files)) {
  assert.equal(relative(output, resolve(output, path)).split(sep).join('/'), path)
  assert.ok(!path.startsWith('..') && !path.endsWith('.map'), 'Unexpected file ' + path)
}

rmSync(output, { recursive: true, force: true })
for (const [path, bytes] of Object.entries(files)) {
  const target = join(output, path)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, bytes)
}
process.stdout.write('Verified ' + archive + ' and extracted it to dist/\n')
