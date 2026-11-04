import * as THREE from 'three';
import { createGame, CITY } from './simulation.js';
import { World } from './world.js';
import './style.css';

const $ = (selector) => document.querySelector(selector);
const game = createGame();

// 所有错误面板和加载生命周期状态都先初始化；WebGL 构造失败时 catch
// 也必须能够安全调用 showFatal。
let renderer = null;
let world = null;
let running = false;
let animationFrame = 0;
let lastFrame = 0;
let worldTime = 0;
let loadAttemptId = 0;
let fatal = false;
let audioContext = null;
let engineOscillator = null;
let engineGain = null;
let lastQaWrite = 0;
let routeFolded = false;

try {
  const webglRenderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  if (!webglRenderer.getContext()) throw new Error('浏览器没有返回 WebGL 上下文');
  renderer = webglRenderer;
} catch (error) {
  showFatal('无法启动 3D 画面', `${error.message}。请确认浏览器已开启硬件加速，然后重试。`);
}

if (renderer) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  $('#viewport').appendChild(renderer.domElement);

  try {
    world = new World(renderer);
  } catch (error) {
    showFatal('无法创建城市画面', `${error.message}。请刷新页面后重试。`);
  }
}

const keys = new Set();
const keyMap = {
  KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'boost'
};
const touchInput = { forward: false, back: false, left: false, right: false, boost: false, brake: false };
const heldInput = { forward: false, back: false, left: false, right: false, boost: false, brake: false };

function showFatal(title, message) {
  fatal = true;
  loadAttemptId += 1;
  stopLoop();
  $('#loading').classList.remove('hidden');
  $('#loading').classList.add('visible');
  $('#load-copy').textContent = `${title}：${message}`;
  $('#load-bar').style.width = '100%'; $('#load-bar').style.background = '#d45c4e';
  $('#retry-load').classList.remove('hidden');
}

function stopLoop() {
  running = false;
  if (animationFrame) cancelAnimationFrame(animationFrame);
  animationFrame = 0;
}

async function loadGame() {
  if (!world) return;
  stopLoop();
  clearInput();
  fatal = false;
  worldTime = 0;
  const attemptId = ++loadAttemptId;
  $('#loading').classList.remove('hidden'); $('#loading').classList.add('visible');
  $('#retry-load').classList.add('hidden');
  $('#load-bar').style.width = '0%';
  $('#load-bar').style.background = '';
  $('#load-copy').textContent = '正在装订城市资产…';
  try {
    await world.load((ratio, completed, total) => {
      if (attemptId !== loadAttemptId || fatal) return;
      $('#load-bar').style.width = `${Math.round(ratio * 100)}%`;
      $('#load-copy').textContent = `正在装订城市资产… ${completed}/${total}`;
    });
    if (attemptId !== loadAttemptId || fatal) return;
    fatal = false;
    $('#load-copy').textContent = '城市已准备就绪';
    $('#loading').classList.add('hidden');
    $('#start').classList.remove('hidden');
    bindUiOnce();
    startLoop();
  } catch (error) {
    if (attemptId === loadAttemptId) {
      showFatal('素材加载失败', `${error.message}。点击重试会重新读取站内 GLB 资源。`);
    }
  }
}

function startLoop() {
  if (running || fatal || !world) return;
  running = true;
  lastFrame = performance.now();
  animationFrame = requestAnimationFrame(frame);
}

function frame(now) {
  animationFrame = 0;
  if (!running || fatal || !world) return;
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now; worldTime += dt;
  const state = game.snapshot();
  if (state.phase === 'active') {
    for (const name of Object.keys(heldInput)) heldInput[name] = touchInput[name];
    heldInput.forward = touchInput.forward || keys.has('KeyW') || keys.has('ArrowUp');
    heldInput.back = touchInput.back || keys.has('KeyS') || keys.has('ArrowDown');
    heldInput.left = touchInput.left || keys.has('KeyA') || keys.has('ArrowLeft');
    heldInput.right = touchInput.right || keys.has('KeyD') || keys.has('ArrowRight');
    heldInput.boost = state.mode === 'drone' && (touchInput.boost || touchInput.brake || keys.has('Space'));
    heldInput.brake = state.mode === 'van' && (touchInput.brake || keys.has('Space'));
    game.setInput(heldInput);
    game.step(dt);
  } else {
    game.setInput({});
  }
  const next = game.snapshot();
  world.update(next, dt, worldTime);
  renderer.render(world.scene, world.camera);
  updateHud(next);
  updateAudio(next);
  if (new URLSearchParams(location.search).has('qa')) writeQa(next, now);
  if (running && !fatal) animationFrame = requestAnimationFrame(frame);
}

