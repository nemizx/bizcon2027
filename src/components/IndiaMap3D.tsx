import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  INDIA_STATES_GEOMETRY,
  INDIAN_STATES_LIST,
  INDUSTRIES_LIST,
} from '../data/indiaGeoData';
import {
  CityMapStat,
  PublicMapPayload,
  RegistrationCategory,
  StateMapStat,
} from '../types/bizcon';
import {
  Compass,
  RotateCcw,
  Users,
  MapPin,
  ChevronDown,
  ChevronUp,
  Layers,
  Building2,
  X,
  ShieldCheck,
} from 'lucide-react';

interface IndiaMap3DProps {
  categories: RegistrationCategory[];
  onRegisterClick: () => void;
}

// Convert Longitude (68..97) & Latitude (8..37) to 3D Scene X, Z coordinates centered at (82.5, 22.5)
function lngLatToScene(lng: number, lat: number): [number, number] {
  const x = (lng - 82.0) * 1.35;
  const z = -(lat - 22.5) * 1.35;
  return [x, z];
}

// Reusable module-scope math helpers to avoid GC in render loop
const _vec3Target = new THREE.Vector3();
const _vec3CamPos = new THREE.Vector3();

export const IndiaMap3D: React.FC<IndiaMap3DProps> = ({ categories, onRegisterClick }) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [mapData, setMapData] = useState<PublicMapPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters
  const [selectedStateFilter, setSelectedStateFilter] = useState<string>('');
  const [selectedCityFilter, setSelectedCityFilter] = useState<string>('');
  const [selectedIndustryFilter, setSelectedIndustryFilter] = useState<string>('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('');

  // Interactive Selection & Hover
  const [hoveredState, setHoveredState] = useState<{
    name: string;
    count: number;
    citiesCount: number;
  } | null>(null);
  const [activeStateDetail, setActiveStateDetail] = useState<StateMapStat | null>(null);
  const [activeCityDetail, setActiveCityDetail] = useState<CityMapStat | null>(null);

  // View mode: '3D' (Three.js WebGL) or '2D' (Lightweight SVG fallback for mobile or user toggle)
  const [viewMode, setViewMode] = useState<'3D' | '2D'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? '2D' : '3D'
  );
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);

  // Mutable refs for Three.js scene interaction
  const sceneObjectsRef = useRef<{
    stateMeshes: Map<string, THREE.Mesh>;
    cityMarkerGroup: THREE.Group | null;
    requestRender: (() => void) | null;
    flyToState: ((stateName: string | null) => void) | null;
  }>({
    stateMeshes: new Map(),
    cityMarkerGroup: null,
    requestRender: null,
    flyToState: null,
  });

  const mapDataRef = useRef<PublicMapPayload | null>(null);
  mapDataRef.current = mapData;

  const fetchMapStats = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedStateFilter) params.set('state', selectedStateFilter);
      if (selectedCityFilter) params.set('city', selectedCityFilter);
      if (selectedIndustryFilter) params.set('industry', selectedIndustryFilter);
      if (selectedCategoryFilter) params.set('category', selectedCategoryFilter);

      const res = await fetch(`/api/public/map?${params.toString()}`);
      if (res.ok) {
        const data: PublicMapPayload = await res.json();
        setMapData(data);
      }
    } catch {
      // Keep previous data on transient error
    } finally {
      setLoading(false);
    }
  }, [selectedStateFilter, selectedCityFilter, selectedIndustryFilter, selectedCategoryFilter]);

  useEffect(() => {
    fetchMapStats();
    const interval = window.setInterval(fetchMapStats, 12000);
    return () => window.clearInterval(interval);
  }, [fetchMapStats]);

  // Initialize Three.js Scene when viewMode === '3D'
  useEffect(() => {
    if (viewMode !== '3D') return;
    const container = canvasMountRef.current;
    if (!container) return;

    // 1. Software WebGL Guard (per Three.js skill directive)
    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setViewMode('2D');
      return;
    }

    const width = container.clientWidth || 1000;
    const height = container.clientHeight || 620;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0E052A');
    scene.fog = new THREE.FogExp2('#0E052A', 0.011);

    // 2. Studio Environment Map Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 250);
    camera.position.set(0, 34, 32);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.25;
    controls.minPolarAngle = 0.25;
    controls.minDistance = 12;
    controls.maxDistance = 65;
    controls.target.set(0, 0, 1);

    // 3. Balanced 3-Point Studio Lighting Rig (Warm Key + Cool Hemisphere Fill + Rim)
    const hemiLight = new THREE.HemisphereLight('#00AEEF', '#1A0B4E', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.8);
    keyLight.position.set(16, 32, 18);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 5;
    keyLight.shadow.camera.far = 80;
    const d = 28;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#E11D74', 0.9);
    rimLight.position.set(-22, 18, -16);
    scene.add(rimLight);

    // 4. Base Architectural Plinth & Coordinate Grid (Offset on Y to avoid Z-fighting)
    const basePlateGeo = new THREE.CylinderGeometry(28, 30, 0.5, 64);
    const basePlateMat = new THREE.MeshStandardMaterial({
      color: '#120636',
      roughness: 0.7,
      metalness: 0.25,
    });
    const basePlate = new THREE.Mesh(basePlateGeo, basePlateMat);
    basePlate.position.set(0, -0.35, 0);
    basePlate.receiveShadow = true;
    scene.add(basePlate);

    const gridHelper = new THREE.GridHelper(56, 28, '#00AEEF', '#2B156E');
    gridHelper.position.y = -0.05;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.28;
    scene.add(gridHelper);

    // 5. Extruded 3D India State Blocks
    const statesGroup = new THREE.Group();
    const stateMeshesMap = new Map<string, THREE.Mesh>();
    const clickableMeshes: THREE.Object3D[] = [];

    for (const st of INDIA_STATES_GEOMETRY) {
      const shape = new THREE.Shape();
      st.polygon.forEach(([lng, lat], idx) => {
        const [sx, sz] = lngLatToScene(lng, lat);
        // ExtrudeGeometry extrudes along +Z, and we rotate -Math.PI/2 around X
        // Wait: rotating -PI/2 around X maps local (x, y, z) -> world (x, z, -y)
        // So local Y should be -sz!
        if (idx === 0) shape.moveTo(sx, -sz);
        else shape.lineTo(sx, -sz);
      });
      shape.closePath();

      const isHostState = st.name === 'Maharashtra';
      const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: isHostState ? 0.85 : 0.55,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 2,
      });

      const stateMat = new THREE.MeshStandardMaterial({
        color: isHostState ? '#2D1482' : '#1E0D57',
        emissive: isHostState ? '#003852' : '#090320',
        roughness: 0.35,
        metalness: 0.55,
      });

      const mesh = new THREE.Mesh(extrudeGeo, stateMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.castShadow = !isSoftwareGl;
      mesh.receiveShadow = true;
      mesh.userData = {
        type: 'STATE',
        stateName: st.name,
        stateCode: st.code,
        baseColor: isHostState ? '#2D1482' : '#1E0D57',
      };

      // Luminous Cyan State Boundary Line
      const edgesGeo = new THREE.EdgesGeometry(extrudeGeo, 22);
      const edgesMat = new THREE.LineBasicMaterial({
        color: isHostState ? '#00AEEF' : '#6A4FC7',
        transparent: true,
        opacity: isHostState ? 0.95 : 0.65,
      });
      const edgesLine = new THREE.LineSegments(edgesGeo, edgesMat);
      mesh.add(edgesLine);

      statesGroup.add(mesh);
      stateMeshesMap.set(st.name, mesh);
      clickableMeshes.push(mesh);
    }
    scene.add(statesGroup);

    // 6. Composite Multi-Part Host Conclave Beacon at Pune (FLAME University)
    const [puneX, puneZ] = lngLatToScene(73.8567, 18.5204);
    const hostBeaconGroup = new THREE.Group();
    hostBeaconGroup.position.set(puneX, 0.92, puneZ);

    const plinthMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.8, 0.22, 6),
      new THREE.MeshStandardMaterial({ color: '#C59B27', metalness: 0.85, roughness: 0.2 })
    );
    const spireMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.38, 1.8, 6),
      new THREE.MeshStandardMaterial({
        color: '#00AEEF',
        emissive: '#00AEEF',
        emissiveIntensity: 0.6,
        metalness: 0.4,
        roughness: 0.2,
      })
    );
    spireMesh.position.y = 0.95;
    const crownDiamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshStandardMaterial({
        color: '#CCFF00',
        emissive: '#CCFF00',
        emissiveIntensity: 0.8,
        metalness: 0.7,
        roughness: 0.15,
      })
    );
    crownDiamond.position.y = 2.1;

    hostBeaconGroup.add(plinthMesh, spireMesh, crownDiamond);
    scene.add(hostBeaconGroup);

    const cityMarkerGroup = new THREE.Group();
    scene.add(cityMarkerGroup);

    sceneObjectsRef.current.stateMeshes = stateMeshesMap;
    sceneObjectsRef.current.cityMarkerGroup = cityMarkerGroup;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // 7. Camera Transition & On-Demand Render Loop with Software WebGL Pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let activeTransition = false;
    _vec3Target.set(0, 0, 1);
    _vec3CamPos.set(0, 34, 32);

    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    }

    function requestRender() {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const dt = Math.min(clock.getDelta(), 0.1);

        if (activeTransition) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _vec3CamPos.x, 5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _vec3CamPos.y, 5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _vec3CamPos.z, 5, dt);

          controls.target.x = THREE.MathUtils.damp(controls.target.x, _vec3Target.x, 5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _vec3Target.y, 5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _vec3Target.z, 5, dt);

          if (
            camera.position.distanceTo(_vec3CamPos) < 0.15 &&
            controls.target.distanceTo(_vec3Target) < 0.15
          ) {
            activeTransition = false;
          } else {
            renderDirty = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    sceneObjectsRef.current.requestRender = requestRender;

    sceneObjectsRef.current.flyToState = (stateName: string | null) => {
      if (!stateName) {
        _vec3Target.set(0, 0, 1);
        _vec3CamPos.set(0, 34, 32);
        activeTransition = true;
        requestRender();
        return;
      }
      const stGeo = INDIA_STATES_GEOMETRY.find(
        (s) => s.name.toLowerCase() === stateName.toLowerCase()
      );
      if (stGeo) {
        const [sx, sz] = lngLatToScene(stGeo.center[0], stGeo.center[1]);
        _vec3Target.set(sx, 0.5, sz);
        _vec3CamPos.set(sx, 18, sz + 15);
        activeTransition = true;
        requestRender();
      }
    };

    controls.addEventListener('start', () => {
      activeTransition = false;
    });
    controls.addEventListener('change', () => {
      requestRender();
    });

    // 8. Throttled Raycasting for State & City Marker Hover/Click
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let lastRaycastTime = 0;

    const handlePointerMove = (e: MouseEvent) => {
      const now = Date.now();
      if (now - lastRaycastTime < 45) return;
      lastRaycastTime = now;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const targets = [...clickableMeshes, ...cityMarkerGroup.children];
      const hits = raycaster.intersectObjects(targets, true);

      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.type && obj.parent) {
          obj = obj.parent;
        }
        if (obj?.userData?.type === 'STATE') {
          renderer.domElement.style.cursor = 'pointer';
          const stName = obj.userData.stateName;
          const stStat = mapDataRef.current?.states.find(
            (s) => s.state.toLowerCase() === stName.toLowerCase()
          );
          setHoveredState({
            name: stName,
            count: stStat?.totalCount || 0,
            citiesCount: stStat?.cities.length || 0,
          });
          return;
        } else if (obj?.userData?.type === 'CITY') {
          renderer.domElement.style.cursor = 'pointer';
          const cityStat = obj.userData.cityStat as CityMapStat;
          setHoveredState({
            name: `${cityStat.city}, ${cityStat.state}`,
            count: cityStat.count,
            citiesCount: 1,
          });
          return;
        }
      }

      renderer.domElement.style.cursor = 'grab';
      setHoveredState(null);
    };

    const handleClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const targets = [... cityMarkerGroup.children, ...clickableMeshes];
      const hits = raycaster.intersectObjects(targets, true);

      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.type && obj.parent) {
          obj = obj.parent;
        }

        if (obj?.userData?.type === 'CITY') {
          const cityStat = obj.userData.cityStat as CityMapStat;
          setActiveCityDetail(cityStat);
          const stStat = mapDataRef.current?.states.find(
            (s) => s.state.toLowerCase() === cityStat.state.toLowerCase()
          );
          if (stStat) setActiveStateDetail(stStat);
          return;
        }

        if (obj?.userData?.type === 'STATE') {
          const stName = obj.userData.stateName;
          const stStat = mapDataRef.current?.states.find(
            (s) => s.state.toLowerCase() === stName.toLowerCase()
          );
          setActiveCityDetail(null);
          setActiveStateDetail(
            stStat || {
              state: stName,
              code: obj.userData.stateCode,
              totalCount: 0,
              aggregatedMinorCitiesCount: 0,
              categories: {},
              industries: {},
              cities: [],
            }
          );
          sceneObjectsRef.current.flyToState?.(stName);
        }
      }
    };

    renderer.domElement.addEventListener('mousemove', handlePointerMove);
    renderer.domElement.addEventListener('click', handleClick);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 1000;
      const h = container.clientHeight || 620;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', handleResize);

    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('mousemove', handlePointerMove);
      renderer.domElement.removeEventListener('click', handleClick);
      controls.dispose();
      renderer.dispose();
    };
  }, [viewMode]);

  // Synchronize 3D State Colors & City Markers whenever mapData changes
  useEffect(() => {
    if (viewMode !== '3D' || !mapData) return;
    const { stateMeshes, cityMarkerGroup, requestRender } = sceneObjectsRef.current;
    if (!cityMarkerGroup) return;

    // 1. Update State Elevation Color Intensity based on Registration Count
    for (const [stName, mesh] of stateMeshes.entries()) {
      const stStat = mapData.states.find((s) => s.state.toLowerCase() === stName.toLowerCase());
      const count = stStat?.totalCount || 0;
      const mat = mesh.material as THREE.MeshStandardMaterial;

      if (count > 0) {
        const intensity = Math.min(1, count / 15);
        mat.color.set('#2E1685').lerp(new THREE.Color('#0077B6'), intensity * 0.65);
        mat.emissive.set('#003554').lerp(new THREE.Color('#00AEEF'), intensity * 0.35);
        mesh.scale.z = 1 + Math.min(1.6, count * 0.12);
      } else {
        const isHost = stName === 'Maharashtra';
        mat.color.set(isHost ? '#2D1482' : '#1E0D57');
        mat.emissive.set(isHost ? '#00283D' : '#090320');
        mesh.scale.z = 1;
      }
    }

    // 2. Rebuild Composite 3D City Markers & Connecting Arcs to Pune
    while (cityMarkerGroup.children.length > 0) {
      const child = cityMarkerGroup.children[0];
      cityMarkerGroup.remove(child);
    }

    const [puneX, puneZ] = lngLatToScene(73.8567, 18.5204);

    for (const cityStat of mapData.cities) {
      // Respect minimum city aggregation threshold: only show discrete city pillar if count >= threshold
      if (cityStat.aggregatedIntoState) continue;

      const [cx, cz] = lngLatToScene(cityStat.lng, cityStat.lat);
      const height = Math.min(6.5, 1.1 + Math.log2(cityStat.count + 1) * 1.15);

      // Composite 3-part 3D City Pillar Group (Base Ring + Hexagonal Column + Glowing Crown Cap)
      const markerGroup = new THREE.Group();
      markerGroup.position.set(cx, 0.75, cz);
      markerGroup.userData = {
        type: 'CITY',
        cityStat,
      };

      const ringGeo = new THREE.RingGeometry(0.32, 0.52, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#00AEEF',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.y = 0.05;

      const pillarGeo = new THREE.CylinderGeometry(0.18, 0.24, height, 6);
      const pillarMat = new THREE.MeshStandardMaterial({
        color: '#00AEEF',
        emissive: '#00AEEF',
        emissiveIntensity: 0.45,
        metalness: 0.65,
        roughness: 0.2,
      });
      const pillarMesh = new THREE.Mesh(pillarGeo, pillarMat);
      pillarMesh.position.y = height / 2;

      const capGeo = new THREE.BoxGeometry(0.36, 0.16, 0.36);
      const capMat = new THREE.MeshStandardMaterial({
        color: '#CCFF00',
        emissive: '#CCFF00',
        emissiveIntensity: 0.7,
        metalness: 0.3,
        roughness: 0.25,
      });
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.position.y = height + 0.1;

      markerGroup.add(ringMesh, pillarMesh, capMesh);
      cityMarkerGroup.add(markerGroup);

      // Subtle connecting arc to Pune Host Venue
      const dist = Math.hypot(cx - puneX, cz - puneZ);
      if (dist > 0.6) {
        const midX = (cx + puneX) / 2;
        const midZ = (cz + puneZ) / 2;
        const arcHeight = Math.min(5.5, 1.5 + dist * 0.22);
        const curve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(cx, 0.9 + height, cz),
          new THREE.Vector3(midX, arcHeight + 1.5, midZ),
          new THREE.Vector3(puneX, 2.5, puneZ)
        );
        const arcGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(24));
        const arcMat = new THREE.LineBasicMaterial({
          color: '#00AEEF',
          transparent: true,
          opacity: 0.38,
        });
        const arcLine = new THREE.Line(arcGeo, arcMat);
        cityMarkerGroup.add(arcLine);
      }
    }

    requestRender?.();
  }, [mapData, viewMode]);

  const handleResetView = () => {
    setSelectedStateFilter('');
    setSelectedCityFilter('');
    setSelectedIndustryFilter('');
    setSelectedCategoryFilter('');
    setActiveStateDetail(null);
    setActiveCityDetail(null);
    sceneObjectsRef.current.flyToState?.(null);
  };

  return (
    <section id="india-map" className="relative py-20 border-t border-[#00AEEF]/20 bg-[#0D0528]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div>
            <div className="text-xs font-mono uppercase tracking-[0.2em] text-[#00AEEF] mb-2">
              LIVE NATIONAL PARTICIPATION · PRIVACY-SAFE AGGREGATION
            </div>
            <h2 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-white">
              INTERACTIVE 3D INDIA{' '}
              <span className="text-[#00AEEF]">PARTICIPATION MAP &gt;&gt;</span>
            </h2>
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl mt-2">
              Explore real-time confirmed registrations across Indian states and business hubs.
              Cities with fewer than {mapData?.minAggregationThreshold ?? 3} registrations are
              automatically aggregated at the state level to protect delegate privacy.
            </p>
          </div>

          {/* National Live KPI Strip & 3D/2D Mode Switcher */}
          <div className="flex flex-wrap items-center gap-4">
            <div className="grid grid-cols-3 gap-4 bg-[#170942] border border-[#00AEEF]/30 px-5 py-3 rounded">
              <div>
                <div className="text-[11px] font-mono uppercase text-slate-400">Confirmed</div>
                <div className="font-mono text-2xl font-bold text-white tabular-nums">
                  {mapData?.totalConfirmed ?? 0}
                </div>
              </div>
              <div className="border-l border-white/10 pl-4">
                <div className="text-[11px] font-mono uppercase text-slate-400">States</div>
                <div className="font-mono text-2xl font-bold text-[#00AEEF] tabular-nums">
                  {mapData?.statesRepresented ?? 0}
                </div>
              </div>
              <div className="border-l border-white/10 pl-4">
                <div className="text-[11px] font-mono uppercase text-slate-400">Cities</div>
                <div className="font-mono text-2xl font-bold text-[#CCFF00] tabular-nums">
                  {mapData?.citiesRepresented ?? 0}
                </div>
              </div>
            </div>

            <div className="inline-flex bg-[#170942] border border-[#00AEEF]/30 p-1 rounded">
              <button
                type="button"
                onClick={() => setViewMode('3D')}
                className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === '3D'
                    ? 'bg-[#00AEEF] text-[#0B0426]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                3D WebGL Theater
              </button>
              <button
                type="button"
                onClick={() => setViewMode('2D')}
                className={`px-3 py-1.5 text-xs font-bold uppercase tracking-wider rounded transition-colors whitespace-nowrap shrink-0 ${
                  viewMode === '2D'
                    ? 'bg-[#00AEEF] text-[#0B0426]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                2D Interactive Map
              </button>
            </div>
          </div>
        </div>

        {/* Main 3D / 2D Map Viewport Container */}
        <div className="relative w-full h-[640px] rounded-lg overflow-hidden border border-[#00AEEF]/35 bg-[#0E052A] shadow-2xl">
          {/* Top-Left Minimal Spec Overlay (No backdrop-blur over WebGL per Three.js directive) */}
          <div className="absolute top-4 left-4 z-10 pointer-events-none flex flex-col gap-2">
            <div className="bg-[#15083E]/95 border border-[#00AEEF]/30 px-4 py-2.5 rounded">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#00AEEF]">
                HOST CONCLAVE VENUE
              </div>
              <div className="text-sm font-bold text-white">
                FLAME University, Lavale, Pune · Maharashtra
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                Click any state block or glowing city pillar to explore delegates
              </div>
            </div>

            {hoveredState && (
              <div className="bg-[#0B0324]/95 border border-[#CCFF00]/60 px-4 py-2 rounded">
                <div className="text-xs font-mono uppercase text-[#CCFF00]">
                  {hoveredState.name}
                </div>
                <div className="text-sm font-bold text-white tabular-nums">
                  {hoveredState.count} Confirmed Delegate{hoveredState.count === 1 ? '' : 's'}
                </div>
              </div>
            )}
          </div>

          {/* 3D WebGL Canvas Mount */}
          {viewMode === '3D' ? (
            <div ref={canvasMountRef} className="w-full h-full" />
          ) : (
            /* Lightweight 2D Interactive SVG Map Fallback for Mobile & Low-Power Devices */
            <div className="w-full h-full flex flex-col items-center justify-center p-4 sm:p-8 bg-[#0E052A] overflow-auto">
              <svg
                viewBox="66 6 34 32"
                className="w-full max-w-[540px] h-[470px] select-none"
                aria-label="Interactive Map of India"
              >
                {INDIA_STATES_GEOMETRY.map((st) => {
                  const stStat = mapData?.states.find(
                    (s) => s.state.toLowerCase() === st.name.toLowerCase()
                  );
                  const count = stStat?.totalCount || 0;
                  const pts = st.polygon
                    .map(([lng, lat]) => `${lng},${44 - lat}`)
                    .join(' ');
                  const isSelected = activeStateDetail?.state === st.name;

                  return (
                    <g
                      key={st.code}
                      className="cursor-pointer transition-opacity hover:opacity-90"
                      onClick={() => {
                        setActiveCityDetail(null);
                        setActiveStateDetail(
                          stStat || {
                            state: st.name,
                            code: st.code,
                            totalCount: 0,
                            aggregatedMinorCitiesCount: 0,
                            categories: {},
                            industries: {},
                            cities: [],
                          }
                        );
                      }}
                    >
                      <polygon
                        points={pts}
                        fill={
                          isSelected
                            ? '#00AEEF'
                            : count > 0
                            ? '#2D198A'
                            : st.name === 'Maharashtra'
                            ? '#24116A'
                            : '#180B4A'
                        }
                        stroke="#00AEEF"
                        strokeWidth="0.14"
                      />
                      <text
                        x={st.center[0]}
                        y={44 - st.center[1]}
                        textAnchor="middle"
                        fill={isSelected ? '#0B0426' : '#E2E8F0'}
                        fontSize="0.7"
                        fontWeight="bold"
                      >
                        {st.code} {count > 0 ? `(${count})` : ''}
                      </text>
                    </g>
                  );
                })}

                {/* City Centroid Markers in 2D */}
                {mapData?.cities
                  .filter((c) => !c.aggregatedIntoState)
                  .map((city) => (
                    <g
                      key={`${city.city}-${city.state}`}
                      className="cursor-pointer"
                      onClick={() => setActiveCityDetail(city)}
                    >
                      <circle
                        cx={city.lng}
                        cy={44 - city.lat}
                        r={Math.min(0.9, 0.35 + city.count * 0.08)}
                        fill="#CCFF00"
                        stroke="#0B0426"
                        strokeWidth="0.1"
                      />
                    </g>
                  ))}
              </svg>
            </div>
          )}

          {/* Selected State / City Inspection Drawer Overlay (Top-Right when active) */}
          {(activeStateDetail || activeCityDetail) && (
            <div className="absolute top-4 right-4 z-20 w-80 sm:w-96 max-h-[470px] overflow-y-auto bg-[#120636] border border-[#00AEEF] rounded shadow-2xl p-5">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
                <div>
                  <div className="text-[11px] font-mono uppercase text-[#00AEEF]">
                    {activeCityDetail ? 'CITY PARTICIPATION' : 'STATE PARTICIPATION'}
                  </div>
                  <h3 className="font-display text-2xl font-extrabold uppercase text-white">
                    {activeCityDetail
                      ? `${activeCityDetail.city}, ${activeCityDetail.state}`
                      : activeStateDetail?.state}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCityDetail(null);
                    setActiveStateDetail(null);
                  }}
                  className="p-1 text-slate-400 hover:text-white"
                  aria-label="Close details"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {activeCityDetail ? (
                <div className="mt-4 space-y-4">
                  <div className="flex items-center justify-between bg-[#1B0B4E] px-3.5 py-2.5 rounded border border-white/10">
                    <span className="text-xs text-slate-300">Confirmed Delegates</span>
                    <span className="font-mono text-xl font-bold text-[#CCFF00] tabular-nums">
                      {activeCityDetail.count}
                    </span>
                  </div>

                  <div>
                    <div className="text-xs font-mono uppercase text-slate-400 mb-2">
                      Publicly Opted-In Delegates ({activeCityDetail.publicDelegates.length})
                    </div>
                    {activeCityDetail.publicDelegates.length === 0 ? (
                      <p className="text-xs text-slate-400 bg-[#180A44] p-3 rounded border border-white/5">
                        Delegates from {activeCityDetail.city} have opted for anonymous statistical
                        participation or no public profiles match the current filter.
                      </p>
                    ) : (
                      <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                        {activeCityDetail.publicDelegates.map((del) => (
                          <div
                            key={del.id}
                            className="flex items-center gap-3 bg-[#1B0C4D] p-2.5 rounded border border-white/10"
                          >
                            {del.profile_image ? (
                              <img
                                src={del.profile_image}
                                alt={del.full_name}
                                referrerPolicy="no-referrer"
                                className="w-10 h-10 rounded object-cover border border-[#00AEEF] shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded bg-[#2A1570] border border-[#00AEEF]/40 flex items-center justify-center font-display font-bold text-sm text-[#00AEEF] shrink-0">
                                {del.full_name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">
                                {del.full_name}
                              </div>
                              <div className="text-xs text-slate-300 truncate">
                                {del.designation} · {del.company}
                              </div>
                              <div className="text-[11px] text-[#00AEEF] truncate">
                                {del.category_name} · {del.industry}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                activeStateDetail && (
                  <div className="mt-4 space-y-4">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-[#1B0B4E] p-3 rounded border border-white/10">
                        <div className="text-[11px] font-mono uppercase text-slate-400">
                          State Total
                        </div>
                        <div className="font-mono text-2xl font-bold text-[#00AEEF] tabular-nums">
                          {activeStateDetail.totalCount}
                        </div>
                      </div>
                      <div className="bg-[#1B0B4E] p-3 rounded border border-white/10">
                        <div className="text-[11px] font-mono uppercase text-slate-400">
                          Active Cities
                        </div>
                        <div className="font-mono text-2xl font-bold text-white tabular-nums">
                          {activeStateDetail.cities.length}
                        </div>
                      </div>
                    </div>

                    {activeStateDetail.aggregatedMinorCitiesCount > 0 && (
                      <div className="flex items-start gap-2 text-xs text-slate-300 bg-[#1B0B4E] p-2.5 rounded border border-[#00AEEF]/30">
                        <ShieldCheck className="w-4 h-4 text-[#00AEEF] shrink-0 mt-0.5" />
                        <span>
                          Includes{' '}
                          <strong className="text-white tabular-nums">
                            {activeStateDetail.aggregatedMinorCitiesCount}
                          </strong>{' '}
                          registration(s) from cities below the minimum display threshold (
                          {mapData?.minAggregationThreshold ?? 3}), aggregated at state level for
                          privacy.
                        </span>
                      </div>
                    )}

                    <div>
                      <div className="text-xs font-mono uppercase text-slate-400 mb-2">
                        Cities in {activeStateDetail.state}
                      </div>
                      {activeStateDetail.cities.length === 0 ? (
                        <div className="text-xs text-slate-400 bg-[#180A44] p-3 rounded">
                          No confirmed registrations recorded in {activeStateDetail.state} yet. Be
                          the first delegate to represent this state!
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {activeStateDetail.cities.map((c) => (
                            <button
                              key={c.city}
                              type="button"
                              onClick={() => setActiveCityDetail(c)}
                              className="w-full flex items-center justify-between bg-[#1B0C4D] hover:bg-[#251266] px-3 py-2 rounded border border-white/10 text-left transition-colors"
                            >
                              <div>
                                <div className="text-sm font-bold text-white">{c.city}</div>
                                <div className="text-[11px] text-slate-400">
                                  {c.aggregatedIntoState
                                    ? 'Aggregated into state count'
                                    : `${c.publicDelegates.length} public profile(s)`}
                                </div>
                              </div>
                              <span className="font-mono text-sm font-bold text-[#00AEEF] tabular-nums">
                                {c.count}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              )}
            </div>
          )}

          {/* Collapsible Bottom Control & Filter Dock (Per Three.js Skill Section 5) */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-[960px]">
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setDockCollapsed((prev) => !prev)}
                className="inline-flex items-center gap-1.5 bg-[#120636] border border-b-0 border-[#00AEEF]/40 px-4 py-1 text-xs font-mono uppercase tracking-wider text-[#00AEEF] rounded-t hover:text-white transition-colors"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" /> Show Map Filters & Controls
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" /> Hide Controls
                  </>
                )}
              </button>
            </div>

            {!dockCollapsed && (
              <div className="bg-[#120636]/95 border border-[#00AEEF]/45 rounded p-3.5 shadow-2xl">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center">
                  {/* State Filter */}
                  <select
                    aria-label="Filter map by State"
                    value={selectedStateFilter}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedStateFilter(val);
                      setSelectedCityFilter('');
                      sceneObjectsRef.current.flyToState?.(val || null);
                    }}
                    className="bg-[#1B0C4D] border border-white/15 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00AEEF]"
                  >
                    <option value="">All Indian States</option>
                    {INDIAN_STATES_LIST.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>

                  {/* City Filter */}
                  <select
                    aria-label="Filter map by City"
                    value={selectedCityFilter}
                    onChange={(e) => setSelectedCityFilter(e.target.value)}
                    className="bg-[#1B0C4D] border border-white/15 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00AEEF]"
                  >
                    <option value="">All Participating Cities</option>
                    {mapData?.cities.map((c) => (
                      <option key={`${c.city}-${c.state}`} value={c.city}>
                        {c.city} ({c.count})
                      </option>
                    ))}
                  </select>

                  {/* Industry Filter */}
                  <select
                    aria-label="Filter map by Industry"
                    value={selectedIndustryFilter}
                    onChange={(e) => setSelectedIndustryFilter(e.target.value)}
                    className="bg-[#1B0C4D] border border-white/15 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00AEEF]"
                  >
                    <option value="">All Industries</option>
                    {INDUSTRIES_LIST.map((ind) => (
                      <option key={ind} value={ind}>
                        {ind}
                      </option>
                    ))}
                  </select>

                  {/* Category Filter */}
                  <select
                    aria-label="Filter map by Registration Category"
                    value={selectedCategoryFilter}
                    onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                    className="bg-[#1B0C4D] border border-white/15 rounded px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00AEEF]"
                  >
                    <option value="">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>

                  {/* Reset View Control */}
                  <button
                    type="button"
                    onClick={handleResetView}
                    className="inline-flex items-center justify-center gap-1.5 bg-[#00AEEF] hover:bg-[#0095CC] text-[#0B0426] font-bold text-xs uppercase tracking-wider px-3 py-2 rounded transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset National View
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Below-Map State Leaderboard & Quick Explorer */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bizcon-card-surface rounded p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-2xl font-bold uppercase text-white">
                STATE-WISE PARTICIPATION BREAKDOWN
              </h3>
              <span className="text-xs font-mono text-[#00AEEF] tabular-nums">
                {mapData?.statesRepresented ?? 0} Active State(s)
              </span>
            </div>

            {!mapData || mapData.states.length === 0 ? (
              <div className="bg-[#160840] border border-white/10 rounded p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-bold text-white">
                    Live Map Ready for First Confirmed Delegate
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    As soon as a registration payment is verified via webhook, the delegate&apos;s
                    city and state light up on the 3D India Map in real time.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRegisterClick}
                  className="px-4 py-2 bg-[#00AEEF] text-[#0B0426] font-display font-extrabold text-sm uppercase tracking-wider rounded hover:bg-[#33C3F7] transition-colors whitespace-nowrap shrink-0"
                >
                  REGISTER NOW &gt;&gt;
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {mapData.states.slice(0, 9).map((st) => (
                  <button
                    key={st.state}
                    type="button"
                    onClick={() => {
                      setActiveCityDetail(null);
                      setActiveStateDetail(st);
                      sceneObjectsRef.current.flyToState?.(st.state);
                    }}
                    className="flex items-center justify-between bg-[#15083B] hover:bg-[#1E0C54] border border-white/10 px-3.5 py-2.5 rounded text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{st.state}</div>
                      <div className="text-[11px] text-slate-400">
                        {st.cities.length} cit{st.cities.length === 1 ? 'y' : 'ies'}
                      </div>
                    </div>
                    <span className="font-mono text-lg font-bold text-[#00AEEF] tabular-nums ml-2">
                      {st.totalCount}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="bizcon-card-surface rounded p-6 flex flex-col justify-between">
            <div>
              <div className="text-xs font-mono uppercase text-[#00AEEF] mb-1">
                PRIVACY-FIRST ARCHITECTURE
              </div>
              <h3 className="font-display text-2xl font-bold uppercase text-white">
                ANONYMOUS AGGREGATION BY DESIGN
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed mt-2">
                Every confirmed registration increments city, state, and national tallies using
                city-level geographic centroids. Individual names and photos appear only when the
                delegate explicitly opts in during registration.
              </p>
            </div>
            <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
              <span>Min. City Threshold</span>
              <span className="font-mono font-bold text-[#CCFF00] tabular-nums">
                {mapData?.minAggregationThreshold ?? 3} Registrations
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
