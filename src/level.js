const ROAD_CENTERS = Object.freeze([-48, -16, 16, 48]);
const ROAD_HALF_WIDTH = 4;
const WORLD_LIMIT = 60;

// Values copied from assets-manifest.json. The renderer, collision solver and
// minimap all consume the resulting LEVEL_BUILDINGS entries, so a new facade
// can never be visual-only.
const NATIVE_BOUNDS = Object.freeze({
  homeA: [1.3, 0.8335, 1.0281],
  homeB: [1.828, 1.1375, 1.14],
  homeC: [1.2864, 1.0335, 1.0281],
  homeF: [1.428, 1.1375, 1.4059],
  homeJ: [1.37, 1.0375, 0.916],
  homeN: [1.7843, 1.1375, 1.3779],
  commercialA: [0.8836, 1.293, 0.94],
  commercialB: [0.97, 1.293, 0.94],
  commercialC: [0.8836, 0.893, 1.09],
  commercialF: [0.84, 1.693, 1.03],
  commercialI: [1.24, 1.68, 1.302],
  commercialK: [2.0836, 1.47, 0.942],
  commercialM: [1.24, 3.15, 1.242],
  tower: [1.36, 2.88, 1.36]
});

// The city is made from repeated three-by-three street blocks. Coordinates
// stay in the 24 m gaps between the four 8 m roads; the few omitted cells are
// intentional civic spaces, the park, depot access and order parking areas.
const BUILDING_DEFINITIONS = [
  // South-west commercial/residential edge.
  ['nw-a', 'homeA', -40, -32, 4.2, 0, '榆树街 7'],
  ['nw-b', 'commercialB', -24, -32, 3.8, 0, '街角药房'],
  ['nw-c', 'homeB', -40, -24, 4.0, 0, '榆树街 9'],
  ['nw-d', 'commercialC', -32, -24, 3.8, 0, '社区面包房'],
  ['nw-e', 'homeF', -24, -24, 4.0, 0, '榆树街 11'],
  ['nw-f', 'commercialA', -32, -40, 3.8, 0, '北街文具'],
  ['nw-g', 'homeC', -24, -40, 3.8, 0, '榆树街 13'],
  ['nw-roof', 'tower', -32, -32, 6.0, 0, '云杉公寓 · 204'],

  // North row: a continuous apartment/shop terrace.
  ['north-a', 'homeA', -8, 25, 3.8, 0, '榆树街 12'],
  ['north-b', 'commercialB', 0, 25, 3.5, 0, '街角便利店'],
  ['north-c', 'homeC', 8, 25, 3.8, 0, '榆树街 14'],
  ['north-d', 'commercialC', -8, 32, 3.5, 0, '麦穗杂货'],
  ['north-e', 'homeF', 0, 32, 3.8, 0, '榆树街 16'],
  ['north-f', 'commercialA', 8, 32, 3.5, 0, '邻里花店'],
  ['north-g', 'homeB', -8, 40, 3.8, 0, '榆树街 18'],
  ['north-h', 'commercialI', 0, 40, 3.5, 0, '北街书吧'],
  ['north-i', 'homeJ', 8, 40, 3.6, 0, '榆树街 20'],

  // North-east apartments with a clear tower destination.
  ['ne-a', 'commercialB', 24, 25, 3.7, 0, '云杉街 22'],
  ['ne-b', 'homeB', 32, 25, 3.7, 0, '云杉街 24'],
  ['ne-c', 'homeF', 40, 25, 3.7, 0, '云杉街 26'],
  ['ne-d', 'commercialF', 24, 32, 3.5, 0, '街角咖啡'],
  ['ne-e', 'homeA', 41.1, 31, 3.5, 0, '云杉街 28'],
  ['ne-f', 'commercialA', 24, 40, 3.5, 0, '云杉街 30'],
  ['ne-g', 'homeC', 41.3, 40, 3.0, 0, '云杉街 32'],
  ['ne-h', 'homeJ', 32, 42, 2.0, 0, '云杉街 34'],
  ['ne-roof', 'tower', 34, 36, 6.0, 0, '天际公寓 · 204'],

  // West central row, kept clear of the -44 m ground-order parking bay.
  ['sw-a', 'homeC', -40, -8, 4.2, 0, '长椅街 19'],
  ['sw-b', 'homeF', -32, -8, 4.0, 0, '长椅街 17'],
  ['sw-c', 'commercialA', -24, -8, 3.8, 0, '街角咖啡'],
  ['sw-d', 'homeB', -40, 0, 4.0, 0, '长椅街 21'],
  ['sw-e', 'commercialC', -32, 0, 3.8, 0, '社区诊所'],
  ['sw-f', 'homeJ', -24, 0, 3.8, 0, '长椅街 23'],
  ['sw-g', 'homeA', -40, 8, 3.8, 0, '长椅街 25'],
  ['sw-h', 'commercialB', -32, 8, 3.6, 0, '街角洗衣'],
  ['sw-i', 'homeC', -24, 8, 3.8, 0, '长椅街 27'],

  // The central delivery block deliberately has only four buildings, leaving
  // the depot approach, two order bays and the people plaza open.
  ['center-a', 'commercialI', -7, -4, 3.8, 0, '树荫住宅'],
  ['center-b', 'commercialK', 6, -4, 3.1, 0, '街角小店'],
  ['center-depot', 'commercialF', -7, 4, 3.8, 0, '配送站'],
  ['center-d', 'commercialM', 6, 4, 3.1, 0, '街角公寓 28'],

  // South shops face the paved square instead of filling it.
  ['south-shop-a', 'commercialA', -8, -40, 3.5, 0, '街角便利店'],
  ['south-shop-b', 'commercialB', 0, -40, 3.5, 0, '麦穗杂货'],
  ['south-shop-c', 'commercialC', 8, -40, 3.5, 0, '邻里花店'],
  ['south-shop-d', 'commercialK', -8, -24, 2.8, 0, '街角咖啡'],
  ['south-shop-e', 'commercialA', 0, -24, 3.2, 0, '南街文具'],
  ['south-shop-f', 'commercialB', 8, -24, 3.2, 0, '花店仓库'],

  // East central terraces; the z=6 row leaves the 30.5,10.5 order bay open.
  ['east-a', 'homeC', 24, -8, 4.0, 0, '梧桐里 1'],
  ['east-b', 'homeB', 32, -8, 3.8, 0, '梧桐里 2'],
  ['east-c', 'homeF', 40, -8, 3.8, 0, '梧桐里 3'],
  ['east-d', 'commercialA', 24, 0, 3.6, 0, '梧桐里 4'],
  ['east-e', 'homeC', 32, 0, 3.8, 0, '梧桐里 5'],
  ['east-f', 'homeF', 40, 0, 3.8, 0, '梧桐里 6'],
  ['east-g', 'homeA', 24, 6, 3.6, 0, '梧桐里 7'],
  ['east-h', 'commercialB', 32, 6, 3.5, 0, '梧桐里 8'],
  ['east-i', 'homeJ', 40, 6, 3.6, 0, '梧桐里 9'],

  // North-west park: a perimeter of low buildings, not a random tree field.
  ['park-a', 'homeJ', -41, 24, 3.0, 0, '长椅街 6'],
  ['park-b', 'homeC', -23, 24, 3.0, 0, '长椅街 8'],
  ['park-c', 'homeA', -41, 30, 3.0, 0, '长椅街 10'],
  ['park-d', 'homeB', -23, 30, 3.0, 0, '长椅街 12'],
  ['park-e', 'homeF', -41, 36, 3.0, 0, '长椅街 14'],
  ['park-f', 'homeC', -23, 36, 3.0, 0, '长椅街 16'],
  ['park-g', 'homeA', -41, 40, 2.8, 0, '长椅街 18'],
  ['park-h', 'homeJ', -23, 40, 2.8, 0, '长椅街 20'],

  // South-east completion row: a continuous residential terrace, leaving the
  // block's diagonal pedestrian corners and the east order bay open.
  ['southeast-a', 'homeC', 24, -40, 3.5, 0, '梧桐里 10'],
  ['southeast-b', 'homeB', 32, -40, 3.5, 0, '梧桐里 11'],
  ['southeast-c', 'homeA', 40, -40, 3.5, 0, '梧桐里 12'],
  ['southeast-d', 'homeF', 24, -32, 3.5, 0, '梧桐里 13'],
  ['southeast-e', 'homeC', 32, -32, 3.5, 0, '梧桐里 14'],
  ['southeast-f', 'homeB', 40, -32, 3.5, 0, '梧桐里 15'],
  ['southeast-g', 'homeA', 24, -24, 3.5, 0, '梧桐里 16'],
  ['southeast-h', 'homeC', 32, -24, 3.5, 0, '梧桐里 17'],
  ['southeast-i', 'homeF', 40, -24, 3.5, 0, '梧桐里 18'],

  // Two narrow edge shops frame the south plaza without consuming its middle.
  ['south-plaza-a', 'commercialC', -8, -32, 2.8, 0, '南街花房'],
  ['south-plaza-b', 'commercialA', 8.5, -32, 2.8, 0, '南街咖啡']
];

