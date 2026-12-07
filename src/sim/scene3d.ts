import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  TruckState,
  computeRoadCurvature,
} from './physics';
import { getTruckById } from './trucks';

export interface Scene3DOptions {
  wiperPhase: number;
  shakeIntensity: number;
  timeSec: number;
  headYawDeg: number;
  headPitchDeg: number;
}

const ROAD_HALF_WIDTH = 6.2;
const SKIRT_OUTER_WIDTH = 95;
const ROAD_SEGMENTS = 68;
const ROAD_SPAN_M = 280;
const ROAD_BACK_M = 36;
const LANE_HALF_WIDTH_M = 4.55;

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _camForward = new THREE.Vector3();
const _camLeft = new THREE.Vector3();
const _camUp = new THREE.Vector3(0, 1, 0);
const _camTarget = new THREE.Vector3();

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createAsphaltTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#242932';
  ctx.fillRect(0, 0, 512, 512);

  const lanes = [0.19, 0.5, 0.81];
  for (const lx of lanes) {
    const cx = lx * 512;
    const g = ctx.createLinearGradient(cx - 48, 0, cx + 48, 0);
    g.addColorStop(0, 'rgba(15,18,24,0)');
    g.addColorStop(0.5, 'rgba(12,15,20,0.34)');
    g.addColorStop(1, 'rgba(15,18,24,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 48, 0, 96, 512);
  }

  for (let i = 0; i < 6500; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137 + Math.floor(i / 7) * 19) % 512;
    const v = 30 + ((i * 29) % 34);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(14, 0, 12, 512);
  ctx.fillRect(486, 0, 12, 512);

  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? '#dc2626' : '#f1f5f9';
    ctx.fillRect(0, y, 10, 64);
    ctx.fillRect(502, y, 10, 64);
  }

  ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
  for (let y = 20; y < 512; y += 128) {
    ctx.fillRect(168, y, 8, 72);
    ctx.fillRect(336, y, 8, 72);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createTerrainTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b2b1f';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2400; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const g = 34 + ((i * 17) % 24);
    ctx.fillStyle = `rgb(${Math.round(g * 0.65)}, ${g + 10}, ${Math.round(g * 0.7)})`;
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(4, maxAniso);
  return tex;
}

function createLeatherTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1b222c';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) {
    const x = (i * 41) % 128;
    const y = (i * 83) % 128;
    const v = 22 + (i % 16);
    ctx.fillStyle = `rgb(${v},${v + 5},${v + 12})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

// Analytical integral of computeRoadSlope(z) matching ±8.4% physics hills
function roadElevation(z: number): number {
  return (
    -(0.056 / 0.0034) * Math.cos(z * 0.0034 + 0.45) -
    (0.028 / 0.0014) * Math.cos(z * 0.0014)
  );
}

function roadCenterAt(worldZ: number, baseDist: number, baseCurve: number): { x: number; y: number } {
  const relZ = worldZ - baseDist;
  const curveAvg = (computeRoadCurvature(baseDist + relZ * 0.5) + baseCurve) * 0.5;
  const x = curveAvg * relZ * Math.abs(relZ) * 0.0022;
  const y = roadElevation(worldZ) - roadElevation(baseDist);
  return { x, y };
}

interface InteriorCabRig {
  root: THREE.Group;
  cabSuspension: THREE.Group;
  headlightBeam: THREE.SpotLight;
  wiperLeft: THREE.Mesh;
  wiperRight: THREE.Mesh;
  steerWheelGroup: THREE.Group;
  turnStalkGroup: THREE.Group;
  leftMirrorGlass: THREE.Mesh;
  rightMirrorGlass: THREE.Mesh;
  leftMirrorMat: THREE.MeshBasicMaterial;
  rightMirrorMat: THREE.MeshBasicMaterial;
  cabPaintMat: THREE.MeshPhysicalMaterial;
  accentMat: THREE.MeshStandardMaterial;
  dashCanvas: HTMLCanvasElement;
  dashCtx: CanvasRenderingContext2D;
  dashTex: THREE.CanvasTexture;
  gpsCanvas: HTMLCanvasElement;
  gpsCtx: CanvasRenderingContext2D;
  gpsTex: THREE.CanvasTexture;
  leftIndicatorMat: THREE.MeshStandardMaterial;
  rightIndicatorMat: THREE.MeshStandardMaterial;
}

function buildInteriorCabRig(
  leftMirrorRT: THREE.WebGLRenderTarget,
  rightMirrorRT: THREE.WebGLRenderTarget,
): InteriorCabRig {
  const root = new THREE.Group();

  const cabSuspension = new THREE.Group();
  cabSuspension.position.set(0, 0.9, 1.5);
  root.add(cabSuspension);

  const leatherTex = createLeatherTexture();
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x131820, metalness: 0.32, roughness: 0.72 });
  const softDashMat = new THREE.MeshStandardMaterial({
    map: leatherTex,
    color: 0xffffff,
    metalness: 0.14,
    roughness: 0.82,
  });
  const doorCardMat = new THREE.MeshStandardMaterial({ color: 0x1a222d, metalness: 0.16, roughness: 0.8 });
  const fabricWallMat = new THREE.MeshStandardMaterial({ color: 0x171d26, roughness: 0.94 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdbe3ee, metalness: 0.88, roughness: 0.22 });
  const wiperMat = new THREE.MeshStandardMaterial({ color: 0x0b0f14, metalness: 0.5, roughness: 0.5 });

  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9480f,
    metalness: 0.42,
    roughness: 0.28,
    clearcoat: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });

  const leftIndicatorMat = new THREE.MeshStandardMaterial({
    color: 0x451a03,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
  });
  const rightIndicatorMat = new THREE.MeshStandardMaterial({
    color: 0x451a03,
    emissive: 0xf59e0b,
    emissiveIntensity: 0,
  });

  // Live 3D Instrument Cluster Canvas Texture
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 512;
  dashCanvas.height = 192;
  const dashCtx = dashCanvas.getContext('2d')!;
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.colorSpace = THREE.SRGBColorSpace;
  const dashScreenMat = new THREE.MeshBasicMaterial({ map: dashTex });

  // Live 3D GPS Navigation Canvas Texture
  const gpsCanvas = document.createElement('canvas');
  gpsCanvas.width = 256;
  gpsCanvas.height = 160;
  const gpsCtx = gpsCanvas.getContext('2d')!;
  const gpsTex = new THREE.CanvasTexture(gpsCanvas);
  gpsTex.colorSpace = THREE.SRGBColorSpace;
  const gpsScreenMat = new THREE.MeshBasicMaterial({ map: gpsTex });

  // Side Mirror Render Target Materials (mirrored X via UV repeat so front-face winding stays intact)
  leftMirrorRT.texture.colorSpace = THREE.SRGBColorSpace;
  leftMirrorRT.texture.wrapS = THREE.RepeatWrapping;
  leftMirrorRT.texture.repeat.x = -1;
  leftMirrorRT.texture.offset.x = 1;
  rightMirrorRT.texture.colorSpace = THREE.SRGBColorSpace;
  rightMirrorRT.texture.wrapS = THREE.RepeatWrapping;
  rightMirrorRT.texture.repeat.x = -1;
  rightMirrorRT.texture.offset.x = 1;
  const leftMirrorMat = new THREE.MeshBasicMaterial({ map: leftMirrorRT.texture, side: THREE.DoubleSide });
  const rightMirrorMat = new THREE.MeshBasicMaterial({ map: rightMirrorRT.texture, side: THREE.DoubleSide });

  // 1. Multi-layer European Cab Dashboard & Lower Center Console (framed cleanly in lower windshield!)
  const dashDeck = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.24, 0.70), softDashMat);
  dashDeck.position.set(0.14, 1.46, 1.66);
  const dashLip = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.05, 0.14), trimMat);
  dashLip.position.set(0.14, 1.58, 1.88);
  const centerTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 1.05), doorCardMat);
  centerTunnel.position.set(0.02, 1.02, 1.28);

  // Stitching / Amber Ambient Strip along dashboard edge
  const ambientDashStrip = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.016, 0.02), accentMat);
  ambientDashStrip.position.set(0.14, 1.57, 1.31);

  // Driver Binnacle & Live 3D Cluster Screen (+0.42 LHD)
  const binnacleHood = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.28), trimMat);
  binnacleHood.position.set(0.42, 1.63, 1.72);
  const binnacleScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.14), dashScreenMat);
  binnacleScreen.position.set(0.42, 1.63, 1.575);
  binnacleScreen.rotation.y = Math.PI;
  binnacleScreen.rotation.x = 0.14;

  // Center GPS Tablet Mount angled slightly toward driver (screen as child so it never z-clips)
  const gpsHousing = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.04), trimMat);
  gpsHousing.position.set(-0.02, 1.67, 1.72);
  gpsHousing.rotation.y = Math.PI - 0.28;
  const gpsScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.15), gpsScreenMat);
  gpsScreen.position.set(0, 0, 0.023);
  gpsHousing.add(gpsScreen);

  // 2. Animated 3D Steering Column, Turning Steering Wheel & Signal Stalk
  const steerBase = new THREE.Group();
  steerBase.position.set(0.42, 1.57, 1.54);
  steerBase.rotation.x = 0.34;

  const colBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.26, 14), trimMat);
  colBarrel.rotation.x = Math.PI / 2;
  colBarrel.position.set(0, 0, 0.13);
  steerBase.add(colBarrel);

  // Animated Left Turn-Signal Stalk
  const turnStalkGroup = new THREE.Group();
  turnStalkGroup.position.set(0.055, 0.01, 0.05);
  const stalkArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.016, 0.018), trimMat);
  stalkArm.position.set(0.07, 0, 0);
  const stalkTip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.022), accentMat);
  stalkTip.position.set(0.135, 0, 0);
  turnStalkGroup.add(stalkArm, stalkTip);
  steerBase.add(turnStalkGroup);

  const steerWheelGroup = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.020, 12, 36), trimMat);
  const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.042, 0.044), accentMat);
  topMarker.position.set(0, 0.185, 0);
  const spokeL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, 0.022), doorCardMat);
  spokeL.position.set(0.09, -0.015, -0.01);
  const spokeR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.036, 0.022), doorCardMat);
  spokeR.position.set(-0.09, -0.015, -0.01);
  const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.15, 0.022), doorCardMat);
  spokeB.position.set(0, -0.09, -0.01);
  const hubPad = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.066, 0.040, 18), trimMat);
  hubPad.rotation.x = Math.PI / 2;
  hubPad.position.set(0, 0, -0.012);
  const hubBadge = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.01, 12), chromeMat);
  hubBadge.rotation.x = Math.PI / 2;
  hubBadge.position.set(0, 0, -0.034);

  steerWheelGroup.add(rim, topMarker, spokeL, spokeR, spokeB, hubPad, hubBadge);
  steerBase.add(steerWheelGroup);

  // 3. Full Cab Structural Enclosure (A-pillars, B-pillars, Side Doors, Armrests, Roof Console, Sleeper Wall)
  const aPillarGeo = new THREE.BoxGeometry(0.075, 1.34, 0.085);
  const pillarL = new THREE.Mesh(aPillarGeo, trimMat);
  pillarL.position.set(1.16, 2.02, 1.82);
  pillarL.rotation.x = 0.14;
  const pillarR = new THREE.Mesh(aPillarGeo, trimMat);
  pillarR.position.set(-0.88, 2.02, 1.82);
  pillarR.rotation.x = 0.14;

  const bPillarGeo = new THREE.BoxGeometry(0.12, 1.5, 0.24);
  const bPillarL = new THREE.Mesh(bPillarGeo, fabricWallMat);
  bPillarL.position.set(1.20, 1.98, 0.28);
  const bPillarR = new THREE.Mesh(bPillarGeo, fabricWallMat);
  bPillarR.position.set(-0.92, 1.98, 0.28);

  const doorBodyGeo = new THREE.BoxGeometry(0.09, 0.72, 1.68);
  const doorL = new THREE.Mesh(doorBodyGeo, doorCardMat);
  doorL.position.set(1.22, 1.20, 1.04);
  const doorR = new THREE.Mesh(doorBodyGeo, doorCardMat);
  doorR.position.set(-0.94, 1.20, 1.04);

  const doorSillGeo = new THREE.BoxGeometry(0.11, 0.07, 1.62);
  const doorSillL = new THREE.Mesh(doorSillGeo, cabPaintMat);
  doorSillL.position.set(1.24, 1.58, 1.06);
  const doorSillR = new THREE.Mesh(doorSillGeo, cabPaintMat);
  doorSillR.position.set(-0.96, 1.58, 1.06);

  const armrestGeo = new THREE.BoxGeometry(0.08, 0.07, 0.56);
  const armRestL = new THREE.Mesh(armrestGeo, trimMat);
  armRestL.position.set(1.15, 1.36, 1.05);
  const armRestR = new THREE.Mesh(armrestGeo, trimMat);
  armRestR.position.set(-0.87, 1.36, 1.05);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.14, 2.25), fabricWallMat);
  cabRoof.position.set(0.14, 2.66, 0.78);
  const roofConsole = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.18, 0.34), trimMat);
  roofConsole.position.set(0.14, 2.54, 1.70);
  const sunStrip = new THREE.Mesh(
    new THREE.BoxGeometry(2.38, 0.13, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x090d14, transparent: true, opacity: 0.72 }),
  );
  sunStrip.position.set(0.14, 2.42, 1.88);
  const sleeperWall = new THREE.Mesh(new THREE.BoxGeometry(2.42, 2.2, 0.16), fabricWallMat);
  sleeperWall.position.set(0.14, 1.65, -0.32);

  // Exterior Cab Nose Edge visible beyond windshield wipers (matches truck livery color!)
  const hoodEdge = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.07, 0.28), cabPaintMat);
  hoodEdge.position.set(0.14, 1.52, 2.04);

  // 4. Functional Exterior Dual Side Wing Mirror Pods (oriented directly toward driver eyes!)
  const armGeo = new THREE.BoxGeometry(0.24, 0.036, 0.045);
  const mirrorPodGeo = new THREE.BoxGeometry(0.24, 0.50, 0.10);
  const mirrorGlassGeo = new THREE.PlaneGeometry(0.20, 0.44);

  const armLTop = new THREE.Mesh(armGeo, trimMat);
  armLTop.position.set(1.22, 2.21, 1.72);
  const armLBot = new THREE.Mesh(armGeo, trimMat);
  armLBot.position.set(1.22, 1.67, 1.72);

  const mirrorPodL = new THREE.Group();
  mirrorPodL.position.set(1.26, 1.94, 1.68);
  mirrorPodL.rotation.y = -2.42;
  const housingL = new THREE.Mesh(mirrorPodGeo, cabPaintMat);
  housingL.position.set(0, 0, -0.02);
  const bezelL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.47, 0.02), trimMat);
  bezelL.position.set(0, 0, 0.035);
  const leftMirrorGlass = new THREE.Mesh(mirrorGlassGeo, leftMirrorMat);
  leftMirrorGlass.position.set(0, 0, 0.048);
  mirrorPodL.add(housingL, bezelL, leftMirrorGlass);

  const armRTop = new THREE.Mesh(armGeo, trimMat);
  armRTop.position.set(-0.92, 2.21, 1.72);
  const armRBot = new THREE.Mesh(armGeo, trimMat);
  armRBot.position.set(-0.92, 1.67, 1.72);

  const mirrorPodR = new THREE.Group();
  mirrorPodR.position.set(-0.98, 1.94, 1.68);
  mirrorPodR.rotation.y = 2.24;
  const housingR = new THREE.Mesh(mirrorPodGeo, cabPaintMat);
  housingR.position.set(0, 0, -0.02);
  const bezelR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.47, 0.02), trimMat);
  bezelR.position.set(0, 0, 0.035);
  const rightMirrorGlass = new THREE.Mesh(mirrorGlassGeo, rightMirrorMat);
  rightMirrorGlass.position.set(0, 0, 0.048);
  mirrorPodR.add(housingR, bezelR, rightMirrorGlass);

  // Mirror-mounted amber turn indicators
  const indGeo = new THREE.BoxGeometry(0.04, 0.14, 0.05);
  const indL = new THREE.Mesh(indGeo, leftIndicatorMat);
  indL.position.set(1.36, 1.94, 1.68);
  const indR = new THREE.Mesh(indGeo, rightIndicatorMat);
  indR.position.set(-1.08, 1.94, 1.68);

  // Chrome Grab Handles on A-pillars
  const grabGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.42, 8);
  const grabL = new THREE.Mesh(grabGeo, chromeMat);
  grabL.position.set(1.11, 2.02, 1.78);
  grabL.rotation.x = 0.14;
  const grabR = new THREE.Mesh(grabGeo, chromeMat);
  grabR.position.set(-0.83, 2.02, 1.78);
  grabR.rotation.x = 0.14;

  // Twin Articulated Windshield Wipers
  const wiperGeo = new THREE.BoxGeometry(0.025, 0.62, 0.02);
  wiperGeo.translate(0, 0.31, 0);
  const wiperLeft = new THREE.Mesh(wiperGeo, wiperMat);
  wiperLeft.position.set(0.58, 1.56, 1.96);
  const wiperRight = new THREE.Mesh(wiperGeo, wiperMat);
  wiperRight.position.set(-0.18, 1.56, 1.96);

  cabSuspension.add(
    dashDeck,
    dashLip,
    centerTunnel,
    ambientDashStrip,
    binnacleHood,
    binnacleScreen,
    gpsHousing,
    steerBase,
    pillarL,
    pillarR,
    bPillarL,
    bPillarR,
    doorL,
    doorR,
    doorSillL,
    doorSillR,
    armRestL,
    armRestR,
    cabRoof,
    roofConsole,
    sunStrip,
    sleeperWall,
    hoodEdge,
    armLTop,
    armLBot,
    mirrorPodL,
    indL,
    armRTop,
    armRBot,
    mirrorPodR,
    indR,
    grabL,
    grabR,
    wiperLeft,
    wiperRight,
  );

  const headlightBeam = new THREE.SpotLight(0xfff4d2, 28, 105, Math.PI / 5.2, 0.55, 1.15);
  headlightBeam.position.set(0.14, 1.35, 1.8);
  headlightBeam.target.position.set(0.14, 0.1, 30);
  cabSuspension.add(headlightBeam);
  cabSuspension.add(headlightBeam.target);

  return {
    root,
    cabSuspension,
    headlightBeam,
    wiperLeft,
    wiperRight,
    steerWheelGroup,
    turnStalkGroup,
    leftMirrorGlass,
    rightMirrorGlass,
    leftMirrorMat,
    rightMirrorMat,
    cabPaintMat,
    accentMat,
    dashCanvas,
    dashCtx,
    dashTex,
    gpsCanvas,
    gpsCtx,
    gpsTex,
    leftIndicatorMat,
    rightIndicatorMat,
  };
}

function buildTrafficMesh(kind: 'sedan' | 'suv' | 'box_truck', colorHex: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    metalness: 0.35,
    roughness: 0.32,
    clearcoat: 0.8,
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.4 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.85 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, emissive: 0xef4444, emissiveIntensity: 1.8 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 1.5 });

  if (kind === 'box_truck') {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 2.0), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45 }));
    cab.position.set(0, 1.45, 2.3);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.45, 5.2), bodyMat);
    cargo.position.set(0, 1.85, -1.2);
    cargo.castShadow = true;
    g.add(cab, cargo);
  } else {
    const h = kind === 'suv' ? 0.72 : 0.56;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.86, h, 4.3), bodyMat);
    body.position.set(0, 0.55 + h * 0.5, 0);
    body.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 2.2), glassMat);
    cabin.position.set(0, 0.55 + h + 0.25, -0.15);
    g.add(body, cabin);
  }

  const wGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [[-0.9, 1.4], [0.9, 1.4], [-0.9, -1.4], [0.9, -1.4]]) {
    const w = new THREE.Mesh(wGeo, wheelMat);
    w.position.set(wx, 0.36, wz);
    g.add(w);
  }

  const rearZ = kind === 'box_truck' ? -3.82 : -2.16;
  const frontZ = kind === 'box_truck' ? 3.31 : 2.16;
  const tlGeo = new THREE.BoxGeometry(0.32, 0.14, 0.06);
  const tL = new THREE.Mesh(tlGeo, tailMat);
  tL.position.set(-0.68, 0.78, rearZ);
  const tR = new THREE.Mesh(tlGeo, tailMat);
  tR.position.set(0.68, 0.78, rearZ);
  const hL = new THREE.Mesh(tlGeo, headMat);
  hL.position.set(-0.68, 0.72, frontZ);
  const hR = new THREE.Mesh(tlGeo, headMat);
  hR.position.set(0.68, 0.72, frontZ);
  g.add(tL, tR, hL, hR);

  return g;
}

interface SignalGantryObj {
  group: THREE.Group;
  redMat: THREE.MeshStandardMaterial;
  yellowMat: THREE.MeshStandardMaterial;
  greenMat: THREE.MeshStandardMaterial;
}

function buildTrafficSignalGantry(): SignalGantryObj {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.35 });
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 7.0, 0.28), steelMat);
  legL.position.set(-7.0, 3.5, 0);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 7.0, 0.28), steelMat);
  legR.position.set(7.0, 3.5, 0);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(14.3, 0.42, 0.32), steelMat);
  beam.position.set(0, 6.75, 0);
  group.add(legL, legR, beam);

  const redMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0.1 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xf59e0b, emissiveIntensity: 0.1 });
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x10b981, emissiveIntensity: 2.5 });

  for (const lx of [-2.4, 0, 2.4]) {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.95, 0.42), housingMat);
    pod.position.set(lx, 5.65, -0.1);
    const lensGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.14, 16);
    lensGeo.rotateX(Math.PI / 2);

    const rLens = new THREE.Mesh(lensGeo, redMat);
    rLens.position.set(lx, 6.22, -0.32);
    const yLens = new THREE.Mesh(lensGeo, yellowMat);
    yLens.position.set(lx, 5.65, -0.32);
    const gLens = new THREE.Mesh(lensGeo, greenMat);
    gLens.position.set(lx, 5.08, -0.32);
    group.add(pod, rLens, yLens, gLens);
  }

  return { group, redMat, yellowMat, greenMat };
}

export class HighwayScene3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private leftMirrorCam: THREE.PerspectiveCamera;
  private rightMirrorCam: THREE.PerspectiveCamera;
  private leftMirrorRT: THREE.WebGLRenderTarget;
  private rightMirrorRT: THREE.WebGLRenderTarget;
  private pmremEnv: THREE.Texture;
  public readonly isSoftwareGl: boolean;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private roadMesh: THREE.Mesh;
  private roadGeo: THREE.BufferGeometry;
  private leftTerrainGeo: THREE.BufferGeometry;
  private rightTerrainGeo: THREE.BufferGeometry;
  private asphaltTex: THREE.CanvasTexture;
  private terrainTex: THREE.CanvasTexture;

  private railPosts: THREE.InstancedMesh;
  private treeTrunks: THREE.InstancedMesh;
  private treeCrowns: THREE.InstancedMesh;
  private lampPoles: THREE.InstancedMesh;
  private gantryGroup: THREE.Group;
  private trailerMirrorBox: THREE.Mesh;

  private cabRig: InteriorCabRig;
  private trafficMeshes: Map<number, THREE.Group> = new Map();
  private signalMeshes: Map<number, SignalGantryObj> = new Map();
  private lastTheme: string = '';
  private frameCounter = 0;

  constructor(host: HTMLElement) {
    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = Math.max(320, host.clientWidth || 1280);
    const h = Math.max(200, host.clientHeight || 480);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'highway-canvas';
    host.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x281e30);
    this.scene.fog = new THREE.FogExp2(0x281e30, 0.0046);

    this.camera = new THREE.PerspectiveCamera(62, w / h, 0.1, 420);

    const mirrorW = this.isSoftwareGl ? 128 : 192;
    const mirrorH = this.isSoftwareGl ? 224 : 320;
    this.leftMirrorRT = new THREE.WebGLRenderTarget(mirrorW, mirrorH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.rightMirrorRT = new THREE.WebGLRenderTarget(mirrorW, mirrorH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.leftMirrorCam = new THREE.PerspectiveCamera(44, mirrorW / mirrorH, 0.3, 210);
    this.rightMirrorCam = new THREE.PerspectiveCamera(44, mirrorW / mirrorH, 0.3, 210);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnv;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xffb478, 0x1e293b, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcf96, 1.85);
    this.sunLight.position.set(28, 36, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 140;
    this.sunLight.shadow.camera.left = -28;
    this.sunLight.shadow.camera.right = 28;
    this.sunLight.shadow.camera.top = 28;
    this.sunLight.shadow.camera.bottom = -28;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.asphaltTex = createAsphaltTexture(maxAniso);
    this.terrainTex = createTerrainTexture(maxAniso);

    const terrainMat = new THREE.MeshStandardMaterial({
      map: this.terrainTex,
      roughness: 0.94,
      metalness: 0.02,
    });
    this.leftTerrainGeo = this.createRibbonGeometry(12, 12);
    this.rightTerrainGeo = this.createRibbonGeometry(12, 12);
    const leftTerrainMesh = new THREE.Mesh(this.leftTerrainGeo, terrainMat);
    const rightTerrainMesh = new THREE.Mesh(this.rightTerrainGeo, terrainMat);
    leftTerrainMesh.receiveShadow = true;
    rightTerrainMesh.receiveShadow = true;
    this.scene.add(leftTerrainMesh, rightTerrainMesh);

    const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x1d2633, roughness: 0.95 });
    for (let i = 0; i < 18; i++) {
      const angle = -Math.PI * 0.85 + (i / 17) * Math.PI * 0.7;
      const dist = 240 + (i % 3) * 28;
      const hPeak = 32 + ((i * 19) % 36);
      const peak = new THREE.Mesh(new THREE.ConeGeometry(46 + (i % 4) * 12, hPeak, 6), ridgeMat);
      peak.position.set(Math.sin(angle) * dist * 1.45, hPeak * 0.32 - 8, Math.cos(angle) * dist + 140);
      this.scene.add(peak);
    }

    this.roadGeo = this.createRibbonGeometry(1, 12);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.asphaltTex,
      roughness: 0.78,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.roadMesh = new THREE.Mesh(this.roadGeo, roadMat);
    this.roadMesh.receiveShadow = true;
    this.scene.add(this.roadMesh);

    const postGeo = new THREE.BoxGeometry(0.16, 0.82, 0.16);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.38 });
    this.railPosts = new THREE.InstancedMesh(postGeo, postMat, 64);
    this.railPosts.frustumCulled = false;
    this.scene.add(this.railPosts);

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 2.2, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x452a1b, roughness: 0.92 });
    this.treeTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, 72);
    this.treeTrunks.frustumCulled = false;

    const crownGeo = new THREE.ConeGeometry(1.9, 6.2, 7);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x1b3b28, roughness: 0.88 });
    this.treeCrowns = new THREE.InstancedMesh(crownGeo, crownMat, 72);
    this.treeCrowns.frustumCulled = false;
    this.scene.add(this.treeTrunks, this.treeCrowns);

    const lampGeo = new THREE.CylinderGeometry(0.09, 0.12, 7.2, 6);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.3 });
    this.lampPoles = new THREE.InstancedMesh(lampGeo, lampMat, 22);
    this.lampPoles.frustumCulled = false;
    this.scene.add(this.lampPoles);

    this.gantryGroup = this.buildGantryArch();
    this.scene.add(this.gantryGroup);

    // Subtle trailer box behind tractor (only enabled during wing-mirror rear renders)
    this.trailerMirrorBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.45, 2.65, 11.2),
      new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.45 }),
    );
    this.trailerMirrorBox.visible = false;
    this.scene.add(this.trailerMirrorBox);

    this.cabRig = buildInteriorCabRig(this.leftMirrorRT, this.rightMirrorRT);
    this.scene.add(this.cabRig.root);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private createRibbonGeometry(uScale: number, vScale: number): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    const vertCount = (ROAD_SEGMENTS + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i <= ROAD_SEGMENTS; i++) {
      const v = i / ROAD_SEGMENTS;
      uvs[i * 4 + 0] = 0;
      uvs[i * 4 + 1] = v * vScale;
      uvs[i * 4 + 2] = uScale;
      uvs[i * 4 + 3] = v * vScale;
      normals[i * 6 + 1] = 1;
      normals[i * 6 + 4] = 1;
      if (i < ROAD_SEGMENTS) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
    }

    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  private buildGantryArch(): THREE.Group {
    const g = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.35 });
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.8, 0.32), steelMat);
    legL.position.set(-7.1, 3.4, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.8, 0.32), steelMat);
    legR.position.set(7.1, 3.4, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.45, 0.35), steelMat);
    beam.position.set(0, 6.6, 0);

    const sc = document.createElement('canvas');
    sc.width = 512;
    sc.height = 128;
    const sctx = sc.getContext('2d')!;
    sctx.fillStyle = '#0f5c73';
    sctx.fillRect(0, 0, 512, 128);
    sctx.strokeStyle = '#f8fafc';
    sctx.lineWidth = 6;
    sctx.strokeRect(6, 6, 500, 116);
    sctx.fillStyle = '#ffffff';
    sctx.font = 'bold 34px sans-serif';
    sctx.textAlign = 'center';
    sctx.fillText('E-80  OTOYOLU  ·  DİK YOKUŞ', 256, 62);
    sctx.fillStyle = '#fde68a';
    sctx.font = 'bold 20px sans-serif';
    sctx.fillText('AĞIR TONAJ SAĞ ŞERİT · MAX 85 KM/S', 256, 100);
    const signTex = new THREE.CanvasTexture(sc);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.35 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.55, 0.16), signMat);
    sign.position.set(0, 6.45, -0.2);

    g.add(legL, legR, beam, sign);
    return g;
  }

  private drawDashCluster(state: TruckState) {
    const ctx = this.cabRig.dashCtx;
    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, 512, 192);

    if (!state.engineRunning) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(8, 8, 496, 176);
      ctx.fillStyle = '#f59e0b';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KONTAK KAPALI — (K)', 256, 106);
      this.cabRig.dashTex.needsUpdate = true;
      return;
    }

    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 500, 180);

    // RPM Bar
    const spec = getTruckById(state.truckId);
    const rpmFrac = Math.min(1, state.rpm / spec.maxRpm);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(28, 30, 185, 22);
    ctx.fillStyle = rpmFrac > 0.84 ? '#ef4444' : '#f59e0b';
    ctx.fillRect(28, 30, Math.round(185 * rpmFrac), 22);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(state.rpm)} RPM`, 28, 88);

    // Gear center box
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(226, 22, 64, 72);
    ctx.fillStyle = state.gear === 'R' ? '#f87171' : state.gear === 'N' ? '#34d399' : '#fbbf24';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(state.gear), 258, 74);

    // Speed
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 50px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.round(state.speedKmh)), 460, 74);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('km/s', 485, 102);

    // Bottom status bar (Fuel / Air / Fines / Retarder)
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 19px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`YAKIT %${Math.round(state.fuelPct)}   HAVA ${state.airPressureBar.toFixed(1)}b`, 28, 152);
    if (state.retarderActive) {
      ctx.fillStyle = '#38bdf8';
      ctx.textAlign = 'right';
      ctx.fillText('RETARDER AKTİF', 484, 152);
    }
    this.cabRig.dashTex.needsUpdate = true;
  }

  private drawGpsScreen(state: TruckState) {
    const ctx = this.cabRig.gpsCtx;
    ctx.fillStyle = '#0a1520';
    ctx.fillRect(0, 0, 256, 160);

    // Highway curve strip
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo(128, 160);
    ctx.quadraticCurveTo(128 - state.roadCurvature * 45, 76, 128 - state.roadCurvature * 75, 0);
    ctx.stroke();

    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(128, 160);
    ctx.quadraticCurveTo(128 - state.roadCurvature * 45, 76, 128 - state.roadCurvature * 75, 0);
    ctx.stroke();

    // Player Arrow
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(128, 108);
    ctx.lineTo(142, 138);
    ctx.lineTo(114, 138);
    ctx.closePath();
    ctx.fill();

    // Speed Limit Sign Badge
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(38, 38, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(state.speedLimitKmh), 38, 45);

    const remKm = Math.max(0, Math.round((1 - state.distanceM / state.route.simLengthM) * state.route.displayKm));
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 17px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${remKm} km`, 242, 34);
    this.cabRig.gpsTex.needsUpdate = true;
  }

  private applySkyTheme(theme: 'dusk' | 'day' | 'night') {
    if (this.lastTheme === theme) return;
    this.lastTheme = theme;

    if (theme === 'day') {
      (this.scene.background as THREE.Color).setHex(0x6fa8dc);
      (this.scene.fog as THREE.FogExp2).color.setHex(0x8bbde8);
      (this.scene.fog as THREE.FogExp2).density = 0.0032;
      this.sunLight.color.setHex(0xfff4d6);
      this.sunLight.intensity = 2.4;
      this.hemiLight.color.setHex(0xbfe3ff);
      this.hemiLight.groundColor.setHex(0x283625);
      this.hemiLight.intensity = 1.0;
    } else if (theme === 'night') {
      (this.scene.background as THREE.Color).setHex(0x090e1a);
      (this.scene.fog as THREE.FogExp2).color.setHex(0x090e1a);
      (this.scene.fog as THREE.FogExp2).density = 0.0062;
      this.sunLight.color.setHex(0x6488cc);
      this.sunLight.intensity = 0.65;
      this.hemiLight.color.setHex(0x1e2c4a);
      this.hemiLight.groundColor.setHex(0x0a0e14);
      this.hemiLight.intensity = 0.55;
    } else {
      (this.scene.background as THREE.Color).setHex(0x2b2038);
      (this.scene.fog as THREE.FogExp2).color.setHex(0x2b2038);
      (this.scene.fog as THREE.FogExp2).density = 0.0044;
      this.sunLight.color.setHex(0xffb570);
      this.sunLight.intensity = 1.75;
      this.hemiLight.color.setHex(0xfb923c);
      this.hemiLight.groundColor.setHex(0x1a222b);
      this.hemiLight.intensity = 0.85;
    }
  }

  public resize(width: number, height: number) {
    const w = Math.max(320, width);
    const h = Math.max(200, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public getGlContext(): WebGL2RenderingContext | null {
    return this.renderer.getContext() as WebGL2RenderingContext;
  }

  public renderFrame(state: TruckState, opts: Scene3DOptions) {
    this.frameCounter++;
    this.applySkyTheme(state.route.skyTheme);

    const truckSpec = getTruckById(state.truckId);
    this.cabRig.cabPaintMat.color.setHex(truckSpec.cabColorHex);
    this.cabRig.accentMat.color.setHex(truckSpec.accentHex);
    this.cabRig.accentMat.emissive.setHex(truckSpec.accentHex);

    const baseDist = state.distanceM;
    const baseCurve = state.roadCurvature;

    // 1. Update Curved & Sloped 3D Road Ribbon + Slope-Synced Terrain Skirts
    this.asphaltTex.offset.y = -(baseDist / 26) % 1;
    this.terrainTex.offset.y = -(baseDist / 26) % 1;

    const posAttr = this.roadGeo.attributes.position as THREE.BufferAttribute;
    const leftPos = this.leftTerrainGeo.attributes.position as THREE.BufferAttribute;
    const rightPos = this.rightTerrainGeo.attributes.position as THREE.BufferAttribute;

    for (let i = 0; i <= ROAD_SEGMENTS; i++) {
      const relZ = -ROAD_BACK_M + (i / ROAD_SEGMENTS) * (ROAD_SPAN_M + ROAD_BACK_M);
      const rc = roadCenterAt(baseDist + relZ, baseDist, baseCurve);
      posAttr.setXYZ(i * 2, rc.x - ROAD_HALF_WIDTH, rc.y, relZ);
      posAttr.setXYZ(i * 2 + 1, rc.x + ROAD_HALF_WIDTH, rc.y, relZ);

      leftPos.setXYZ(i * 2, rc.x - SKIRT_OUTER_WIDTH, rc.y - 0.55, relZ);
      leftPos.setXYZ(i * 2 + 1, rc.x - ROAD_HALF_WIDTH + 0.1, rc.y - 0.16, relZ);

      rightPos.setXYZ(i * 2, rc.x + ROAD_HALF_WIDTH - 0.1, rc.y - 0.16, relZ);
      rightPos.setXYZ(i * 2 + 1, rc.x + SKIRT_OUTER_WIDTH, rc.y - 0.55, relZ);
    }
    posAttr.needsUpdate = true;
    leftPos.needsUpdate = true;
    rightPos.needsUpdate = true;
    this.roadGeo.computeVertexNormals();

    // 2. Update Instanced Guardrail Posts
    let pIdx = 0;
    for (let i = 0; i < 32; i++) {
      const worldZ = Math.floor(baseDist / 9) * 9 - 27 + i * 9;
      const relZ = worldZ - baseDist;
      const rc = roadCenterAt(worldZ, baseDist, baseCurve);
      for (const side of [-1, 1]) {
        _pos.set(rc.x + side * (ROAD_HALF_WIDTH + 0.35), rc.y + 0.41, relZ);
        _quat.identity();
        _scale.set(1, 1, 1);
        _mat4.compose(_pos, _quat, _scale);
        this.railPosts.setMatrixAt(pIdx++, _mat4);
      }
    }
    this.railPosts.instanceMatrix.needsUpdate = true;

    // 3. Update Instanced Pine Forest Trees
    for (let i = 0; i < 72; i++) {
      const stepM = 7.5;
      const worldZ = Math.floor(baseDist / stepM) * stepM - 30 + Math.floor(i / 2) * stepM;
      const relZ = worldZ - baseDist;
      const rc = roadCenterAt(worldZ, baseDist, baseCurve);
      const side = i % 2 === 0 ? -1 : 1;
      const hash = ((Math.floor(worldZ / stepM) * 37 + i * 13) % 100) / 100;
      const lateralDist = ROAD_HALF_WIDTH + 4.5 + hash * 18;
      const s = 0.8 + hash * 0.55;

      _pos.set(rc.x + side * lateralDist, rc.y + 1.0 * s - 0.35, relZ);
      _scale.set(s, s, s);
      _mat4.compose(_pos, _quat, _scale);
      this.treeTrunks.setMatrixAt(i, _mat4);

      _pos.set(rc.x + side * lateralDist, rc.y + 4.2 * s - 0.35, relZ);
      _mat4.compose(_pos, _quat, _scale);
      this.treeCrowns.setMatrixAt(i, _mat4);
    }
    this.treeTrunks.instanceMatrix.needsUpdate = true;
    this.treeCrowns.instanceMatrix.needsUpdate = true;

    // 4. Update Streetlamps
    for (let i = 0; i < 22; i++) {
      const worldZ = Math.floor(baseDist / 26) * 26 - 26 + i * 26;
      const relZ = worldZ - baseDist;
      const rc = roadCenterAt(worldZ, baseDist, baseCurve);
      const side = Math.floor(worldZ / 26) % 2 === 0 ? -1 : 1;
      _pos.set(rc.x + side * (ROAD_HALF_WIDTH + 0.75), rc.y + 3.4, relZ);
      _scale.set(1, 1, 1);
      _mat4.compose(_pos, _quat, _scale);
      this.lampPoles.setMatrixAt(i, _mat4);
    }
    this.lampPoles.instanceMatrix.needsUpdate = true;

    // 5. Overhead Highway Sign Gantry
    const gantryPeriod = 350;
    const nextGantryZ = Math.ceil((baseDist + 40) / gantryPeriod) * gantryPeriod;
    const gRelZ = nextGantryZ - baseDist;
    const gRc = roadCenterAt(nextGantryZ, baseDist, baseCurve);
    this.gantryGroup.position.set(gRc.x, gRc.y, gRelZ);

    // 6. Overhead 3-Aspect Red/Yellow/Green Traffic Signal Gantries
    const activeSigIds = new Set<number>();
    for (const sig of state.signals) {
      activeSigIds.add(sig.id);
      let sigObj = this.signalMeshes.get(sig.id);
      if (!sigObj) {
        sigObj = buildTrafficSignalGantry();
        this.signalMeshes.set(sig.id, sigObj);
        this.scene.add(sigObj.group);
      }
      const relZ = sig.zM - baseDist;
      if (relZ < -12 || relZ > ROAD_SPAN_M - 10) {
        sigObj.group.visible = false;
      } else {
        sigObj.group.visible = true;
        const rc = roadCenterAt(sig.zM, baseDist, baseCurve);
        sigObj.group.position.set(rc.x, rc.y, relZ);
        sigObj.redMat.emissiveIntensity = sig.phase === 'red' ? 3.2 : 0.08;
        sigObj.yellowMat.emissiveIntensity = sig.phase === 'yellow' ? 3.0 : 0.08;
        sigObj.greenMat.emissiveIntensity = sig.phase === 'green' ? 2.8 : 0.08;
      }
    }
    for (const [id, obj] of this.signalMeshes.entries()) {
      if (!activeSigIds.has(id)) {
        this.scene.remove(obj.group);
        this.signalMeshes.delete(id);
      }
    }

    // 7. Update 3D Traffic Vehicles (Ahead & Behind for Side Mirrors)
    const activeIds = new Set<number>();
    for (const v of state.traffic) {
      activeIds.add(v.id);
      let mesh = this.trafficMeshes.get(v.id);
      if (!mesh) {
        mesh = buildTrafficMesh(v.kind, v.color);
        this.trafficMeshes.set(v.id, mesh);
        this.scene.add(mesh);
      }
      const relZ = v.zM - baseDist;
      if (relZ < -65 || relZ > ROAD_SPAN_M - 10) {
        mesh.visible = false;
      } else {
        mesh.visible = true;
        const rc = roadCenterAt(v.zM, baseDist, baseCurve);
        mesh.position.set(rc.x + v.laneOffset * LANE_HALF_WIDTH_M, rc.y, relZ);
      }
    }
    for (const [id, mesh] of this.trafficMeshes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(mesh);
        this.trafficMeshes.delete(id);
      }
    }

    // 8. Position Interior Cab Rig + Animated 3D Wheel + Live 3D Cluster/GPS
    const truckX = state.laneOffset * LANE_HALF_WIDTH_M;
    const yawRad = THREE.MathUtils.degToRad(-state.yawDeg);
    const slopePitchRad = Math.atan(state.roadSlope);
    this.cabRig.root.position.set(truckX, 0, 0);
    this.cabRig.root.rotation.set(-slopePitchRad * 0.85, yawRad, 0);

    this.cabRig.cabSuspension.rotation.x = THREE.MathUtils.degToRad(state.cabPitchDeg);
    this.cabRig.cabSuspension.rotation.z = THREE.MathUtils.degToRad(state.cabRollDeg);
    this.cabRig.cabSuspension.position.y = 0.9 + state.cabBounceM;

    this.cabRig.steerWheelGroup.rotation.z = THREE.MathUtils.degToRad(state.steerDeg);
    this.cabRig.turnStalkGroup.rotation.z = state.blinkerLeft ? -0.24 : state.blinkerRight ? 0.24 : 0;

    this.cabRig.headlightBeam.intensity = state.headlights ? (state.highBeams ? 48 : 28) : 0;

    const blinkPulse = Math.sin(opts.timeSec * 8) > 0 ? 3.2 : 0.0;
    this.cabRig.leftIndicatorMat.emissiveIntensity = state.blinkerLeft || state.hazardLights ? blinkPulse : 0;
    this.cabRig.rightIndicatorMat.emissiveIntensity = state.blinkerRight || state.hazardLights ? blinkPulse : 0;

    const wiperAng = state.wipers
      ? -1.42 + Math.abs(Math.sin(opts.wiperPhase)) * 1.35
      : -1.46;
    this.cabRig.wiperLeft.rotation.z = wiperAng;
    this.cabRig.wiperRight.rotation.z = wiperAng;

    if (this.frameCounter % (this.isSoftwareGl ? 3 : 2) === 1) {
      this.drawDashCluster(state);
      this.drawGpsScreen(state);
    }

    // 9. Render Rear-View Side Mirrors into WebGLRenderTargets
    const shouldRenderMirrors = !this.isSoftwareGl || this.frameCounter % 3 === 1;
    if (shouldRenderMirrors) {
      this.cabRig.root.visible = false;
      this.trailerMirrorBox.visible = true;
      const trailerYaw = THREE.MathUtils.degToRad(-state.trailerYawDeg);
      this.trailerMirrorBox.position.set(
        truckX - Math.sin(trailerYaw) * 5.6,
        2.35,
        -6.2,
      );
      this.trailerMirrorBox.rotation.set(0, trailerYaw, 0);

      const backRc = roadCenterAt(baseDist - 42, baseDist, baseCurve);
      this.leftMirrorCam.position.set(truckX + 1.62, 2.75, 2.2);
      this.leftMirrorCam.lookAt(backRc.x + truckX + 2.5, backRc.y + 1.85, -42);
      this.renderer.setRenderTarget(this.leftMirrorRT);
      this.renderer.render(this.scene, this.leftMirrorCam);

      this.rightMirrorCam.position.set(truckX - 1.38, 2.75, 2.2);
      this.rightMirrorCam.lookAt(backRc.x + truckX - 2.3, backRc.y + 1.85, -42);
      this.renderer.setRenderTarget(this.rightMirrorRT);
      this.renderer.render(this.scene, this.rightMirrorCam);

      this.renderer.setRenderTarget(null);
      this.trailerMirrorBox.visible = false;
      this.cabRig.root.visible = true;
    }

    // 10. Lock Main Camera to Driver's Seat + Apply Free Head Turning (headYawDeg / headPitchDeg)
    const shakeX = opts.shakeIntensity > 0.02 ? (Math.sin(opts.timeSec * 45) * 0.10 * opts.shakeIntensity) : 0;
    const shakeY = opts.shakeIntensity > 0.02 ? (Math.cos(opts.timeSec * 38) * 0.08 * opts.shakeIntensity) : 0;

    const eyeLocalX = 0.42;
    const eyeLocalZ = 2.38;
    const camX = truckX + eyeLocalX * Math.cos(yawRad) + eyeLocalZ * Math.sin(yawRad) + shakeX * 0.35;
    const camZ = eyeLocalZ * Math.cos(yawRad) - eyeLocalX * Math.sin(yawRad);
    const camY = 2.74 + state.cabBounceM + shakeY * 0.35;
    this.camera.position.set(camX, camY, camZ);

    const lookRc = roadCenterAt(baseDist + 52, baseDist, baseCurve);
    _camTarget.set(
      lookRc.x * 0.65 + truckX + Math.sin(yawRad) * 16,
      lookRc.y + 2.02 - state.cabPitchDeg * 0.18 + Math.sin(slopePitchRad) * 18,
      52,
    );

    _camForward.subVectors(_camTarget, this.camera.position).normalize();
    _camLeft.crossVectors(_camUp, _camForward).normalize();

    const headYawRad = THREE.MathUtils.degToRad(opts.headYawDeg);
    const headPitchRad = THREE.MathUtils.degToRad(opts.headPitchDeg);
    const cosP = Math.cos(headPitchRad);
    const sinP = Math.sin(headPitchRad);

    _camTarget
      .copy(this.camera.position)
      .addScaledVector(_camForward, Math.cos(headYawRad) * cosP * 24)
      .addScaledVector(_camLeft, Math.sin(headYawRad) * cosP * 24)
      .addScaledVector(_camUp, sinP * 24);

    this.camera.lookAt(_camTarget);
    this.camera.rotation.z += THREE.MathUtils.degToRad(state.cabRollDeg * 0.45);

    this.sunLight.position.set(truckX + 26, 36, 18);
    this.sunLight.target.position.set(truckX, 0, 8);

    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    this.asphaltTex.dispose();
    this.terrainTex.dispose();
    this.cabRig.dashTex.dispose();
    this.cabRig.gpsTex.dispose();
    this.leftMirrorRT.dispose();
    this.rightMirrorRT.dispose();
    this.pmremEnv.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
