#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const MENAGERIE_MODEL_FILES = {
  'magma-pleuron': 'src/world/menagerie/specimens/MagmaPleuronModel.ts',
  lyriboris: 'src/world/menagerie/specimens/LyriborisModel.ts',
  feralseed: 'src/world/menagerie/specimens/FeralseedModel.ts',
  foldhowl: 'src/world/menagerie/specimens/FoldhowlModel.ts',
  gridsaint: 'src/world/menagerie/specimens/GridsaintModel.ts',
  'cradle-exe': 'src/world/menagerie/specimens/CradleExeModel.ts',
  skymourn: 'src/world/menagerie/specimens/SkymournModel.ts',
};

function sha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

const out = {};
for (const [id, rel] of Object.entries(MENAGERIE_MODEL_FILES)) {
  out[id] = { file: rel, sha256: sha256(resolve(process.cwd(), rel)) };
}
console.log(JSON.stringify(out, null, 2));
