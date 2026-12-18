import { registerAsset } from './manifest';
import fishSilverUrl from './aquatic-kit/fish-silver-quaternius.glb';
import crabUrl from './aquatic-kit/crab-poly.glb';
import seastarUrl from './aquatic-kit/seastar-poly.glb';
import musselUrl from './aquatic-kit/mussel-kenney.glb';
import anemoneUrl from './aquatic-kit/anemone-poly.glb';
import sealUrl from './aquatic-kit/seal-poly.glb';
import gullPerchedUrl from './aquatic-kit/gull-perched-poly.glb';
import birdUrl from './aquatic-kit/bird-quaternius.glb';
import deerUrl from './aquatic-kit/deer-quaternius.glb';

let registered = false;

export function registerAquaticKitAssets(): void {
  if (registered) return;
  registered = true;

  registerAsset({
    id: 'aquatic-fish-silver',
    title: 'Silver Forage Fish (Stand-in)',
    kind: 'glb',
    source: 'external',
    project: null,
    creator: 'Quaternius',
    license: 'CC0-1.0 (Animated Fish Bundle)',
    url: fishSilverUrl,
    sourceHash: '9607de8de8a0ac2d857f271272e70e6d8d3fd19852d979c2cfbe9eafe1e4fcc5',
    processedHash: '9607de8de8a0ac2d857f271272e70e6d8d3fd19852d979c2cfbe9eafe1e4fcc5',
    budgetKB: 80,
    streamingGroup: 'exterior-npc',
    attribution: 'Quaternius — Animated Fish Bundle (CC0).',
  });

  registerAsset({
    id: 'aquatic-crab',
    title: 'Shore Crab (Generic Stand-in)',
    kind: 'glb',
    source: 'external',
    project: null,
    creator: 'Poly by Google',
    license: 'CC-BY-3.0',
    url: crabUrl,
    sourceHash: 'db4f63d5337c468da09eb2236d45ec77e950af9919eec7cc7ba144cc59bfeb06',
    processedHash: 'db4f63d5337c468da09eb2236d45ec77e950af9919eec7cc7ba144cc59bfeb06',
    budgetKB: 44,
    streamingGroup: 'exterior-npc',
    attribution: 'Crab by Poly by Google (https://poly.pizza/m/2DgM36qZW2u), CC BY 3.0.',
  });

  registerAsset({
    id: 'aquatic-seastar',
    title: 'Sea Star',
    kind: 'glb',
    source: 'external',
    project: null,
    creator: 'Poly by Google',
    license: 'CC-BY-3.0',
    url: seastarUrl,
    sourceHash: '71f088ab919dbb4961532d325a04e03504910f5c4ed72fcb67a5876adc390a4a',
    processedHash: '71f088ab919dbb4961532d325a04e03504910f5c4ed72fcb67a5876adc390a4a',
    budgetKB: 3382,
    streamingGroup: 'exterior-npc',
    attribution: 'Starfish by Poly by Google (https://poly.pizza/m/6H-0K9IEr56), CC BY 3.0.',
  });

  registerAsset({
    id: 'aquatic-mussel',
    title: 'Mussel Shell Cluster Base',
    kind: 'glb',
    source: 'external',
    project: null,
    creator: 'Kenney',
    license: 'CC0-1.0',
    url: musselUrl,
    sourceHash: 'f8817117d11677a55e296b6acc16cb3078c7021e18df57e4133c0a6fc8eb9b3d',
    processedHash: 'f8817117d11677a55e296b6acc16cb3078c7021e18df57e4133c0a6fc8eb9b3d',
    budgetKB: 9,
    streamingGroup: 'exterior-npc',
    attribution: 'Mussel Open by Kenney (CC0).',
  });

  registerAsset({
    id: 'aquatic-anemone',
    title: 'Sea Anemone',
    kind: 'glb',
    source: 'external',
    project: null,
    creator: 'Poly by Google',
    license: 'CC-BY-3.0',
    url: anemoneUrl,
    sourceHash: 'fa930939fba002d485ebc40477a479ecba0ecade74031e2b866136985f5381a1',
    processedHash: 'fa930939fba002d485ebc40477a479ecba0ecade74031e2b866136985f5381a1',
    budgetKB: 44,
    streamingGroup: 'exterior-npc',
    attribution: 'Sea anemone by Poly by Google (https://poly.pizza/m/5mWGVL6VgMd), CC BY 3.0.',
  });

  registerAsset({
    id: 'aquatic-seal',
    title: 'Harbor Seal (Generic Stand-in)',
    kind: 'glb',
    source: 'external',
    project: null,
    creator: 'Poly by Google',
    license: 'CC-BY-3.0',
    url: sealUrl,
    sourceHash: '5abec2f44c9b2f411e9d99d7ca8249a367ffa34c745c765eae50039cf2bc0746',
    processedHash: '5abec2f44c9b2f411e9d99d7ca8249a367ffa34c745c765eae50039cf2bc0746',
    budgetKB: 29,
    streamingGroup: 'exterior-npc',
    attribution: 'Seal by Poly by Google (https://poly.pizza/m/fudlK4rnsI-), CC BY 3.0.',
  });

  registerAsset({
    id: 'island-gull-perched',
    title: 'Seagull (Perched)',
    kind: 'glb',
    source: 'external',
    project: null,
    creator: 'Poly by Google',
    license: 'CC-BY-3.0',
    url: gullPerchedUrl,
    sourceHash: '9a5e70c161fc7fd49eece8a0d84b1c75eaf43c3fd76edb353dcb0fef2e4e9b40',
    processedHash: '9a5e70c161fc7fd49eece8a0d84b1c75eaf43c3fd76edb353dcb0fef2e4e9b40',
    budgetKB: 83,
    streamingGroup: 'exterior-npc',
    attribution: 'Seagull by Poly by Google (https://poly.pizza/m/dUFuQoM-k3s), CC BY 3.0.',
  });

  registerAsset({
    id: 'island-woodland-bird',
    title: 'Woodland Bird (Generic Stand-in)',
    kind: 'glb',
    source: 'external',
    project: null,
    creator: 'Quaternius',
    license: 'CC0-1.0',
    url: birdUrl,
    sourceHash: 'd0d08da2e47307301cfcff1d9d8bf713f92af67cd329e7a165af7854dade33f6',
    processedHash: 'd0d08da2e47307301cfcff1d9d8bf713f92af67cd329e7a165af7854dade33f6',
    budgetKB: 47,
    streamingGroup: 'exterior-npc',
    attribution: 'Bird by Quaternius (https://poly.pizza/m/gYYC0gYMnw), CC0 1.0.',
  });

  registerAsset({
    id: 'island-ravine-deer',
    title: 'Woodland Deer (Starting Rig)',
    kind: 'glb',
    source: 'external',
    project: null,
    creator: 'Quaternius',
    license: 'CC0-1.0',
    url: deerUrl,
    sourceHash: 'fabf360b22eaccccd056ee99d698a9562d15aa245821f96e4fbad6db3751604e',
    processedHash: 'fabf360b22eaccccd056ee99d698a9562d15aa245821f96e4fbad6db3751604e',
    budgetKB: 984,
    streamingGroup: 'exterior-npc',
    attribution: 'Deer by Quaternius (https://poly.pizza/m/T6Cs7tmMHJ), CC0 1.0.',
  });
}
