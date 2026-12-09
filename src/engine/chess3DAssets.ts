import * as THREE from 'three';
import { getFinishSpec } from '../data/skins';
import { LuxuryFinishId, PieceColor, PieceStyleId, PieceType } from '../types/chess';

/**
 * Generates procedural veined marble CanvasTextures (albedo + roughness) 100% offline.
 */
export function createMarbleTextures(
  variant: 'dark' | 'light' | 'frame',
  maxAnisotropy: number
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Base stone color — stark Nero Marquina & bright Carrara contrast
  if (variant === 'dark') {
    ctx.fillStyle = '#060609';
    rCtx.fillStyle = '#242424';
  } else if (variant === 'light') {
    ctx.fillStyle = '#F6F6F9';
    rCtx.fillStyle = '#202020';
  } else {
    ctx.fillStyle = '#0E0E12';
    rCtx.fillStyle = '#323232';
  }
  ctx.fillRect(0, 0, size, size);
  rCtx.fillRect(0, 0, size, size);

  // Subtle mineral clouding
  for (let i = 0; i < 42; i++) {
    const x = ((i * 137.5) % size);
    const y = ((i * 293.3) % size);
    const rad = 60 + (i % 5) * 35;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, rad);
    if (variant === 'light') {
      grad.addColorStop(0, 'rgba(220,220,230,0.055)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      grad.addColorStop(0, 'rgba(255,255,255,0.025)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  // Organic crystalline veins
  const veinCount = variant === 'frame' ? 9 : 14;
  for (let v = 0; v < veinCount; v++) {
    let x = ((v * 89) % size);
    let y = 0;
    ctx.beginPath();
    rCtx.beginPath();
    ctx.moveTo(x, y);
    rCtx.moveTo(x, y);

    const steps = 18;
    for (let s = 1; s <= steps; s++) {
      y = (s / steps) * size;
      x += Math.sin(s * 0.9 + v * 1.7) * 24 + Math.cos(s * 2.1 + v) * 9;
      ctx.lineTo(x, y);
      rCtx.lineTo(x, y);
    }

    ctx.strokeStyle =
      variant === 'light'
        ? `rgba(80, 82, 95, ${0.1 + (v % 3) * 0.04})`
        : `rgba(212, 212, 220, ${0.05 + (v % 4) * 0.025})`;
    ctx.lineWidth = 0.7 + (v % 3) * 0.6;
    ctx.stroke();

    rCtx.strokeStyle = 'rgba(200,200,200,0.12)';
    rCtx.lineWidth = 1.2;
    rCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, roughnessMap };
}

/**
 * Generates subtle brushed-metal normal/roughness detail texture.
 */
export function createBrushedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const shade = 115 + ((y * 37) % 32);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface PieceMaterialSet {
  whiteBody: THREE.MeshPhysicalMaterial;
  whiteTrim: THREE.MeshPhysicalMaterial;
  blackBody: THREE.MeshPhysicalMaterial;
  blackTrim: THREE.MeshPhysicalMaterial;
}

export function createPieceMaterials(
  brushedTex: THREE.CanvasTexture,
  luxuryFinish: LuxuryFinishId = 'obsidian'
): PieceMaterialSet {
  const finish = getFinishSpec(luxuryFinish);

  const whiteBody = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(finish.whiteColor3D),
    metalness: finish.metalness,
    roughness: finish.roughness,
    roughnessMap: luxuryFinish === 'chrome' ? null : brushedTex,
    anisotropy: luxuryFinish === 'titanium' ? 0.75 : 0.2,
    clearcoat: finish.clearcoat,
    clearcoatRoughness: Math.max(0.05, finish.roughness * 0.6),
    envMapIntensity: luxuryFinish === 'chrome' ? 1.65 : 1.35,
  });

  const whiteTrim = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FFFFFF'),
    metalness: 0.96,
    roughness: luxuryFinish === 'chrome' ? 0.04 : 0.09,
    clearcoat: 0.85,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.65,
  });

  const blackBody = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(finish.blackColor3D),
    metalness: finish.metalness,
    roughness: Math.min(0.38, finish.roughness + 0.03),
    roughnessMap: luxuryFinish === 'chrome' ? null : brushedTex,
    anisotropy: luxuryFinish === 'titanium' ? 0.78 : 0.25,
    clearcoat: finish.clearcoat,
    clearcoatRoughness: Math.max(0.05, finish.roughness * 0.65),
    envMapIntensity: luxuryFinish === 'chrome' ? 1.7 : 1.48,
  });

  const blackTrim = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(
      luxuryFinish === 'quartz'
        ? '#B8BDCB'
        : luxuryFinish === 'chrome'
          ? '#D4D4DC'
          : '#8E8E9B'
    ),
    metalness: 0.96,
    roughness: luxuryFinish === 'chrome' ? 0.05 : 0.13,
    clearcoat: 0.68,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.55,
  });

  return { whiteBody, whiteTrim, blackBody, blackTrim };
}

