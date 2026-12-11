#!/usr/bin/env node

/**
 * Reference Link Tests
 * Every reference file the skill points to exists, and every reference file is listed
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SKILL_DIR = path.join(ROOT, 'skill');
const REFERENCE_DIR = path.join(SKILL_DIR, 'reference');

function referencedIn(content, pattern) {
  return [...content.matchAll(pattern)].map((match) => match[1]);
}

function main() {
  console.log('Running reference link tests...\n');

  const skills = fs.readFileSync(path.join(SKILL_DIR, 'skills.md'), 'utf-8');
  const index = fs.readFileSync(path.join(ROOT, 'SKILL.md'), 'utf-8');
  const onDisk = fs.readdirSync(REFERENCE_DIR).filter((name) => name.endsWith('.md')).sort();

  const fromSkills = referencedIn(skills, /reference\/([a-z0-9-]+\.md)/g);
  const fromIndex = referencedIn(index, /skill\/reference\/([a-z0-9-]+\.md)/g);

  let allPassed = true;
  for (const [source, names] of [['skill/skills.md', fromSkills], ['SKILL.md', fromIndex]]) {
    for (const name of names) {
      if (!onDisk.includes(name)) {
        console.error(`❌ ${source} points to a missing file: reference/${name}`);
        allPassed = false;
      }
    }
    for (const name of onDisk) {
      if (!names.includes(name)) {
        console.error(`❌ reference/${name} is not listed in ${source}`);
        allPassed = false;
      }
    }
  }

  if (allPassed) {
    console.log(`✅ All ${onDisk.length} reference files are linked from skill/skills.md and SKILL.md`);
    process.exit(0);
  }
  console.log('\n❌ Some reference links are broken');
  process.exit(1);
}

if (require.main === module) {
  main();
}
