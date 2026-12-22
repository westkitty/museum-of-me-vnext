import * as THREE from 'three';
import { applyLandscape } from '../../render/LandscapeShading';
import { sparkPbrMaps } from '../SparkFinish';
import { ResourceScope } from '../../assets/ResourceScope';
import { CollisionWorld } from '../CollisionWorld';
import { ENTRANCE_PORTAL_Z, PLAZA_HALF_WIDTH, VESTIBULE_TO, type Vec3 } from '../layout';

/** Compact, exterior-only museum massing in a single local building frame. */
export class ExteriorMuseumShell {
  readonly group = new THREE.Group();

  constructor(private readonly scope: ResourceScope, private readonly collision: CollisionWorld) {
    this.group.name = 'exterior-museum-shell';
  }

  build(): THREE.Group {
    const g = this.group;
    const limestone = sparkPbrMaps(this.scope, 'MUSEUM_warm_limestone');
    const basalt = sparkPbrMaps(this.scope, 'MUSEUM_dark_basalt');
    const brass = sparkPbrMaps(this.scope, 'MUSEUM_brushed_brass');
    const material = (color: number, roughness = 0.75, metalness = 0.15, pbr = basalt) =>
      this.scope.track(new THREE.MeshStandardMaterial({
        color, roughness, metalness,
        map: pbr.map,
        ...(pbr.normalMap ? { normalMap: pbr.normalMap, normalScale: new THREE.Vector2(0.75, 0.75) } : {}),
        ...(pbr.roughnessMap ? { roughnessMap: pbr.roughnessMap } : {}),
      }));
    const roof = material(0x0c1017, 0.62, 0.34, basalt);
    const rib = material(0x1c2635, 0.44, 0.45, brass);
    const spine = material(0x192231, 0.72, 0.22, limestone);
    const trim = applyLandscape(material(0x323d4e, 0.56, 0.24, limestone), 'paving');
    const wall = applyLandscape(material(0x283244, 0.74, 0.12, limestone), 'paving');
    const gold = material(0xd8b448, 0.28, 0.88, brass);
    const stone = applyLandscape(material(0x3b4756, 0.82, 0.05, limestone), 'paving');
    const glass = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x1d7888, emissive: 0x0d4a55, emissiveIntensity: 0.65,
      roughness: 0.14, metalness: 0.18, transparent: true, opacity: 0.86, depthWrite: false,
      side: THREE.DoubleSide,
    }));
    const amber = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x1a2636,
      emissive: 0xffb86c,
      emissiveIntensity: 1.0,
      roughness: 0.12,
      metalness: 0.15,
      envMapIntensity: 1.8,
    }));
    amber.customProgramCacheKey = () => 'exterior-parallax-window-1';
    amber.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWinWorld;\nvarying vec3 vWinNormal;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 winLocal = vec4(transformed, 1.0);
          vec3 winN = objectNormal;
          #ifdef USE_INSTANCING
            winLocal = instanceMatrix * winLocal;
            winN = mat3(instanceMatrix) * winN;
          #endif
          vWinWorld = (modelMatrix * winLocal).xyz;
          vWinNormal = normalize(mat3(modelMatrix) * winN);`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWinWorld;\nvarying vec3 vWinNormal;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          vec3 winView = normalize(vWinWorld - cameraPosition);
          vec3 winN = normalize(vWinNormal);
          // Single-pass virtual room parallax behind glass (zero interior objects loaded outdoors).
          vec3 roomDir = refract(winView, winN, 0.78);
          float depthT = 2.2 / max(0.18, abs(dot(roomDir, winN)));
          vec3 roomHit = vWinWorld + roomDir * depthT;
          float bayRib = smoothstep(-0.2, 0.6, sin(roomHit.x * 2.2 + roomHit.z * 2.2));
          float coffer = 0.55 + 0.45 * bayRib;
          float ceilingWarmth = smoothstep(5.2, 8.6, roomHit.y);
          float floorDark = 1.0 - smoothstep(4.2, 5.8, roomHit.y);
          vec3 interiorColor = mix(vec3(0.14, 0.09, 0.06), vec3(0.95, 0.56, 0.24), ceilingWarmth) * coffer;
          interiorColor = mix(interiorColor, vec3(0.06, 0.09, 0.14), floorDark * 0.65);
          // Subtle recessed gallery art-wall glow band.
          float wallGlow = exp(-pow((roomHit.y - 6.4) * 1.4, 2.0));
          interiorColor += vec3(0.45, 0.28, 0.14) * wallGlow * (0.4 + 0.6 * bayRib);
          float fresnel = pow(1.0 - abs(dot(-winView, winN)), 2.6);
          totalEmissiveRadiance = interiorColor * (1.0 - fresnel * 0.65) * 0.62;`);
    };
    const cyan = this.scope.track(new THREE.MeshBasicMaterial({ color: 0x40c4d8, toneMapped: false }));
    const jewelMat = this.scope.track(new THREE.MeshBasicMaterial({ color: 0x4de3f7, toneMapped: false }));
    // Match the roof eaves to the side walls and the rear elevation.
    // Outer wall faces are X=±38.8; wings centered at ±25.5 must reach
    // X=±38.9 to meet and slightly overhang the actual elevation.
    const roofWidth = 26.8;
    const roofRise = 8.5;
    const roofLength = 210;
    const roofHalfLength = roofLength / 2;

    const box = (name: string, size: Vec3, pos: Vec3, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(this.scope.track(new THREE.BoxGeometry(...size)), mat);
      mesh.name = name;
      mesh.position.set(...pos);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    const cylinder = (name: string, radiusTop: number, radiusBottom: number, height: number,
      pos: Vec3, mat: THREE.Material, segments = 32) => {
      const mesh = new THREE.Mesh(this.scope.track(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments)), mat);
      mesh.name = name;
      mesh.position.set(...pos);
      mesh.castShadow = true;
      g.add(mesh);
      return mesh;
    };

    // All visible window ribbons sit OUTSIDE the opaque wall, with a 0.07 m
    // gap beyond its outer face. The former x=37.16 ribbons were buried on
    // the inner face of the x=38 wall and could not read from the landscape.
    const placeInstance = (mesh: THREE.InstancedMesh, index: number, x: number, y: number, z: number) => {
      const placement = new THREE.Object3D();
      placement.position.set(x, y, z);
      placement.updateMatrix();
      mesh.setMatrixAt(index, placement.matrix);
    };
    const addInstances = (...meshes: THREE.InstancedMesh[]) => {
      for (const mesh of meshes) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        g.add(mesh);
        this.scope.trackObject(mesh);
      }
    };
    const sideWindowCount = 36;
    const sideWindowSpacing = 5.25;
    const paneGeometry = this.scope.track(new THREE.BoxGeometry(0.16, 1.4, 4.2));
    const sillGeometry = this.scope.track(new THREE.BoxGeometry(0.20, 0.14, 4.32));
    const mullionGeometry = this.scope.track(new THREE.BoxGeometry(0.26, 1.74, 0.42));

    // Structural spine and side elevations.
    box('museum-central-spine', [26, 11.5, 210], [0, 5.75, 0], spine);
    box('spine-east-trim', [0.55, 0.55, 210], [13.1, 10.9, 0], trim);
    box('spine-west-trim', [0.55, 0.55, 210], [-13.1, 10.9, 0], trim);
    for (const side of [-1, 1]) {
      box(`side-facade-${side}`, [1.6, 9.5, roofLength], [side * 38, 4.75, 0], wall);
      const panes = new THREE.InstancedMesh(paneGeometry, amber, sideWindowCount);
      panes.name = `amber-window-ribbon-${side}`;
      panes.userData.visualRole = 'exterior-warm-window-bays';
      const sills = new THREE.InstancedMesh(sillGeometry, cyan, sideWindowCount);
      sills.name = `cyan-window-sill-${side}`;
      const mullions = new THREE.InstancedMesh(mullionGeometry, trim, sideWindowCount + 1);
      mullions.name = `facade-window-mullions-${side}`;
      for (let i = 0; i < sideWindowCount; i++) {
        const z = (i - (sideWindowCount - 1) / 2) * sideWindowSpacing;
        placeInstance(panes, i, side * 38.95, 5.5, z);
        placeInstance(sills, i, side * 38.98, 4.70, z);
        // Stable occupancy cadence: some bays dimmed, no flicker or updates.
        const intensity = i % 11 === 2 ? 0.25 : i % 7 === 4 ? 0.62 : 1;
        panes.setColorAt(i, new THREE.Color(intensity, intensity, intensity));
      }
      for (let i = 0; i <= sideWindowCount; i++) {
        const z = (i - sideWindowCount / 2) * sideWindowSpacing;
        placeInstance(mullions, i, side * 39.00, 5.5, z);
      }
      if (panes.instanceColor) panes.instanceColor.needsUpdate = true;
      addInstances(panes, sills, mullions);
    }

    // Barrel vault roof wings: a sampled arch profile extruded along the full Z length.
    for (const side of [-1, 1]) {
      const x0 = side * 25.5;
      const geo = this.barrelGeometry(roofWidth, roofRise, roofLength);
      const shell = new THREE.Mesh(this.scope.track(geo), roof);
      shell.name = `curved-roof-wing-${side < 0 ? 'west' : 'east'}`;
      shell.position.set(x0, 9.5, 0);
      shell.castShadow = true;
      shell.receiveShadow = true;
      g.add(shell);
      // Preserve all 21 authored seam positions per wing but draw them in
      // ONE instanced mesh. Named markers preserve external inspection IDs.
      const seamGeo = this.scope.track(this.barrelRibGeometry(roofWidth + 0.18, roofRise + 0.08));
      const seamBatch = new THREE.InstancedMesh(seamGeo, rib, 21);
      seamBatch.name = `roof-seams-${side < 0 ? 'west' : 'east'}`;
      seamBatch.userData.visualRole = 'curved-roof-rhythm';
      seamBatch.position.set(x0, 9.5, 0);
      const seamDummy = new THREE.Object3D();
      for (let index = 0; index < 21; index++) {
        const z = -100 + index * 10;
        seamDummy.position.set(0, 0, z);
        seamDummy.updateMatrix();
        seamBatch.setMatrixAt(index, seamDummy.matrix);
        const marker = new THREE.Object3D();
        marker.name = `roof-seam-${side}-${z}`;
        marker.position.set(x0, 9.5, z);
        marker.userData.instancedIn = seamBatch.name;
        g.add(marker);
      }
      seamBatch.instanceMatrix.needsUpdate = true;
      seamBatch.computeBoundingSphere();
      g.add(seamBatch);
      this.scope.trackObject(seamBatch);
      // Fascia ties the curved roof eave continuously to the top of the
      // opaque side wall. A consistent 10 cm overhang closes the former edge.
      box(`roof-eave-fascia-${side}`, [0.38, 0.38, roofLength],
        [side * 38.96, 9.52, 0], rib);
      // Rounded endcaps close the barrel ends.
      const endGeo = this.scope.track(this.barrelEndGeometry(roofWidth, roofRise));
      for (const z of [-roofHalfLength + 0.3, roofHalfLength - 0.3]) {
        const end = new THREE.Mesh(endGeo, trim);
        end.name = `roof-rounded-end-${side}-${z}`;
        end.position.set(x0, 9.5, z);
        // ShapeGeometry faces +Z; turn the north cap toward -Z.
        end.rotation.y = z < 0 ? Math.PI : 0;
        g.add(end);
      }
    }

    // Join the front of the roof wings (Z = 105) to the entrance facade
    // (Z = 128). The former 23-metre open gap exposed the back of the
    // portal as an isolated wall. Keep the central entry route clear.
    const entryLength = ENTRANCE_PORTAL_Z - roofHalfLength;
    const entryMidZ = (ENTRANCE_PORTAL_Z + roofHalfLength) / 2;
    box('entrance-connector-roof', [40, 0.8, entryLength + 0.7], [0, 11.6, entryMidZ], roof);
    for (const side of [-1, 1]) {
      const x = side * 19.55;
      box(`entrance-connector-wall-${side}`, [0.9, 11.5, entryLength + 0.7], [x, 5.75, entryMidZ], wall);
      this.collision.addBox([x, 5.75, entryMidZ], [0.45, 5.75, (entryLength + 0.7) / 2]);
      box(`south-wing-return-${side}`, [18.5, 9.5, 0.9], [side * 28.75, 4.75, roofHalfLength], wall);
      this.collision.addBox([side * 28.75, 4.75, roofHalfLength], [9.25, 4.75, 0.45]);
    }

    // Low rounded entry volume, portal frame and axial occlusion.
    const portico = new THREE.Mesh(this.scope.track(new THREE.TorusGeometry(9, 0.38, 10, 48, Math.PI)), gold);
    portico.name = 'south-rounded-glazed-portico';
    // The portal's visible arch belongs on the south face, not 22 m behind it.
    portico.position.set(0, 0, ENTRANCE_PORTAL_Z + 0.85);
    g.add(portico);
    const halfDoor = 3.5;
    box('portal-left-bronze-jamb', [0.45, 5.2, 0.55], [-halfDoor - 0.225, 2.6, ENTRANCE_PORTAL_Z], gold);
    box('portal-right-bronze-jamb', [0.45, 5.2, 0.55], [halfDoor + 0.225, 2.6, ENTRANCE_PORTAL_Z], gold);
    box('portal-bronze-lintel', [7.45, 0.45, 0.55], [0, 5.43, ENTRANCE_PORTAL_Z], gold);
    // Facade remains opaque outside the 7 m portal aperture.
    box('south-facade-left', [PLAZA_HALF_WIDTH - halfDoor, 12, 0.7], [-(PLAZA_HALF_WIDTH + halfDoor) / 2, 6, 128], wall);
    box('south-facade-right', [PLAZA_HALF_WIDTH - halfDoor, 12, 0.7], [(PLAZA_HALF_WIDTH + halfDoor) / 2, 6, 128], wall);

    // Pier-facing windows make the broad south facade feel inhabited. Both
    // bands stop before the seven-metre portal and project beyond the wall.
    const frontPaneGeo = this.scope.track(new THREE.BoxGeometry(3.4, 2.15, 0.14));
    const frontSillGeo = this.scope.track(new THREE.BoxGeometry(3.55, 0.14, 0.18));
    const frontPanes = new THREE.InstancedMesh(frontPaneGeo, amber, 6);
    frontPanes.name = 'south-ceremonial-window-bays';
    frontPanes.userData.visualRole = 'pier-facing-warm-glazing';
    const frontSills = new THREE.InstancedMesh(frontSillGeo, cyan, 6);
    frontSills.name = 'south-ceremonial-window-sills';
    for (const [sideIndex, side] of [-1, 1].entries()) {
      for (let i = 0; i < 3; i++) {
        const index = sideIndex * 3 + i;
        const x = side * (6.2 + i * 5);
        placeInstance(frontPanes, index, x, 6.8, ENTRANCE_PORTAL_Z + 0.48);
        placeInstance(frontSills, index, x, 5.68, ENTRANCE_PORTAL_Z + 0.52);
        const intensity = index === 1 ? 0.58 : index === 4 ? 0.76 : 1;
        frontPanes.setColorAt(index, new THREE.Color(intensity, intensity, intensity));
      }
    }
    if (frontPanes.instanceColor) frontPanes.instanceColor.needsUpdate = true;
    addInstances(frontPanes, frontSills);

    box('north-rear-elevation', [76, 11.5, 1.4], [0, 5.75, -105], spine);
    // The rear wall's exterior surface is Z=-105.7. Previously, these warm
    // slits sat at -104.2 behind the opaque rear elevation and were invisible.
    for (const x of [-29, -18, 18, 29]) {
      box(`north-amber-slit-${x}`, [0.7, 7, 0.12], [x, 5.2, -105.84], amber);
    }
    // A quiet structural cadence makes the north elevation feel finished,
    // not a single long flat box. One instanced pilaster draw, no colliders.
    const rearPilasterGeo = this.scope.track(new THREE.BoxGeometry(0.72, 10.5, 0.48));
    const rearPilasters = new THREE.InstancedMesh(rearPilasterGeo, trim, 7);
    rearPilasters.name = 'north-facade-pilasters';
    rearPilasters.userData.visualRole = 'north-architectural-rhythm';
    for (const [i, x] of [-34, -23, -12, 0, 12, 23, 34].entries()) {
      placeInstance(rearPilasters, i, x, 5.25, -105.99);
    }
    addInstances(rearPilasters);
    box('north-facade-cornice', [76, 0.5, 1], [0, 11.45, -105.85], trim);

    // Turquoise radial dome, segmented into meridian ribs and a luminous spring ring.
    const dome = new THREE.Mesh(this.scope.track(new THREE.SphereGeometry(15, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)), glass);
    dome.name = 'central-turquoise-dome-glazing';
    dome.position.set(0, 11.5, 0);
    g.add(dome);
    const ring = new THREE.Mesh(this.scope.track(new THREE.TorusGeometry(15, 0.22, 8, 64)), cyan);
    ring.name = 'dome-inner-glow-ring';
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 11.5, 0);
    g.add(ring);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const points: THREE.Vector3[] = [];
      for (let j = 0; j <= 24; j++) {
        const t = (j / 24) * Math.PI / 2;
        // Equator at the spring line, pole at the apex: the exact glass hemisphere.
        points.push(new THREE.Vector3(15 * Math.cos(t) * Math.cos(a), 11.5 + 15 * Math.sin(t), 15 * Math.cos(t) * Math.sin(a)));
      }
      const curve = new THREE.CatmullRomCurve3(points);
      const meridian = new THREE.Mesh(this.scope.track(new THREE.TubeGeometry(curve, 24, 0.12, 6, false)), gold);
      meridian.name = `dome-gold-rib-${i + 1}`;
      g.add(meridian);
    }
    cylinder('dome-apex-finial', 0.22, 0.55, 4.25, [0, 26.375, 0], gold, 12);
    const jewel = new THREE.Mesh(this.scope.track(new THREE.IcosahedronGeometry(0.65, 1)), jewelMat);
    jewel.name = 'dome-cyan-jewel-tip';
    jewel.position.set(0, 28.3, 0);
    g.add(jewel);

    // Raised pale-stone terrace, paired planter courts and broad formal stair run.
    box('raised-stone-terrace', [40, 0.5, 30], [0, -0.25, VESTIBULE_TO + 15], stone);
    const processionGeo = this.scope.track(new THREE.BoxGeometry(0.22, 0.022, 1.4));
    const procession = new THREE.InstancedMesh(processionGeo, gold, 12);
    procession.name = 'terrace-procession-inlays';
    procession.userData.visualRole = 'entrance-approach-orientation';
    for (let i = 0; i < 6; i++) {
      for (const [j, side] of [-1, 1].entries()) {
        placeInstance(procession, i * 2 + j, side * 6.1, 0.011, 135 + i * 4);
      }
    }
    addInstances(procession);
    for (const side of [-1, 1]) {
      box(`terrace-balustrade-${side}`, [0.55, 0.8, 30], [side * 20, 0.4, VESTIBULE_TO + 15], trim);
      const px = side * 14;
      box(`topiary-planter-court-${side}`, [5, 0.65, 5], [px, 0.3, 143], trim);
      const shrub = new THREE.Mesh(this.scope.track(new THREE.BoxGeometry(3.8, 2.2, 3.8)), applyLandscape(material(0x234a33, 0.96, 0), 'foliage'));
      shrub.name = `sculpted-boxwood-${side}`;
      shrub.position.set(px, 1.72, 143);
      g.add(shrub);
    }
    // Six visible treads plus an unobstructed central accessible ramp.
    for (let i = 0; i < 6; i++) {
      const z = 158 + (i + 0.5) * 1;
      const y = -((i + 1) / 6) * 0.5;
      box(`formal-stair-tread-${i + 1}`, [24, 0.12, 1.02], [0, y, z], stone);
    }
    this.collision.add({
      kind: 'ramp', minX: -12, maxX: 12, minZ: 158, maxZ: 164,
      axis: 'z', yAtMin: 0, yAtMax: -0.5,
    });

    // Collision follows the reachable perimeter and leaves the full portal axis clear.
    this.collision.addBox([38, 4.75, 0], [0.8, 4.75, 98]);
    this.collision.addBox([-38, 4.75, 0], [0.8, 4.75, 98]);
    this.collision.addBox([0, 5.75, -105], [38, 5.75, 0.7]);
    this.collision.addBox([-(PLAZA_HALF_WIDTH + halfDoor) / 2, 6, 128], [(PLAZA_HALF_WIDTH - halfDoor) / 2, 6, 0.35]);
    this.collision.addBox([(PLAZA_HALF_WIDTH + halfDoor) / 2, 6, 128], [(PLAZA_HALF_WIDTH - halfDoor) / 2, 6, 0.35]);
    return g;
  }

  private barrelGeometry(width: number, rise: number, length: number): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    const nx = 32;
    const nz = 20;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let iz = 0; iz <= nz; iz++) {
      const z = -length / 2 + length * iz / nz;
      for (let ix = 0; ix <= nx; ix++) {
        const u = -1 + 2 * ix / nx;
        positions.push(u * width / 2, rise * Math.sqrt(Math.max(0, 1 - u * u)), z);
      }
    }
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
      const a = iz * (nx + 1) + ix;
      indices.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private barrelRibGeometry(width: number, rise: number): THREE.BufferGeometry {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 32; i++) {
      const u = -1 + 2 * i / 32;
      points.push(new THREE.Vector3(u * width / 2, rise * Math.sqrt(Math.max(0, 1 - u * u)), 0));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, 0.09, 5, false);
  }

  private barrelEndGeometry(width: number, rise: number): THREE.BufferGeometry {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, 0);
    for (let i = 0; i <= 32; i++) {
      const u = -1 + 2 * i / 32;
      shape.lineTo(u * width / 2, rise * Math.sqrt(Math.max(0, 1 - u * u)));
    }
    shape.lineTo(width / 2, 0);
    shape.closePath();
    return new THREE.ShapeGeometry(shape, 32);
  }
}
