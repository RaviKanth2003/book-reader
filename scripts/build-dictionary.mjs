// F-036: `npm run dictionary`. Builds resources/dictionary/wordnet.idx from WordNet 3.1's database files
// in dictionary-src/dict/ (git-ignored, fetched once by hand; see docs/stack.md). Run by hand only when the
// data set changes; `npm run build` never runs it. Checks the files' SHA-256 before it builds.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildDictionaryIndex } from './lib/dictionary-index.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(root, 'dictionary-src', 'dict')
const output = join(root, 'resources', 'dictionary', 'wordnet.idx')

// SHA-256 of the files of wn3.1.dict.tar.gz (archive sha256 3f7d8be8...c22a, see docs/stack.md).
const EXPECTED = {
  'index.noun': '799fad7c8084eb0f6f2a32ec737a251c85f51adb8b2603eb02bfebc4ce5ffa3d',
  'index.verb': 'e65b2d67274c8a5f9ba6f696fdc73f4546db2a138b362a3be582e3787c879c7a',
  'index.adj': '7d2b4d4037f0571ca309ce2ebadbe860a1607d494a70cd40f9bd61bc25a57016',
  'index.adv': '0ea0811bb06eeeb973805ab0b066cb724ebc9dc01f07583582b59579a5b4a36c',
  'data.noun': '2cad22fe43461ee7ae61a564ae6a518c57445c8597e53542caddb5c26a6a5d94',
  'data.verb': 'eb1cf196dab6e1b815a1c86fa20c909fb7413b2f34250d7fe60a0fb35ef59e03',
  'data.adj': 'ca1033bf627eb95f6cbb2864f8990be8e6a01a3c182e7d7c7094ccf8ead242cc',
  'data.adv': 'aea301f39ac1b24be9a880dbc6cc6331bc5391f58c7525a1b298a13c922f2ed3',
  'noun.exc': 'fbde4026e4732d8698ca605edfd18cc0274312cf3751513d182bd2d89e47ce34',
  'verb.exc': 'dbbcf9a601b2d77e934e413b91d90e88ec7f933a8b77cfc00602a923b891b42c',
  'adj.exc': '8824cc24bbedd797b9702316b27f07cd4c2b76b629539f0a1276f03926758016',
  'adv.exc': 'e7291461b629abfe63301bbe1998cee09fd575ed7107abd7ea9763adb05bf0a8'
}

const names = ['index.noun', 'index.verb', 'index.adj', 'index.adv', 'data.noun', 'data.verb', 'data.adj', 'data.adv', 'noun.exc', 'verb.exc', 'adj.exc', 'adv.exc']
const files = {}
for (const name of names) {
  const bytes = readFileSync(join(source, name))
  const sum = createHash('sha256').update(bytes).digest('hex')
  if (sum !== EXPECTED[name]) {
    console.error(`${name}: SHA-256 ${sum} is not the expected ${EXPECTED[name]}. Stopping.`)
    process.exit(1)
  }
  files[name] = bytes.toString('utf8')
}
const index = buildDictionaryIndex(files)
mkdirSync(dirname(output), { recursive: true })
writeFileSync(output, index)
console.log(`wrote ${output}: ${(index.length / 1048576).toFixed(2)} MB`)