function footprintFor(definition) {
  const [, asset, , , scale, rotation] = definition;
  const native = NATIVE_BOUNDS[asset];
  if (!native) throw new Error(`Missing native building bounds: ${asset}`);
  const quarterTurn = Math.abs(Math.sin(rotation)) > 0.5;
  return {
    width: (quarterTurn ? native[2] : native[0]) * scale,
    depth: (quarterTurn ? native[0] : native[2]) * scale,
    height: native[1] * scale
  };
}

export const LEVEL_BUILDINGS = Object.freeze(BUILDING_DEFINITIONS.map(
  ([id, asset, x, z, scale, rotation, label]) => Object.freeze({
    id, asset, x, z, scale, rotation, label,
    tower: asset === 'tower',
    ...footprintFor([id, asset, x, z, scale, rotation])
  })
));

export const CITY = Object.freeze({
  roadCenters: ROAD_CENTERS,
  roadHalfWidth: ROAD_HALF_WIDTH,
  worldLimit: WORLD_LIMIT,
  depot: Object.freeze({ x: -10, z: 8.7, heading: 0 }),
  buildings: LEVEL_BUILDINGS
});

export function levelBuilding(id) {
  return LEVEL_BUILDINGS.find((building) => building.id === id) ?? null;
}

// Traffic stays on the inboard lane of the unchanged 8 m road grid.
export const TRAFFIC_ROUTES = Object.freeze([
  {
    id: 'traffic-a', asset: 'sedan', speed: 4.8, pingPong: false, progress: 0.12,
    points: [[-45.9, 13.9], [13.9, 13.9], [13.9, 45.9], [45.9, 45.9], [45.9, -45.9], [-45.9, -45.9], [-45.9, 13.9]]
  },
  {
    id: 'traffic-b', asset: 'taxi', speed: 4.2, pingPong: false, progress: 0.38,
    points: [[-45.9, -13.9], [45.9, -13.9], [45.9, 13.9], [-45.9, 13.9], [-45.9, -13.9]]
  },
  {
    id: 'traffic-c', asset: 'suv', speed: 4.5, pingPong: false, progress: 0.2,
    points: [[-45.9, -45.9], [45.9, -45.9], [45.9, 45.9], [-45.9, 45.9], [-45.9, -45.9]]
  },
  {
    id: 'traffic-d', asset: 'sedan', speed: 4, pingPong: false, progress: 0.72,
    points: [[13.9, 13.9], [-13.9, 13.9], [-13.9, -13.9], [13.9, -13.9], [13.9, 13.9]]
  }
]);
