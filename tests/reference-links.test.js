#!/usr/bin/env node

/**
 * Reference Link Tests
 * Every reference file is listed in the skill, and every relative link in the skill resolves
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SKILL_DIR = path.join(ROOT, 'skill');
const REFERENCE_DIR = path.join(SKILL_DIR, 'reference');

function referencedIn(content, pattern) {
  return [...content.matchAll(pattern)].map((match) => match[1]);
}

/** Relative Markdown links in a file that lead nowhere. */
function brokenLinks(file) {
  return referencedIn(fs.readFileSync(file, 'utf-8'), /\]\(([^)\s]+)\)/g)
    .filter((link) => !/^([a-z][a-z0-9+.-]*:|#)/i.test(link))
    .filter((link) => !fs.existsSync(path.join(path.dirname(file), link.split('#')[0])));
}

function main() {
  console.log('Running reference link tests...\n');

  const skills = fs.readFileSync(path.join(SKILL_DIR, 'skills.md'), 'utf-8');
  const index = fs.readFileSync(path.join(ROOT, 'SKILL.md'), 'utf-8');
  const onDisk = fs.readdirSync(REFERENCE_DIR).filter((name) => name.endsWith('.md')).sort();

  const fromSkills = referencedIn(skills, /reference\/([^\s/)]+\.md)/g);
  const fromIndex = referencedIn(index, /\]\(skill\/reference\/([^\s/)]+\.md)\)/g);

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

  const files = [path.join(ROOT, 'SKILL.md'), path.join(SKILL_DIR, 'skills.md'), ...onDisk.map((name) => path.join(REFERENCE_DIR, name))];
  for (const file of files) {
    for (const link of brokenLinks(file)) {
      console.error(`❌ ${path.relative(ROOT, file)} has a broken link: ${link}`);
      allPassed = false;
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