function setKey(code, down) {
  if (code === 'Escape') {
    if (down) togglePause();
    return;
  }
  const name = keyMap[code];
  if (name) {
    if (down) keys.add(code); else keys.delete(code);
  }
  if (!down) return;
  if (code === 'KeyE') { initAudio(); game.action('interact'); }
  if (code === 'KeyQ') {
    initAudio();
    game.action('drone');
  }
  if (code === 'KeyR') { initAudio(); game.action('recall'); }
  if (code === 'KeyC') game.action('camera');
}

function clearInput() {
  keys.clear();
  for (const name of Object.keys(touchInput)) touchInput[name] = false;
  for (const name of Object.keys(heldInput)) heldInput[name] = false;
}

function togglePause() {
  const state = game.snapshot();
  if (state.phase === 'active') game.action('pause');
  else if (state.phase === 'paused') game.action('resume');
  clearInput();
}

function writeQa(state, now) {
  if (now - lastQaWrite < 200) return;
  lastQaWrite = now;
  const node = document.querySelector('#game');
  node.dataset.qaState = JSON.stringify({
    ...state,
    renderer: {
      loadedModels: world?.loadedCount || 0,
      failed: world?.failed || [],
      ...world?.getQaStats()
    }
  });
}

let uiBound = false;
function bindUiOnce() {
  if (uiBound) return; uiBound = true;
  $('#start-button').addEventListener('click', () => { initAudio(); game.action('start'); $('#start').classList.add('hidden'); showHud(true); });
  $('#pause-button').addEventListener('click', togglePause);
  $('#resume-button').addEventListener('click', togglePause);
  $('#camera-button').addEventListener('click', () => game.action('camera'));
  $('#sound-button').addEventListener('click', () => { initAudio(); game.action('mute'); updateAudio(game.snapshot()); });
  $('#route-toggle').addEventListener('click', () => { routeFolded = !routeFolded; $('#route-card').classList.toggle('folded', routeFolded); });
  $('#orders-toggle').addEventListener('click', () => {
    const collapsed = $('#orders-panel').classList.toggle('collapsed');
    $('#orders-toggle').setAttribute('aria-expanded', String(!collapsed));
    $('#orders-toggle').setAttribute('title', collapsed ? '展开订单' : '折叠订单');
    $('#orders-toggle b').textContent = collapsed ? '+' : '−';
  });
  $('#screen-controls-toggle').addEventListener('click', () => $('#controls').classList.toggle('expanded'));
  const mobileLayout = window.matchMedia('(max-width: 760px)');
  $('#controls').classList.toggle('expanded', mobileLayout.matches);
  $('#orders-panel').classList.toggle('collapsed', mobileLayout.matches);
  const ordersCollapsed = $('#orders-panel').classList.contains('collapsed');
  $('#orders-toggle').setAttribute('aria-expanded', String(!ordersCollapsed));
  $('#orders-toggle').setAttribute('title', ordersCollapsed ? '展开订单' : '折叠订单');
  $('#orders-toggle b').textContent = ordersCollapsed ? '+' : '−';
  const touchBrakeBoost = $('#touch-brake-boost');
  const setBrakeBoost = (value) => {
    const state = game.snapshot();
    touchInput.boost = value && state.mode === 'drone';
    touchInput.brake = value && state.mode === 'van';
  };
  touchBrakeBoost.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    setBrakeBoost(true);
    touchBrakeBoost.setPointerCapture(event.pointerId);
  });
  touchBrakeBoost.addEventListener('pointerup', () => setBrakeBoost(false));
  touchBrakeBoost.addEventListener('pointercancel', () => setBrakeBoost(false));
  touchBrakeBoost.addEventListener('pointerleave', () => setBrakeBoost(false));
  $('#rescue-button').addEventListener('click', () => {
    // 暂停状态先恢复 active，确保救援按钮不会成为无效按钮。
    if (game.snapshot().phase === 'paused') game.action('resume');
    game.action('rescue');
    clearInput();
  });
  $('#restart-button').addEventListener('click', restart);
  $('#restart-pause').addEventListener('click', restart);
  $('#touch-interact').addEventListener('click', () => { initAudio(); game.action('interact'); });
  $('#touch-drone').addEventListener('click', () => { initAudio(); game.action('drone'); });
  $('#touch-recall').addEventListener('click', () => { initAudio(); game.action('recall'); });
  for (const button of document.querySelectorAll('[data-control]')) {
    const name = button.dataset.control;
    const set = (value) => { touchInput[name] = value; };
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      set(true);
      button.setPointerCapture(event.pointerId);
    });
    button.addEventListener('pointerup', () => set(false));
    button.addEventListener('pointercancel', () => set(false));
    button.addEventListener('pointerleave', () => set(false));
  }
  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    setKey(event.code, true);
  }, { passive: false });
  window.addEventListener('keyup', (event) => setKey(event.code, false));
  window.addEventListener('blur', () => { clearInput(); if (game.snapshot().phase === 'active') game.action('pause'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearInput(); if (game.snapshot().phase === 'active') game.action('pause'); } });
}

