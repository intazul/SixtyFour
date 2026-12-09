import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { Chess, Square } from 'chess.js';
import {
  BlindfoldStage,
  CameraPreset,
  HintInfo,
  LuxuryFinishId,
  PieceColor,
  PieceStyleId,
  PieceType,
  XRayAnalysis,
} from '../types/chess';
import {
  applyLuxuryFinishToBoard,
  applyLuxuryFinishToMaterials,
  buildPieceGroup,
  createBrushedMetalTexture,
  createMarbleTextures,
  createPieceMaterials,
} from '../engine/chess3DAssets';
import { ChessPiece2D } from './ChessPieces2D';

interface Board3DProps {
  fen: string;
  orientation?: PieceColor;
  pieceStyle: PieceStyleId;
  luxuryFinish?: LuxuryFinishId;
  cameraPreset: CameraPreset;
  interactive?: boolean;
  autoQueen?: boolean;
  lastMove?: { from: string; to: string; captured?: PieceType; capturedColor?: PieceColor } | null;
  hint?: HintInfo | null;
  highlightSquares?: string[];
  fogVisibleSquares?: Set<string> | null;
  blindfoldStage?: BlindfoldStage;
  bountySquare?: string | null;
  xrayData?: XRayAnalysis | null;
  allowEmptySquareTap?: boolean;
  onMove: (from: string, to: string, promotion?: PieceType) => boolean;
  onSelectSquare?: (sq: string | null) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const EMPTY_HIGHLIGHTS: string[] = [];

function squareToWorld(sq: string): THREE.Vector3 {
  const f = FILES.indexOf(sq[0]);
  const r = RANKS.indexOf(sq[1]);
  // Center board at (0, 0, 0). Rank 8 is -3.5 Z, Rank 1 is +3.5 Z. File a is -3.5 X, File h is +3.5 X.
  return new THREE.Vector3(f - 3.5, 0, r - 3.5);
}

function getCameraCoords(preset: CameraPreset, orientation: PieceColor): THREE.Vector3 {
  const sign = orientation === 'w' ? 1 : -1;
  switch (preset) {
    case 'overhead':
      return new THREE.Vector3(0, 12.2, 2.2 * sign);
    case 'low':
      return new THREE.Vector3(0, 5.2, 9.8 * sign);
    case 'classic':
    default:
      return new THREE.Vector3(0, 8.6, 8.2 * sign);
  }
}

interface ActiveMoveAnim {
  group: THREE.Group;
  from: THREE.Vector3;
  to: THREE.Vector3;
  elapsed: number;
  duration: number;
}

interface ActiveCaptureAnim {
  group: THREE.Group;
  elapsed: number;
  duration: number;
}

const Board3DInner: React.FC<Board3DProps> = ({
  fen,
  orientation = 'w',
  pieceStyle,
  luxuryFinish = 'obsidian',
  cameraPreset,
  interactive = true,
  autoQueen = false,
  lastMove = null,
  hint = null,
  highlightSquares = EMPTY_HIGHLIGHTS,
  fogVisibleSquares = null,
  blindfoldStage = 'normal',
  bountySquare = null,
  xrayData = null,
  allowEmptySquareTap = false,
  onMove,
  onSelectSquare,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
  } | null>(null);
  const [webglError, setWebglError] = useState(false);

  const callbacksRef = useRef({ onMove, onSelectSquare });
  callbacksRef.current = { onMove, onSelectSquare };

  const stateRef = useRef({
    fen,
    orientation,
    pieceStyle,
    luxuryFinish,
    cameraPreset,
    interactive,
    autoQueen,
    selectedSquare,
    lastMove,
    hint,
    highlightSquares,
    fogVisibleSquares,
    blindfoldStage,
    bountySquare,
    xrayData,
    allowEmptySquareTap,
    pendingPromotion,
  });
  stateRef.current = {
    fen,
    orientation,
    pieceStyle,
    luxuryFinish,
    cameraPreset,
    interactive,
    autoQueen,
    selectedSquare,
    lastMove,
    hint,
    highlightSquares,
    fogVisibleSquares,
    blindfoldStage,
    bountySquare,
    xrayData,
    allowEmptySquareTap,
    pendingPromotion,
  };

  const sceneSyncRef = useRef<{
    syncPieces: () => void;
    syncHighlights: () => void;
    setCameraTarget: (preset: CameraPreset, orientation: PieceColor) => void;
  } | null>(null);

  const chess = useMemo(() => new Chess(fen), [fen]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software WebGL detection
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || 380;
    const height = container.clientHeight || 380;
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // 2. Scene, Studio Environment & Light Gallery Atmosphere
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EFEFF2');
    scene.fog = new THREE.FogExp2('#EFEFF2', 0.014);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
    const initPos = getCameraCoords(stateRef.current.cameraPreset, stateRef.current.orientation);
    camera.position.copy(initPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.15, 0);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 7.5;
    controls.maxDistance = 16.5;
    controls.minPolarAngle = 0.15;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.update();

    // 3. Three-Point Luxury Gallery Studio Lighting
    const hemiLight = new THREE.HemisphereLight('#FFFFFF', '#D4D4DC', 1.1);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFFDF9', 1.55);
    keyLight.position.set(5.5, 11, 6.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#D4D4E0', 0.75);
    rimLight.position.set(-6, 7, -6);
    scene.add(rimLight);

    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const softbox = new THREE.RectAreaLight('#FFFFFF', 1.6, 8, 8);
      softbox.position.set(0, 9, 0);
      softbox.lookAt(0, 0, 0);
      scene.add(softbox);
    }

    // 4. Luxury Dark Marble Chessboard Construction
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const darkMarble = createMarbleTextures('dark', maxAniso);
    const lightMarble = createMarbleTextures('light', maxAniso);
    const frameMarble = createMarbleTextures('frame', maxAniso);
    const brushedTex = createBrushedMetalTexture(maxAniso);
    const pieceMaterials = createPieceMaterials(brushedTex, stateRef.current.luxuryFinish);

    const darkSquareMat = new THREE.MeshStandardMaterial({
      map: darkMarble.map,
      roughnessMap: darkMarble.roughnessMap,
      roughness: 0.24,
      metalness: 0.08,
      envMapIntensity: 0.9,
    });

    const lightSquareMat = new THREE.MeshStandardMaterial({
      map: lightMarble.map,
      roughnessMap: lightMarble.roughnessMap,
      roughness: 0.2,
      metalness: 0.1,
      envMapIntensity: 1.0,
    });

    const frameMat = new THREE.MeshStandardMaterial({
      map: frameMarble.map,
      roughnessMap: frameMarble.roughnessMap,
      roughness: 0.3,
      metalness: 0.22,
    });

    const trimRailMat = new THREE.MeshStandardMaterial({
      color: '#B4B4BE',
      metalness: 0.92,
      roughness: 0.16,
    });
    applyLuxuryFinishToBoard(lightSquareMat, darkSquareMat, trimRailMat, stateRef.current.luxuryFinish);

    const boardGroup = new THREE.Group();
    scene.add(boardGroup);

    // Outer Obsidian Marble Plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.96, 0.34, 8.96), frameMat);
    plinth.position.y = -0.22;
    plinth.receiveShadow = true;
    boardGroup.add(plinth);

    // Outer Metallic Bevel Rim
    const outerRim = new THREE.Mesh(new THREE.BoxGeometry(9.02, 0.05, 9.02), trimRailMat);
    outerRim.position.y = -0.37;
    boardGroup.add(outerRim);

    // Brushed metallic inlay border around the 64 squares
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(8.12, 0.045, 8.12), trimRailMat);
    inlay.position.y = -0.042;
    boardGroup.add(inlay);

    // Grounded Contact Shadow Plane beneath plinth
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.4;
    boardGroup.add(shadowPlane);

    // 64 Marble Squares (Raycast Layer 1)
    const squareGeo = new THREE.BoxGeometry(0.996, 0.06, 0.996);
    const squareMeshes: THREE.Mesh[] = [];
    const squareMap = new Map<string, THREE.Mesh>();

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sqName = `${FILES[c]}${RANKS[r]}`;
        const isLight = (r + c) % 2 === 0;
        const sqMesh = new THREE.Mesh(squareGeo, isLight ? lightSquareMat : darkSquareMat);
        sqMesh.position.set(c - 3.5, -0.03, r - 3.5);
        sqMesh.receiveShadow = true;
        sqMesh.userData.square = sqName;
        sqMesh.layers.enable(1);
        boardGroup.add(sqMesh);
        squareMeshes.push(sqMesh);
        squareMap.set(sqName, sqMesh);
      }
    }

    // 5. Highlight & Hint Overlay Group
    const overlayGroup = new THREE.Group();
    scene.add(overlayGroup);

    const ringGeo = new THREE.RingGeometry(0.32, 0.43, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const dotGeo = new THREE.CircleGeometry(0.14, 24);
    dotGeo.rotateX(-Math.PI / 2);
    const tileOverlayGeo = new THREE.PlaneGeometry(0.94, 0.94);
    tileOverlayGeo.rotateX(-Math.PI / 2);

    const matSelected = new THREE.MeshBasicMaterial({
      color: '#18181B',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const matLegalDot = new THREE.MeshBasicMaterial({
      color: '#52525B',
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    const matLastMove = new THREE.MeshBasicMaterial({
      color: '#A1A1AA',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const matHint = new THREE.MeshBasicMaterial({
      color: '#27272A',
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });
    const matFog = new THREE.MeshBasicMaterial({
      color: '#030305',
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const matBounty = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });

    // 6. Pieces & Animations Container
    const piecesGroup = new THREE.Group();
    scene.add(piecesGroup);
    const pieceBySquare = new Map<string, THREE.Group>();
    const activeMoves: ActiveMoveAnim[] = [];
    const activeCaptures: ActiveCaptureAnim[] = [];
    let currentRenderedFen = '';
    let currentRenderedStyle = stateRef.current.pieceStyle;
    let currentRenderedFinish = stateRef.current.luxuryFinish;
    let currentRenderedBlindfold = stateRef.current.blindfoldStage;
    let currentFogCount = -1;

    // Camera transition state
    let cameraGoal: THREE.Vector3 | null = null;
    controls.addEventListener('start', () => {
      cameraGoal = null;
    });

    const clearGroupChildren = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        grp.remove(grp.children[0]);
      }
    };

    const syncHighlights = () => {
      clearGroupChildren(overlayGroup);
      const st = stateRef.current;
      const c = new Chess(st.fen);

      // Last move squares
      if (st.lastMove) {
        [st.lastMove.from, st.lastMove.to].forEach((sq) => {
          const pos = squareToWorld(sq);
          const m = new THREE.Mesh(tileOverlayGeo, matLastMove);
          m.position.set(pos.x, 0.004, pos.z);
          overlayGroup.add(m);
        });
      }

      // Hint / Lesson highlighted squares
      const hSquares = new Set<string>(st.highlightSquares);
      if (st.hint) {
        hSquares.add(st.hint.from);
        hSquares.add(st.hint.to);
      }
      hSquares.forEach((sq) => {
        const pos = squareToWorld(sq);
        const m = new THREE.Mesh(tileOverlayGeo, matHint);
        m.position.set(pos.x, 0.006, pos.z);
        overlayGroup.add(m);
      });

      // Selected square + legal move rings/dots
      if (st.selectedSquare) {
        const selPos = squareToWorld(st.selectedSquare);
        const selRing = new THREE.Mesh(ringGeo, matSelected);
        selRing.position.set(selPos.x, 0.008, selPos.z);
        overlayGroup.add(selRing);

        const moves = c.moves({ square: st.selectedSquare as Square, verbose: true });
        for (const mv of moves) {
          const p = squareToWorld(mv.to);
          const mesh = new THREE.Mesh(mv.captured ? ringGeo : dotGeo, matLegalDot);
          mesh.position.set(p.x, 0.009, p.z);
          overlayGroup.add(mesh);
        }
      }

      // Fog of War dark veil squares
      if (st.fogVisibleSquares) {
        for (let r = 0; r < 8; r++) {
          for (let col = 0; col < 8; col++) {
            const sqName = `${FILES[col]}${RANKS[r]}`;
            if (!st.fogVisibleSquares.has(sqName)) {
              const p = squareToWorld(sqName);
              const fogMesh = new THREE.Mesh(tileOverlayGeo, matFog);
              fogMesh.position.set(p.x, 0.012, p.z);
              overlayGroup.add(fogMesh);
            }
          }
        }
      }

      // Bounty target ring
      if (st.bountySquare && (!st.fogVisibleSquares || st.fogVisibleSquares.has(st.bountySquare))) {
        const bp = squareToWorld(st.bountySquare);
        const bountyRing = new THREE.Mesh(ringGeo, matBounty);
        bountyRing.position.set(bp.x, 0.013, bp.z);
        overlayGroup.add(bountyRing);
      }

      // X-Ray Threat Lens rings
      if (st.xrayData) {
        st.xrayData.hangingOwn.forEach((sq) => {
          const xp = squareToWorld(sq);
          const r = new THREE.Mesh(ringGeo, matSelected);
          r.position.set(xp.x, 0.014, xp.z);
          overlayGroup.add(r);
        });
        st.xrayData.hangingEnemy.forEach((sq) => {
          const xp = squareToWorld(sq);
          const r = new THREE.Mesh(ringGeo, matBounty);
          r.position.set(xp.x, 0.014, xp.z);
          overlayGroup.add(r);
        });
      }

      // 3D Hint Beam Line
      if (st.hint) {
        const fromPos = squareToWorld(st.hint.from).setY(0.08);
        const toPos = squareToWorld(st.hint.to).setY(0.08);
        const lineGeo = new THREE.BufferGeometry().setFromPoints([fromPos, toPos]);
        const line = new THREE.Line(
          lineGeo,
          new THREE.LineBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.9 })
        );
        overlayGroup.add(line);
      }
    };

    const syncPieces = () => {
      const st = stateRef.current;
      const fogKey = st.fogVisibleSquares ? st.fogVisibleSquares.size : -1;
      const fenChanged = st.fen !== currentRenderedFen;
      const styleChanged = st.pieceStyle !== currentRenderedStyle;
      const finishChanged = st.luxuryFinish !== currentRenderedFinish;
      const blindfoldChanged = st.blindfoldStage !== currentRenderedBlindfold;
      const fogChanged = fogKey !== currentFogCount || fenChanged;
      if (!fenChanged && !styleChanged && !finishChanged && !blindfoldChanged && !fogChanged) return;

      if (finishChanged) {
        applyLuxuryFinishToMaterials(pieceMaterials, brushedTex, st.luxuryFinish);
        applyLuxuryFinishToBoard(lightSquareMat, darkSquareMat, trimRailMat, st.luxuryFinish);
      }

      // Capture fade-out if a piece was captured on lastMove.to
      if (
        fenChanged &&
        !styleChanged &&
        st.lastMove?.captured &&
        st.lastMove.capturedColor &&
        pieceBySquare.has(st.lastMove.to)
      ) {
        const capturedObj = pieceBySquare.get(st.lastMove.to)!;
        pieceBySquare.delete(st.lastMove.to);
        activeCaptures.push({ group: capturedObj, elapsed: 0, duration: 0.26 });
      }

      pieceBySquare.forEach((grp) => piecesGroup.remove(grp));
      pieceBySquare.clear();
      activeMoves.length = 0;

      const c = new Chess(st.fen);
      const b = c.board();
      for (let r = 0; r < 8; r++) {
        for (let col = 0; col < 8; col++) {
          const sqPiece = b[r][col];
          if (!sqPiece) continue;
          const sqName = `${FILES[col]}${RANKS[r]}`;
          if (st.fogVisibleSquares && !st.fogVisibleSquares.has(sqName)) continue;
          if (st.blindfoldStage === 'hidden') continue;

          const effectiveType = st.blindfoldStage === 'dots' ? 'p' : sqPiece.type;
          const grp = buildPieceGroup(effectiveType, sqPiece.color, st.pieceStyle, pieceMaterials);
          const targetPos = squareToWorld(sqName);
          grp.userData.square = sqName;

          if (fenChanged && !styleChanged && st.lastMove && st.lastMove.to === sqName) {
            const fromPos = squareToWorld(st.lastMove.from);
            grp.position.copy(fromPos);
            activeMoves.push({
              group: grp,
              from: fromPos,
              to: targetPos,
              elapsed: 0,
              duration: 0.22,
            });
          } else {
            grp.position.copy(targetPos);
          }

          piecesGroup.add(grp);
          pieceBySquare.set(sqName, grp);
        }
      }

      currentRenderedFen = st.fen;
      currentRenderedStyle = st.pieceStyle;
      currentRenderedFinish = st.luxuryFinish;
      currentRenderedBlindfold = st.blindfoldStage;
      currentFogCount = fogKey;
      syncHighlights();
      requestRender();
    };

    sceneSyncRef.current = {
      syncPieces,
      syncHighlights,
      setCameraTarget: (preset, orient) => {
        cameraGoal = getCameraCoords(preset, orient);
        requestRender();
      },
    };

    // Initial render population
    syncPieces();
    syncHighlights();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 7. Pointer Raycasting (Tap vs Orbit drag guard)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 8) return; // Was an orbit drag, not a square tap

      const st = stateRef.current;
      if (!st.interactive && !st.allowEmptySquareTap) return;
      if (st.pendingPromotion) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(squareMeshes, false);
      if (hits.length === 0) return;

      const sqName = hits[0].object.userData.square as string;
      if (st.allowEmptySquareTap) {
        setSelectedSquare(sqName);
        callbacksRef.current.onSelectSquare?.(sqName);
        return;
      }
      const c = new Chess(st.fen);
      const turn = c.turn();
      const targetPiece = c.get(sqName as Square);

      if (st.selectedSquare) {
        const moves = c.moves({ square: st.selectedSquare as Square, verbose: true });
        const legal = moves.find((m) => m.to === sqName);
        if (legal) {
          const needsPromo = moves.some((m) => m.to === sqName && m.promotion);
          if (needsPromo && !st.autoQueen) {
            setPendingPromotion({ from: st.selectedSquare, to: sqName, color: turn });
            return;
          }
          const ok = callbacksRef.current.onMove(
            st.selectedSquare,
            sqName,
            needsPromo ? 'q' : undefined
          );
          if (ok) {
            setSelectedSquare(null);
            callbacksRef.current.onSelectSquare?.(null);
            return;
          }
        }
      }

      if (targetPiece && targetPiece.color === turn) {
        const next = st.selectedSquare === sqName ? null : sqName;
        setSelectedSquare(next);
        callbacksRef.current.onSelectSquare?.(next);
      } else {
        setSelectedSquare(null);
        callbacksRef.current.onSelectSquare?.(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // 8. Coalesced On-Demand & Transition Render Loop (Software WebGL Safe)
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || !gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const delta = Math.min(clock.getDelta(), 0.05);
        let needsAnotherFrame = false;

        // Smooth camera preset transition
        if (cameraGoal) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, cameraGoal.x, 7, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, cameraGoal.y, 7, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, cameraGoal.z, 7, delta);
          if (camera.position.distanceTo(cameraGoal) < 0.03) {
            camera.position.copy(cameraGoal);
            cameraGoal = null;
          } else {
            needsAnotherFrame = true;
          }
        }

        // Smooth parabolic move animations
        for (let i = activeMoves.length - 1; i >= 0; i--) {
          const anim = activeMoves[i];
          anim.elapsed += delta;
          const t = Math.min(1, anim.elapsed / anim.duration);
          const eased = 1 - Math.pow(1 - t, 3);
          anim.group.position.lerpVectors(anim.from, anim.to, eased);
          anim.group.position.y = Math.sin(t * Math.PI) * 0.42;
          if (t >= 1) {
            anim.group.position.copy(anim.to);
            activeMoves.splice(i, 1);
          } else {
            needsAnotherFrame = true;
          }
        }

        // Smooth capture lift & shrink animations
        for (let i = activeCaptures.length - 1; i >= 0; i--) {
          const cap = activeCaptures[i];
          cap.elapsed += delta;
          const t = Math.min(1, cap.elapsed / cap.duration);
          const scale = Math.max(0.01, 1 - t);
          cap.group.scale.setScalar(scale);
          cap.group.position.y = t * 0.55;
          cap.group.rotation.y += delta * 6;
          if (t >= 1) {
            piecesGroup.remove(cap.group);
            activeCaptures.splice(i, 1);
          } else {
            needsAnotherFrame = true;
          }
        }

        const controlsUpdated = controls.update();
        if (controlsUpdated && !isSoftwareGl) {
          needsAnotherFrame = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsAnotherFrame) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    controls.addEventListener('change', requestRender);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          requestRender();
        }
      }
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      darkMarble.map.dispose();
      darkMarble.roughnessMap.dispose();
      lightMarble.map.dispose();
      lightMarble.roughnessMap.dispose();
      frameMarble.map.dispose();
      frameMarble.roughnessMap.dispose();
      brushedTex.dispose();
      pieceMaterials.whiteBody.dispose();
      pieceMaterials.whiteTrim.dispose();
      pieceMaterials.blackBody.dispose();
      pieceMaterials.blackTrim.dispose();
      envRT.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Sync pieces & highlights on FEN, style, finish, fog, or blindfold updates
  useEffect(() => {
    sceneSyncRef.current?.syncPieces();
  }, [fen, pieceStyle, luxuryFinish, blindfoldStage, fogVisibleSquares]);

  useEffect(() => {
    sceneSyncRef.current?.syncHighlights();
  }, [selectedSquare, lastMove, hint, highlightSquares, fogVisibleSquares, bountySquare, xrayData]);

  useEffect(() => {
    sceneSyncRef.current?.setCameraTarget(cameraPreset, orientation);
  }, [cameraPreset, orientation]);

  // Clear selection when turn changes
  useEffect(() => {
    setSelectedSquare(null);
  }, [fen]);

  if (webglError) {
    return (
      <div className="w-full aspect-square rounded-xl marble-frame flex flex-col items-center justify-center p-6 text-center border border-white/10">
        <p className="text-sm font-extrabold text-white mb-1">3D Viewport Unavailable</p>
        <p className="text-xs font-bold text-zinc-400">
          Hardware WebGL context could not be initialized. Switch to 2D view for seamless play.
        </p>
      </div>
    );
  }

  return (
    <div className="relative w-full aspect-square rounded-xl overflow-hidden marble-frame border border-white/10">
      <div ref={mountRef} className="w-full h-full touch-none" />

      {/* Subtle status cue for 3D check */}
      {chess.inCheck() && (
        <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 bg-white/95 border border-black/15 rounded text-[11px] font-extrabold tracking-wide text-[#09090B] shadow-sm">
          Check
        </div>
      )}

      {/* Pawn Promotion Light-Mode Modal */}
      {pendingPromotion && (
        <div className="absolute inset-0 z-30 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 animate-smooth-enter">
          <div className="bg-white border border-black/15 rounded-2xl p-4 shadow-2xl w-full max-w-[260px] animate-smooth-enter">
            <p className="text-xs text-zinc-700 font-extrabold text-center mb-3 tracking-wide">
              Select Promotion Piece
            </p>
            <div className="grid grid-cols-4 gap-2">
              {(['q', 'r', 'b', 'n'] as PieceType[]).map((pType) => (
                <button
                  key={pType}
                  type="button"
                  onClick={() => {
                    onMove(pendingPromotion.from, pendingPromotion.to, pType);
                    setPendingPromotion(null);
                    setSelectedSquare(null);
                    onSelectSquare?.(null);
                  }}
                  className="aspect-square rounded-xl bg-[#F4F4F6] hover:bg-zinc-200 border border-black/10 p-2 flex items-center justify-center transition-transform transition-colors duration-150 active:scale-95"
                >
                  <ChessPiece2D
                    type={pType}
                    color={pendingPromotion.color}
                    styleId={pieceStyle}
                    luxuryFinish={luxuryFinish}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const Board3D = React.memo(Board3DInner);
