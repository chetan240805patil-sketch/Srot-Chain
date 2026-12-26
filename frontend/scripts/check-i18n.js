import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', 'src', 'i18n');
const readDictionary = async (code) => JSON.parse(await readFile(resolve(root, `${code}.json`), 'utf8'));
const [english, hindi, marathi] = await Promise.all(['en', 'hi', 'mr'].map(readDictionary));
const englishKeys = Object.keys(english).sort();
const failures = [];

for (const [language, dictionary] of [
  ['hi', hindi],
  ['mr', marathi],
]) {
  const missing = englishKeys.filter((key) => !(key in dictionary));
  if (missing.length) failures.push(`${language}.json is missing: ${missing.join(', ')}`);
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`i18n dictionaries complete: ${englishKeys.length} keys in en, hi, and mr.`);
}