export function applyLuxuryFinishToMaterials(
  materials: PieceMaterialSet,
  brushedTex: THREE.CanvasTexture,
  luxuryFinish: LuxuryFinishId
): void {
  const finish = getFinishSpec(luxuryFinish);
  materials.whiteBody.color.set(finish.whiteColor3D);
  materials.whiteBody.metalness = finish.metalness;
  materials.whiteBody.roughness = finish.roughness;
  materials.whiteBody.roughnessMap = luxuryFinish === 'chrome' ? null : brushedTex;
  materials.whiteBody.clearcoat = finish.clearcoat;
  materials.whiteBody.envMapIntensity = luxuryFinish === 'chrome' ? 1.7 : 1.4;
  materials.whiteBody.needsUpdate = true;

  materials.blackBody.color.set(finish.blackColor3D);
  materials.blackBody.metalness = finish.metalness;
  materials.blackBody.roughness = Math.min(0.38, finish.roughness + 0.03);
  materials.blackBody.roughnessMap = luxuryFinish === 'chrome' ? null : brushedTex;
  materials.blackBody.clearcoat = finish.clearcoat;
  materials.blackBody.envMapIntensity = luxuryFinish === 'chrome' ? 1.7 : 1.48;
  materials.blackBody.needsUpdate = true;

  materials.blackTrim.color.set(
    luxuryFinish === 'quartz' ? '#B8BDCB' : luxuryFinish === 'chrome' ? '#D4D4DC' : '#8E8E9B'
  );
  materials.blackTrim.roughness = luxuryFinish === 'chrome' ? 0.05 : 0.13;
  materials.blackTrim.needsUpdate = true;
}

export function applyLuxuryFinishToBoard(
  lightMat: THREE.MeshStandardMaterial,
  darkMat: THREE.MeshStandardMaterial,
  trimRailMat: THREE.MeshStandardMaterial,
  luxuryFinish: LuxuryFinishId
): void {
  const finish = getFinishSpec(luxuryFinish);
  lightMat.color.set(finish.boardLightHex[0]);
  lightMat.roughness = luxuryFinish === 'chrome' ? 0.12 : 0.18;
  lightMat.metalness = luxuryFinish === 'titanium' ? 0.18 : 0.10;
  lightMat.needsUpdate = true;

  darkMat.color.set(
    luxuryFinish === 'titanium' ? '#20222A' : luxuryFinish === 'quartz' ? '#171922' : '#0A0A0D'
  );
  darkMat.roughness = luxuryFinish === 'chrome' ? 0.14 : 0.22;
  darkMat.metalness = luxuryFinish === 'titanium' ? 0.18 : 0.10;
  darkMat.needsUpdate = true;

  trimRailMat.color.set(
    luxuryFinish === 'chrome' ? '#E4E4EA' : luxuryFinish === 'quartz' ? '#CBD5E1' : '#A8A8B3'
  );
  trimRailMat.roughness = luxuryFinish === 'chrome' ? 0.08 : 0.18;
  trimRailMat.needsUpdate = true;
}

function makeLathe(pts: [number, number][], radialSegs = 28): THREE.LatheGeometry {
  const vectors = pts.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vectors, radialSegs);
  geo.computeVertexNormals();
  return geo;
}

