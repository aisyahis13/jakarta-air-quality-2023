import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const presentation = document.querySelector("#presentation");
const stage = document.querySelector("#monas-stage");
const status = document.querySelector("#monas-status");
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
const compactLayout = window.matchMedia("(max-width: 790px)");
const placements = {
  awal: { wide: [.69, .51, 1], narrow: [.56, .72, .93], yaw: -31.5, elevation: 26 },
  ringkasan: { wide: [.18, .52, .52], narrow: [.29, .085, .47], yaw: 23, elevation: 44 },
  perbandingan: { wide: [.82, .52, .52], narrow: [.72, .085, .47], yaw: -44, elevation: 19 },
  kalender: { wide: [.29, .55, .93], narrow: [.39, .135, .86], yaw: 16, elevation: 37 },
};

function panelPlacement() {
  const panel = placements[presentation.dataset.panel] ?? placements.awal;
  const framing = panel[compactLayout.matches ? "narrow" : "wide"];
  return [...framing, THREE.MathUtils.degToRad(panel.yaw), THREE.MathUtils.degToRad(panel.elevation)];
}

function showFallback() {
  stage.dataset.state = "fallback";
  status.textContent = "Ilustrasi Monas · 3D tidak tersedia";
  status.hidden = false;
}

function addGroundShadow(scene) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(64, 64, 8, 64, 64, 64);
  gradient.addColorStop(0, "rgba(65, 32, 116, .48)");
  gradient.addColorStop(.5, "rgba(65, 32, 116, .35)");
  gradient.addColorStop(1, "rgba(65, 32, 116, 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(24, 19), material);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, -1.04, .3);
  scene.add(shadow);
}

async function startDiorama() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setClearColor(0, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;

    const gltf = await new GLTFLoader().loadAsync("assets/3d/diorama-monas.glb");
    const model = gltf.scene;
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-11, 11, 8, -8, 0.1, 100);
    const orbitCenter = new THREE.Vector3(0, 1.55, 0);
    const orbit = new THREE.Spherical(29, 0, 0);
    const sunlight = new THREE.DirectionalLight("#fff2d8", 2.35);
    const fill = new THREE.DirectionalLight("#c7abff", 1.12);
    sunlight.position.set(-8, 17, 8);
    fill.position.set(11, 8, -12);
    scene.add(model, sunlight, fill, new THREE.HemisphereLight("#f7eeff", "#897aa8", 1.85));
    addGroundShadow(scene);

    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute("aria-label", "Diorama tiga dimensi Monas, gedung, taman, dan jalan.");
    renderer.domElement.addEventListener("webglcontextlost", showFallback);
    stage.prepend(renderer.domElement);

    let position = panelPlacement();
    let from = position;
    let target = position;
    let frame = null;
    let startTime = null;
    let aspect = 1;

    function draw(time) {
      frame = null;
      if (stage.dataset.state === "fallback") return;
      startTime ??= time;
      const elapsed = motion.matches || from === target ? 1 : Math.min((time - startTime) / 670, 1);
      const progress = THREE.MathUtils.smootherstep(elapsed, 0, 1);
      position = elapsed === 1 ? target : from.map((value, axis) => THREE.MathUtils.lerp(value, target[axis], progress));

      const [x, y, scale, yaw, elevation] = position;
      orbit.theta = yaw;
      orbit.phi = Math.PI / 2 - elevation;
      camera.position.setFromSpherical(orbit).add(orbitCenter);
      camera.lookAt(orbitCenter);
      const baseWidth = compactLayout.matches ? Math.max(21.4, 26 * aspect) : Math.max(31.5, 14.4 * aspect);
      const viewWidth = baseWidth / scale;
      const viewHeight = viewWidth / aspect;
      const centerX = viewWidth * (.5 - x);
      const centerY = viewHeight * (y - .5);
      Object.assign(camera, {
        left: centerX - viewWidth / 2,
        right: centerX + viewWidth / 2,
        top: centerY + viewHeight / 2,
        bottom: centerY - viewHeight / 2,
      });
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
      if (elapsed < 1) scheduleDraw();
    }

    function scheduleDraw() {
      frame ??= requestAnimationFrame(draw);
    }

    function resize() {
      const { clientWidth: width, clientHeight: height } = stage;
      if (!width || !height) return;
      aspect = width / height;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5, Math.sqrt(2_100_000 / (width * height))));
      renderer.setSize(width, height, false);
      scheduleDraw();
    }

    function moveToPanel() {
      from = position;
      target = panelPlacement();
      startTime = null;
      scheduleDraw();
    }

    new MutationObserver(moveToPanel).observe(presentation, { attributeFilter: ["data-panel"] });
    motion.addEventListener("change", scheduleDraw);
    compactLayout.addEventListener("change", moveToPanel);
    new ResizeObserver(resize).observe(stage);
    stage.dataset.state = "ready";
    status.hidden = true;
    resize();
  } catch (error) {
    renderer?.dispose();
    showFallback();
    console.warn("Diorama Monas gagal dimuat.", error);
  }
}

startDiorama();