function showHud(show) {
  for (const id of ['#hud', '#orders-panel', '#minimap-panel', '#route-card', '#controls']) $(id).classList.toggle('hidden', !show);
}

function restart() {
  game.action('restart'); clearInput(); $('#pause').classList.add('hidden'); $('#complete').classList.add('hidden'); $('#start').classList.add('hidden');
  game.action('start'); showHud(true);
}

function updateHud(state) {
  if (state.phase === 'ready') return;
  const minutes = Math.floor(state.elapsed / 60).toString().padStart(2, '0');
  const seconds = Math.floor(state.elapsed % 60).toString().padStart(2, '0');
  $('#time').textContent = `${minutes}:${seconds}`; $('#delivery-count').textContent = `${state.deliveries} / 6`; $('#money').textContent = `¥${state.money}`;
  $('#cargo-count').textContent = `货舱 ${state.cargo.length}/3`;
  $('#sound-button').textContent = state.muted ? '静音' : '声音';
  $('#pause-button').textContent = state.phase === 'paused' ? '继续' : '暂停';
  $('#route-card').classList.toggle('folded', routeFolded);
  renderOrders(state);
  const selected = state.orders.find((order) => order.id === (state.mode === 'drone' ? state.droneOrder : state.selectedOrder));
  const droneReturning = state.mode === 'drone' && state.drone.returning;
  const target = droneReturning
    ? state.van
    : selected
      ? (state.mode === 'drone' && selected.type === 'roof' ? selected.roof : selected.ground)
      : CITY.depot;
  const dronePhaseLabel = state.drone.returning ? ({
    climbing: '爬升', returning: '水平返航', landing: '降落', docked: '停靠'
  }[state.drone.phase] ?? '返航') : null;
  $('#route-title').textContent = droneReturning
    ? `召回 · ${dronePhaseLabel ?? '返航'}`
    : selected ? `${selected.id} · ${selected.address}` : '配送站';
  $('#route-kicker').textContent = droneReturning ? '返航导航' : state.mode === 'drone' ? '无人机导航' : selected ? '下一票' : '返站补货';
  const distance = target ? Math.round(Math.hypot(target.x - (state.mode === 'drone' ? state.drone.x : state.van.x), target.z - (state.mode === 'drone' ? state.drone.z : state.van.z))) : 0;
  const routeHint = state.mode === 'drone'
    ? ({
        launching: '正在垂直升空',
        climbing: '正在爬升至安全高度',
        returning: '正在返航',
        landing: '正在垂直降落'
      }[state.drone.phase] ?? (Math.hypot(state.drone.vx, state.drone.vz) < 0.8 ? '松开方向键保持悬停' : '朝橙色信标飞行'))
    : state.message ? '沿道路前往' : (state.hint || '沿道路前往');
  $('#route-instruction').textContent = distance ? `距目标约 ${distance} 米 · ${routeHint}` : (state.hint || '回站按 E 装货');
  const modeLabel = state.mode === 'drone' ? (dronePhaseLabel ? `无人机 · ${dronePhaseLabel}` : '无人机 · 飞行') : '驾驶';
  const speedKmh = Math.round(Math.abs(state.mode === 'drone' ? Math.hypot(state.drone.vx, state.drone.vz) : state.van.speed) * 3.6);
  $('#drive-status').textContent = `${modeLabel} · ${speedKmh} km/h`;
  $('#touch-brake-boost').textContent = state.mode === 'drone' ? '加速' : '手刹';
  $('#touch-brake-boost').setAttribute('aria-label', state.mode === 'drone' ? '无人机加速' : '车辆手刹');
  $('#drone-battery').textContent = state.drone.docked
    ? `停靠充电 ${Math.round(state.drone.battery)}%`
    : state.drone.returning
      ? `返航 ${Math.round(state.drone.battery)}%`
      : `飞行 ${Math.round(state.drone.battery)}%`;
  $('#message').textContent = state.message || state.hint;
  $('#message').classList.toggle('hidden', !state.message && !state.hint);
  $('#action-progress').classList.toggle('hidden', !state.interaction);
  drawMinimap(state, target);
  if (state.phase === 'paused') $('#pause').classList.remove('hidden'); else $('#pause').classList.add('hidden');
  if (state.phase === 'completed') {
    $('#complete').classList.remove('hidden');
    $('#result-time').textContent = `${minutes}:${seconds}`; $('#result-money').textContent = `¥${state.money}`;
    $('#result-collisions').textContent = state.collisions; $('#result-rescues').textContent = state.rescues;
    $('#result-summary').textContent = `六个地址全部签收，营业用时 ${minutes}:${seconds}。${state.rescues ? `本班进行了 ${state.rescues} 次道路救援。` : '路线保持顺畅。'}`;
  }
}

