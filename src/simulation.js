import { CITY, TRAFFIC_ROUTES, levelBuilding } from './level.js';

export { CITY } from './level.js';

const CAPACITY = 3;
const DRONE_RANGE = 50;
const DRONE_SAFE_HEIGHT = 24;
const DRONE_RETURN_BATTERY = 20;
const DRONE_DOCK_HEIGHT = 2.45;
const DRONE_CHARGE_RATE = 7;
const VAN_WIDTH = 2.3;
const VAN_LENGTH = 4.2;
const WORLD_LIMIT = CITY.worldLimit;

const ORDER_DEFINITIONS = [
  {
    id: 'PS-101', address: '榆树街 12 号', label: '树荫住宅', building: 'center-a', type: 'ground',
    weight: 2.2, ground: { x: -7, y: 0, z: -10.5 }, roof: null, payout: 32
  },
  {
    id: 'PS-204', address: '天际公寓 · 屋顶', label: '高空轻件', building: 'ne-roof', type: 'roof',
    weight: 0.8, ground: { x: 44, y: 0, z: 44 }, roof: { x: 34, y: 17.88, z: 36 }, payout: 46
  },
  {
    id: 'PS-318', address: '麦穗街 5 号', label: '街角小店', building: 'center-b', type: 'ground',
    weight: 1.4, ground: { x: 10.5, y: 0, z: -10.5 }, roof: null, payout: 29
  },
  {
    id: 'PS-427', address: '云杉公寓 · 屋顶', label: '楼顶轻件', building: 'nw-roof', type: 'roof',
    weight: 0.6, ground: { x: -42, y: 0, z: -42 }, roof: { x: -32, y: 17.88, z: -32 }, payout: 45
  },
  {
    id: 'PS-536', address: '商业街 28 号', label: '轻件收件', building: 'east-h', type: 'ground',
    weight: 1, ground: { x: 30.5, y: 0, z: 10.5 }, roof: null, payout: 30
  },
  {
    id: 'PS-650', address: '长椅街 19 号', label: '重件 · 车辆配送', building: 'sw-a', type: 'ground',
    weight: 7.8, ground: { x: -44, y: 0, z: -10.5 }, roof: null, payout: 48
  }
];

const clone = (value) => JSON.parse(JSON.stringify(value));
const distance2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

function approachAngle(current, target, maximumDelta) {
  const difference = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + clamp(difference, -maximumDelta, maximumDelta);
}

function emptyInput() {
  return { forward: false, back: false, left: false, right: false, boost: false, brake: false };
}

function freshOrders() {
  return ORDER_DEFINITIONS.map((definition) => {
    const building = levelBuilding(definition.building);
    if (!building) throw new Error(`Order ${definition.id} references a missing building`);
    return { ...clone(definition), status: 'ready' };
  });
}

function createTraffic() {
  return TRAFFIC_ROUTES.map((route) => {
    const sample = pointAlongRoute(route, route.progress);
    const direction = route.direction ?? 1;
    return {
      id: route.id,
      asset: route.asset,
      x: sample.x,
      y: 0,
      z: sample.z,
      heading: sample.heading + (direction < 0 ? Math.PI : 0),
      speed: route.speed
    };
  });
}

function freshState() {
  return {
    phase: 'ready',
    mode: 'van',
    elapsed: 0,
    money: 0,
    deliveries: 0,
    collisions: 0,
    rescues: 0,
    collisionCooldown: 0,
    van: { x: CITY.depot.x, z: CITY.depot.z, heading: CITY.depot.heading, speed: 0 },
    drone: {
      x: CITY.depot.x,
      y: DRONE_DOCK_HEIGHT,
      z: CITY.depot.z,
      vx: 0,
      vz: 0,
      battery: 100,
      range: DRONE_RANGE,
      returning: false,
      docked: true,
      phase: 'docked'
    },
    orders: freshOrders(),
    cargo: [],
    selectedOrder: null,
    droneOrder: null,
    traffic: createTraffic(),
    message: '先在配送站车位按 E 装货。',
    messageUntil: 8,
    interaction: null,
    completePending: false,
    camera: 'follow',
    muted: false
  };
}

