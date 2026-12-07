import type {
  BuildingBlock,
  CityMap,
  SlipPatch,
  StreetObstacle,
  TrafficCar,
  TrafficKind,
  TrafficLane,
  WaypointNode,
} from './types';

// Grid geometry: 5 columns x 4 rows of city blocks separated by generous drivable avenues
const COL_WIDTHS = [300, 320, 340, 320, 300];
const ROW_HEIGHTS = [290, 310, 310, 290];
const ROAD_WIDTH = 190;
const OUTER_MARGIN = 190;

const DISTRICT_NAMES = [
  'Harbor Market',
  'Foundry Row',
  'Civic Plaza',
  'Midtown Cross',
  'Depot Yard',
  'Eastgate Dock',
  'Canal Turn',
  'South Pier',
  'Switchback',
  'North Arcade',
  'Clocktower',
  'Railhead',
];

const PACKAGE_LABELS = [
  'Hot Espresso Crate',
  'Priority Circuit Box',
  'Rush Vinyl Parcel',
  'Fragile Glassware',
  'Studio Reel Case',
  'Midnight Blueprints',
  'Artisan Pastry Tin',
  'Medical Cold Pack',
];

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createCityMap(seed = 1337): CityMap {
  const rng = createSeededRng(seed);
  const buildings: BuildingBlock[] = [];
  const xRoads: number[] = [];
  const yRoads: number[] = [];

  let cursorX = OUTER_MARGIN;
  xRoads.push(OUTER_MARGIN / 2);

  for (let c = 0; c < COL_WIDTHS.length; c++) {
    const bw = COL_WIDTHS[c];
    let cursorY = OUTER_MARGIN;
    if (c === 0) yRoads.push(OUTER_MARGIN / 2);

    for (let r = 0; r < ROW_HEIGHTS.length; r++) {
      const bh = ROW_HEIGHTS[r];
      if (c === 0) {
        yRoads.push(cursorY + bh + ROAD_WIDTH / 2);
      }

      // Skip central block (c === 2, r === 1) or shrink it slightly to create an open drifting plaza
      const isCentralPark = c === 2 && r === 1;
      const styles: BuildingBlock['style'][] = ['concrete', 'terracotta', 'slate', 'concrete'];
      const details: BuildingBlock['roofDetail'][] = ['hvac', 'skylight', 'helipad', 'hvac'];

      if (isCentralPark) {
        // Smaller monument centerpiece inside a big drift roundabout
        buildings.push({
          id: `b-${c}-${r}`,
          x: cursorX + 75,
          y: cursorY + 75,
          width: bw - 150,
          height: bh - 150,
          style: 'park',
          roofDetail: 'trees',
          elevation: 18,
        });
      } else {
        buildings.push({
          id: `b-${c}-${r}`,
          x: cursorX,
          y: cursorY,
          width: bw,
          height: bh,
          style: styles[(c + r) % styles.length],
          roofDetail: details[(c * 3 + r) % details.length],
          elevation: 28 + ((c + r) % 3) * 10,
        });
      }

      cursorY += bh + ROAD_WIDTH;
    }

    xRoads.push(cursorX + bw + ROAD_WIDTH / 2);
    cursorX += bw + ROAD_WIDTH;
  }

  const totalWidth = cursorX - ROAD_WIDTH + OUTER_MARGIN;
  let totalHeight = OUTER_MARGIN;
  for (const h of ROW_HEIGHTS) totalHeight += h + ROAD_WIDTH;
  totalHeight = totalHeight - ROAD_WIDTH + OUTER_MARGIN;

  // Delivery nodes positioned cleanly in intersection bays / curb pockets
  const deliveryNodes: WaypointNode[] = [];
  let nodeIdx = 0;
  for (let ix = 0; ix < xRoads.length; ix++) {
    for (let iy = 0; iy < yRoads.length; iy++) {
      // Keep every other intersection as a delivery bay to spread across the whole city
      if ((ix + iy) % 2 === 0 && nodeIdx < DISTRICT_NAMES.length) {
        deliveryNodes.push({
          id: `node-${ix}-${iy}`,
          x: xRoads[ix],
          y: yRoads[iy],
          districtName: DISTRICT_NAMES[nodeIdx % DISTRICT_NAMES.length],
        });
        nodeIdx++;
      }
    }
  }

  // Two-way traffic lanes along horizontal and vertical avenues
  const trafficLanes: TrafficLane[] = [];
  const laneOffset = 42;
  yRoads.forEach((ry, i) => {
    trafficLanes.push({
      id: `h-pos-${i}`,
      axis: 'h',
      fixedCoord: ry + laneOffset,
      dir: 1,
      min: 90,
      max: totalWidth - 90,
    });
    trafficLanes.push({
      id: `h-neg-${i}`,
      axis: 'h',
      fixedCoord: ry - laneOffset,
      dir: -1,
      min: 90,
      max: totalWidth - 90,
    });
  });

  xRoads.forEach((rx, i) => {
    trafficLanes.push({
      id: `v-pos-${i}`,
      axis: 'v',
      fixedCoord: rx - laneOffset,
      dir: 1,
      min: 90,
      max: totalHeight - 90,
    });
    trafficLanes.push({
      id: `v-neg-${i}`,
      axis: 'v',
      fixedCoord: rx + laneOffset,
      dir: -1,
      min: 90,
      max: totalHeight - 90,
    });
  });

  // Spawn player at a wide open horizontal avenue facing right, far from buildings
  const spawnX = xRoads[1];
  const spawnY = yRoads[2];
  const spawn = { x: spawnX, y: spawnY, angle: 0 };

  const { obstacles, slipPatches } = generateStreetHazards(
    rng,
    xRoads,
    yRoads,
    buildings,
    deliveryNodes,
    spawn,
    totalWidth,
    totalHeight,
  );

  return {
    width: totalWidth,
    height: totalHeight,
    buildings,
    deliveryNodes,
    trafficLanes,
    obstacles,
    slipPatches,
    spawn,
  };
}