let orderUiSignature = '';

function renderOrders(state) {
  const list = $('#order-list');
  // This one combined signature is both calculated and compared unchanged.
  // A steady frame returns before touching any button DOM.
  const signature = JSON.stringify([
    state.orders.map((order) => [order.id, order.status, order.address, order.payout]),
    state.selectedOrder,
    state.droneOrder,
    state.cargo
  ]);
  if (signature === orderUiSignature && list.children.length === state.orders.length) return;

  if (!list.children.length) {
    for (const order of state.orders) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'order';
      button.dataset.orderId = order.id;
      button.innerHTML = '<span class="order-head"><b></b><em></em></span><small></small>';
      button.addEventListener('click', () => game.action('select', order.id));
      list.appendChild(button);
    }
  }

  for (const button of list.querySelectorAll('.order')) {
    const order = state.orders.find((item) => item.id === button.dataset.orderId);
    if (!order) continue;
    const label = order.weight >= 5 ? '重件' : order.type === 'roof' ? '轻件' : '地面';
    const title = button.querySelector('b');
    const badge = button.querySelector('em');
    const detail = button.querySelector('small');
    if (title.textContent !== `${order.id} · ${order.label}`) title.textContent = `${order.id} · ${order.label}`;
    if (badge.textContent !== label) badge.textContent = label;
    const detailText = order.status === 'delivered' ? `已签收 · ¥${order.payout}` : order.address;
    if (detail.textContent !== detailText) detail.textContent = detailText;
    button.classList.toggle('selected', order.id === state.selectedOrder);
    button.classList.toggle('delivered', order.status === 'delivered');
    button.disabled = !state.cargo.includes(order.id) || order.id === state.droneOrder;
  }
  orderUiSignature = signature;
}

