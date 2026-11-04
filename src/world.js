import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CITY, LEVEL_BUILDINGS } from './level.js';

const ROAD_CENTERS = CITY.roadCenters;
const TILE = 8;
const ORANGE = 0xff6d2d;
const GREEN = 0x43b879;
const DRONE_SAFE_HEIGHT = 24;
const DRONE_DOCK_HEIGHT = 2.45;
const PEOPLE_PATHS = [
  // Walkers remain in clear block interiors. Keeping a 0.3 m body radius
  // away from roads, buildings and the initial van is part of these data.
  [[-2, 10.5], [2, 10.5]], [[-2, 9.4], [2, 9.4]], [[-1, 8.3], [1, 8.3]],
  [[-4, -10.5], [-1, -10.5]], [[1, -10.5], [4, -10.5]],
  [[0, -35], [3, -35]], [[0, -32], [3, -32]],
  [[0, -29], [3, -29]], [[0, -35], [0, -29]],
  [[-38, 27], [-27, 27]], [[-38, 36], [-27, 36]],
  [[-37, 28], [-37, 36]], [[-28, 28], [-28, 36]],
  [[-9, 21], [-1, 21]], [[1, 21], [9, 21]],
  [[-9, 22], [-1, 22]], [[1, 22], [9, 22]],
  [[20.5, 24], [20.5, 30]], [[20.5, 32], [20.5, 40]],
  [[-4, 6.7], [1.3, 6.7]]
];

const ASSETS = {
  van: '/assets/cars/van.glb', delivery: '/assets/cars/delivery.glb', sedan: '/assets/cars/sedan.glb',
  taxi: '/assets/cars/taxi.glb', suv: '/assets/cars/suv.glb', box: '/assets/cars/box.glb', cone: '/assets/cars/cone.glb',
  straight: '/assets/roads/road-straight.glb', crossroad: '/assets/roads/road-crossroad-line.glb',
  intersection: '/assets/roads/road-intersection-line.glb', bend: '/assets/roads/road-bend.glb',
  crossing: '/assets/roads/road-crossing.glb', light: '/assets/roads/light-curved.glb',
  traffic: '/assets/roads/traffic-light.glb', stop: '/assets/roads/road-sign-stop.glb',
  street: '/assets/roads/road-sign-street.glb', dumpster: '/assets/roads/dumpster.glb',
  homeA: '/assets/homes/building-type-a.glb', homeB: '/assets/homes/building-type-b.glb',
  homeC: '/assets/homes/building-type-c.glb', homeF: '/assets/homes/building-type-f.glb',
  homeJ: '/assets/homes/building-type-j.glb', homeN: '/assets/homes/building-type-n.glb',
  treeSmall: '/assets/homes/tree-small.glb', treeLarge: '/assets/homes/tree-large.glb', planter: '/assets/homes/planter.glb',
  commercialA: '/assets/commercial/building-a.glb', commercialB: '/assets/commercial/building-b.glb',
  commercialC: '/assets/commercial/building-c.glb', commercialF: '/assets/commercial/building-f.glb',
  commercialI: '/assets/commercial/building-i.glb', commercialK: '/assets/commercial/building-k.glb',
  commercialM: '/assets/commercial/building-m.glb', tower: '/assets/commercial/building-skyscraper-a.glb',
  awning: '/assets/commercial/detail-awning.glb', parasol: '/assets/commercial/detail-parasol-a.glb',
  peopleMaleA: '/assets/people/character-male-a.glb', peopleMaleC: '/assets/people/character-male-c.glb',
  peopleMaleF: '/assets/people/character-male-f.glb', peopleFemaleA: '/assets/people/character-female-a.glb',
  peopleFemaleB: '/assets/people/character-female-b.glb', peopleFemaleD: '/assets/people/character-female-d.glb'
};

function makeTextTexture(text, background, foreground) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const context = canvas.getContext('2d');
  context.fillStyle = background;
  context.beginPath();
  context.roundRect(8, 8, 496, 144, 22);
  context.fill();
  context.fillStyle = foreground;
  context.font = '900 54px system-ui';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, 256, 82);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeTextPlane(text, background, foreground, width = 2.4) {
  const texture = makeTextTexture(text, background, foreground);
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    roughness: 0.7,
    side: THREE.DoubleSide
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.3125), material);
  plane.castShadow = true;
  return plane;
}

function makeCargoTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const context = canvas.getContext('2d');
  context.fillStyle = '#f5ead2';
  context.beginPath();
  context.roundRect(8, 8, 496, 144, 22);
  context.fill();
  context.fillStyle = '#e96b32';
  context.font = '900 58px system-ui';
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.fillText('速递包裹', 42, 73);
  context.font = '800 20px system-ui';
  context.fillStyle = '#5b4030';
  context.fillText('PARCEL SHIFT', 44, 119);
  context.strokeStyle = '#e96b32';
  context.lineWidth = 7;
  context.strokeRect(389, 47, 62, 62);
  context.beginPath();
  context.moveTo(389, 69);
  context.lineTo(451, 69);
  context.moveTo(420, 47);
  context.lineTo(420, 69);
  context.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeCargoPlane(width) {
  const material = new THREE.MeshStandardMaterial({
    map: makeCargoTexture(),
    transparent: true,
    roughness: 0.7,
    side: THREE.DoubleSide
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.3125), material);
  plane.castShadow = true;
  return plane;
}

function makeTextSprite(text, background = '#17333deb', foreground = '#ffffff', width = 2.6) {
  const texture = makeTextTexture(text, background, foreground);
  const material = new THREE.SpriteMaterial({ map: texture, depthTest: true, transparent: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width, width * 0.3125, 1);
  return sprite;
}

function makeDrone() {
  const group = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x243640, roughness: 0.42, metalness: 0.45 });
  const orange = new THREE.MeshStandardMaterial({ color: ORANGE, roughness: 0.45 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.55, 5, 10), orange);
  body.rotation.z = Math.PI / 2;
  body.castShadow = true;
  group.add(body);

  const rotors = [];
  for (const [x, z] of [[-0.72, -0.72], [0.72, -0.72], [-0.72, 0.72], [0.72, 0.72]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.8), dark);
    arm.position.set(x * 0.55, 0, z * 0.55);
    arm.rotation.y = Math.atan2(z, x);
    group.add(arm);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.2, 10), dark);
    motor.position.set(x, 0.06, z);
    group.add(motor);
    const rotor = new THREE.Group();
    rotor.position.set(x, 0.2, z);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.035, 0.12), dark);
    const bladeTwo = blade.clone();
    bladeTwo.rotation.y = Math.PI / 2;
    rotor.add(blade, bladeTwo);
    group.add(rotor);
    rotors.push(rotor);
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 5, 20), orange);
    guard.rotation.x = Math.PI / 2;
    guard.position.set(x, 0.08, z);
    group.add(guard);
  }

  const parcelMaterial = new THREE.MeshStandardMaterial({ color: 0xc88945, roughness: 0.8 });
  const parcel = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.38, 0.48), parcelMaterial);
  parcel.position.y = -0.43;
  parcel.castShadow = true;
  group.add(parcel);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.4, 0.5), dark);
  strap.position.y = -0.43;
  group.add(strap);
  for (const [x, z] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.25, 0.055), dark);
    leg.position.set(x, -0.3, z);
    leg.castShadow = true;
    group.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.045, 0.13), orange);
    foot.position.set(x, -0.43, z);
    foot.castShadow = true;
    group.add(foot);
  }
  group.userData.rotors = rotors;
  group.userData.parcel = parcel;
  return group;
}

function addParcelModel(source, size = 0.25) {
  const parcel = source.clone(true);
  parcel.scale.setScalar(size);
  parcel.castShadow = true;
  return parcel;
}

