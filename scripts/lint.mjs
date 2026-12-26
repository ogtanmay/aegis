// Lightweight syntax lint across src/ and scripts/ using node --check.
import { readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

function collect(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) collect(full, out)
    else if (/\.(?:js|mjs)$/.test(entry.name)) out.push(full)
  }
  return out
}

const files = [...collect('src'), ...collect('scripts')]
for (const file of files) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' })
}
console.log(`Syntax OK (${files.length} files checked)`)