function makeKnightHeadGeo(styleId: PieceStyleId): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  if (styleId === 'bauhaus') {
    shape.moveTo(-0.14, 0.0);
    shape.lineTo(-0.14, 0.28);
    shape.lineTo(0.02, 0.45);
    shape.lineTo(0.18, 0.34);
    shape.lineTo(0.11, 0.23);
    shape.lineTo(0.02, 0.23);
    shape.lineTo(0.14, 0.0);
    shape.closePath();
  } else {
    shape.moveTo(-0.14, 0.0);
    shape.bezierCurveTo(-0.16, 0.15, -0.1, 0.28, -0.04, 0.36);
    shape.lineTo(0.02, 0.46);
    shape.lineTo(0.07, 0.41);
    shape.bezierCurveTo(0.17, 0.39, 0.22, 0.3, 0.19, 0.22);
    shape.bezierCurveTo(0.15, 0.19, 0.08, 0.2, 0.04, 0.21);
    shape.bezierCurveTo(0.1, 0.14, 0.15, 0.07, 0.14, 0.0);
    shape.closePath();
  }

  const depth = styleId === 'bauhaus' ? 0.16 : 0.14;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds composite 3–5 part procedural 3D chess piece groups grounded at y=0.
 */
export function buildPieceGroup(
  type: PieceType,
  color: PieceColor,
  styleId: PieceStyleId,
  materials: PieceMaterialSet
): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = color === 'w' ? materials.whiteBody : materials.blackBody;
  const trimMat = color === 'w' ? materials.whiteTrim : materials.blackTrim;

  const isBauhaus = styleId === 'bauhaus';
  const isImperial = styleId === 'imperial';
  const radialSegs = isBauhaus ? 12 : 28;

  // 1. Grounded Plinth Base (y: 0 -> 0.11)
  const baseProfile: [number, number][] = isBauhaus
    ? [
        [0, 0],
        [0.34, 0],
        [0.34, 0.08],
        [0.29, 0.11],
        [0, 0.11],
      ]
    : [
        [0, 0],
        [0.35, 0],
        [0.35, 0.04],
        [0.31, 0.08],
        [0.27, 0.11],
        [0, 0.11],
      ];
  const baseMesh = new THREE.Mesh(makeLathe(baseProfile, radialSegs), bodyMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // 2. Metallic Accent Collar Ring (y: 0.105)
  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.26, 0.02, 10, radialSegs),
    trimMat
  );
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = 0.11;
  collarRing.castShadow = true;
  group.add(collarRing);

  // 3. Primary Stem / Silhouette + Crown Details
  if (type === 'p') {
    const stemProfile: [number, number][] = isBauhaus
      ? [
          [0, 0.11],
          [0.2, 0.11],
          [0.16, 0.42],
          [0, 0.42],
        ]
      : [
          [0, 0.11],
          [0.23, 0.11],
          [0.15, 0.25],
          [0.11, 0.41],
          [0.17, 0.44],
          [0.1, 0.46],
          [0, 0.46],
        ];
    const stem = new THREE.Mesh(makeLathe(stemProfile, radialSegs), bodyMat);
    stem.castShadow = true;
    group.add(stem);

    const head = new THREE.Mesh(
      isBauhaus ? new THREE.CylinderGeometry(0.14, 0.14, 0.16, 16) : new THREE.SphereGeometry(0.145, 22, 18),
      isImperial ? trimMat : bodyMat
    );
    head.position.y = isBauhaus ? 0.52 : 0.58;
    head.castShadow = true;
    group.add(head);
  } else if (type === 'r') {
    const stemProfile: [number, number][] = isBauhaus
      ? [
          [0, 0.11],
          [0.23, 0.11],
          [0.21, 0.54],
          [0, 0.54],
        ]
      : [
          [0, 0.11],
          [0.26, 0.11],
          [0.2, 0.22],
          [0.18, 0.5],
          [0.24, 0.56],
          [0, 0.56],
        ];
    const stem = new THREE.Mesh(makeLathe(stemProfile, radialSegs), bodyMat);
    stem.castShadow = true;
    group.add(stem);

    const crownCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.22, 0.08, isBauhaus ? 8 : 24),
      trimMat
    );
    crownCollar.position.y = 0.59;
    crownCollar.castShadow = true;
    group.add(crownCollar);

    // 4 architectural battlements
    const merlonGeo = new THREE.BoxGeometry(0.1, 0.09, 0.08);
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const m = new THREE.Mesh(merlonGeo, bodyMat);
      m.position.set(Math.cos(angle) * 0.16, 0.67, Math.sin(angle) * 0.16);
      m.rotation.y = -angle;
      m.castShadow = true;
      group.add(m);
    }
  } else if (type === 'n') {
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.24, 0.16, radialSegs),
      bodyMat
    );
    pedestal.position.y = 0.19;
    pedestal.castShadow = true;
    group.add(pedestal);

    const neckTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.018, 8, radialSegs),
      trimMat
    );
    neckTrim.rotation.x = Math.PI / 2;
    neckTrim.position.y = 0.27;
    group.add(neckTrim);

    const headMesh = new THREE.Mesh(makeKnightHeadGeo(styleId), bodyMat);
    headMesh.position.y = 0.26;
    headMesh.rotation.y = color === 'w' ? 0 : Math.PI;
    headMesh.castShadow = true;
    group.add(headMesh);
  } else if (type === 'b') {
    const stemProfile: [number, number][] = [
      [0, 0.11],
      [0.25, 0.11],
      [0.16, 0.28],
      [0.12, 0.5],
      [0.18, 0.53],
      [0.11, 0.56],
      [0, 0.56],
    ];
    const stem = new THREE.Mesh(makeLathe(stemProfile, radialSegs), bodyMat);
    stem.castShadow = true;
    group.add(stem);

    const mitre = new THREE.Mesh(
      isBauhaus ? new THREE.ConeGeometry(0.16, 0.28, 12) : new THREE.SphereGeometry(0.155, 22, 18),
      bodyMat
    );
    mitre.scale.set(1, isBauhaus ? 1 : 1.35, 1);
    mitre.position.y = 0.72;
    mitre.castShadow = true;
    group.add(mitre);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 12), trimMat);
    finial.position.y = isBauhaus ? 0.89 : 0.94;
    finial.castShadow = true;
    group.add(finial);
  } else if (type === 'q') {
    const hScale = isImperial ? 1.08 : 1.0;
    const stemProfile: [number, number][] = [
      [0, 0.11],
      [0.27, 0.11],
      [0.18, 0.3],
      [0.13, 0.62 * hScale],
      [0.22, 0.67 * hScale],
      [0.16, 0.7 * hScale],
      [0, 0.7 * hScale],
    ];
    const stem = new THREE.Mesh(makeLathe(stemProfile, radialSegs), bodyMat);
    stem.castShadow = true;
    group.add(stem);

    const coronet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.16, 0.13, isBauhaus ? 8 : 24),
      trimMat
    );
    coronet.position.y = 0.76 * hScale;
    coronet.castShadow = true;
    group.add(coronet);

    // 6 crown pearls
    const pearlGeo = new THREE.SphereGeometry(0.036, 12, 10);
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI * 2) / 6;
      const p = new THREE.Mesh(pearlGeo, trimMat);
      p.position.set(Math.cos(angle) * 0.21, 0.84 * hScale, Math.sin(angle) * 0.21);
      group.add(p);
    }

    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 14), trimMat);
    orb.position.y = 0.89 * hScale;
    orb.castShadow = true;
    group.add(orb);
  } else if (type === 'k') {
    const hScale = isImperial ? 1.1 : 1.0;
    const stemProfile: [number, number][] = [
      [0, 0.11],
      [0.28, 0.11],
      [0.19, 0.32],
      [0.14, 0.68 * hScale],
      [0.24, 0.74 * hScale],
      [0.21, 0.83 * hScale],
      [0, 0.83 * hScale],
    ];
    const stem = new THREE.Mesh(makeLathe(stemProfile, radialSegs), bodyMat);
    stem.castShadow = true;
    group.add(stem);

    const upperRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.21, 0.022, 10, radialSegs),
      trimMat
    );
    upperRing.rotation.x = Math.PI / 2;
    upperRing.position.y = 0.74 * hScale;
    group.add(upperRing);

    // Sculpted Metallic Cross Finial
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.055), trimMat);
    vBar.position.y = 0.94 * hScale;
    vBar.castShadow = true;
    group.add(vBar);

    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.055), trimMat);
    hBar.position.y = 0.97 * hScale;
    hBar.castShadow = true;
    group.add(hBar);
  }

  return group;
}