function isClearOfAnchors(
  x: number,
  y: number,
  buildings: BuildingBlock[],
  nodes: WaypointNode[],
  spawn: { x: number; y: number },
  minAnchorDist: number,
): boolean {
  if (Math.hypot(x - spawn.x, y - spawn.y) < minAnchorDist) return false;
  for (const n of nodes) {
    if (Math.hypot(x - n.x, y - n.y) < minAnchorDist) return false;
  }
  for (const b of buildings) {
    if (
      x > b.x - 36 &&
      x < b.x + b.width + 36 &&
      y > b.y - 36 &&
      y < b.y + b.height + 36
    ) {
      return false;
    }
  }
  return true;
}

export function generateStreetHazards(
  rng: () => number,
  xRoads: number[],
  yRoads: number[],
  buildings: BuildingBlock[],
  nodes: WaypointNode[],
  spawn: { x: number; y: number },
  mapWidth: number,
  mapHeight: number,
): { obstacles: StreetObstacle[]; slipPatches: SlipPatch[] } {
  const obstacles: StreetObstacle[] = [];
  const slipPatches: SlipPatch[] = [];

  // Place street obstacles along road midpoints (offset to one side so a full lane remains open)
  let obsCount = 0;
  for (let r = 0; r < yRoads.length; r++) {
    for (let c = 0; c < xRoads.length - 1; c++) {
      if (rng() > 0.48) continue;
      const midX = (xRoads[c] + xRoads[c + 1]) / 2 + (rng() - 0.5) * 40;
      const sideOffset = rng() > 0.5 ? 48 : -48;
      const py = yRoads[r] + sideOffset;

      if (!isClearOfAnchors(midX, py, buildings, nodes, spawn, 115)) continue;
      if (midX < 120 || midX > mapWidth - 120) continue;

      const roll = rng();
      if (roll < 0.45) {
        // Roadwork barrier + pair of cones
        obstacles.push({
          id: `obs-${obsCount++}`,
          kind: 'barrier',
          x: midX,
          y: py,
          width: 56,
          height: 22,
          angle: 0,
          knocked: false,
          vx: 0,
          vy: 0,
          vAngle: 0,
        });
        obstacles.push({
          id: `obs-${obsCount++}`,
          kind: 'cone',
          x: midX - 42,
          y: py + (sideOffset > 0 ? -10 : 10),
          width: 18,
          height: 18,
          angle: 0,
          knocked: false,
          vx: 0,
          vy: 0,
          vAngle: 0,
        });
      } else if (roll < 0.8) {
        // Cone chicane cluster
        for (let k = -1; k <= 1; k++) {
          obstacles.push({
            id: `obs-${obsCount++}`,
            kind: 'cone',
            x: midX + k * 28,
            y: py + k * 6,
            width: 18,
            height: 18,
            angle: 0,
            knocked: false,
            vx: 0,
            vy: 0,
            vAngle: 0,
          });
        }
      } else {
        obstacles.push({
          id: `obs-${obsCount++}`,
          kind: 'dumpster',
          x: midX,
          y: py + (sideOffset > 0 ? 12 : -12),
          width: 48,
          height: 28,
          angle: 0,
          knocked: false,
          vx: 0,
          vy: 0,
          vAngle: 0,
        });
      }
    }
  }

  // Vertical street obstacles
  for (let c = 0; c < xRoads.length; c++) {
    for (let r = 0; r < yRoads.length - 1; r++) {
      if (rng() > 0.42) continue;
      const midY = (yRoads[r] + yRoads[r + 1]) / 2 + (rng() - 0.5) * 35;
      const sideOffset = rng() > 0.5 ? 48 : -48;
      const px = xRoads[c] + sideOffset;

      if (!isClearOfAnchors(px, midY, buildings, nodes, spawn, 115)) continue;
      if (midY < 120 || midY > mapHeight - 120) continue;

      obstacles.push({
        id: `obs-${obsCount++}`,
        kind: rng() > 0.45 ? 'barrier' : 'cone',
        x: px,
        y: midY,
        width: 22,
        height: 54,
        angle: Math.PI / 2,
        knocked: false,
        vx: 0,
        vy: 0,
        vAngle: 0,
      });
    }
  }

  // Slippery patches (puddles and oil slicks) placed on driftable corners and avenues
  let patchCount = 0;
  for (let ix = 0; ix < xRoads.length; ix++) {
    for (let iy = 0; iy < yRoads.length; iy++) {
      if (rng() > 0.5) continue;
      const offsetX = (rng() - 0.5) * 90;
      const offsetY = (rng() - 0.5) * 90;
      const px = xRoads[ix] + offsetX;
      const py = yRoads[iy] + offsetY;
      if (Math.hypot(px - spawn.x, py - spawn.y) < 160) continue;

      const isOil = rng() < 0.38;
      slipPatches.push({
        id: `slip-${patchCount++}`,
        kind: isOil ? 'oil' : 'puddle',
        x: px,
        y: py,
        radiusX: isOil ? 46 + rng() * 18 : 62 + rng() * 24,
        radiusY: isOil ? 34 + rng() * 14 : 46 + rng() * 18,
        angle: rng() * Math.PI,
        gripMultiplier: isOil ? 0.42 : 0.62,
      });
    }
  }

  return { obstacles, slipPatches };
}

