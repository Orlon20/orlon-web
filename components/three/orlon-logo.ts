import * as THREE from "three"

export type OrlonLogoOptions = {
  maxDpr?: number
  maxPixels?: number
  fps?: number
  parallax?: number
  speed?: number
  /** 0 = transparent canvas (page background shows through), 1 = near-black stage. */
  clearAlpha?: number
}

export type OrlonLogoInstance = {
  readonly paused: boolean
  pause(): void
  resume(): void
  onMotionChange: (() => void) | null
  destroy(): void
}

type Point = [number, number]

/* Two independent poses. The mark drifts on its own very slow cycle — the tiles
 * gather into a stack and unfold again about every 40s — while the pointer only
 * nudges them a few percent. Opposite depth lanes keep the tiles solid. */
function tilePose(time: number, x: number, y: number, motion = 1) {
  const cycle = 0.5 - 0.5 * Math.cos(time * 0.16)
  const collapse = cycle * cycle * (3 - 2 * cycle) * 0.96 * motion
  const spread = 1 - collapse
  const float = (1 - collapse * 0.55) * motion
  const nudgeX = x * 0.06 * motion
  const nudgeY = y * 0.05 * motion
  return {
    collapse,
    upper: {
      x: 0.08 * collapse + nudgeX + Math.sin(time * 0.43) * 0.022 * float,
      y: -0.24 * collapse + nudgeY + Math.sin(time * 0.7) * 0.095 * float,
      z: 0.34 + 0.15 * collapse + Math.sin(time * 0.57) * 0.04 * float,
      rx: (Math.sin(time * 0.53) * 0.02 + y * 0.008) * spread * motion,
      ry: (Math.sin(time * 0.41 + 0.5) * 0.025 + x * 0.008) * spread * motion,
      rz: Math.sin(time * 0.36) * 0.012 * spread * motion,
    },
    lower: {
      x: -0.26 * collapse + nudgeX * 0.8 + Math.sin(time * 0.39 + 1.1) * 0.03 * float,
      y: 1.38 * collapse + nudgeY * 0.8 + Math.sin(time * 0.65 + 1.6) * 0.11 * float,
      z: -0.34 - 0.15 * collapse + Math.sin(time * 0.51 + 1.4) * 0.04 * float,
      rx: (Math.sin(time * 0.48 + 1.8) * 0.024 - y * 0.008) * spread * motion,
      ry: (Math.sin(time * 0.46 + 2.2) * 0.022 - x * 0.008) * spread * motion,
      rz: Math.sin(time * 0.32 + 1.9) * 0.014 * spread * motion,
    },
  }
}