function drawMinimap(state, target) {
  const canvas = $('#minimap'), ctx = canvas.getContext('2d'), size = canvas.width, scale = size / 130;
  const px = (x) => (x + 65) * scale; const pz = (z) => (z + 65) * scale;
  ctx.clearRect(0, 0, size, size); ctx.fillStyle = '#dce9df'; ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#6d8490';
  for (const center of ROAD_CENTERS) { ctx.fillRect(px(center) - 4 * scale, 0, 8 * scale, size); ctx.fillRect(0, pz(center) - 4 * scale, size, 8 * scale); }
  ctx.fillStyle = '#a7b9b0';
  for (const building of CITY.buildings) ctx.fillRect(px(building.x - building.width / 2), pz(building.z - building.depth / 2), building.width * scale, building.depth * scale);
  ctx.fillStyle = '#2d5261'; ctx.fillRect(px(CITY.depot.x) - 3, pz(CITY.depot.z) - 3, 6, 6);
  ctx.fillStyle = '#768b95';
  for (const vehicle of state.traffic) { ctx.fillRect(px(vehicle.x) - 2, pz(vehicle.z) - 2, 4, 4); }
  if (target) { ctx.fillStyle = '#ff6d2d'; ctx.beginPath(); ctx.arc(px(target.x), pz(target.z), 5, 0, Math.PI * 2); ctx.fill(); }
  if (state.mode === 'drone' && !state.drone.docked) {
    ctx.fillStyle = '#9a65c7'; ctx.beginPath(); ctx.arc(px(state.van.x), pz(state.van.z), 3, 0, Math.PI * 2); ctx.fill();
  }
  const agent = state.mode === 'drone' ? state.drone : state.van;
  ctx.fillStyle = state.mode === 'drone' ? '#9a65c7' : '#f3b53e'; ctx.beginPath(); ctx.arc(px(agent.x), pz(agent.z), 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px(agent.x), pz(agent.z), 4.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#274852'; ctx.font = '700 11px system-ui'; ctx.fillText('N', 8, 16);
}
const ROAD_CENTERS = CITY.roadCenters;

function initAudio() {
  if (audioContext) return;
  try {
    audioContext = new AudioContext();
    engineGain = audioContext.createGain(); engineGain.gain.value = 0; engineGain.connect(audioContext.destination);
    engineOscillator = audioContext.createOscillator(); engineOscillator.type = 'sawtooth'; engineOscillator.frequency.value = 72; engineOscillator.connect(engineGain); engineOscillator.start();
  } catch { audioContext = null; }
}
function updateAudio(state) {
  if (!audioContext) return;
  const now = audioContext.currentTime; const muted = state.muted;
  engineGain.gain.setTargetAtTime(muted ? 0 : state.phase === 'active' ? (state.mode === 'drone' ? .018 : .025 + Math.abs(state.van.speed) * .001) : 0, now, .08);
  engineOscillator.frequency.setTargetAtTime(state.mode === 'drone' ? 115 : 68 + Math.abs(state.van.speed) * 5, now, .1);
}
function feedbackSound(kind) {
  if (!audioContext || game.snapshot().muted) return;
  const osc = audioContext.createOscillator(), gain = audioContext.createGain(), now = audioContext.currentTime;
  osc.type = 'sine'; osc.frequency.setValueAtTime(kind === 'deliver' ? 660 : 420, now); osc.frequency.exponentialRampToValueAtTime(kind === 'deliver' ? 980 : 260, now + .13); gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(.05, now + .01); gain.gain.exponentialRampToValueAtTime(.0001, now + .18); osc.connect(gain).connect(audioContext.destination); osc.start(now); osc.stop(now + .2);
}

// 只在用户第一次点击/按键后创建音频，符合浏览器自动播放策略。
// 小地图也以真实道路中心和建筑碰撞布局为数据源，不使用装饰性圆形替代。

window.__cityCourier = {
  getState: () => game.snapshot()
};
window.addEventListener('resize', () => world?.resize(window.innerWidth, window.innerHeight));
window.addEventListener('error', (event) => { if (fatal || !world) showFatal('运行错误', event.message); });

if (world) {
  world.resize(window.innerWidth, window.innerHeight);
  $('#retry-load').addEventListener('click', loadGame);
  loadGame();
} else {
  $('#retry-load').classList.add('hidden');
}