export function createInitialTraffic(map: CityMap, count = 14, seed = 99): TrafficCar[] {
  const rng = createSeededRng(seed);
  const traffic: TrafficCar[] = [];
  const sedanColors = ['#94a3b8', '#cbd5e1', '#64748b', '#475569', '#d4a373'];

  for (let i = 0; i < count; i++) {
    const lane = map.trafficLanes[(i * 3) % map.trafficLanes.length];
    const kindRoll = rng();
    const kind: TrafficKind =
      kindRoll < 0.52 ? 'sedan' : kindRoll < 0.8 ? 'truck' : 'interceptor';

    const span = lane.max - lane.min;
    let pos = lane.min + ((i * 237 + rng() * 180) % span);

    const x = lane.axis === 'h' ? pos : lane.fixedCoord;
    const y = lane.axis === 'h' ? lane.fixedCoord : pos;

    // Avoid spawning right on top of player spawn
    if (Math.hypot(x - map.spawn.x, y - map.spawn.y) < 260) {
      pos = lane.min + ((pos - lane.min + span * 0.45) % span);
    }

    const finalX = lane.axis === 'h' ? pos : lane.fixedCoord;
    const finalY = lane.axis === 'h' ? lane.fixedCoord : pos;
    const angle =
      lane.axis === 'h'
        ? lane.dir === 1
          ? 0
          : Math.PI
        : lane.dir === 1
          ? Math.PI / 2
          : -Math.PI / 2;

    const baseSpeed =
      kind === 'truck' ? 115 : kind === 'sedan' ? 165 : 195;

    traffic.push({
      id: `traffic-${i}`,
      kind,
      x: finalX,
      y: finalY,
      angle,
      speed: baseSpeed,
      baseSpeed,
      width: kind === 'truck' ? 68 : 44,
      height: kind === 'truck' ? 28 : 22,
      color:
        kind === 'truck'
          ? '#e2e8f0'
          : kind === 'interceptor'
            ? '#1e293b'
            : sedanColors[i % sedanColors.length],
      lane,
      telegraphTimer: 0,
      boostTimer: 0,
      hitFlash: 0,
    });
  }

  return traffic;
}

export function pickPackageLabel(contractId: number): string {
  return PACKAGE_LABELS[contractId % PACKAGE_LABELS.length];
}