const vertexShader = /* glsl */ `
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vWorld;
  void main(){
    vPosition = position;
    vNormal = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position,1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uRim;
  uniform vec2 uPointer;
  uniform vec4 uBounds;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vWorld;
  float ribbon(float x,float width){return exp(-x*x/(width*width));}
  void main(){
    vec2 uv=(vPosition.xy-uBounds.xy)/uBounds.zw;
    float t=uTime*.15;
    vec3 V=normalize(cameraPosition-vWorld);
    vec3 N=normalize(vNormal);
    // A very slight curved polish on an otherwise flat metal face.
    N=normalize(N+vec3(.045*sin(uv.y*5.0+t),.055*sin(uv.x*4.0-t),0.0)*max(N.z,0.0));
    vec3 R=reflect(-V,N);
    vec2 q=uv+R.xy*.20+uPointer*.035;
    float warp=.085*sin(q.x*5.2+t)+.045*sin(q.y*7.0-t*.7);
    float flow=q.y-.41*q.x+warp;
    float spectrum=clamp(q.x*1.05+q.y*.15-.07,0.,1.);
    vec3 silverDark=vec3(.15,.155,.17);
    vec3 silverMid=vec3(.50,.515,.54);
    vec3 silverLight=vec3(.93,.94,.96);
    vec3 color=mix(silverDark,silverMid,smoothstep(.05,.55,spectrum));
    color=mix(color,silverLight,smoothstep(.42,.95,spectrum));
    float hiRibbon=ribbon(flow-.10-.035*sin(t),.13);
    float shadowRibbon=ribbon(flow-.55-.06*sin(t*.8),.16);
    color=mix(color,silverLight,.72*hiRibbon);
    color=mix(color,vec3(.19,.20,.22),.55*shadowRibbon);
    color *= .9;
    color *= 1.0-.30*ribbon(flow-.43-.04*sin(t*.7),.085);
    // Wide softbox reflection plus a much thinner traveling highlight.
    float band=flow-(.28+.12*sin(t*.8));
    float broad=ribbon(band,.16);
    float narrow=ribbon(band+.015*sin(q.x*3.0-t),.035);
    color=mix(color,vec3(.97,.975,.99),.42*broad);
    color+=vec3(.54,.55,.59)*narrow*.4;
    float sweepCenter=-.75+mod(uTime*.105,2.7);
    float sweep=ribbon(q.x*.65+q.y*.65-sweepCenter,.075);
    color+=vec3(.80,.82,.86)*sweep*.42;
    float facing=max(N.z,0.);
    float fresnel=pow(1.-max(dot(N,V),0.),2.2);
    float edge=1.-smoothstep(.55,.99,facing);
    // Beveled edges catch studio strips, leaving depth visible below.
    vec3 edgeColor=mix(vec3(.11,.115,.13),color*.8,.5+.5*N.y);
    float strip=pow(abs(dot(N,normalize(vec3(-.55,.85,1.4)))),18.);
    edgeColor+=vec3(.86,.89,.93)*strip*1.6;
    color=mix(color,edgeColor,edge*.86);
    color+=fresnel*silverLight*.42;
    if(uRim>.5){
      color=mix(color,vec3(.87,.89,.93),.5);
      color+=vec3(.9,.94,1.)*pow(max(dot(N,normalize(vec3(-.6,1.,1.))),0.),7.)*.7;
    }
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }
`

const glowVertex = /* glsl */ `
  varying vec2 vUv;
  void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`

const glowFragment = /* glsl */ `
  precision mediump float;
  uniform float uTime;
  varying vec2 vUv;
  void main(){
    vec2 p=vUv-.5;
    float a=exp(-dot((p-vec2(-.18,-.17))*vec2(6.,8.),(p-vec2(-.18,-.17))*vec2(6.,8.)));
    float b=exp(-dot((p-vec2(.18,.18))*vec2(6.,7.),(p-vec2(.18,.18))*vec2(6.,7.)));
    float c=exp(-dot(p*vec2(4.,4.),p*vec2(4.,4.)));
    vec3 col=vec3(.0,.16,.21)*a+vec3(.18,.005,.15)*b+vec3(.035,.006,.09)*c;
    gl_FragColor=vec4(col,.58+.04*sin(uTime*.2));
  }
`

function roundedShape(points: Point[], trim = 0.23) {
  const shape = new THREE.Shape()
  const corners = points.map((p, i) => {
    const prev = new THREE.Vector2(...points[(i + points.length - 1) % points.length])
    const next = new THREE.Vector2(...points[(i + 1) % points.length])
    const v = new THREE.Vector2(p[0], p[1])
    const d = Math.min(trim, v.distanceTo(prev) * 0.25, v.distanceTo(next) * 0.25)
    return {
      v,
      a: v.clone().add(prev.clone().sub(v).normalize().multiplyScalar(d)),
      b: v.clone().add(next.clone().sub(v).normalize().multiplyScalar(d)),
    }
  })
  shape.moveTo(corners[0].a.x, corners[0].a.y)
  corners.forEach((c, i) => {
    shape.quadraticCurveTo(c.v.x, c.v.y, c.b.x, c.b.y)
    const next = corners[(i + 1) % corners.length]
    shape.lineTo(next.a.x, next.a.y)
  })
  shape.closePath()
  return shape
}

const pieces: Point[][] = [
  [
    [-2.95, -0.08],
    [0.32, -0.08],
    [2.88, 2.35],
    [-0.38, 2.35],
  ],
  [
    [-1.56, -2.23],
    [0.77, -2.23],
    [2.75, -0.28],
    [0.45, -0.28],
  ],
]

