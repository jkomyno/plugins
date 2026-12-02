// Fails when a pi resource path declared by the repo root does not resolve.
// pi does not traverse a dot-prefixed directory through a glob, so a wrong path
// degrades to no hook with no error. This check catches that before install.
import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '../..')
const { pi = {} } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const problems = []

// pi skips dot-prefixed directories during glob expansion, even when the segment is
// literal, so every extension must be listed as an exact path with no wildcard.
for (const entry of pi.extensions ?? []) {
  if (entry.includes('*')) problems.push(`extension ${entry} must be literal, pi skips dot dirs in globs`)
  else if (!existsSync(join(root, entry))) problems.push(`extension ${entry}`)
}

for (const entry of pi.skills ?? []) {
  const roots = globSync(entry, { cwd: root })
  if (roots.length === 0) {
    problems.push(`skills root ${entry}`)
    continue
  }
  for (const skillsRoot of roots) {
    const dirs = readdirSync(join(root, skillsRoot), { withFileTypes: true }).filter((d) => d.isDirectory())
    if (dirs.length === 0) problems.push(`empty skills root ${skillsRoot}`)
    for (const dir of dirs) {
      if (!existsSync(join(root, skillsRoot, dir.name, 'SKILL.md'))) {
        problems.push(`skill ${dir.name} in ${skillsRoot}`)
      }
    }
  }
}

if (problems.length > 0) {
  console.error(`  unresolved: ${problems.join(', ')}`)
  process.exit(1)
}
