import * as THREE from 'three';
import type { ResourceScope } from '../assets/ResourceScope';

import manifest from '../assets/spark/manifest.json' with { type: 'json' };
import pbrManifest from '../assets/spark-pbr/manifest.json' with { type: 'json' };
import { registerRuntimeAsset } from '../assets/manifest';

const caches = new WeakMap<ResourceScope, Map<string, THREE.Texture>>();

export interface SparkPbrMaps {
  readonly map: THREE.Texture;
  readonly normalMap?: THREE.Texture;
  readonly roughnessMap?: THREE.Texture;
}

function loadLinearPbrMap(
  scope: ResourceScope,
  key: string,
  placeholderHex: string,
): THREE.Texture {
  let cache = caches.get(scope);
  if (!cache) {
    cache = new Map();
    caches.set(scope, cache);
  }
  const cached = cache.get(key);
  if (cached) return cached;
  const url = new URL(`../assets/spark-pbr/${key}.webp`, import.meta.url).href;
  const record = pbrManifest[key as keyof typeof pbrManifest];
  registerRuntimeAsset({
    id: 'spark.pbr.' + key,
    title: key.replaceAll('_', ' '),
    kind: 'texture',
    source: 'derived:Museum Spark Export',
    creator: 'Museum Spark Export',
    license: 'Owner-supplied for Museum of Me',
    project: null,
    attribution: null,
    streamingGroup: 'shell',
    url,
    ...record,
  });
  const texture = scope.track(new THREE.Texture());
  texture.name = key;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.anisotropy = 8;
  cache.set(key, texture);
  if (typeof Image !== 'undefined') {
    const pixel = document.createElement('canvas');
    pixel.width = pixel.height = 1;
    const context = pixel.getContext('2d');
    if (context) {
      context.fillStyle = placeholderHex;
      context.fillRect(0, 0, 1, 1);
      texture.image = pixel;
      texture.needsUpdate = true;
    }
    const image = new Image();
    image.onload = () => {
      if (scope.isDisposed) return;
      texture.image = image;
      texture.needsUpdate = true;
    };
    image.src = url;
  }
  return texture;
}

/**
 * Returns the albedo map plus real linear normalMap and roughnessMap when
 * available in `src/assets/spark-pbr/`.
 */
export function sparkPbrMaps(scope: ResourceScope, name: string): SparkPbrMaps {
  const map = sparkFinish(scope, name);
  const normalKey = `${name}_normal`;
  const roughKey = `${name}_roughness`;
  const normalMap = Object.hasOwn(pbrManifest, normalKey)
    ? loadLinearPbrMap(scope, normalKey, '#8080ff')
    : undefined;
  const roughnessMap = Object.hasOwn(pbrManifest, roughKey)
    ? loadLinearPbrMap(scope, roughKey, '#b0b0b0')
    : undefined;
  return { map, normalMap, roughnessMap };
}

/** Keep the shader variant stable during decode. The white pixel preserves the
 * authored colour on slow connections and if an image fails to load. */
export function sparkFinish(scope: ResourceScope, name: string): THREE.Texture {
  let cache = caches.get(scope);
  if (!cache) {
    cache = new Map();
    caches.set(scope, cache);
  }
  const cached = cache.get(name);
  if (cached) return cached;
  const url = new URL(`../assets/spark/${name}.webp`, import.meta.url).href;
  if (!Object.hasOwn(manifest, name)) throw new Error(`Missing Spark finish: ${name}`);
  const record = manifest[name as keyof typeof manifest];
  registerRuntimeAsset({
    id: 'spark.' + name, title: name.replaceAll('_', ' '), kind: 'texture',
    source: 'derived:Museum Spark Export', creator: 'Museum Spark Export',
    license: 'Owner-supplied for Museum of Me', project: null, attribution: null,
    streamingGroup: name.startsWith('MUSEUM_') ? 'shell' : `exhibit:${name.split('_')[0]}`,
    url, ...record,
  });
  const texture = scope.track(new THREE.Texture());
  texture.name = name;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 2;
  cache.set(name, texture);
  if (typeof Image !== 'undefined') {
    const pixel = document.createElement('canvas');
    pixel.width = pixel.height = 1;
    const context = pixel.getContext('2d');
    if (context) {
      context.fillStyle = '#fff';
      context.fillRect(0, 0, 1, 1);
      texture.image = pixel;
      texture.needsUpdate = true;
    }
    const image = new Image();
    image.onload = () => {
      if (scope.isDisposed) return;
      texture.image = image;
      texture.needsUpdate = true;
    };
    image.src = url;
  }
  return texture;
}