/** Mounts the prismatic Orlon mark into a sized container. Call destroy() on unmount. */
export function mountOrlonLogo(
  container: HTMLElement,
  options: OrlonLogoOptions = {}
): OrlonLogoInstance {
  const config = {
    maxDpr: 1.5,
    maxPixels: 1800000,
    fps: 45,
    parallax: 0.03,
    speed: 1,
    clearAlpha: 1,
    ...options,
  }
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  const coarse = matchMedia("(pointer: coarse)").matches
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
    stencil: false,
    depth: true,
  })
  renderer.setClearColor(0x030306, config.clearAlpha)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  container.appendChild(renderer.domElement)
  renderer.domElement.setAttribute("aria-hidden", "true")
  renderer.domElement.style.width = "100%"
  renderer.domElement.style.height = "100%"
  renderer.domElement.style.display = "block"

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50)
  camera.position.set(0, 0, 13)
  const group = new THREE.Group()
  scene.add(group)
  const tiles: THREE.Group[] = []
  const pointer = new THREE.Vector2()
  const smoothed = new THREE.Vector2()
  const resources: Array<{
    dispose: () => void
  }> = []
  const shared = { uTime: { value: 0 }, uPointer: { value: smoothed } }

  pieces.forEach((points) => {
    const shape = roundedShape(points)
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.12,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.045,
      bevelSegments: 3,
      curveSegments: 10,
      steps: 1,
    })
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    // Keep body and polished lip together, pivoting around this tile's center.
    const center = box.getCenter(new THREE.Vector3())
    const tile = new THREE.Group()
    tile.userData.rest = center.clone()
    tile.position.copy(center)
    group.add(tile)
    tiles.push(tile)
    const bounds = new THREE.Vector4(box.min.x, box.min.y, box.max.x - box.min.x, box.max.y - box.min.y)
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { ...shared, uBounds: { value: bounds }, uRim: { value: 0 } },
    })
    // ExtrudeGeometry creates two material groups; collapse for one draw per body.
    geometry.clearGroups()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.copy(center).negate()
    tile.add(mesh)
    resources.push(geometry, material)
    // A fine polished lip, made from the same outline rather than a new mark.
    const outline = shape.getPoints(10).map((p) => new THREE.Vector3(p.x, p.y, 0.171))
    if (outline[0].distanceTo(outline[outline.length - 1]) < 0.0001) outline.pop()
    const curve = new THREE.CatmullRomCurve3(outline, true, "centripetal")
    const rimGeometry = new THREE.TubeGeometry(curve, 112, 0.012, 5, true)
    const rimMaterial = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { ...shared, uBounds: { value: bounds }, uRim: { value: 1 } },
    })
    const rim = new THREE.Mesh(rimGeometry, rimMaterial)
    rim.position.copy(center).negate()
    tile.add(rim)
    resources.push(rimGeometry, rimMaterial)
  })

  // Dark halo only makes sense on the near-black stage, not over page content.
  if (config.clearAlpha > 0) {
    const glowGeometry = new THREE.PlaneGeometry(12, 10)
    const glowMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: shared.uTime },
      vertexShader: glowVertex,
      fragmentShader: glowFragment,
    })
    const glow = new THREE.Mesh(glowGeometry, glowMaterial)
    glow.position.z = -0.6
    scene.add(glow)
    resources.push(glowGeometry, glowMaterial)
  }

  let width = 1
  let height = 1
  let frame = 0
  let last = 0
  let time = 0
  let destroyed = false
  let visible = true
  let paused = reduced.matches
  let contextLost = false
  const fps = coarse ? Math.min(config.fps, 30) : config.fps

  const onPointer = (e: PointerEvent) => {
    if (paused || reduced.matches) return
    const r = container.getBoundingClientRect()
    pointer.set(
      THREE.MathUtils.clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1),
      THREE.MathUtils.clamp(-((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1)
    )
  }
  const resetPointer = () => pointer.set(0, 0)

  function render(dt = 1 / 60) {
    smoothed.lerp(pointer, 1 - Math.exp(-dt * 3.2))
    shared.uTime.value = time
    const motion = reduced.matches ? 0 : 1
    const current = tilePose(time, smoothed.x, smoothed.y, motion)
    tiles.forEach((tile, index) => {
      const p = index === 0 ? current.upper : current.lower
      const rest = tile.userData.rest as THREE.Vector3
      tile.position.set(rest.x + p.x, rest.y + p.y, rest.z + p.z)
      tile.rotation.set(p.rx, p.ry, p.rz)
    })
    group.rotation.y = -0.045 + smoothed.x * config.parallax + Math.sin(time * 0.27) * 0.012 * motion
    group.rotation.x =
      0.105 - smoothed.y * config.parallax + current.collapse * 0.05 + Math.sin(time * 0.22) * 0.01 * motion
    group.position.set(
      smoothed.x * 0.025,
      smoothed.y * 0.02 - current.collapse * 0.34 + Math.sin(time * 0.36) * 0.02 * motion,
      0
    )
    camera.position.x = smoothed.x * 0.035
    camera.position.y = smoothed.y * 0.03
    camera.lookAt(0, 0, 0)
    renderer.render(scene, camera)
  }

  function resize() {
    const rect = container.getBoundingClientRect()
    width = Math.max(1, rect.width)
    height = Math.max(1, rect.height)
    const dpr = Math.min(devicePixelRatio || 1, config.maxDpr, Math.sqrt(config.maxPixels / (width * height)))
    renderer.setPixelRatio(dpr)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    // Fit both landscape and portrait without clipping during parallax.
    const halfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5))
    const vertical = height < 500 ? 6.7 : 7.3
    camera.position.z = Math.max((vertical * 0.5) / halfFov, (7.7 * 0.5) / (halfFov * camera.aspect))
    camera.updateProjectionMatrix()
    render()
  }

  const shouldRun = () => !destroyed && !paused && !document.hidden && visible && !contextLost
  function stop() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    last = 0
  }
  function tick(now: number) {
    if (!shouldRun()) {
      stop()
      return
    }
    frame = requestAnimationFrame(tick)
    if (last && now - last < 1000 / fps) return
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 1 / fps
    last = now
    time += dt * config.speed
    render(dt)
  }
  function start() {
    if (shouldRun() && !frame) frame = requestAnimationFrame(tick)
  }
  const visibility = () => (document.hidden ? stop() : start())
  const onLoss = (event: Event) => {
    event.preventDefault()
    contextLost = true
    stop()
  }
  const onRestore = () => {
    contextLost = false
    resize()
    start()
  }
  const onReduced = () => {
    paused = reduced.matches
    resetPointer()
    smoothed.set(0, 0)
    if (paused) stop()
    else start()
    render()
    api.onMotionChange?.()
  }

  const observer = new ResizeObserver(resize)
  observer.observe(container)
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) start()
    else stop()
  })
  intersection.observe(container)
  window.addEventListener("pointermove", onPointer, { passive: true })
  document.documentElement.addEventListener("pointerleave", resetPointer)
  window.addEventListener("blur", resetPointer)
  document.addEventListener("visibilitychange", visibility)
  reduced.addEventListener("change", onReduced)
  renderer.domElement.addEventListener("webglcontextlost", onLoss)
  renderer.domElement.addEventListener("webglcontextrestored", onRestore)

  const api: OrlonLogoInstance = {
    get paused() {
      return paused
    },
    pause() {
      paused = true
      stop()
      api.onMotionChange?.()
    },
    resume() {
      paused = false
      start()
      api.onMotionChange?.()
    },
    onMotionChange: null,
    destroy() {
      destroyed = true
      stop()
      observer.disconnect()
      intersection.disconnect()
      window.removeEventListener("pointermove", onPointer)
      window.removeEventListener("blur", resetPointer)
      document.documentElement.removeEventListener("pointerleave", resetPointer)
      document.removeEventListener("visibilitychange", visibility)
      reduced.removeEventListener("change", onReduced)
      renderer.domElement.removeEventListener("webglcontextlost", onLoss)
      renderer.domElement.removeEventListener("webglcontextrestored", onRestore)
      resources.forEach((resource) => resource.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    },
  }

  resize()
  start()
  return api
}
