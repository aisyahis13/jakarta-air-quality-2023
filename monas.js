import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const presentation = document.querySelector("#presentation");
const stage = document.querySelector("#monas-stage");
const status = document.querySelector("#monas-status");
const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
const compactLayout = window.matchMedia("(max-width: 790px)");
const placements = {
  awal: { wide: [.69, .51, 1], narrow: [.56, .72, .93], yaw: -31.5, elevation: 26 },
  ringkasan: { wide: [.17, .52, .44], narrow: [.30, .119, .39], yaw: 23, elevation: 44 },
  perbandingan: { wide: [.83, .52, .44], narrow: [.70, .119, .39], yaw: -44, elevation: 19 },
  kalender: { wide: [.215, .55, .65], narrow: [.40, .165, .72], yaw: 16, elevation: 37 },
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
    const hoverAngle = new THREE.Vector2();
    const hoverTarget = new THREE.Vector2();
    let previousFrameTime = null;

    function draw(time) {
      frame = null;
      if (stage.dataset.state === "fallback") return;
      startTime ??= time;
      const elapsed = motion.matches || from === target ? 1 : Math.min((time - startTime) / 670, 1);
      const progress = THREE.MathUtils.smootherstep(elapsed, 0, 1);
      position = elapsed === 1 ? target : from.map((value, axis) => THREE.MathUtils.lerp(value, target[axis], progress));

      const seconds = (time - (previousFrameTime ?? time - 16)) / 1000;
      previousFrameTime = time;
      if (motion.matches) hoverAngle.set(0, 0);
      else hoverAngle.lerp(hoverTarget, 1 - Math.exp(-12 * seconds));
      const hoverMoving = hoverAngle.distanceToSquared(hoverTarget) > 0.0000001;
      if (!hoverMoving) hoverAngle.copy(hoverTarget);

      const [x, y, scale, yaw, elevation] = position;
      orbit.theta = yaw + hoverAngle.x;
      orbit.phi = Math.PI / 2 - (elevation + hoverAngle.y);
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
      if (elapsed < 1 || hoverMoving) scheduleDraw();
      else previousFrameTime = null;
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
      hoverTarget.set(0, 0);
      from = position;
      target = panelPlacement();
      startTime = null;
      scheduleDraw();
    }

    function resetHover() {
      if (hoverTarget.lengthSq() === 0) return;
      hoverTarget.set(0, 0);
      scheduleDraw();
    }

    // Observe movement above the canvas without intercepting the page controls.
    window.addEventListener("pointermove", (event) => {
      if (event.pointerType !== "mouse" || motion.matches || presentation.dataset.panel !== "awal") return;
      const bounds = stage.getBoundingClientRect();
      const [centerX, centerY] = placements.awal[compactLayout.matches ? "narrow" : "wide"];
      const x = ((event.clientX - bounds.left) / bounds.width - centerX) / (compactLayout.matches ? .44 : .30);
      const y = ((event.clientY - bounds.top) / bounds.height - centerY) / (compactLayout.matches ? .26 : .41);
      if (Math.abs(x) > 1 || Math.abs(y) > 1 || event.target.closest(".presentation-header")) {
        resetHover();
        return;
      }
      hoverTarget.set(THREE.MathUtils.degToRad(x * 10), THREE.MathUtils.degToRad(-y * 7));
      scheduleDraw();
    }, { passive: true });
    window.addEventListener("pointerout", (event) => {
      if (!event.relatedTarget) resetHover();
    });
    window.addEventListener("blur", resetHover);

    new MutationObserver(moveToPanel).observe(presentation, { attributeFilter: ["data-panel"] });
    motion.addEventListener("change", () => {
      hoverTarget.set(0, 0);
      scheduleDraw();
    });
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
