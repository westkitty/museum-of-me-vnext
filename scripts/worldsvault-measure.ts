/**
 * WorldsVault measured plan, elevation and spatial report.
 *
 *   npx vite-node scripts/worldsvault-measure.ts [outDir]
 *
 * Everything is derived from the one spatial specification
 * (src/world/worldsvault/worldsvault.spatial.json) through the same modules the
 * runtime uses, plus a headless walk with the real PlayerController against the
 * real museum collision with the WorldsVault overlay attached.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  WORLDSVAULT_ROUTE as R, WORLDSVAULT_SPEC as SPEC, ROUTE_SEGMENTS, ENTRY_CUT, FRAME_A_TUNNEL_END_S, FRAME_B_TUNNEL_START_S,
  routeYRange, sampleAt, apparentY,
} from '../src/world/worldsvault/routeSpec';
import { buildVaultCollision } from '../src/world/worldsvault/vaultCollision';
import { planFacets } from '../src/world/worldsvault/vaultGeometry';
import {
  WINGS, faceDirection, rightOf, ROTUNDA_APOTHEM, SANCTUARY_CENTER, SANCTUARY_RADIUS, SANCTUARY_DIR,
  SANCTUARY_RAMP_FROM, SANCTUARY_RAMP_TO, SANCTUARY_RAMP_HALF_WIDTH, ATRIUM_FRONT_Z, ATRIUM_HALF_WIDTH, VESTIBULE_TO,
} from '../src/world/layout';
import { WALK_SPEED, RUN_SPEED, PLAYER_HEIGHT } from '../src/player/PlayerController';
import { buildVaultHarness, tick, walkTo } from '../tests/helpers/worldsVaultHarness';

const outDir = process.argv[2] ?? 'docs/evidence/worldsvault-20261213';
mkdirSync(outDir, { recursive: true });
const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;

// ── Geometry measurements ──────────────────────────────────────────────────
const y = routeYRange();
const segs = R.segments.map((s) => ({
  id: s.id, kind: s.spec.kind, s0: r2(s.s0), s1: r2(s.s1), length: r2(s.s1 - s.s0),
  grade: s.spec.grade, gradePercent: r1(Math.abs(s.spec.grade) * 100), steps: Boolean(s.spec.steps),
  radius: s.spec.radius ?? null, turnDeg: s.spec.turnDeg ?? null,
  halfWidth: s.spec.halfWidth, walkableWidth: r2(s.spec.halfWidth * 2), clearHeight: s.spec.clearHeight, mineral: s.spec.mineral,
  endsAt: (() => { const p = sampleAt(R.samples, s.s1); return { x: r2(p.x), y: r2(p.y), z: r2(p.z), radiusFromRotundaCentre: r1(Math.hypot(p.x, p.z)), bearingDeg: r1(((Math.atan2(p.x, -p.z) * 180) / Math.PI + 360) % 360) }; })(),
}));
const rampLength = R.segments.filter((s) => !s.spec.steps).reduce((a, s) => a + (s.s1 - s.s0), 0);
const stepsLength = R.segments.filter((s) => s.spec.steps).reduce((a, s) => a + (s.s1 - s.s0), 0);
let maxRampGrade = 0;
for (let i = 1; i < R.samples.length; i++) {
  const a = R.samples[i - 1]; const b = R.samples[i];
  const onSteps = R.segments.some((s) => s.spec.steps && b.s > s.s0 + 1e-6 && a.s < s.s1 - 1e-6);
  if (!onSteps) maxRampGrade = Math.max(maxRampGrade, Math.abs(b.y - a.y) / (b.s - a.s));
}
let minSanctuary = Infinity;
for (const p of R.samples) {
  if (p.s > FRAME_A_TUNNEL_END_S) break;
  const dChamber = Math.hypot(p.x - SANCTUARY_CENTER[0], p.z - SANCTUARY_CENTER[2]) - SANCTUARY_RADIUS - p.halfWidth;
  const along = p.x * SANCTUARY_DIR[0] + p.z * SANCTUARY_DIR[2];
  const lateral = Math.abs(p.x * -SANCTUARY_DIR[2] + p.z * SANCTUARY_DIR[0]);
  const dRamp = along >= SANCTUARY_RAMP_FROM && along <= SANCTUARY_RAMP_TO ? lateral - SANCTUARY_RAMP_HALF_WIDTH - p.halfWidth : Infinity;
  minSanctuary = Math.min(minSanctuary, dChamber, dRamp);
}
const facets = planFacets();
const vault = SPEC.vault;
const shellArea = 4 * Math.PI * vault.shellRadius * vault.shellRadius;
const polyArea = (v: readonly (readonly number[])[], c: readonly number[]) => {
  let a = 0;
  for (let i = 0; i < v.length; i++) {
    const p = v[i]; const q = v[(i + 1) % v.length];
    const ux = p[0] - c[0], uy = p[1] - c[1], uz = p[2] - c[2];
    const vx = q[0] - c[0], vy = q[1] - c[1], vz = q[2] - c[2];
    a += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
  }
  return a;
};
const facetRows = facets.map((f) => {
  const d = Math.hypot(...f.center);
  return { id: f.id, spanM: r1(f.span), vertices: f.vertices.length, areaM2: Math.round(polyArea(f.vertices, f.center)),
    centreFromPlatform: f.center.map(r1), distanceM: r1(d), elevationDeg: r1((Math.asin(f.center[1] / d) * 180) / Math.PI),
    angularSpanDeg: r1((2 * Math.atan(f.span / 2 / d) * 180) / Math.PI) };
});
const facetArea = facetRows.reduce((a, f) => a + f.areaM2, 0);
const collision = buildVaultCollision();

// ── Headless walk with the real controller and collision ───────────────────
const h = buildVaultHarness();
await h.context.ensureBuilt();
const END = R.length + R.causewayLength + vault.platformRadius - 2.4;
const start = () => { const p0 = R.samples[0]; h.player.teleport([p0.x - p0.dirX * 2, 0, p0.z - p0.dirZ * 2], 0); for (let i = 0; i < 10; i++) tick(h); };
start();
const walkIn = walkTo(h, END);
const walkOut = walkTo(h, -1.5);
start();
const sprintIn = walkTo(h, END, { run: true });
const sprintOut = walkTo(h, -1.5, { run: true });
const tele = h.context.telemetry();

const specBytes = readFileSync('src/world/worldsvault/worldsvault.spatial.json');
const report = {
  generated: new Date().toISOString(),
  spec: { version: SPEC.version, status: SPEC.status, sha256: createHash('sha256').update(specBytes).digest('hex') },
  coordinateSystem: SPEC.coordinateSystem,
  entry: { face: SPEC.entry.face, doorWidth: SPEC.entry.doorWidth, doorHeight: SPEC.entry.doorHeight,
    faceCentre: [r2(faceDirection('ne')[0] * ROTUNDA_APOTHEM), 0, r2(faceDirection('ne')[2] * ROTUNDA_APOTHEM)],
    rotundaAcrossFlats: 2 * ROTUNDA_APOTHEM, entryCut: { sFrom: r2(ENTRY_CUT.sFrom), sTo: r2(ENTRY_CUT.sTo) } },
  route: {
    physicalLengthM: r1(R.length), rampLengthM: r1(rampLength), entryStepsLengthM: r1(stepsLength),
    descentM: r1(y.max - y.min), lowestWalkwayY: r2(y.min), maxRampGrade: Math.round(maxRampGrade * 10000) / 10000,
    minClearHeightM: Math.min(...ROUTE_SEGMENTS.map((s) => s.clearHeight)), minWalkableWidthM: Math.min(...ROUTE_SEGMENTS.map((s) => s.halfWidth * 2)),
    headroomOverPlayerM: r2(Math.min(...ROUTE_SEGMENTS.map((s) => s.clearHeight)) - PLAYER_HEIGHT),
    segments: segs,
  },
  seam: { s: r2(R.seamS), overlapM: SPEC.route.seam.overlap, frameATunnelEndS: r2(FRAME_A_TUNNEL_END_S), frameBTunnelStartS: r2(FRAME_B_TUNNEL_START_S),
    frameBOffset: R.frameBOffset, seamPointFrameA: [r2(R.seam.x), r2(R.seam.y), r2(R.seam.z)], concealment: (SPEC.route.seam as { concealment?: string }).concealment ?? null },
  vault: {
    shellRadiusM: vault.shellRadius, shellVerticalRadiusM: vault.shellVerticalRadius, acrossM: vault.shellRadius * 2, tallM: vault.shellVerticalRadius * 2,
    causewayWidthM: vault.causewayWidth, causewayFreeSpanM: r1(R.causewayLength), platformDiameterM: vault.platformRadius * 2,
    geodeCentreVirtual: R.geodeCenterVirtual.map(r2), geodeCentreWorld: R.geodeCenterWorld.map(r2),
    physical: { platformY: r2(R.portal.y + R.frameBOffset[1]), roofY: r2(R.portal.y + vault.shellVerticalRadius), abyssY: r2(R.portal.y - vault.shellVerticalRadius),
      platformDepthBelowRotundaFloorM: r1(-R.portal.y) },
    apparent: { roofY: vault.apparent.roofY, platformY: vault.apparent.platformY, abyssY: vault.apparent.abyssY,
      note: 'Logical projection only: after the seam the Geode platform reads at apparentY; physical frame-B heights are listed under physical.' },
    apparentOfPortal: apparentY(R.portal.y, true),
    facets: { count: facets.length, spanRangeM: [r1(Math.min(...facets.map((f) => f.span))), r1(Math.max(...facets.map((f) => f.span)))],
      totalAreaM2: facetArea, shellCoverageFraction: Math.round((facetArea / shellArea) * 1000) / 1000,
      aboveHorizon: facetRows.filter((f) => f.elevationDeg > 0).length, belowHorizon: facetRows.filter((f) => f.elevationDeg < 0).length,
      elevationRangeDeg: [Math.min(...facetRows.map((f) => f.elevationDeg)), Math.max(...facetRows.map((f) => f.elevationDeg))], rows: facetRows },
  },
  protectedVolumes: { minDistanceToSanctuaryM: r1(minSanctuary), flightPadClearanceM: r1(Math.hypot(R.samples[0].x, R.samples[0].z) - 3.2) },
  collision: { ...collision.counts, total: collision.world.ownSize, recoveryAnchors: collision.anchors.length },
  timing: {
    nominal: { routeToPlinthM: r1(END), walkSeconds: r1(END / WALK_SPEED), sprintSeconds: r1(END / RUN_SPEED), walkSpeed: WALK_SPEED, runSpeed: RUN_SPEED },
    headlessController: {
      method: 'PlayerController fixed steps at 60 Hz, steering at a 2.5 m lookahead, real museum + WorldsVault collision (no rendering)',
      walkIn: { seconds: r1(walkIn.seconds), reached: walkIn.reached, maxDropBelowRouteM: r2(walkIn.maxDropBelowRoute), seamCrossings: walkIn.seamFrames.length },
      walkOut: { seconds: r1(walkOut.seconds), reached: walkOut.reached, maxDropBelowRouteM: r2(walkOut.maxDropBelowRoute), seamCrossings: walkOut.seamFrames.length },
      sprintIn: { seconds: r1(sprintIn.seconds), reached: sprintIn.reached, maxDropBelowRouteM: r2(sprintIn.maxDropBelowRoute) },
      sprintOut: { seconds: r1(sprintOut.seconds), reached: sprintOut.reached, maxDropBelowRouteM: r2(sprintOut.maxDropBelowRoute) },
      recoveries: tele.recoveries,
    },
  },
  recoveryAnchors: collision.anchors.map((a) => ({ id: a.id, frame: a.frame, position: a.position.map(r2) })),
};
writeFileSync(`${outDir}/spatial-measurements.json`, JSON.stringify(report, null, 2) + '\n');

// ── Plan (frame A + logical Geode) ─────────────────────────────────────────
const PX = 3; // px per metre
const minX = -150, maxX = 150, minZ = -150, maxZ = 190;
const W = (maxX - minX) * PX, H = (maxZ - minZ) * PX;
const sx = (x: number) => (x - minX) * PX;
const sz = (z: number) => (z - minZ) * PX;
const poly = (pts: [number, number][], attrs: string) => `<polygon points="${pts.map(([x, z]) => `${sx(x).toFixed(1)},${sz(z).toFixed(1)}`).join(' ')}" ${attrs}/>`;
const line = (pts: [number, number][], attrs: string) => `<polyline points="${pts.map(([x, z]) => `${sx(x).toFixed(1)},${sz(z).toFixed(1)}`).join(' ')}" fill="none" ${attrs}/>`;
const parts: string[] = [];
for (let g = -140; g <= 180; g += 10) {
  parts.push(`<line x1="${sx(minX)}" y1="${sz(g)}" x2="${sx(maxX)}" y2="${sz(g)}" stroke="#e6e6e6" stroke-width="${g % 50 === 0 ? 1 : 0.5}"/>`);
}
for (let g = -140; g <= 140; g += 10) parts.push(`<line x1="${sx(g)}" y1="${sz(minZ)}" x2="${sx(g)}" y2="${sz(maxZ)}" stroke="#e6e6e6" stroke-width="${g % 50 === 0 ? 1 : 0.5}"/>`);
// Logical Geode footprint (dashed), centred at its virtual centre.
const gv = R.geodeCenterVirtual;
parts.push(`<circle cx="${sx(gv[0])}" cy="${sz(gv[2])}" r="${vault.shellRadius * PX}" fill="#dfe9f7" fill-opacity="0.45" stroke="#3a6ea5" stroke-dasharray="8 6" stroke-width="2"/>`);
parts.push(`<text x="${sx(gv[0]) + 8}" y="${sz(gv[2]) - 8}" font-size="13" fill="#2b4f78">Geode (logical, r ${vault.shellRadius} m; apparent platform ${vault.apparent.platformY} m)</text>`);
// Museum footprint: rotunda octagon + wing halls/bays (ground and upper).
const oct: [number, number][] = [];
for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; const rc = ROTUNDA_APOTHEM / Math.cos(Math.PI / 8); oct.push([Math.sin(a) * rc, -Math.cos(a) * rc]); }
parts.push(poly(oct, 'fill="#f2efe6" stroke="#8a7a55" stroke-width="2"'));
for (const w of WINGS) {
  const d = faceDirection(w.face); const r = rightOf(d);
  const hw = w.hallHalfWidth + w.bayDepth;
  const rect = (a0: number, a1: number, l: number): [number, number][] => [[d[0] * a0 + r[0] * -l, d[2] * a0 + r[2] * -l], [d[0] * a1 + r[0] * -l, d[2] * a1 + r[2] * -l], [d[0] * a1 + r[0] * l, d[2] * a1 + r[2] * l], [d[0] * a0 + r[0] * l, d[2] * a0 + r[2] * l]];
  parts.push(poly(rect(w.hallFrom, w.hallTo, hw), `fill="${w.level === 1 ? 'none' : '#f6f3ea'}" stroke="${w.level === 1 ? '#b39a62' : '#8a7a55'}" stroke-dasharray="${w.level === 1 ? '4 3' : ''}" stroke-width="1"`));
  parts.push(poly(rect(w.corridorFrom, w.corridorTo, w.corridorHalfWidth), 'fill="#f6f3ea" stroke="#8a7a55" stroke-width="1"'));
}
parts.push(poly([[-ATRIUM_HALF_WIDTH, VESTIBULE_TO], [ATRIUM_HALF_WIDTH, VESTIBULE_TO], [ATRIUM_HALF_WIDTH, ATRIUM_FRONT_Z], [-ATRIUM_HALF_WIDTH, ATRIUM_FRONT_Z]], 'fill="#f6f3ea" stroke="#8a7a55" stroke-width="1"'));
parts.push(`<circle cx="${sx(SANCTUARY_CENTER[0])}" cy="${sz(SANCTUARY_CENTER[2])}" r="${SANCTUARY_RADIUS * PX}" fill="#efe3d0" stroke="#9c8b68" stroke-width="2"/>`);
parts.push(`<text x="${sx(SANCTUARY_CENTER[0]) - 50}" y="${sz(SANCTUARY_CENTER[2])}" font-size="12" fill="#6b5a3a">Dexter Sanctuary (−5 m)</text>`);
// Route frame A (physical), coloured by depth; seam; frame B part drawn logically (thin).
const routePts = (from: number, to: number) => R.samples.filter((p) => p.s >= from && p.s <= to).map((p) => [p.x, p.z] as [number, number]);
const corridor = (from: number, to: number) => {
  const L = R.samples.filter((p) => p.s >= from && p.s <= to);
  return [...L.map((p) => [p.x - p.rightX * p.halfWidth, p.z - p.rightZ * p.halfWidth] as [number, number]), ...L.reverse().map((p) => [p.x + p.rightX * p.halfWidth, p.z + p.rightZ * p.halfWidth] as [number, number])];
};
parts.push(poly(corridor(0, R.seamS), 'fill="#b07a3c" fill-opacity="0.55" stroke="#7a4f1f" stroke-width="1"'));
parts.push(poly(corridor(R.seamS, R.length), 'fill="#3a6ea5" fill-opacity="0.45" stroke="#244b77" stroke-width="1" stroke-dasharray="4 3"'));
parts.push(line(routePts(0, R.length), 'stroke="#222" stroke-width="1"'));
const p = R.portal;
parts.push(line([[p.x, p.z], [p.x + p.dirX * R.causewayLength, p.z + p.dirZ * R.causewayLength]], 'stroke="#244b77" stroke-width="' + (vault.causewayWidth * PX) + '" stroke-opacity="0.35"'));
parts.push(`<circle cx="${sx(gv[0])}" cy="${sz(gv[2])}" r="${vault.platformRadius * PX}" fill="#9fb6d6" stroke="#244b77" stroke-width="1.5"/>`);
parts.push(`<circle cx="${sx(gv[0])}" cy="${sz(gv[2])}" r="${vault.plinth.radius * PX + 1}" fill="#244b77"/>`);
const seam = R.seam;
parts.push(`<line x1="${sx(seam.x - seam.rightX * 5)}" y1="${sz(seam.z - seam.rightZ * 5)}" x2="${sx(seam.x + seam.rightX * 5)}" y2="${sz(seam.z + seam.rightZ * 5)}" stroke="#c0262d" stroke-width="3"/>`);
parts.push(`<text x="${sx(seam.x) + 10}" y="${sz(seam.z) + 22}" font-size="12" fill="#c0262d">concealed seam s=${r1(R.seamS)} m (frame A → B, offset ${R.frameBOffset.join(', ')})</text>`);
for (const s of [0, 50, 100, 150, 200, 250, 300, 350, 400, 450]) {
  const q = sampleAt(R.samples, s);
  parts.push(`<circle cx="${sx(q.x)}" cy="${sz(q.z)}" r="3" fill="#222"/><text x="${sx(q.x) + 5}" y="${sz(q.z) - 5}" font-size="11" fill="#222">s${s} · y${r1(q.y)}</text>`);
}
const door = faceDirection('ne');
parts.push(`<text x="${sx(door[0] * 16) + 6}" y="${sz(door[2] * 16) - 8}" font-size="12" fill="#7a4f1f">NE entrance (11.31, −11.31)</text>`);
parts.push(`<text x="${sx(-140)}" y="${sz(-142)}" font-size="16" fill="#111">WorldsVault graybox ${SPEC.version} — measured plan (frame A physical, Geode logical). 10 m grid. North up (−Z).</text>`);
parts.push(`<line x1="${sx(100)}" y1="${sz(175)}" x2="${sx(150)}" y2="${sz(175)}" stroke="#111" stroke-width="3"/><text x="${sx(100)}" y="${sz(171)}" font-size="12">50 m</text>`);
writeFileSync(`${outDir}/plan.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif"><rect width="100%" height="100%" fill="#fff"/>${parts.join('')}</svg>\n`);

// ── Elevation: unrolled route section + Geode section (physical and apparent) ─
const EX = 1.6, EY = 2.2;
const total = R.length + R.causewayLength + vault.platformRadius;
const eW = Math.ceil(total * EX + 380), eH = Math.ceil(330 * EY + 60);
const ex = (s: number) => 60 + s * EX;
const ey = (yy: number) => 40 + (30 - yy) * EY;
const e: string[] = [];
for (let yy = 30; yy >= -300; yy -= 10) e.push(`<line x1="40" y1="${ey(yy)}" x2="${eW - 20}" y2="${ey(yy)}" stroke="${yy % 50 === 0 ? '#d8d8d8' : '#efefef'}"/><text x="4" y="${ey(yy) + 4}" font-size="10" fill="#777">${yy}</text>`);
const prof = R.samples.map((q) => `${ex(q.s).toFixed(1)},${ey(q.y).toFixed(1)}`).join(' ');
const ceil = R.samples.map((q) => `${ex(q.s).toFixed(1)},${ey(q.y + q.clearHeight).toFixed(1)}`).join(' ');
e.push(`<polyline points="${prof}" fill="none" stroke="#7a4f1f" stroke-width="2.5"/><polyline points="${ceil}" fill="none" stroke="#b07a3c" stroke-width="1" stroke-dasharray="4 3"/>`);
e.push(`<line x1="${ex(0)}" y1="${ey(0)}" x2="${ex(-30)}" y2="${ey(0)}" stroke="#8a7a55" stroke-width="3"/><text x="${ex(0) - 5}" y="${ey(0) - 8}" font-size="11">Rotunda floor 0 m</text>`);
e.push(`<line x1="${ex(R.seamS)}" y1="${ey(10)}" x2="${ex(R.seamS)}" y2="${ey(-60)}" stroke="#c0262d" stroke-width="2"/><text x="${ex(R.seamS) + 4}" y="${ey(8)}" font-size="11" fill="#c0262d">seam s=${r1(R.seamS)}</text>`);
// Causeway & Geode in physical frame-B heights (solid) and apparent levels (dashed).
const py = R.portal.y;
e.push(`<line x1="${ex(R.length)}" y1="${ey(py)}" x2="${ex(R.length + R.causewayLength + vault.platformRadius)}" y2="${ey(py)}" stroke="#244b77" stroke-width="3"/>`);
const gcx = ex(R.length + vault.shellRadius);
e.push(`<ellipse cx="${gcx}" cy="${ey(py)}" rx="${vault.shellRadius * EX}" ry="${vault.shellVerticalRadius * EY}" fill="#dfe9f7" fill-opacity="0.35" stroke="#3a6ea5" stroke-width="2"/>`);
e.push(`<text x="${gcx - 150}" y="${ey(py + vault.shellVerticalRadius) - 6}" font-size="12" fill="#244b77">Geode, physical frame B: roof ${r1(py + vault.shellVerticalRadius)} · platform ${r1(py)} · abyss ${r1(py - vault.shellVerticalRadius)} m</text>`);
for (const [label, yy] of [['apparent roof', vault.apparent.roofY], ['apparent platform', vault.apparent.platformY], ['apparent abyss', vault.apparent.abyssY]] as const) {
  e.push(`<line x1="${ex(R.length) - 40}" y1="${ey(yy)}" x2="${eW - 30}" y2="${ey(yy)}" stroke="#7d3a96" stroke-dasharray="6 4"/><text x="${eW - 220}" y="${ey(yy) - 4}" font-size="11" fill="#7d3a96">${label} ${yy} m (logical)</text>`);
}
e.push(`<text x="60" y="22" font-size="15">WorldsVault ${SPEC.version} — measured elevation (unrolled along the route, s →). Vertical exaggeration ${r1(EY / EX)}×. Physical heights solid; apparent (map) levels dashed.</text>`);
writeFileSync(`${outDir}/elevation.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${eW}" height="${eH}" viewBox="0 0 ${eW} ${eH}" font-family="Helvetica, Arial, sans-serif"><rect width="100%" height="100%" fill="#fff"/>${e.join('')}</svg>\n`);

console.log(JSON.stringify({ wrote: [`${outDir}/spatial-measurements.json`, `${outDir}/plan.svg`, `${outDir}/elevation.svg`], route: report.route.physicalLengthM, descent: report.route.descentM, walk: report.timing.headlessController }, null, 1));
process.exit(0);