export class World {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xb9dce8);
    this.scene.fog = new THREE.Fog(0xb9dce8, 90, 175);
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 260);
    this.models = {};
    this.failed = [];
    this.loadedCount = 0;
    this.traffic = [];
    this.fadeMaterials = [];
    this.labelSprites = [];
    this.animations = {};
    this.people = [];
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.setupLights();
  }

  setupLights() {
    const hemisphere = new THREE.HemisphereLight(0xeaf8ff, 0x7f846b, 2.15);
    this.scene.add(hemisphere);
    const sun = new THREE.DirectionalLight(0xfff1cf, 3.4);
    sun.position.set(-42, 78, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -75;
    sun.shadow.camera.right = 75;
    sun.shadow.camera.top = 75;
    sun.shadow.camera.bottom = -75;
    sun.shadow.camera.far = 190;
    sun.shadow.bias = -0.00035;
    this.scene.add(sun);
  }

  async load(onProgress) {
    this.dispose();
    this.root.clear();
    this.models = {};
    this.failed = [];
    this.loadedCount = 0;
    this.traffic = [];
    this.fadeMaterials = [];
    this.labelSprites = [];
    this.animations = {};
    this.people = [];
    const loader = new GLTFLoader();
    const entries = Object.entries(ASSETS);
    let completed = 0;

    await Promise.all(entries.map(async ([name, url]) => {
      try {
        const gltf = await loader.loadAsync(url);
        gltf.scene.updateMatrixWorld(true);
        this.models[name] = gltf.scene;
        this.animations[name] = gltf.animations;
      } catch (error) {
        this.failed.push({ url, error: error.message });
      } finally {
        completed += 1;
        this.loadedCount = completed;
        onProgress?.(completed / entries.length, completed, entries.length);
      }
    }));
    if (this.failed.length) throw new Error(`${this.failed.length} 个必需资产加载失败`);
    this.buildWorld();
    return { loaded: this.loadedCount, failed: this.failed };
  }

  instance(name, x, z, scale, rotation = 0, y = 0) {
    const object = this.models[name].clone(true);
    object.position.set(x, y, z);
    object.scale.setScalar(scale);
    object.rotation.y = rotation;
    object.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.root.add(object);
    return object;
  }

  buildWorld() {
    this.buildGround();
    this.buildRoads();
    this.buildBuildings();
    this.buildLandmarks();
    this.buildActors();
    this.buildPeople();
  }

  buildGround() {
    const citySize = 132;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(citySize, 0.35, citySize),
      new THREE.MeshStandardMaterial({ color: 0x73976a, roughness: 1 })
    );
    base.position.y = -0.2;
    base.receiveShadow = true;
    this.root.add(base);

    const blockCenters = [-32, 0, 32];
    const blockMaterials = {
      residential: new THREE.MeshStandardMaterial({ color: 0xd7c8aa, roughness: 0.96 }),
      commercial: new THREE.MeshStandardMaterial({ color: 0xe2d7bf, roughness: 0.92 }),
      depot: new THREE.MeshStandardMaterial({ color: 0xcbbda2, roughness: 0.92 })
    };
    for (const x of blockCenters) {
      for (const z of blockCenters) {
        const commercial = x > -16 && x < 16 && z > -16 && z < 16;
        const depot = x === 0 && z === 0;
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(24, 0.08, 24),
          depot ? blockMaterials.depot : commercial ? blockMaterials.commercial : blockMaterials.residential
        );
        block.position.set(x, 0, z);
        block.receiveShadow = true;
        this.root.add(block);
      }
    }

    // The formerly empty north-west block is now a real civic park: a full
    // 16 x 16 lawn, crossing paths, grouped mature trees and a quiet seating
    // corner. The two edge homes remain in LEVEL_BUILDINGS and collide normally.
    const parkLawn = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.12, 16),
      new THREE.MeshStandardMaterial({ color: 0x65a85f, roughness: 1 })
    );
    parkLawn.position.set(-32, 0.09, 32);
    parkLawn.receiveShadow = true;
    this.root.add(parkLawn);

    const pathMaterial = new THREE.MeshStandardMaterial({ color: 0xd9c9a8, roughness: 1 });
    for (const [x, z, width, depth] of [[-32, 32, 15.5, 1.25], [-32, 32, 1.25, 15.5]]) {
      const path = new THREE.Mesh(new THREE.BoxGeometry(width, 0.035, depth), pathMaterial);
      path.position.set(x, 0.165, z);
      path.receiveShadow = true;
      this.root.add(path);
    }

    const parkCorner = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.5, 0.06, 24),
      new THREE.MeshStandardMaterial({ color: 0xbfae8d, roughness: 1 })
    );
    parkCorner.position.set(-36, 0.16, 36);
    parkCorner.receiveShadow = true;
    this.root.add(parkCorner);
    this.addBench(-36, 36, 0);
    this.addBench(-29, 26.5, Math.PI / 2);

    // South block shop plaza. Its open middle stays clear of buildings and of
    // the delivery parking/drone operating areas.
    const southPlaza = new THREE.Mesh(
      new THREE.CircleGeometry(5.4, 40),
      new THREE.MeshStandardMaterial({ color: 0xcfc2a6, roughness: 0.96 })
    );
    southPlaza.rotation.x = -Math.PI / 2;
    southPlaza.position.set(1.5, 0.09, -32);
    southPlaza.receiveShadow = true;
    this.root.add(southPlaza);
    const plazaBand = new THREE.Mesh(
      new THREE.RingGeometry(4.55, 5.15, 40),
      new THREE.MeshStandardMaterial({ color: 0xe4d4b3, roughness: 0.9 })
    );
    plazaBand.rotation.x = -Math.PI / 2;
    plazaBand.position.set(1.5, 0.105, -32);
    this.root.add(plazaBand);
    this.addBench(1, -35.6, 0);

    // Native trees are only 0.567/0.767 m tall. Scales 5-7 produce an actual
    // 2.8-5.4 m street-tree silhouette rather than weeds. Positions avoid
    // parking boxes, order targets, the depot pad and every building footprint.
    for (const [x, z, asset, scale] of [
      [-38, 26, 'treeLarge', 6.4], [-36, 29.2, 'treeSmall', 5.2],
      [-28, 26, 'treeLarge', 6.7], [-27, 35, 'treeSmall', 5.5],
      [-37, 37, 'treeLarge', 6.1], [-2, 36, 'treeSmall', 5.3],
      [3, 23, 'treeLarge', 5.8], [2.5, 26, 'treeSmall', 5],
      [-4.5, -35.5, 'treeSmall', 5.2], [6.5, -35.5, 'treeLarge', 5.7],
      [22, -32, 'treeLarge', 5.5], [43, -21, 'treeSmall', 5],
      [22, -43, 'treeSmall', 5.2], [-43, 22, 'treeLarge', 5.6],
      [11.5, 10.5, 'treeSmall', 5.1]
    ]) this.instance(asset, x, z, scale, 0, 0.18);

    for (const [x, z] of [[-38.5, 24.5], [-25, 38.5], [5.5, -28.5]]) {
      this.instance('planter', x, z, 4.6, 0, 0.12);
    }
  }

  addBench(x, z, rotation) {
    const group = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x8b5935, roughness: 0.82 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x36464a, roughness: 0.58, metalness: 0.35 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.58), wood);
    seat.position.y = 0.58;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.62, 0.12), wood);
    back.position.set(0, 0.9, -0.25);
    group.add(seat, back);
    for (const legX of [-0.85, 0.85]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.58, 0.42), metal);
      leg.position.set(legX, 0.29, 0);
      group.add(leg);
    }
    group.position.set(x, 0.17, z);
    group.rotation.y = rotation;
    group.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.root.add(group);
  }

  buildRoads() {
    // road-straight.glb 已核验：通行轴是 X，路沿沿 Z 两边。
    // 横街 rotationY=0；竖街旋转 PI/2。每条街仅 3 个唯一中心模块。
    // Keep all 72 straight tiles unique. Crosswalk tiles are intentionally not
    // overlaid: adding a second 8m asset would create short crossing curbs
    // across the neighbouring lane.
    for (const z of ROAD_CENTERS) {
      for (let interval = 0; interval < ROAD_CENTERS.length - 1; interval += 1) {
        for (let segment = 1; segment <= 3; segment += 1) {
          const x = ROAD_CENTERS[interval] + segment * TILE;
          const road = this.instance('straight', x, z, TILE, 0, 0.025);
          road.castShadow = false;
        }
      }
    }
    for (const x of ROAD_CENTERS) {
      for (let interval = 0; interval < ROAD_CENTERS.length - 1; interval += 1) {
        for (let segment = 1; segment <= 3; segment += 1) {
          const z = ROAD_CENTERS[interval] + segment * TILE;
          this.instance('straight', x, z, TILE, Math.PI / 2, 0.025).castShadow = false;
        }
      }
    }

    for (const x of ROAD_CENTERS) {
      for (const z of ROAD_CENTERS) {
        let asset = 'crossroad';
        let rotation = 0;
        if (x === -48 && z === -48) asset = 'bend';
        else if (x === 48 && z === -48) { asset = 'bend'; rotation = Math.PI / 2; }
        else if (x === 48 && z === 48) { asset = 'bend'; rotation = Math.PI; }
        else if (x === -48 && z === 48) { asset = 'bend'; rotation = -Math.PI / 2; }
        const tile = this.instance(asset, x, z, TILE, rotation, 0.03);
        tile.castShadow = false;
      }
    }
    for (const [x, z, rotation] of [[-20, 11.7, 0], [12, -20, 0], [20, 12, 0], [-44, 20, 0], [44, -20, 0]]) {
      this.instance('light', x, z, 7.4, rotation);
    }
    for (const [x, z, rotation] of [[-11.6, 18.2, 0], [18.2, 11.5, Math.PI / 2], [-18.2, -35, 0], [35, 18.2, Math.PI]]) {
      this.instance('traffic', x, z, 3.8, rotation);
      this.instance('stop', x + (rotation ? 0 : 1.2), z + (rotation ? 1.2 : 0), 4, rotation);
    }
    for (const [x, z] of [[-36, 11.5], [11.5, 36], [-12, -48], [48, -11]]) this.instance('street', x, z, 3.6);
    for (const [x, z] of [[-10.5, -30], [27, 11.6], [-49, 34]]) this.instance('dumpster', x, z, 3.1, 0.2);

    // Real shop awnings turn the new south block into a storefront street while
    // leaving the central plaza and its pedestrian route open.
    for (const [x, z, rotation, scale] of [
      [-7, -37.75, 0, 3.6], [0, -37.75, 0, 3.6], [7, -37.75, 0, 3.6],
      [-5.8, -27.8, Math.PI / 2, 3.4]
    ]) this.instance('awning', x, z, scale, rotation, 1.35);
  }

  buildBuildings() {
    for (const building of LEVEL_BUILDINGS) {
      const model = this.instance(building.asset, building.x, building.z, building.scale, building.rotation);
      if (building.tower) {
        model.traverse((child) => {
          if (!child.isMesh) return;
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          const copies = materials.map((material) => {
            const copy = material.clone();
            copy.transparent = true;
            copy.opacity = 1;
            this.fadeMaterials.push({ material: copy, building });
            return copy;
          });
          child.material = Array.isArray(child.material) ? copies : copies[0];
        });
      }
      // 普通建筑不挂悬浮大标签；高处楼体仅保留低调的屋顶识别牌。
      if (building.tower) {
        const roofSign = makeTextPlane(building.label, '#e5792e', '#ffffff', 2.4);
        roofSign.position.set(building.x, building.height + 0.9, building.z);
        roofSign.rotation.x = -Math.PI / 2;
        this.root.add(roofSign);
      }
    }

    const depot = LEVEL_BUILDINGS.find((building) => building.id === 'center-depot');
    if (depot) {
      const sign = makeTextPlane('PARCEL SHIFT', '#f2ae35', '#17333d', 3.2);
      sign.position.set(depot.x, 2.4, depot.z + depot.depth * 0.51);
      this.root.add(sign);
    }

    // 目标停车区使用程序线条；这些线不是建筑主资产。
    for (const [x, z, width, depth] of [[CITY.depot.x, CITY.depot.z, 4.5, 0.14], [-7, -10.5, 4.5, 0.14], [44, 44, 4.5, 0.14], [10.5, -10.5, 4.5, 0.14], [-42, -42, 0.14, 4.5], [30.5, 10.5, 0.14, 4.5], [-44, -10.5, 0.14, 4.5]]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(width, 0.025, depth), new THREE.MeshBasicMaterial({ color: 0xffa03b }));
      line.position.set(x, 0.08, z);
      this.root.add(line);
    }
  }

  buildLandmarks() {
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(3.8, 32), new THREE.MeshStandardMaterial({ color: 0xd8cdb4, roughness: 0.95 }));
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(0, 0.04, 0);
    plaza.receiveShadow = true;
    this.root.add(plaza);
    for (const [x, z, asset, scale] of [[-2.7, -2.5, 'treeLarge', 5.4], [2.7, 2.4, 'treeLarge', 5.8], [-2.8, 2.5, 'treeSmall', 5.2], [2.8, -2.5, 'treeSmall', 5]]) {
      this.instance(asset, x, z, scale, 0);
    }
    this.instance('awning', -7, 0.5, 2.1, 0, 1.1);
    this.instance('parasol', 0, 0.1, 4.9, 0.3);
    this.instance('parasol', 4.2, -33.2, 4.5, -0.2);
    for (let index = 0; index < 3; index += 1) this.instance('box', -12.2 + index * 1.1, 6.9, 0.4, index * 0.1, 0.2);
    this.instance('cone', -4.5, 9.4, 0.85);
    // 站牌/停车线与可碰撞的配送站坐标保持同一数据源。
    for (let index = 0; index < 3; index += 1) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 4.7), new THREE.MeshBasicMaterial({ color: 0xfff1a7 }));
      line.position.set(CITY.depot.x - 1.8 + index * 3.1, 0.075, CITY.depot.z - 0.2);
      this.root.add(line);
    }
  }

  buildActors() {
    // The delivery asset is the hero vehicle: 4.2 m overall length from its
    // 3.25 m native Z bounds. Its original white cab, green box, glass,
    // lights and four named wheel nodes remain intact.
    this.van = this.models.delivery.clone(true);
    this.van.scale.setScalar(4.2 / 3.25);
    this.van.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    this.van.userData.wheels = [];
    this.van.traverse((child) => {
      if (child.name.startsWith('wheel-')) this.van.userData.wheels.push(child);
    });

    const cargoSide = makeTextPlane('速递包裹  📦', '#f5ead2', '#e96b32', 1.5);
    cargoSide.position.set(0.656, 0.95, -0.7);
    cargoSide.rotation.y = Math.PI / 2;
    cargoSide.scale.y = 0.5;
    this.van.add(cargoSide);
    const cargoSideOther = cargoSide.clone();
    cargoSideOther.position.x = -0.656;
    cargoSideOther.rotation.y = -Math.PI / 2;
    this.van.add(cargoSideOther);
    const rearSign = makeTextPlane('速递包裹  📦', '#fff0d4', '#e96b32', 1.05);
    rearSign.position.set(0, 0.95, -1.607);
    rearSign.rotation.y = Math.PI;
    rearSign.scale.y = 0.52;
    this.van.add(rearSign);
    const stripeMaterial = new THREE.MeshStandardMaterial({ color: ORANGE, roughness: 0.7 });
    for (const x of [-0.658, 0.658]) {
      const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.075, 1.8), stripeMaterial);
      sideStripe.position.set(x, 0.73, -0.7);
      this.van.add(sideStripe);
    }

    // A thin rectangular landing rack replaces the old oversized black disc.
    const rack = new THREE.Mesh(
      new THREE.BoxGeometry(1.08, 0.055, 0.78),
      new THREE.MeshStandardMaterial({ color: 0x30434a, roughness: 0.56, metalness: 0.3 })
    );
    rack.position.set(0, 1.7, -0.16);
    rack.castShadow = true;
    this.van.add(rack);
    this.root.add(this.van);

    // The old delivery GLB becomes the ordinary supporting van at the depot;
    // the hero delivery model is no longer duplicated as scenery.
    this.deliveryBike = this.instance('van', -14, 10.5, 1.3, Math.PI);
    this.drone = makeDrone();
    this.drone.scale.setScalar(0.72);
    this.root.add(this.drone);

    this.targetMarker = new THREE.Group();
    const markerMaterial = new THREE.MeshBasicMaterial({
      color: ORANGE,
      transparent: true,
      opacity: 0.92,
      depthTest: true,
      depthWrite: false
    });
    this.markerFrame = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.86, 4), markerMaterial);
    this.markerFrame.rotation.x = -Math.PI / 2;
    this.markerFrame.rotation.z = Math.PI / 4;
    this.markerFrame.scale.set(1.05, 1.55, 1);
    this.targetMarker.add(this.markerFrame);
    this.targetArrow = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.58, 4), markerMaterial);
    this.targetArrow.rotation.x = Math.PI;
    this.targetArrow.position.set(0, 0.42, -0.75);
    this.targetMarker.add(this.targetArrow);
    this.targetMarker.renderOrder = 8;
    this.root.add(this.targetMarker);

    this.deliveryParcel = addParcelModel(this.models.box, 0.72);
    this.deliveryParcel.visible = false;
    this.root.add(this.deliveryParcel);

    for (const route of [{ asset: 'sedan' }, { asset: 'taxi' }, { asset: 'suv' }, { asset: 'sedan' }]) {
      const mesh = this.models[route.asset].clone(true);
      mesh.scale.setScalar(1.5);
      mesh.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      this.root.add(mesh);
      this.traffic.push(mesh);
    }
  }

  update(state, dt, elapsed) {
    this.van.position.set(state.van.x, 0, state.van.z);
    this.van.rotation.y = state.van.heading;
    for (const wheel of this.van.userData.wheels) wheel.rotation.x -= state.van.speed * dt * 1.5;
    this.deliveryBike.position.y = 0;

    if (state.drone.docked) {
      this.drone.position.set(state.van.x, 2.45, state.van.z);
      this.drone.userData.parcel.position.y = -0.29;
      this.drone.rotation.y = state.van.heading;
      this.drone.scale.setScalar(0.58);
      this.drone.userData.parcel.visible = Boolean(state.droneOrder);
    } else {
      this.drone.position.set(state.drone.x, state.drone.y, state.drone.z);
      this.drone.rotation.y = Math.atan2(state.van.x - state.drone.x, state.van.z - state.drone.z);
      this.drone.scale.setScalar(0.72);
    }
    this.drone.userData.parcel.visible = Boolean(state.droneOrder);
    this.drone.userData.parcel.scale.setScalar(0.72);
    // 待开始、暂停或停靠时螺旋桨完全静止；只有主动飞行才旋转。
    const rotorsActive = state.phase === 'active' && state.mode === 'drone' && !state.drone.docked;
    if (rotorsActive) for (const rotor of this.drone.userData.rotors) rotor.rotation.y += dt * 34;

    this.updateTarget(state, elapsed);
    this.updateTraffic(state);
    this.updateCamera(state, dt);
    this.updateBuildingFade(state);
    this.updatePeople(state, dt);
    this.updateDeliveryAnimation(state, elapsed);
  }

  buildPeople() {
    const sources = [
      ['peopleMaleA', 'idle'], ['peopleMaleC', 'holding-both'], ['peopleMaleF', 'walk'],
      ['peopleFemaleA', 'walk'], ['peopleFemaleB', 'idle'], ['peopleFemaleD', 'walk']
    ];
    const walkCount = 20;
    for (let index = 0; index < 24; index += 1) {
      const [sourceName, preferredAction] = sources[index % sources.length];
      const source = this.models[sourceName];
      const actor = SkeletonUtils.clone(source);
      const clips = this.animations[sourceName] || [];
      const actionName = index < walkCount ? 'walk' : (index === 20 ? 'holding-both' : (index === 21 ? 'idle' : 'idle'));
      const clip = clips.find((item) => item.name === actionName) || clips.find((item) => item.name === 'idle') || clips[0];
      const bounds = new THREE.Box3().setFromObject(actor);
      const size = bounds.getSize(new THREE.Vector3());
      const scale = 1.78 / Math.max(size.y, 0.001);
      actor.scale.setScalar(scale);
      actor.position.y = -bounds.min.y * scale;
      actor.rotation.y = index % 2 ? Math.PI : 0;
      actor.traverse((child) => {
        if (!child.isMesh && !child.isSkinnedMesh) return;
        child.castShadow = true;
        child.receiveShadow = true;
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
          if (material.map) material.map.colorSpace = THREE.SRGBColorSpace;
        }
      });
      const path = index < walkCount ? PEOPLE_PATHS[index % PEOPLE_PATHS.length] : null;
      const progress = (index * 0.137) % 1;
      const stationaryPositions = [[-4, 6.7], [-2.3, 6.7], [-0.5, 6.7], [1.3, 6.7]];
      const start = path
        ? [path[0][0] + (path[1][0] - path[0][0]) * progress, path[0][1] + (path[1][1] - path[0][1]) * progress]
        : stationaryPositions[index - walkCount];
      actor.position.x = start[0];
      actor.position.z = start[1];
      const person = { actor, mixer: new THREE.AnimationMixer(actor), action: null, path, progress, direction: index % 3 === 0 ? -1 : 1 };
      if (!path) {
        person.actor.userData.stationary = true;
      }
      if (clip) {
        person.action = person.mixer.clipAction(clip);
        person.action.play();
        person.action.setLoop(THREE.LoopRepeat, Infinity);
        person.action.time = index * 0.19;
        person.mixer.update(0);
      }
      this.people.push(person);
      this.root.add(actor);
    }
    this.peopleCount = this.people.length;
    this.walkingPeople = this.people.filter((person) => person.path).length;
    this.buildingCount = LEVEL_BUILDINGS.length;
    this.peoplePositions = this.people.map((person) => ({ x: Number(person.actor.position.x.toFixed(2)), z: Number(person.actor.position.z.toFixed(2)) }));
  }

  updatePeople(state, dt) {
    if (state.phase !== 'active') return;
    for (let index = 0; index < this.people.length; index += 1) {
      const person = this.people[index];
      if (!person.path) {
        person.mixer.update(dt * 0.9);
        continue;
      }
      const [a, b] = person.path;
      const length = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.01);
      person.progress += person.direction * dt * (0.65 + (index % 5) * 0.075) / length;
      if (person.progress >= 1) { person.progress = 1; person.direction = -1; }
      if (person.progress <= 0) { person.progress = 0; person.direction = 1; }
      const x = a[0] + (b[0] - a[0]) * person.progress;
      const z = a[1] + (b[1] - a[1]) * person.progress;
      person.actor.position.x = x;
      person.actor.position.z = z;
      const heading = Math.atan2((b[0] - a[0]) * person.direction, (b[1] - a[1]) * person.direction);
      person.actor.rotation.y = heading;
      person.mixer.update(dt);
    }
    this.peoplePositions = this.people.map((person) => ({ x: Number(person.actor.position.x.toFixed(2)), z: Number(person.actor.position.z.toFixed(2)) }));
  }

  updateTarget(state, elapsed) {
    // 飞行导航绑定实际已装载的包裹，切换列表选中项不会改变无人机航点。
    const order = state.orders.find((item) => item.id === (state.mode === 'drone' ? state.droneOrder : state.selectedOrder));
    let target = null;
    let isRoofTarget = false;
    if (state.phase === 'active' && state.mode === 'drone' && state.drone.returning) {
      target = state.van;
    } else if (state.phase === 'active' && !state.cargo.length) {
      target = CITY.depot;
    } else if (order) {
      if (state.mode === 'drone') {
        target = order.type === 'roof' ? order.roof : order.ground;
        isRoofTarget = target === order.roof;
      } else {
        target = order.ground;
      }
    }
    const parkedAtDepot = target === CITY.depot
      && Math.abs(state.van.speed) < 0.2
      && Math.hypot(state.van.x - CITY.depot.x, state.van.z - CITY.depot.z) < 4.5;
    this.targetMarker.visible = Boolean(target) && !parkedAtDepot;
    if (!target) return;
    this.targetMarker.position.set(target.x, (target.y ?? 0) + 0.11, target.z);
    const pulse = 1 + Math.sin(elapsed * 3) * 0.035;
    this.markerFrame.scale.set(1.05 * pulse, 1.55 * pulse, 1);
    this.targetArrow.position.y = 0.42 + Math.sin(elapsed * 2.5) * 0.04;
    const color = order?.status === 'delivered' ? GREEN : ORANGE;
    this.markerFrame.material.color.setHex(color);
    this.targetArrow.material.color.setHex(color);
    if (isRoofTarget) this.targetArrow.position.set(0, 0.95, 0);
  }

  updateTraffic(state) {
    this.traffic.forEach((mesh, index) => {
      const vehicle = state.traffic[index];
      if (!vehicle) return;
      mesh.position.set(vehicle.x, 0, vehicle.z);
      mesh.rotation.y = vehicle.heading;
    });
  }

  updateCamera(state, dt) {
    const overhead = state.camera === 'overhead';
    const followingDrone = state.mode === 'drone' && !state.drone.docked;
    const focus = followingDrone ? state.drone : state.van;
    const focusPosition = new THREE.Vector3(focus.x, followingDrone ? focus.y : 0, focus.z);
    const desired = new THREE.Vector3();
    const look = new THREE.Vector3();

    if (followingDrone) {
      // 无人机采用固定世界方向的高位镜头，WASD 与屏幕方向一致，不跟随车头旋转。
      desired.set(focus.x, focus.y + 38, focus.z + 30);
      look.set(focus.x, focus.y - 2, focus.z);
    } else {
      const forward = new THREE.Vector3(Math.sin(state.van.heading), 0, Math.cos(state.van.heading));
      desired.copy(focusPosition);
      if (overhead) desired.add(new THREE.Vector3(0, 72, 19));
      else desired.addScaledVector(forward, -25).add(new THREE.Vector3(0, 24, 0));
      // Looking 6.5 m beyond the van lowers it to the lower-middle of the
      // frame while preserving a broad, oblique view of the next one/two blocks.
      look.copy(focusPosition).addScaledVector(forward, overhead ? 0 : 6.5).add(new THREE.Vector3(0, 1.1, 0));
    }

    const alpha = 1 - Math.exp(-dt * (followingDrone ? 4.2 : 5.2));
    this.camera.position.lerp(desired, alpha);
    this.camera.lookAt(look);
  }

  updateBuildingFade(state) {
    const focus = state.mode === 'drone' && !state.drone.docked ? state.drone : state.van;
    const cameraToFocus = new THREE.Vector3(focus.x, state.mode === 'drone' ? focus.y : 2, focus.z).sub(this.camera.position);
    const lengthSq = cameraToFocus.lengthSq();
    for (const entry of this.fadeMaterials) {
      const center = new THREE.Vector3(entry.building.x, entry.building.height * 0.55, entry.building.z);
      const t = THREE.MathUtils.clamp(center.clone().sub(this.camera.position).dot(cameraToFocus) / lengthSq, 0, 1);
      const projected = this.camera.position.clone().addScaledVector(cameraToFocus, t);
      const shouldFade = center.distanceTo(projected) < 9;
      entry.material.opacity = THREE.MathUtils.lerp(entry.material.opacity, shouldFade ? 0.22 : 1, 0.08);
    }
  }

  updateDeliveryAnimation(state, elapsed) {
    const job = state.interaction;
    this.deliveryParcel.visible = Boolean(job);
    if (!job) return;
    const order = state.orders.find((item) => item.id === job.orderId);
    const start = new THREE.Vector3();
    const end = new THREE.Vector3();
    if (job.kind === 'drone') {
      start.set(state.drone.x, state.drone.y - 0.48, state.drone.z);
      end.set(order.roof ? order.roof.x : order.ground.x, (order.roof?.y ?? order.ground.y) + 0.48, order.roof ? order.roof.z : order.ground.z);
    } else if (job.kind === 'ground') {
      const rightX = Math.cos(state.van.heading);
      const rightZ = -Math.sin(state.van.heading);
      start.set(state.van.x + rightX * 1.25, 1.15, state.van.z + rightZ * 1.25);
      end.set(order.ground.x, order.ground.y + 0.48, order.ground.z);
    } else {
      start.set(state.van.x, 1.2, state.van.z);
      end.set(CITY.depot.x, 0.9, CITY.depot.z);
    }
    const progress = THREE.MathUtils.clamp(job.elapsed / job.duration, 0, 1);
    this.deliveryParcel.position.lerpVectors(start, end, progress);
    this.deliveryParcel.position.y += Math.sin(progress * Math.PI) * (job.kind === 'drone' ? 0.7 : 0.35);
    this.deliveryParcel.rotation.y = elapsed * 1.8;
  }

  resize(width, height) {
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  getQaStats() {
    return {
      peopleCount: this.peopleCount || 0,
      walkingPeople: this.walkingPeople || 0,
      buildingCount: this.buildingCount || 0,
      people: this.people.map((person, id) => ({
        id,
        x: Number(person.actor.position.x.toFixed(2)),
        y: Number(person.actor.position.y.toFixed(2)),
        z: Number(person.actor.position.z.toFixed(2)),
        action: person.action?.getClip()?.name || 'none',
        animationTime: Number((person.action?.time || 0).toFixed(3))
      }))
    };
  }

  dispose() {
    this.scene.traverse((object) => {
      if (!object.isMesh && !object.isSprite) return;
      object.geometry?.dispose?.();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        material?.map?.dispose?.();
        material?.dispose?.();
      }
    });
  }
}
