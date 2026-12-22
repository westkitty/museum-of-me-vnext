import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ResourceScope } from '../src/assets/ResourceScope';
import manifest from '../src/assets/spark/manifest.json';
import { sparkFinish } from '../src/world/SparkFinish';
import { getAsset } from '../src/assets/manifest';

it('binds each Spark finish to a local file, a material and an owning scope', () => {
  const scope = new ResourceScope('finishes');
  const files = readdirSync('src/world', { recursive: true, encoding: 'utf8' });
  const sources = files.filter(f => f.endsWith('.ts')).map(f => readFileSync('src/world/' + f, 'utf8')).join('\n');
  const used = new Set([...sources.matchAll(/sparkFinish\([\w.]+, '([^']+)'\)/g)].map(m => m[1]));
  expect(used).toEqual(new Set(Object.keys(manifest)));
  expect(used.size).toBe(38);
  for (const name of used) {
    const texture = sparkFinish(scope, name);
    expect(sparkFinish(scope, name)).toBe(texture);
    const bytes = readFileSync('src/assets/spark/' + name + '.webp');
    expect(getAsset('spark.' + name)?.processedHash).toBe(createHash('sha256').update(bytes).digest('hex'));
  }
  expect(scope.size).toBe(38);
  scope.dispose();
  expect(scope.size).toBe(0);
});