function pointAlongRoute(route, progress) {
  const points = route.points;
  const segmentLengths = [];
  let totalLength = 0;
  // ping-pong routes use one traversal of their listed segments; closed
  // routes use the listed segments too (the final point repeats the first).
  for (let index = 0; index < points.length - 1; index += 1) {
    const current = points[index];
    const next = points[index + 1];
    const length = Math.hypot(next[0] - current[0], next[1] - current[1]);
    segmentLengths.push(length);
    totalLength += length;
  }

  let remaining = clamp(progress, 0, 1) * totalLength;
  for (let index = 0; index < segmentLengths.length; index += 1) {
    if (remaining <= segmentLengths[index] || index === segmentLengths.length - 1) {
      const current = points[index];
      const next = points[index + 1];
      const ratio = segmentLengths[index] === 0 ? 0 : remaining / segmentLengths[index];
      return {
        x: current[0] + (next[0] - current[0]) * ratio,
        z: current[1] + (next[1] - current[1]) * ratio,
        heading: Math.atan2(next[0] - current[0], next[1] - current[1]),
        totalLength
      };
    }
    remaining -= segmentLengths[index];
  }
  const first = points[0];
  return { x: first[0], z: first[1], heading: 0, totalLength };
}

export function createGame() {
  let state = freshState();
  let input = emptyInput();
  const routeProgress = new Map(TRAFFIC_ROUTES.map((route) => [route.id, route.progress]));
  const routeDirections = new Map(TRAFFIC_ROUTES.map((route) => [route.id, route.direction ?? 1]));

  function notify(message, seconds = 4) {
    state.message = message;
    state.messageUntil = state.elapsed + seconds;
  }

  function getOrder(id) {
    return state.orders.find((order) => order.id === id) ?? null;
  }

  function chooseNext() {
    const candidates = state.cargo.filter((id) => id !== state.droneOrder);
    if (candidates.includes(state.selectedOrder)) return;
    state.selectedOrder = candidates[0] ?? null;
  }

  function vanIsStopped() {
    return Math.abs(state.van.speed) < 0.65;
  }

  function vanIsParked() {
    return Math.abs(state.van.speed) < 0.2;
  }

  function atDepot() {
    return distance2D(state.van, CITY.depot) < 5.5;
  }

  function droneSpeed() {
    return Math.hypot(state.drone.vx, state.drone.vz);
  }

  function orderDroneTarget(order) {
    return order?.type === 'roof' ? order.roof : order?.ground ?? null;
  }

  function contextHint() {
    if (state.phase !== 'active') return '';
    if (state.mode === 'drone') {
      if (state.drone.returning) {
        switch (state.drone.phase) {
          case 'climbing':
            return '正在爬升到安全高度。';
          case 'returning':
            return '正在水平返航，正在飞回面包车上方。';
          case 'landing':
            return '正在垂直降落到面包车顶。';
          case 'docked':
            return '已停靠面包车顶，正在自动充电。';
          default:
            return '正在返回面包车。';
        }
      }
      const order = getOrder(state.droneOrder);
      if (!order) return 'Q 召回无人机。';
      const target = orderDroneTarget(order);
      if (distance2D(state.drone, target) < 4.5) {
        if (droneSpeed() > 0.8) return '已经到达目标上方，请松开方向键低速悬停。';
        return `${order.type === 'roof' ? '楼顶' : '地面'}信标：停稳后按 E 送达，或按 Q/R 召回。`;
      }
      return 'WASD 平移 · Space 加速 · 飞近橙色信标、松键悬停后按 E。';
    }

    if (atDepot() && vanIsStopped() && state.cargo.length < CAPACITY) {
      return state.orders.some((order) => order.status === 'ready')
        ? '配送站：按 E 自动装满货舱；停靠无人机会以 +7%/秒充电。'
        : '本班货物已全部发出。';
    }

    const order = getOrder(state.selectedOrder);
    if (order?.type === 'roof') {
      if (distance2D(state.van, order.ground) < 4.5) {
        return vanIsParked()
          ? '楼顶票必须由无人机送达：保持停稳，按 Q 放出无人机。'
          : '已到楼顶收件停车区，请按空格手刹停稳。';
      }
      return '导航先到楼下的路边停车区；本票只能用无人机送达。';
    }

    if (order && distance2D(state.van, order.ground) < 4.2) {
      if (!vanIsStopped()) return '已经到达收件区，请松开油门并按空格手刹。';
      if (order.weight >= 5) return '重件只能用面包车：停稳后按 E 装卸。';
      return '此地面轻件可按 E 用车辆交付，也可停稳后按 Q 交给无人机。';
    }
    return state.cargo.length ? '点击订单选择目标；橙色信标、路口导航与小地图已同步。' : '当前批次已送完：回配送站按 E 补货。';
  }

  function beginInteraction(kind, orderId = null) {
    if (state.interaction) return;
    state.interaction = {
      kind,
      orderId,
      elapsed: 0,
      duration: kind === 'load' ? 0.9 : 0.7
    };
  }

  function interactionIsStillValid(job) {
    if (job.kind === 'load') return atDepot() && vanIsStopped() && state.mode === 'van';
    const order = getOrder(job.orderId);
    if (!order || order.status !== 'cargo') return false;
    if (job.kind === 'ground' && order.type !== 'ground') return false;
    if (job.kind === 'drone' && order.weight >= 5) return false;
    if (job.kind === 'ground') {
      return state.mode === 'van' && order.type === 'ground' && vanIsStopped() && distance2D(state.van, order.ground) < 4.2;
    }
    if (job.kind === 'drone') {
      return state.mode === 'drone' && state.droneOrder === order.id && !state.drone.returning
        && droneSpeed() < 0.8 && distance2D(state.drone, orderDroneTarget(order)) < 4.5;
    }
    return false;
  }

  function finishInteraction(job) {
    if (job.kind === 'load') {
      let loaded = 0;
      for (const order of state.orders) {
        if (state.cargo.length >= CAPACITY) break;
        if (order.status === 'ready') {
          state.cargo.push(order.id);
          order.status = 'cargo';
          loaded += 1;
        }
      }
      chooseNext();
      notify(loaded ? `已装入 ${loaded} 票，本批货舱 ${state.cargo.length}/3。` : '货舱已满，先完成当前路线。', 4);
      return;
    }

    const order = getOrder(job.orderId);
    if (!order || order.status !== 'cargo') return;
    if (job.kind === 'ground' && order.type !== 'ground') return;
    if (job.kind === 'drone' && order.weight >= 5) return;

    order.status = 'delivered';
    state.cargo = state.cargo.filter((id) => id !== order.id);
    state.money += order.payout;
    state.deliveries += 1;

    if (job.kind === 'drone') {
      state.droneOrder = null;
      beginDroneReturn();
      notify(`投递成功，收入 ¥${order.payout}。无人机正在返航，抵达后会自动停靠并充电。`, 6);
    } else {
      notify(`投递成功，收入 ¥${order.payout}。`, 4);
    }

    chooseNext();
    if (state.deliveries === state.orders.length) {
      state.completePending = true;
      if (state.mode !== 'drone') finishShift();
    }
  }

  function finishShift() {
    state.phase = 'completed';
    state.mode = 'van';
    state.interaction = null;
    state.completePending = false;
    state.van.speed = 0;
  }

  function launchDrone() {
    const order = getOrder(state.selectedOrder);
    if (!order) return notify('货舱里没有可配送订单。');
    if (order.weight >= 5) return notify('重件超出无人机载重，只能用面包车送达。', 5);
    if (!vanIsParked()) return notify('请先松开油门并完全停稳，再释放无人机。', 4);
    if (state.droneOrder) return notify('无人机已经携带一件包裹，请先送达并收回。');
    if (state.drone.battery < DRONE_RETURN_BATTERY) return notify(`无人机电量低于 ${DRONE_RETURN_BATTERY}%，请先收回充电。`, 5);

    state.mode = 'drone';
    state.droneOrder = order.id;
    Object.assign(state.drone, {
      x: state.van.x,
      y: DRONE_DOCK_HEIGHT,
      z: state.van.z,
      vx: 0,
      vz: 0,
      returning: false,
      docked: false,
      phase: 'launching'
    });
    state.van.speed = 0;
    notify(`无人机载货起飞：${order.address}。先垂直爬升，再按 WASD 平移。`, 6);
  }

  function beginDroneReturn() {
    if (state.drone.docked) return;
    state.drone.returning = true;
    state.drone.vx = 0;
    state.drone.vz = 0;
    state.drone.phase = state.drone.y < DRONE_SAFE_HEIGHT - 0.25 ? 'climbing' : 'returning';
  }

  function recallDrone() {
    if (state.mode !== 'drone' || state.drone.docked) return;
    beginDroneReturn();
    notify('正在召回：无人机先保持安全高度，再飞回面包车上方垂直降落。', 5);
  }

  function interact() {
    if (state.phase !== 'active' || state.interaction) return;
    if (state.mode === 'drone') {
      const order = getOrder(state.droneOrder);
      if (!order) {
        recallDrone();
        return;
      }
      if (order.weight >= 5) return notify('重件超出无人机载重，必须用面包车交付。');
      const target = orderDroneTarget(order);
      if (distance2D(state.drone, target) >= 4.5) return notify('还未抵达目标：靠近橙色信标再停稳悬停。');
      if (state.drone.returning || state.drone.phase !== 'flying') return notify('请先完成起飞，或按 Q/R 取消本次投递并召回。');
      if (droneSpeed() > 0.8) return notify('无人机仍在高速移动，请松开方向键并低速悬停。');
      beginInteraction('drone', order.id);
      return;
    }

    if (atDepot() && vanIsStopped()) {
      beginInteraction('load');
      return;
    }

    const order = getOrder(state.selectedOrder);
    if (!order) return notify(state.cargo.length ? '请先在订单列表选择目标。' : '本批次已完成，请回配送站补货。');
    if (order.type === 'roof') return notify('楼顶订单必须用无人机送达；请到楼下停车区停稳后按 Q。');
    if (distance2D(state.van, order.ground) > 4.2) return notify('还没有停到收件区的橙色停车框附近。');
    if (!vanIsStopped()) return notify('请先低速停稳再装卸。');
    beginInteraction('ground', order.id);
  }

  function registerPenalty(kind) {
    if (state.collisionCooldown <= 0) {
      state.collisions += 1;
      state.money = Math.max(0, state.money - 4);
      state.collisionCooldown = 2.4;
      notify(`${kind}发生轻微碰撞，减速并扣除 ¥4（碰撞有冷却）。`, 5);
    }
  }

  function resolveStaticCollision(building) {
    const rightX = Math.cos(state.van.heading);
    const rightZ = -Math.sin(state.van.heading);
    const forwardX = Math.sin(state.van.heading);
    const forwardZ = Math.cos(state.van.heading);
    const axes = [[rightX, rightZ], [forwardX, forwardZ], [1, 0], [0, 1]];
    const deltaX = building.x - state.van.x;
    const deltaZ = building.z - state.van.z;
    let minimumOverlap = Infinity;
    let minimumX = 0;
    let minimumZ = 0;

    for (const [axisX, axisZ] of axes) {
      const vanRadius = (VAN_WIDTH / 2) * Math.abs(rightX * axisX + rightZ * axisZ)
        + (VAN_LENGTH / 2) * Math.abs(forwardX * axisX + forwardZ * axisZ);
      const buildingRadius = (building.width / 2) * Math.abs(axisX)
        + (building.depth / 2) * Math.abs(axisZ);
      const centerDistance = deltaX * axisX + deltaZ * axisZ;
      const overlap = vanRadius + buildingRadius - Math.abs(centerDistance);
      if (overlap <= 0) return;
      if (overlap < minimumOverlap) {
        minimumOverlap = overlap;
        const sign = centerDistance >= 0 ? 1 : -1;
        minimumX = axisX * sign;
        minimumZ = axisZ * sign;
      }
    }

    // minimumX/Z 指向建筑；推出车辆必须使用相反方向。
    state.van.x -= minimumX * (minimumOverlap + 0.015);
    state.van.z -= minimumZ * (minimumOverlap + 0.015);
    // 速度若与推出方向相反，说明车头正在顶入建筑。
    const impactSpeed = Math.abs(state.van.speed);
    const velocityIntoWall = (forwardX * state.van.speed * minimumX + forwardZ * state.van.speed * minimumZ) > 0;
    if (velocityIntoWall) state.van.speed *= -0.12;
    if (impactSpeed >= 0.8) registerPenalty('建筑');
  }

  function collideVanWithStaticWorld(previousSafePose) {
    // Narrow gaps can make one building's SAT push feed the van into its
    // neighbour. Iterate the whole world until a complete pass performs no
    // correction. Only the still-unstable final pass triggers pose fallback.
    let correctedOnFinalPass = false;
    for (let pass = 0; pass < 16; pass += 1) {
      let corrected = false;
      for (const building of CITY.buildings) {
        const beforeX = state.van.x;
        const beforeZ = state.van.z;
        resolveStaticCollision(building);
        corrected ||= beforeX !== state.van.x || beforeZ !== state.van.z;
      }
      if (!corrected) {
        correctedOnFinalPass = false;
        break;
      }
      correctedOnFinalPass = pass === 15;
    }

    if (correctedOnFinalPass) {
      state.van.x = previousSafePose.x;
      state.van.z = previousSafePose.z;
      state.van.heading = previousSafePose.heading;
      state.van.speed = 0;
    }

    const halfX = Math.abs(Math.cos(state.van.heading)) * VAN_WIDTH / 2
      + Math.abs(Math.sin(state.van.heading)) * VAN_LENGTH / 2;
    const halfZ = Math.abs(Math.sin(state.van.heading)) * VAN_WIDTH / 2
      + Math.abs(Math.cos(state.van.heading)) * VAN_LENGTH / 2;
    const clampedX = clamp(state.van.x, -WORLD_LIMIT + halfX, WORLD_LIMIT - halfX);
    const clampedZ = clamp(state.van.z, -WORLD_LIMIT + halfZ, WORLD_LIMIT - halfZ);
    if (clampedX !== state.van.x || clampedZ !== state.van.z) {
      const hitSpeed = Math.abs(state.van.speed);
      state.van.x = clampedX;
      state.van.z = clampedZ;
      state.van.speed = 0;
      if (hitSpeed >= 0.8) registerPenalty('边界');
    }
  }

  function distanceToVanSegment(point) {
    const forwardX = Math.sin(state.van.heading);
    const forwardZ = Math.cos(state.van.heading);
    const segmentX = forwardX * VAN_LENGTH * 0.78;
    const segmentZ = forwardZ * VAN_LENGTH * 0.78;
    const pointX = point.x - state.van.x;
    const pointZ = point.z - state.van.z;
    const segmentLengthSq = segmentX * segmentX + segmentZ * segmentZ;
    const ratio = clamp((pointX * segmentX + pointZ * segmentZ) / segmentLengthSq, 0, 1);
    return Math.hypot(pointX - segmentX * ratio, pointZ - segmentZ * ratio);
  }

  function collideVanWithTraffic() {
    if (state.mode !== 'van' || state.interaction) return;
    for (const vehicle of state.traffic) {
      // Use the sum of the two body half-widths as the hard contact radius.
      // The wider old sensor stopped the hero van while it was still visibly
      // clear of traffic (and could mask ordinary acceleration QA).
      if (distanceToVanSegment(vehicle) < 1.15 + 0.45) {
        state.van.speed = 0;
        registerPenalty('道路车辆');
        return;
      }
    }
  }

  function stepVan(dt) {
    const throttle = Number(input.forward) - Number(input.back);
    const steering = Number(input.left) - Number(input.right);
    const maximumSpeed = 13.5;
    if (throttle > 0) state.van.speed += 8.5 * dt;
    else if (throttle < 0) state.van.speed -= 10.5 * dt;
    else state.van.speed *= Math.pow(0.985, dt * 60);
    if (input.brake) state.van.speed *= Math.pow(0.76, dt * 60);
    if (input.boost && state.mode === 'drone') state.van.speed *= 1 + dt * 0.28;
    state.van.speed = clamp(state.van.speed, -4.5, maximumSpeed);

    if (Math.abs(state.van.speed) > 0.12) {
      const direction = state.van.speed >= 0 ? 1 : -1;
      state.van.heading += steering * direction * (0.72 + Math.min(Math.abs(state.van.speed) / 6, 0.9)) * dt;
    }
    if (Math.abs(state.van.speed) < 0.025) state.van.speed = 0;
    state.van.x += Math.sin(state.van.heading) * state.van.speed * dt;
    state.van.z += Math.cos(state.van.heading) * state.van.speed * dt;
  }

  function stepReturningDrone(dt) {
    const drone = state.drone;

    if (drone.phase === 'climbing') {
      drone.y = Math.min(DRONE_SAFE_HEIGHT, drone.y + 4.2 * dt);
      if (drone.y >= DRONE_SAFE_HEIGHT - 0.01) drone.phase = 'returning';
      return;
    }

    if (drone.phase === 'returning') {
      const deltaX = state.van.x - drone.x;
      const deltaZ = state.van.z - drone.z;
      const distance = Math.hypot(deltaX, deltaZ);
      if (distance < 0.2) {
        drone.x = state.van.x;
        drone.z = state.van.z;
        drone.phase = 'landing';
      } else {
        const amount = Math.min(distance, 7.5 * dt);
        drone.x += deltaX / distance * amount;
        drone.z += deltaZ / distance * amount;
        drone.vx = deltaX / distance * 7.5;
        drone.vz = deltaZ / distance * 7.5;
      }
      return;
    }

    drone.x = state.van.x;
    drone.z = state.van.z;
    drone.vx = 0;
    drone.vz = 0;
    drone.y = Math.max(DRONE_DOCK_HEIGHT, drone.y - 2.6 * dt);
    if (drone.y <= DRONE_DOCK_HEIGHT + 0.01) {
      drone.y = DRONE_DOCK_HEIGHT;
      drone.docked = true;
      drone.returning = false;
      drone.phase = 'docked';
      state.mode = 'van';
      state.droneOrder = null;
      notify('无人机已垂直停回车顶，正在自动充电。', 4);
      if (state.completePending) finishShift();
    }
  }

  function stepDrone(dt) {
    const drone = state.drone;
    if (drone.docked) {
      drone.battery = Math.min(100, drone.battery + DRONE_CHARGE_RATE * dt);
      drone.x = state.van.x;
      drone.y = DRONE_DOCK_HEIGHT;
      drone.z = state.van.z;
      drone.vx = 0;
      drone.vz = 0;
      return;
    }

    drone.battery = Math.max(0, drone.battery - (input.boost ? 4.1 : 2.5) * dt);
    const outsideRange = distance2D(drone, state.van) > DRONE_RANGE;
    if ((drone.battery <= DRONE_RETURN_BATTERY || outsideRange) && !drone.returning) {
      beginDroneReturn();
      notify(outsideRange ? '超出车辆 50 米作业范围，无人机已自动返航。' : '电量偏低，无人机已自动返航。', 5);
    }

    if (drone.returning) {
      stepReturningDrone(dt);
      return;
    }

    if (drone.phase === 'launching') {
      drone.vx = 0;
      drone.vz = 0;
      drone.y = Math.min(DRONE_SAFE_HEIGHT, drone.y + 4.2 * dt);
      if (drone.y >= DRONE_SAFE_HEIGHT - 0.01) drone.phase = 'flying';
      return;
    }

    const flightSpeed = input.boost ? 14 : 8;
    const desiredX = (Number(input.right) - Number(input.left)) * flightSpeed;
    const desiredZ = (Number(input.back) - Number(input.forward)) * flightSpeed;
    const response = 1 - Math.exp(-4.5 * dt);
    drone.vx += (desiredX - drone.vx) * response;
    drone.vz += (desiredZ - drone.vz) * response;
    drone.x += drone.vx * dt;
    drone.z += drone.vz * dt;
    if (drone.x < -WORLD_LIMIT || drone.x > WORLD_LIMIT || drone.z < -WORLD_LIMIT || drone.z > WORLD_LIMIT) {
      drone.x = clamp(drone.x, -WORLD_LIMIT, WORLD_LIMIT);
      drone.z = clamp(drone.z, -WORLD_LIMIT, WORLD_LIMIT);
      beginDroneReturn();
      notify('接近城市边界，无人机已自动返航。', 4);
    }
  }

  function stepTraffic(dt) {
    for (let routeIndex = 0; routeIndex < TRAFFIC_ROUTES.length; routeIndex += 1) {
      const route = TRAFFIC_ROUTES[routeIndex];
      const vehicle = state.traffic[routeIndex];
      let progress = routeProgress.get(route.id);
      const sample = pointAlongRoute(route, progress);
      let direction = routeDirections.get(route.id);

      const previousProgress = progress;
      const lookAheadProgress = route.pingPong
        ? clamp(progress + direction * 0.012, 0, 1)
        : (progress + 0.012) % 1;
      const lookAhead = pointAlongRoute(route, lookAheadProgress);
      const turnDelta = Math.abs(Math.atan2(
        Math.sin(lookAhead.heading - sample.heading),
        Math.cos(lookAhead.heading - sample.heading)
      ));
      const turnSpeedFactor = clamp(1 - turnDelta / Math.PI * 0.55, 0.45, 1);
      const effectiveSpeed = route.speed * turnSpeedFactor;
      if (route.pingPong) {
        progress += direction * effectiveSpeed * dt / sample.totalLength;
        if (progress >= 1) {
          progress = 1;
          direction = -1;
        } else if (progress <= 0) {
          progress = 0;
          direction = 1;
        }
      } else {
        progress = (progress + effectiveSpeed * dt / sample.totalLength) % 1;
      }
      const wrappedProgress = progress < previousProgress && !route.pingPong;
      const effectiveProgress = wrappedProgress ? 0 : progress;
      const nextSample = pointAlongRoute(route, effectiveProgress);
      const movementX = nextSample.x - sample.x;
      const movementZ = nextSample.z - sample.z;
      // Closed routes advance through a smooth sampled arc. The car never
      // jumps backward at a segment boundary or slides sideways on a turn.
      const movementDistance = Math.hypot(movementX, movementZ);
      if (movementDistance > 0.00001) {
        const movementHeading = Math.atan2(movementX, movementZ);
        vehicle.heading = approachAngle(vehicle.heading, movementHeading, 2.4 * dt);
        vehicle.x += movementX;
        vehicle.z += movementZ;
      }
      vehicle.speed = effectiveSpeed;
      routeProgress.set(route.id, progress);
      routeDirections.set(route.id, direction);
    }
  }

  function rescueVan() {
    if (state.mode === 'drone' && !state.drone.docked) {
      notify('无人机仍在空中，面包车会保持原位；请先召回并停靠后再救援。', 6);
      return;
    }
    state.interaction = null;
    state.van.speed = 0;
    const vertical = CITY.roadCenters.reduce((best, road) => Math.abs(road - state.van.x) < Math.abs(best - state.van.x) ? road : best);
    const horizontal = CITY.roadCenters.reduce((best, road) => Math.abs(road - state.van.z) < Math.abs(best - state.van.z) ? road : best);
    if (Math.abs(vertical - state.van.x) <= Math.abs(horizontal - state.van.z)) {
      state.van.x = vertical;
      state.van.heading = state.van.z <= vertical ? 0 : Math.PI;
    } else {
      state.van.z = horizontal;
      state.van.heading = state.van.x <= horizontal ? Math.PI / 2 : -Math.PI / 2;
    }
    state.van.x = clamp(state.van.x, -WORLD_LIMIT + 2.1, WORLD_LIMIT - 2.1);
    state.van.z = clamp(state.van.z, -WORLD_LIMIT + 2.1, WORLD_LIMIT - 2.1);
    state.rescues += 1;
    notify('已回到最近安全道路；本次救援已记录，不增加收入。', 5);
  }

  function step(dt) {
    if (state.phase !== 'active') return;
    const safeDelta = clamp(dt, 0, 0.05);
    state.elapsed += safeDelta;
    state.collisionCooldown = Math.max(0, state.collisionCooldown - safeDelta);

    if (state.interaction) {
      state.interaction.elapsed += safeDelta;
      if (!interactionIsStillValid(state.interaction)) {
        state.interaction = null;
        notify('装卸已取消：车辆或无人机必须留在目标范围并保持低速。', 5);
      } else if (state.interaction.elapsed >= state.interaction.duration) {
        const completedJob = state.interaction;
        state.interaction = null;
        finishInteraction(completedJob);
      }
    } else if (state.mode === 'van') {
      const previousSafePose = { ...state.van };
      stepVan(safeDelta);
      collideVanWithStaticWorld(previousSafePose);
    } else {
      state.van.speed = 0;
    }

    if (!state.interaction) stepDrone(safeDelta);
    stepTraffic(safeDelta);
    collideVanWithTraffic();
    if (state.messageUntil > 0 && state.elapsed > state.messageUntil && !state.interaction) state.messageUntil = 0;
  }

  function action(name, optionalArgument) {
    if (name === 'restart') {
      state = freshState();
      input = emptyInput();
      for (const route of TRAFFIC_ROUTES) {
        routeProgress.set(route.id, route.progress);
        routeDirections.set(route.id, route.direction ?? 1);
      }
      return;
    }
    if (name === 'mute') {
      state.muted = !state.muted;
      return;
    }
    if (name === 'start') {
      if (state.phase === 'ready') {
        state.phase = 'active';
        notify('欢迎上班！在黄色站牌旁按 E 装入第一批 3 票。', 7);
      }
      return;
    }
    if (name === 'pause') {
      if (state.phase === 'active') {
        state.phase = 'paused';
        input = emptyInput();
      }
      return;
    }
    if (name === 'resume') {
      if (state.phase === 'paused') state.phase = 'active';
      return;
    }
    if (name === 'rescue' && state.phase === 'active') {
      rescueVan();
      return;
    }
    if (name === 'camera' && (state.phase === 'active' || state.phase === 'paused')) {
      state.camera = state.camera === 'follow' ? 'overhead' : 'follow';
      return;
    }
    if (state.phase !== 'active' || state.interaction) return;

    switch (name) {
      case 'interact':
        interact();
        break;
      case 'drone':
        if (state.mode === 'drone') recallDrone();
        else launchDrone();
        break;
      case 'launch':
        launchDrone();
        break;
      case 'recall':
        recallDrone();
        break;
      case 'switch': {
        const candidates = state.cargo.filter((id) => id !== state.droneOrder);
        if (!candidates.length) return notify('货舱里没有可选订单。');
        const currentIndex = candidates.indexOf(state.selectedOrder);
        state.selectedOrder = candidates[(currentIndex + 1) % candidates.length];
        notify(`已选择 ${state.selectedOrder}。`);
        break;
      }
      case 'select':
        if (state.cargo.includes(optionalArgument) && optionalArgument !== state.droneOrder) {
          state.selectedOrder = optionalArgument;
          notify(`已选择 ${optionalArgument}。`);
        }
        break;
      default:
        break;
    }
  }

  function snapshot() {
    return {
      phase: state.phase,
      mode: state.mode,
      elapsed: state.elapsed,
      money: state.money,
      deliveries: state.deliveries,
      collisions: state.collisions,
      rescues: state.rescues,
      camera: state.camera,
      muted: state.muted,
      van: clone(state.van),
      drone: clone(state.drone),
      selectedOrder: state.selectedOrder,
      cargo: [...state.cargo],
      droneOrder: state.droneOrder,
      orders: state.orders.map((order) => clone(order)),
      depot: clone(CITY.depot),
      traffic: state.traffic.map((vehicle) => clone(vehicle)),
      message: state.messageUntil > 0 || state.interaction ? state.message : '',
      hint: contextHint(),
      interaction: state.interaction ? clone(state.interaction) : null
    };
  }

  return {
    step,
    setInput(nextInput) {
      input = { ...emptyInput(), ...nextInput };
    },
    action,
    snapshot
  };
}
