"use client"

import React, { useEffect, useRef, useState, useCallback } from "react"
import * as THREE from "three"
import * as TWEEN from "@tweenjs/tween.js"
import { gsap } from "gsap"
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js"
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js"
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js"

// Props to be received from GameBoard (via useGrid)
interface ThreeJsGameProps {
  gridState: { revealed: boolean; imageId: number; revealedBy: string }[]
  loadingGrid: boolean
  onCardClick: (index: number) => void
  isInteracting: boolean // True if minting or loading, disables clicks
  pendingRevealIndex: number | null
  onWinSequenceComplete: (amountWon: number) => void // Callback when Three.js win animations finish
  winAmount: number // The amount won, determined by useGrid
  gridWidth: number
}

// Define the game instance interface
interface GameInstance {
  scene: THREE.Scene
  camera: THREE.OrthographicCamera
  renderer: THREE.WebGLRenderer
  composer: EffectComposer
  clock: THREE.Clock
  originalFaceDownMaterial: THREE.MeshStandardMaterial
  cardGeometry: THREE.BoxGeometry
  gridCells3D: {
    mesh: THREE.Mesh
    type: number
    revealed: boolean
    row: number
    col: number
  }[]
  interactionOverlay: THREE.Mesh
  activeParticles: THREE.Points[]
  activeShockwaves: THREE.Mesh[]
  gameActiveThreeJS: boolean
  animationFrameId?: number
  raycaster: THREE.Raycaster
  mouse: THREE.Vector2

  // Game logic functions
  internalSetupGame: () => void
  internalFlipCardVisuals: (cardMesh: THREE.Mesh, cardData: any) => void
  internalCheckWinCondition: (
    row: number,
    col: number,
    type: number,
  ) => { isWin: boolean; cards: any[] }
  internalAnimateWinningCards: (winningCardMeshes: THREE.Mesh[]) => void
  internalStartFuseAnimation: (winningCardMeshes: THREE.Mesh[]) => void
  internalCollectiveWinPulse: (winningCardMeshes: THREE.Mesh[]) => void
  internalResetGameVisuals: () => void
  internalShowMatchHints: (matchingCardMeshes: THREE.Mesh[]) => void
  internalClearMatchHints: () => void
  createParticles: (
    count: number,
    position: THREE.Vector3,
    color: THREE.Color | number,
    size: number,
    speedRange: number,
    lifetime: number,
  ) => void
  updateParticles: (delta: number) => void
  createShockwave: (
    position: THREE.Vector3,
    color: THREE.Color | number,
    maxRadius: number,
    duration: number,
  ) => void
  updateShockwaves: (delta: number) => void

  onWindowResize: () => void
  onCanvasClick: (event: MouseEvent) => void
}

// Constants (can be moved to a shared file)
const CARD_WIDTH = 2.2
const CARD_HEIGHT = 2.2 // Make it square (same as width)
const CARD_DEPTH = 0.3
const SPACING = 0.4
const CARD_LIFT_AMOUNT = 1.0
const OUTLINE_SCALE_FACTOR = 1.07
const FUSE_ANIMATION_DURATION_PER_CARD = 120
const FUSE_FLASH_COLOR = new THREE.Color(0xffffff)
const NON_WINNING_FADE_DURATION = 350
const NEON_COLORS = [
  new THREE.Color(0xea00d9), // Vibrant Pink
  new THREE.Color(0x00bfff), // Electric Blue
  new THREE.Color(0x00ff7f), // Spring Green
  new THREE.Color(0xfff000), // Bright Yellow
  new THREE.Color(0xbf40bf), // Lavender Purple
  new THREE.Color(0xff6a00), // Neon Orange
]
const FACE_DOWN_EMISSIVE_GRID_COLOR = 0x00ffff // Cyan
const FACE_DOWN_BASE_COLOR = 0x0d0c1d // Dark background
const WINNING_STROKE_COLOR = new THREE.Color(0x39ff14) // Lime green
const REQUIRED_TO_WIN = 3 // This might need to be dynamic or passed if game rules change

// Helper function for linear interpolation
const lerp = (a: number, b: number, t: number) => a * (1 - t) + b * t

// Helper function to create character image texture
const createCharacterTexture = (imageId: number): Promise<THREE.Texture> => {
  return new Promise((resolve, reject) => {
    const loader = new THREE.TextureLoader()
    loader.load(
      `/character-icons/${imageId}.jpg`,
      (texture) => {
        texture.magFilter = THREE.NearestFilter
        texture.minFilter = THREE.NearestFilter
        texture.wrapS = THREE.ClampToEdgeWrapping
        texture.wrapT = THREE.ClampToEdgeWrapping
        texture.flipY = true
        resolve(texture)
      },
      undefined,
      (error) => {
        console.warn(`Failed to load character image ${imageId}:`, error)
        // Create a fallback solid color texture
        const canvas = document.createElement("canvas")
        canvas.width = 64
        canvas.height = 64
        const context = canvas.getContext("2d")!
        const fallbackColor = NEON_COLORS[imageId % NEON_COLORS.length]
        context.fillStyle = `#${fallbackColor.getHexString()}`
        context.fillRect(0, 0, 64, 64)
        const fallbackTexture = new THREE.CanvasTexture(canvas)
        fallbackTexture.magFilter = THREE.NearestFilter
        fallbackTexture.minFilter = THREE.NearestFilter
        fallbackTexture.flipY = true
        resolve(fallbackTexture)
      },
    )
  })
}

const ThreeJsGame: React.FC<ThreeJsGameProps> = ({
  gridState,
  loadingGrid,
  onCardClick,
  isInteracting,
  pendingRevealIndex,
  onWinSequenceComplete,
  winAmount,
  gridWidth,
}) => {
  const mountRef = useRef<HTMLDivElement>(null)
  const gameInstanceRef = useRef<GameInstance | null>(null)
  const [hasInitializedHints, setHasInitializedHints] = useState(false)

  // Effect for initializing and cleaning up Three.js
  useEffect(() => {
    if (!mountRef.current || gameInstanceRef.current) return

    const currentMount = mountRef.current

    // Create the game instance object
    const inst: Partial<GameInstance> = {
      gridCells3D: [],
      activeParticles: [],
      activeShockwaves: [],
      gameActiveThreeJS: true,
    }

    // --- Initialize Three.js Basics ---
    inst.scene = new THREE.Scene()
    inst.clock = new THREE.Clock()
    inst.cardGeometry = new THREE.BoxGeometry(
      CARD_WIDTH,
      CARD_HEIGHT,
      CARD_DEPTH,
    )

    const createOriginalFaceDownMaterialInternal = () => {
      return new THREE.MeshStandardMaterial({
        color: FACE_DOWN_BASE_COLOR,
        roughness: 0.3,
        metalness: 0.5,
        emissive: FACE_DOWN_EMISSIVE_GRID_COLOR,
        emissiveIntensity: 0.8,
      })
    }
    inst.originalFaceDownMaterial = createOriginalFaceDownMaterialInternal()

    // --- Camera ---
    const GRID_ROWS = Math.ceil(gridState.length / gridWidth)
    const gridTotalWidth = gridWidth * (CARD_WIDTH + SPACING) - SPACING
    const gridTotalHeight = GRID_ROWS * (CARD_HEIGHT + SPACING) - SPACING
    const frustumSize = Math.max(gridTotalWidth, gridTotalHeight) * 1.1 // Increased to ensure all cards are visible
    const aspect = currentMount.clientWidth / currentMount.clientHeight
    inst.camera = new THREE.OrthographicCamera(
      (frustumSize * aspect) / -2,
      (frustumSize * aspect) / 2,
      frustumSize / 2,
      frustumSize / -2,
      1,
      1000,
    )
    inst.camera.position.set(
      gridTotalWidth / 2 - (CARD_WIDTH + SPACING) / 2,
      gridTotalHeight / 2 - (CARD_HEIGHT + SPACING) / 2,
      30, // Moved camera back to see all cards
    )
    inst.camera.lookAt(
      gridTotalWidth / 2 - (CARD_WIDTH + SPACING) / 2,
      gridTotalHeight / 2 - (CARD_HEIGHT + SPACING) / 2,
      0,
    )
    inst.scene.add(inst.camera)

    // --- Interaction Overlay ---
    const overlayGeometry = new THREE.PlaneGeometry(
      gridTotalWidth,
      gridTotalHeight,
    )
    const overlayMaterial = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0.0 },
        opacity: { value: 0.0 },
        lineColor: { value: new THREE.Color(0x00ffff) }, // Cyan
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float time;
        uniform float opacity;
        uniform vec3 lineColor;
        varying vec2 vUv;

        void main() {
            float scanline = sin(vUv.y * 300.0 - time * 2.0) * 0.04;
            vec3 baseColor = vec3(0.05, 0.05, 0.15); // Dark blue
            vec3 color = baseColor + scanline * lineColor;
            gl_FragColor = vec4(color, opacity);
        }
      `,
      transparent: true,
      depthTest: false,
    })
    inst.interactionOverlay = new THREE.Mesh(overlayGeometry, overlayMaterial)
    inst.interactionOverlay.position.set(
      gridTotalWidth / 2 - (CARD_WIDTH + SPACING) / 2,
      gridTotalHeight / 2 - (CARD_HEIGHT + SPACING) / 2,
      15,
    )
    inst.interactionOverlay.visible = false
    inst.scene.add(inst.interactionOverlay)

    // --- Renderer & Composer ---
    try {
      inst.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
      inst.renderer.setClearColor(0x0d0c1d, 1) // Set clear color to match scene background
      inst.renderer.setSize(currentMount.clientWidth, currentMount.clientHeight)
      inst.renderer.setPixelRatio(window.devicePixelRatio)
      inst.renderer.toneMapping = THREE.ACESFilmicToneMapping
      inst.renderer.toneMappingExposure = 1.0 // Reduced from 1.8 to show textures more naturally
      currentMount.appendChild(inst.renderer.domElement)
      inst.composer = new EffectComposer(inst.renderer)
      const renderPass = new RenderPass(inst.scene, inst.camera)
      inst.composer.addPass(renderPass)
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(currentMount.clientWidth, currentMount.clientHeight),
        0.5, // Increased bloom strength
        0.4, // Increased bloom radius
        0.3, // Lowered threshold - more things will bloom
      )
      inst.composer.addPass(bloomPass)
    } catch (e) {
      console.error("Renderer/Composer Error:", e)
      return
    }

    // --- Lighting ---
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6) // Changed to white light, reduced intensity
    inst.scene.add(ambientLight)
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8) // Changed to white light, reduced intensity
    directionalLight.position.set(15, 25, 20)
    inst.scene.add(directionalLight)

    // --- Raycaster ---
    inst.raycaster = new THREE.Raycaster()
    inst.mouse = new THREE.Vector2()

    // --- Game Logic Functions ---
    inst.createParticles = (
      count: number,
      position: THREE.Vector3,
      color: THREE.Color | number,
      size: number,
      speedRange: number,
      lifetime: number,
    ) => {
      if (!inst.scene) return

      const geometry = new THREE.BufferGeometry()
      const vertices = []
      const velocities = []
      const lifetimes = []

      for (let i = 0; i < count; i++) {
        vertices.push(position.x, position.y, position.z)

        const theta = Math.random() * 2 * Math.PI
        const phi = Math.acos(2 * Math.random() - 1)
        const speed = lerp(speedRange * 0.2, speedRange, Math.random())

        velocities.push(
          speed * Math.sin(phi) * Math.cos(theta),
          speed * Math.sin(phi) * Math.sin(theta),
          speed * Math.cos(phi),
        )

        lifetimes.push(Math.random() * lifetime)
      }

      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(vertices, 3),
      )
      geometry.setAttribute(
        "velocity",
        new THREE.Float32BufferAttribute(velocities, 3),
      )
      geometry.setAttribute(
        "lifetime",
        new THREE.Float32BufferAttribute(lifetimes, 1),
      )

      const material = new THREE.PointsMaterial({
        color: color,
        size: size,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthTest: false,
      })

      const particles = new THREE.Points(geometry, material)
      particles.userData.lifetimes = lifetimes
      particles.userData.initialLifetime = lifetime

      inst.activeParticles?.push(particles)
      inst.scene.add(particles)
    }

    inst.updateParticles = (delta: number) => {
      if (!inst.activeParticles || inst.activeParticles.length === 0) return

      inst.activeParticles.forEach((particles, pIndex) => {
        const geometry = particles.geometry as THREE.BufferGeometry
        const positions = geometry.getAttribute(
          "position",
        ) as THREE.BufferAttribute
        const velocities = geometry.getAttribute(
          "velocity",
        ) as THREE.BufferAttribute
        const lifetimes = particles.userData.lifetimes

        let allDead = true
        for (let i = 0; i < positions.count; i++) {
          if (lifetimes[i] > 0) {
            allDead = false
            lifetimes[i] -= delta

            positions.setX(i, positions.getX(i) + velocities.getX(i) * delta)
            positions.setY(i, positions.getY(i) + velocities.getY(i) * delta)
            positions.setZ(i, positions.getZ(i) + velocities.getZ(i) * delta)
          }
        }

        const material = particles.material as THREE.PointsMaterial
        material.opacity = Math.max(
          0,
          lifetimes[0] / particles.userData.initialLifetime,
        )

        if (allDead) {
          inst.scene?.remove(particles)
          geometry.dispose()
          material.dispose()
          inst.activeParticles?.splice(pIndex, 1)
        } else {
          positions.needsUpdate = true
        }
      })
    }

    inst.createShockwave = (
      position: THREE.Vector3,
      color: THREE.Color | number,
      maxRadius: number,
      duration: number,
    ) => {
      if (!inst.scene) return
      const shockwaveGeometry = new THREE.RingGeometry(0.1, maxRadius, 64)
      const shockwaveMaterial = new THREE.ShaderMaterial({
        uniforms: {
          time: { value: 0 },
          color: { value: new THREE.Color(color) },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float time; // from 0 to 1
          uniform vec3 color;
          varying vec2 vUv;
          void main() {
            float radius = length(vUv - 0.5); // Center is at 0.5, 0.5
            float innerEdge = time * 0.5;
            float outerEdge = innerEdge + 0.1;
            float opacity = 1.0 - smoothstep(innerEdge, outerEdge, radius);
            opacity *= (1.0 - time); // Fade out over time
            gl_FragColor = vec4(color, opacity);
          }
        `,
        transparent: true,
      })

      const shockwave = new THREE.Mesh(shockwaveGeometry, shockwaveMaterial)
      shockwave.position.copy(position)
      shockwave.userData.duration = duration
      shockwave.userData.time = 0

      inst.activeShockwaves?.push(shockwave)
      inst.scene.add(shockwave)
    }

    inst.updateShockwaves = (delta: number) => {
      if (!inst.activeShockwaves || inst.activeShockwaves.length === 0) return

      inst.activeShockwaves.forEach((shockwave, sIndex) => {
        shockwave.userData.time += delta
        const progress = shockwave.userData.time / shockwave.userData.duration
        ;(shockwave.material as THREE.ShaderMaterial).uniforms.time.value =
          progress

        if (progress >= 1.0) {
          inst.scene?.remove(shockwave)
          shockwave.geometry.dispose()
          ;(shockwave.material as THREE.Material).dispose()
          inst.activeShockwaves?.splice(sIndex, 1)
        }
      })
    }

    // Function to create outline mesh around a card for border effects
    const createOutlineMesh = (cardMesh: THREE.Mesh): THREE.Mesh => {
      const outlineGeometry = new THREE.BoxGeometry(
        CARD_WIDTH * OUTLINE_SCALE_FACTOR,
        CARD_HEIGHT * OUTLINE_SCALE_FACTOR,
        CARD_DEPTH * OUTLINE_SCALE_FACTOR,
      )

      const outlineMaterial = new THREE.MeshBasicMaterial({
        color: WINNING_STROKE_COLOR,
        transparent: true,
        opacity: 0.8,
        side: THREE.BackSide, // Render only the back faces to create outline effect
      })

      const outlineMesh = new THREE.Mesh(outlineGeometry, outlineMaterial)
      outlineMesh.position.copy(cardMesh.position)
      outlineMesh.rotation.copy(cardMesh.rotation)
      outlineMesh.userData.isOutline = true

      return outlineMesh
    }

    inst.internalSetupGame = () => {
      if (!inst.scene || !inst.cardGeometry || !inst.originalFaceDownMaterial)
        return
      inst.gameActiveThreeJS = true

      inst.activeParticles?.forEach((p) => inst.scene?.remove(p))
      inst.activeParticles = []
      inst.activeShockwaves?.forEach((s) => inst.scene?.remove(s))
      inst.activeShockwaves = []

      inst.gridCells3D?.forEach((cell) => {
        if (cell.mesh) {
          if (cell.mesh.userData.outlineMesh) {
            inst.scene?.remove(cell.mesh.userData.outlineMesh)
            cell.mesh.userData.outlineMesh.geometry?.dispose()
            cell.mesh.userData.outlineMesh.material?.dispose()
          }
          inst.scene?.remove(cell.mesh)
          if (Array.isArray(cell.mesh.material)) {
            cell.mesh.material.forEach((m: THREE.Material) => m.dispose())
          } else if (cell.mesh.material) {
            ;(cell.mesh.material as THREE.Material).dispose()
          }
        }
      })
      inst.gridCells3D = []

      // Create 3D cards based on the initial or current gridState prop
      gridState.forEach((squareData, index) => {
        const row = Math.floor(index / gridWidth)
        const col = index % gridWidth
        const faceUpColor =
          NEON_COLORS[squareData.imageId % NEON_COLORS.length] || NEON_COLORS[0]

        // Select a random neon color for this card's face-down state
        const randomNeonColor =
          NEON_COLORS[Math.floor(Math.random() * NEON_COLORS.length)]

        // Create custom face-down material with random neon color
        const customFaceDownMaterial = inst.originalFaceDownMaterial!.clone()
        customFaceDownMaterial.emissive.copy(randomNeonColor)
        customFaceDownMaterial.emissiveIntensity = 0.8 // Reduced for better distinction

        const materials = [
          new THREE.MeshStandardMaterial({
            color: 0x1a1a2e, // Match our card color
            roughness: 0.3, // Slightly more rough for better definition
            metalness: 0.6, // Reduced metalness
            emissive: 0x00ffff, // Cyan emissive
            emissiveIntensity: 0.3, // Greatly reduced emissive for card edges
          }),
          new THREE.MeshStandardMaterial({
            color: 0x1a1a2e, // Match our card color
            roughness: 0.3, // Slightly more rough for better definition
            metalness: 0.6, // Reduced metalness
            emissive: 0x00ffff, // Cyan emissive
            emissiveIntensity: 0.3, // Greatly reduced emissive for card edges
          }),
          new THREE.MeshStandardMaterial({
            color: 0x1a1a2e, // Match our card color
            roughness: 0.3, // Slightly more rough for better definition
            metalness: 0.6, // Reduced metalness
            emissive: 0x00ffff, // Cyan emissive
            emissiveIntensity: 0.3, // Greatly reduced emissive for card edges
          }),
          new THREE.MeshStandardMaterial({
            color: 0x1a1a2e, // Match our card color
            roughness: 0.3, // Slightly more rough for better definition
            metalness: 0.6, // Reduced metalness
            emissive: 0x00ffff, // Cyan emissive
            emissiveIntensity: 0.3, // Greatly reduced emissive for card edges
          }),
          customFaceDownMaterial, // Front face (face-down state)
          new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.2, // Smooth for good texture display
            metalness: 0.1, // Low metalness for pure colors
            emissive: 0x000000, // No emissive for texture clarity
            emissiveIntensity: 0,
          }),
        ]

        const cardMesh = new THREE.Mesh(inst.cardGeometry, materials)

        // Start cards off-screen for intro animation
        const startX = (Math.random() - 0.5) * 40
        const startY = (Math.random() - 0.5) * 40 + 20
        const startZ = Math.random() * 10 + 5

        cardMesh.position.set(startX, startY, startZ)
        cardMesh.rotation.set(
          Math.random() * Math.PI,
          Math.random() * Math.PI,
          Math.random() * Math.PI,
        )
        cardMesh.scale.set(0.1, 0.1, 0.1)

        // Animate cards flying into position
        const targetX = col * (CARD_WIDTH + SPACING)
        const targetY = row * (CARD_HEIGHT + SPACING)

        gsap.to(cardMesh.position, {
          x: targetX,
          y: targetY,
          z: 0,
          duration: 1.5,
          delay: index * 0.03,
          ease: "power3.out",
        })

        gsap.to(cardMesh.rotation, {
          x: 0,
          y: squareData.revealed ? Math.PI : 0,
          z: 0,
          duration: 1.5,
          delay: index * 0.03,
          ease: "power3.out",
        })

        gsap.to(cardMesh.scale, {
          x: 1,
          y: 1,
          z: 1,
          duration: 1.5,
          delay: index * 0.03,
          ease: "elastic.out(1, 0.5)",
        })

        cardMesh.userData = {
          index: index,
          row: row,
          col: col,
          type: squareData.imageId,
          revealed: squareData.revealed,
          originalYRotation: 0,
          originalEmissiveIntensity: materials[5].emissiveIntensity,
          originalFaceUpColor: faceUpColor.clone(),
          originalScale: { x: 1, y: 1, z: 1 },
        }

        // Only load character texture if already revealed
        if (squareData.revealed) {
          createCharacterTexture(squareData.imageId).then((texture) => {
            const faceUpMaterial = materials[5] as THREE.MeshStandardMaterial // Back face for face-up state
            faceUpMaterial.map = texture
            faceUpMaterial.color.setHex(0xffffff) // Pure white to show texture at full brightness
            faceUpMaterial.emissive.setHex(0x000000) // No emissive for pure texture colors
            faceUpMaterial.emissiveIntensity = 0
            faceUpMaterial.needsUpdate = true
          })
        }

        // Remove hint mesh if it exists from a previous game state
        if (cardMesh.userData.hintOutlineMesh) {
          inst.scene?.remove(cardMesh.userData.hintOutlineMesh)
          cardMesh.userData.hintOutlineMesh.geometry.dispose()
          cardMesh.userData.hintOutlineMesh.material.dispose()
          cardMesh.userData.hintOutlineMesh = null
        }

        inst.scene!.add(cardMesh)
        inst.gridCells3D?.push({
          mesh: cardMesh,
          type: squareData.imageId,
          revealed: squareData.revealed,
          row,
          col,
        })
      })
    }

    // Enhanced flip card visual logic with GSAP
    inst.internalFlipCardVisuals = (cardMesh: THREE.Mesh, cardData: any) => {
      // This is a purely visual function; it should not gate itself or manage game state.
      if (!cardMesh || !cardMesh.userData) return
      console.log("Starting flip animation visual")

      const currentRotationY = cardMesh.rotation.y
      const targetRotationY = cardMesh.userData.revealed
        ? cardMesh.userData.originalYRotation + Math.PI
        : cardMesh.userData.originalYRotation

      const faceMaterial = (
        cardMesh.material as THREE.Material[]
      )[5] as THREE.MeshStandardMaterial // Back face material

      // Load texture only when actually revealing (not for pending states)
      if (
        cardMesh.userData.revealed &&
        cardData.revealed &&
        !faceMaterial.map
      ) {
        createCharacterTexture(cardData.imageId).then((texture) => {
          faceMaterial.map = texture
          faceMaterial.color.setHex(0xffffff)
          faceMaterial.emissive.setHex(0x000000)
          faceMaterial.emissiveIntensity = 0
          faceMaterial.needsUpdate = true
        })
      }

      // Create a timeline for complex animation
      const tl = gsap.timeline()

      // Add hover effect before flip
      tl.to(cardMesh.position, {
        z: CARD_LIFT_AMOUNT,
        duration: 0.3,
        ease: "power2.out",
      })
        .to(
          cardMesh.scale,
          {
            x: 1.1,
            y: 1.1,
            z: 1.1,
            duration: 0.3,
            ease: "power2.out",
          },
          "<",
        )

        // Add the flip rotation
        .to(cardMesh.rotation, {
          y: targetRotationY,
          duration: 0.6,
          ease: "power2.inOut",
        })

        // Add a slight bounce when landing
        .to(cardMesh.position, {
          z: 0,
          duration: 0.3,
          ease: "bounce.out",
        })
        .to(
          cardMesh.scale,
          {
            x: 1,
            y: 1,
            z: 1,
            duration: 0.3,
            ease: "elastic.out(1, 0.5)",
          },
          "<",
        )

      // Create particles during flip
      if (cardMesh.userData.revealed) {
        tl.call(
          () => {
            inst.createParticles?.(
              50,
              cardMesh.position,
              cardMesh.userData.originalFaceUpColor,
              0.15,
              5,
              1,
            )
          },
          [],
          "-=0.3",
        )
      }
    }

    // Check for win conditions - looking for consecutive lines of 3
    inst.internalCheckWinCondition = (
      row: number,
      col: number,
      type: number,
    ) => {
      if (!inst.gridCells3D) return { isWin: false, cards: [] }

      const GRID_ROWS = Math.ceil(gridState.length / gridWidth)

      // Helper to get cell at position
      const getCell = (r: number, c: number) => {
        if (r < 0 || r >= GRID_ROWS || c < 0 || c >= gridWidth) return null
        const index = r * gridWidth + c
        return inst.gridCells3D?.find(
          (cell) => cell.mesh.userData.index === index,
        )
      }

      // Check for consecutive line of 3 in all 8 directions
      const directions = [
        { dr: 0, dc: 1 }, // Horizontal
        { dr: 1, dc: 0 }, // Vertical
        { dr: 1, dc: 1 }, // Diagonal down-right
        { dr: 1, dc: -1 }, // Diagonal down-left
      ]

      let winningCards: any[] = []

      for (const { dr, dc } of directions) {
        const lineCards: any[] = []

        // Check in positive direction
        for (let i = 0; i < REQUIRED_TO_WIN; i++) {
          const r = row + i * dr
          const c = col + i * dc
          const cell = getCell(r, c)

          if (cell?.revealed && cell.type === type) {
            lineCards.push({
              mesh: cell.mesh,
              row: r,
              col: c,
              type: cell.type,
              index: cell.mesh.userData.index,
            })
          } else {
            break
          }
        }

        // If we found 3 in positive direction, we have a win
        if (lineCards.length >= REQUIRED_TO_WIN) {
          winningCards = lineCards.slice(0, REQUIRED_TO_WIN)
          break
        }

        // Check centered (current card in middle)
        lineCards.length = 0
        for (let i = -1; i <= 1; i++) {
          const r = row + i * dr
          const c = col + i * dc
          const cell = getCell(r, c)

          if (cell?.revealed && cell.type === type) {
            lineCards.push({
              mesh: cell.mesh,
              row: r,
              col: c,
              type: cell.type,
              index: cell.mesh.userData.index,
            })
          } else {
            break
          }
        }

        if (lineCards.length >= REQUIRED_TO_WIN) {
          winningCards = lineCards
          break
        }

        // Check in negative direction
        lineCards.length = 0
        for (let i = 0; i < REQUIRED_TO_WIN; i++) {
          const r = row - i * dr
          const c = col - i * dc
          const cell = getCell(r, c)

          if (cell?.revealed && cell.type === type) {
            lineCards.push({
              mesh: cell.mesh,
              row: r,
              col: c,
              type: cell.type,
              index: cell.mesh.userData.index,
            })
          } else {
            break
          }
        }

        if (lineCards.length >= REQUIRED_TO_WIN) {
          winningCards = lineCards.slice(0, REQUIRED_TO_WIN)
          break
        }
      }

      // If we found a winning line, return it
      if (winningCards.length >= REQUIRED_TO_WIN) {
        return { isWin: true, cards: winningCards }
      }

      // For hints, find all adjacent cards of same type (including diagonals)
      const adjacentCards: any[] = []
      const allDirections = [
        [-1, -1],
        [-1, 0],
        [-1, 1],
        [0, -1],
        [0, 1],
        [1, -1],
        [1, 0],
        [1, 1],
      ]

      // Always include the current card
      const currentCell = getCell(row, col)
      if (currentCell?.revealed) {
        adjacentCards.push({
          mesh: currentCell.mesh,
          row: row,
          col: col,
          type: currentCell.type,
          index: currentCell.mesh.userData.index,
        })
      }

      // Check all adjacent positions
      for (const [dr, dc] of allDirections) {
        const r = row + dr
        const c = col + dc
        const cell = getCell(r, c)

        if (cell?.revealed && cell.type === type) {
          adjacentCards.push({
            mesh: cell.mesh,
            row: r,
            col: c,
            type: cell.type,
            index: cell.mesh.userData.index,
          })
        }
      }

      // Return hint cards if we have 2 or more adjacent cards
      return {
        isWin: false,
        cards: adjacentCards.length >= 2 ? adjacentCards : [],
      }
    }

    // Enhanced winning animation with GSAP
    inst.internalAnimateWinningCards = (winningCardMeshes: THREE.Mesh[]) => {
      if (!inst.scene) return
      console.log("Starting final win animation sequence.")

      // Create a master timeline
      const masterTl = gsap.timeline({
        onComplete: () => {
          console.log("Win animation complete. Calling onWinSequenceComplete.")
          onWinSequenceComplete(winAmount)
        },
      })

      // 1. All non-winning cards fade out with stagger
      const nonWinningCards: THREE.Mesh[] = []
      inst.gridCells3D?.forEach((cell) => {
        if (!winningCardMeshes.includes(cell.mesh)) {
          nonWinningCards.push(cell.mesh)
        }
      })

      masterTl.to(
        nonWinningCards.map((mesh) => mesh.scale),
        {
          x: 0.01,
          y: 0.01,
          z: 0.01,
          duration: 0.5,
          stagger: 0.02,
          ease: "power2.in",
        },
      )

      // 2. Winning cards celebration sequence
      winningCardMeshes.forEach((cardMesh, index) => {
        const tl = gsap.timeline()

        // Lift and glow
        tl.to(cardMesh.position, {
          z: 2,
          duration: 0.5,
          ease: "power2.out",
        })
          .to(
            cardMesh.scale,
            {
              x: 1.5,
              y: 1.5,
              z: 1.5,
              duration: 0.5,
              ease: "elastic.out(1, 0.3)",
            },
            "<",
          )

          // Spin celebration
          .to(cardMesh.rotation, {
            y: cardMesh.rotation.y + Math.PI * 2,
            z: Math.PI * 0.1,
            duration: 1,
            ease: "power2.inOut",
          })

          // Final pulse
          .to(cardMesh.scale, {
            x: 1.3,
            y: 1.3,
            z: 1.3,
            duration: 0.3,
            yoyo: true,
            repeat: 2,
            ease: "power2.inOut",
          })

        masterTl.add(tl, index * 0.1)

        // Create celebration particles
        masterTl.call(
          () => {
            inst.createParticles?.(
              200,
              cardMesh.position,
              cardMesh.userData.originalFaceUpColor,
              0.2,
              10,
              2,
            )

            // Create shockwave effect
            inst.createShockwave?.(
              cardMesh.position,
              cardMesh.userData.originalFaceUpColor,
              5,
              1,
            )
          },
          [],
          index * 0.1,
        )
      })
    }

    inst.internalStartFuseAnimation = (winningCardMeshes: THREE.Mesh[]) => {
      if (!winningCardMeshes.length) return

      console.log(
        "Starting fuse animation for matching cards:",
        winningCardMeshes.length,
      )

      // Create outline meshes for each winning card
      winningCardMeshes.forEach((cardMesh, index) => {
        // Remove existing outline if any
        if (cardMesh.userData.outlineMesh) {
          inst.scene?.remove(cardMesh.userData.outlineMesh)
          cardMesh.userData.outlineMesh.geometry?.dispose()
          cardMesh.userData.outlineMesh.material?.dispose()
        }

        // Create new outline mesh
        const outlineMesh = createOutlineMesh(cardMesh)
        cardMesh.userData.outlineMesh = outlineMesh
        inst.scene?.add(outlineMesh)

        // Animate the fuse effect with GSAP
        const material = outlineMesh.material as THREE.MeshBasicMaterial
        material.opacity = 0

        const tl = gsap.timeline()

        tl.to(material, {
          opacity: 1,
          duration: FUSE_ANIMATION_DURATION_PER_CARD / 1000,
          delay: (index * FUSE_ANIMATION_DURATION_PER_CARD) / 1000,
          ease: "power2.out",
        })

          // Add pulsing glow effect
          .to(
            outlineMesh.scale,
            {
              x: 1.1,
              y: 1.1,
              z: 1.1,
              duration: 0.5,
              yoyo: true,
              repeat: -1,
              ease: "sine.inOut",
            },
            "<",
          )
      })

      // After all fuses complete, trigger the collective pulse
      const totalDuration =
        winningCardMeshes.length * FUSE_ANIMATION_DURATION_PER_CARD + 500
      setTimeout(() => {
        inst.internalCollectiveWinPulse?.(winningCardMeshes)
      }, totalDuration)
    }

    inst.internalCollectiveWinPulse = (winningCardMeshes: THREE.Mesh[]) => {
      console.log("Starting collective win pulse animation")

      // Create a synchronized bright flash across all winning cards
      winningCardMeshes.forEach((cardMesh) => {
        const outlineMesh = cardMesh.userData.outlineMesh
        if (!outlineMesh) return

        const material = outlineMesh.material as THREE.MeshBasicMaterial

        // Use GSAP for the flash animation
        const tl = gsap.timeline({
          onComplete: () => {
            // Remove outline mesh after animation
            inst.scene?.remove(outlineMesh)
            outlineMesh.geometry?.dispose()
            outlineMesh.material?.dispose()
            cardMesh.userData.outlineMesh = null
          },
        })

        tl.to(outlineMesh.scale, {
          x: 1.2,
          y: 1.2,
          z: 1.2,
          duration: 0.2,
          ease: "power2.out",
        }).to(material, {
          opacity: 0,
          duration: 0.5,
          ease: "power2.in",
        })

        // Flash effect
        gsap.to(material.color, {
          r: 1,
          g: 1,
          b: 1,
          duration: 0.2,
          yoyo: true,
          repeat: 2,
          ease: "power2.inOut",
        })
      })

      // Trigger final win sequence animation after the pulse
      setTimeout(() => {
        inst.internalAnimateWinningCards?.(winningCardMeshes)
      }, 1200) // Allow time for flash animations to complete
    }

    inst.internalResetGameVisuals = () => {
      // Animate all cards flying out and new ones coming in
      if (!inst.gridCells3D) return

      const tl = gsap.timeline()

      // Fly out existing cards
      inst.gridCells3D.forEach((cell, index) => {
        const randomX = (Math.random() - 0.5) * 40
        const randomY = (Math.random() - 0.5) * 40 + 20
        const randomZ = Math.random() * 10 + 5

        tl.to(
          cell.mesh.position,
          {
            x: randomX,
            y: randomY,
            z: randomZ,
            duration: 0.8,
            delay: index * 0.02,
            ease: "power2.in",
          },
          0,
        )
          .to(
            cell.mesh.rotation,
            {
              x: Math.random() * Math.PI,
              y: Math.random() * Math.PI,
              z: Math.random() * Math.PI,
              duration: 0.8,
              delay: index * 0.02,
              ease: "power2.in",
            },
            0,
          )
          .to(
            cell.mesh.scale,
            {
              x: 0.1,
              y: 0.1,
              z: 0.1,
              duration: 0.8,
              delay: index * 0.02,
              ease: "power2.in",
            },
            0,
          )
      })

      // After cards fly out, reset the game
      tl.call(() => {
        inst.internalSetupGame?.()
      })
    }

    // Function to create hint borders for 2+ card matches
    inst.internalShowMatchHints = (matchingCardMeshes: THREE.Mesh[]) => {
      // This function is now deprecated - hint logic is handled directly in useEffect
      console.warn(
        "internalShowMatchHints is deprecated - hints are now handled in useEffect",
      )
    }

    // Function to clear hint borders
    inst.internalClearMatchHints = () => {
      if (!inst.gridCells3D) return

      inst.gridCells3D.forEach((cell) => {
        if (cell.mesh.userData.hintOutlineMesh) {
          inst.scene?.remove(cell.mesh.userData.hintOutlineMesh)
          cell.mesh.userData.hintOutlineMesh.geometry?.dispose()
          cell.mesh.userData.hintOutlineMesh.material?.dispose()
          cell.mesh.userData.hintOutlineMesh = null
        }
      })
    }

    // --- Event Listeners ---
    inst.onWindowResize = () => {
      if (!inst.camera || !inst.renderer || !inst.composer || !currentMount)
        return

      const aspect = currentMount.clientWidth / currentMount.clientHeight
      const frustumSize = Math.max(gridTotalWidth, gridTotalHeight) * 1.2

      inst.camera.left = (frustumSize * aspect) / -2
      inst.camera.right = (frustumSize * aspect) / 2
      inst.camera.top = frustumSize / 2
      inst.camera.bottom = frustumSize / -2
      inst.camera.updateProjectionMatrix()

      inst.renderer.setSize(currentMount.clientWidth, currentMount.clientHeight)
      inst.composer.setSize(currentMount.clientWidth, currentMount.clientHeight)
    }
    window.addEventListener("resize", inst.onWindowResize)

    inst.onCanvasClick = (event: MouseEvent) => {
      if (
        !inst.gameActiveThreeJS ||
        isInteracting ||
        !inst.raycaster ||
        !inst.mouse ||
        !inst.camera ||
        !inst.scene
      )
        return

      const rect = currentMount.getBoundingClientRect()
      inst.mouse.x =
        ((event.clientX - rect.left) / currentMount.clientWidth) * 2 - 1
      inst.mouse.y =
        -((event.clientY - rect.top) / currentMount.clientHeight) * 2 + 1

      inst.raycaster.setFromCamera(inst.mouse, inst.camera)
      const cardMeshes =
        inst.gridCells3D
          ?.map((cell) => cell.mesh)
          ?.filter((mesh) => mesh?.visible && !mesh.userData.revealed) ?? []

      const intersects = inst.raycaster.intersectObjects(cardMeshes, false)

      if (intersects.length > 0) {
        const clickedObject = intersects[0].object as THREE.Mesh

        if (clickedObject?.userData && !clickedObject.userData.revealed) {
          console.log("Revealing card at index:", clickedObject.userData.index)

          // Create click particles
          inst.createParticles?.(
            30,
            clickedObject.position,
            0xffffff,
            0.1,
            3,
            0.5,
          )

          // Add click feedback animation
          gsap.to(clickedObject.scale, {
            x: 0.95,
            y: 0.95,
            z: 0.95,
            duration: 0.1,
            yoyo: true,
            repeat: 1,
            ease: "power2.inOut",
          })

          // Show pending state - don't reveal the character yet
          console.log("Card clicked, showing pending state")

          // Add a pending animation without revealing the character
          const tl = gsap.timeline()

          // Subtle pulsing to indicate pending
          tl.to(clickedObject.scale, {
            x: 1.05,
            y: 1.05,
            z: 1.05,
            duration: 0.5,
            yoyo: true,
            repeat: -1,
            ease: "sine.inOut",
          })

          // Store the timeline so we can kill it later
          clickedObject.userData.pendingAnimation = tl

          // Call the actual reveal function
          onCardClick(clickedObject.userData.index)
        } else {
          console.log(
            "Card already revealed - try clicking an unrevealed (face-down) card",
          )
        }
      }
    }

    currentMount.addEventListener("click", inst.onCanvasClick)

    // Set the complete instance
    gameInstanceRef.current = inst as GameInstance

    // --- Initial Setup ---
    inst.internalSetupGame?.()

    // Explicitly ensure game is active after setup
    console.log("Setting game to active after initial setup")
    inst.gameActiveThreeJS = true

    // --- Animation Loop ---
    const animate = () => {
      if (!gameInstanceRef.current) return
      const inst = gameInstanceRef.current
      inst.animationFrameId = requestAnimationFrame(animate)
      const delta = inst.clock!.getDelta()
      TWEEN.update()
      inst.updateParticles?.(delta)
      inst.updateShockwaves?.(delta)

      // Animate interaction overlay
      if (inst.interactionOverlay?.visible) {
        const material = inst.interactionOverlay
          .material as THREE.ShaderMaterial
        material.uniforms.time.value += delta
      }

      if (inst.composer) inst.composer.render(delta)
    }
    animate()

    return () => {
      console.log("Cleaning up Three.js instance for CypherCards")
      if (inst.animationFrameId) cancelAnimationFrame(inst.animationFrameId)
      if (inst.onWindowResize)
        window.removeEventListener("resize", inst.onWindowResize)
      if (inst.onCanvasClick && currentMount)
        currentMount.removeEventListener("click", inst.onCanvasClick)
      TWEEN.removeAll()
      gsap.killTweensOf("*") // Kill all GSAP animations

      // Cleanup Three.js objects
      inst.activeParticles?.forEach((p) => {
        inst.scene?.remove(p)
        p.geometry?.dispose()
        if (Array.isArray(p.material)) {
          p.material.forEach((m) => m.dispose())
        } else {
          p.material?.dispose()
        }
      })

      inst.gridCells3D?.forEach((cell) => {
        if (cell.mesh) {
          inst.scene?.remove(cell.mesh)
          if (Array.isArray(cell.mesh.material)) {
            cell.mesh.material.forEach((m) => m.dispose())
          } else {
            ;(cell.mesh.material as THREE.Material)?.dispose()
          }
        }
      })

      inst.cardGeometry?.dispose()
      inst.originalFaceDownMaterial?.dispose()

      if (inst.renderer && currentMount && inst.renderer.domElement) {
        currentMount.removeChild(inst.renderer.domElement)
        inst.renderer.dispose()
      }

      gameInstanceRef.current = null
    }
  }, [])

  // Effect to update Three.js visuals when gridState (from useGrid) changes
  useEffect(() => {
    const inst = gameInstanceRef.current
    if (!inst || !inst.scene || loadingGrid) return

    // Handle pending reveal state
    if (pendingRevealIndex !== null) {
      const pendingCell = inst.gridCells3D?.find(
        (c) => c.mesh.userData.index === pendingRevealIndex,
      )
      if (pendingCell?.mesh && !pendingCell.mesh.userData.pendingAnimation) {
        // Add pending animation if not already present
        const tl = gsap.timeline()
        tl.to(pendingCell.mesh.scale, {
          x: 1.05,
          y: 1.05,
          z: 1.05,
          duration: 0.5,
          yoyo: true,
          repeat: -1,
          ease: "sine.inOut",
        })
        pendingCell.mesh.userData.pendingAnimation = tl
      }
    }

    // Update card visuals based on gridState prop
    gridState.forEach((squareData, index) => {
      const cell3D = inst.gridCells3D?.find(
        (c) => c.mesh.userData.index === index,
      )
      if (cell3D?.mesh) {
        const cardMesh = cell3D.mesh
        const newRevealedState = squareData.revealed
        const oldRevealedState = cardMesh.userData.revealed

        // On board reset, reset cards visually
        if (oldRevealedState && !newRevealedState) {
          cardMesh.rotation.y = cardMesh.userData.originalYRotation
          cardMesh.scale.set(1, 1, 1)
          cardMesh.visible = true
          cardMesh.userData.revealed = false
          // Also clear any win/hint outlines
          if (cardMesh.userData.outlineMesh) {
            inst.scene?.remove(cardMesh.userData.outlineMesh)
            cardMesh.userData.outlineMesh = null
          }
          if (cardMesh.userData.hintOutlineMesh) {
            inst.scene?.remove(cardMesh.userData.hintOutlineMesh)
            cardMesh.userData.hintOutlineMesh = null
          }
        }

        // Update material if imageId changed (e.g. board reset)
        if (cardMesh.userData.type !== squareData.imageId && newRevealedState) {
          const faceUpColor =
            NEON_COLORS[squareData.imageId % NEON_COLORS.length] ||
            NEON_COLORS[0]
          const materials = cardMesh.material as THREE.MeshStandardMaterial[]

          // Load new character texture
          createCharacterTexture(squareData.imageId).then((texture) => {
            materials[5].map = texture
            materials[5].color.setHex(0xffffff)
            materials[5].emissive.setHex(0x000000)
            materials[5].emissiveIntensity = 0
            materials[5].needsUpdate = true
          })

          cardMesh.userData.type = squareData.imageId
          cardMesh.userData.originalFaceUpColor.copy(faceUpColor)
        }

        // Load texture when card is first revealed
        if (newRevealedState !== oldRevealedState && newRevealedState) {
          const materials = cardMesh.material as THREE.MeshStandardMaterial[]
          if (!materials[5].map) {
            createCharacterTexture(squareData.imageId).then((texture) => {
              materials[5].map = texture
              materials[5].color.setHex(0xffffff)
              materials[5].emissive.setHex(0x000000)
              materials[5].emissiveIntensity = 0
              materials[5].needsUpdate = true
            })
          }
        }

        if (newRevealedState !== oldRevealedState) {
          cardMesh.userData.revealed = newRevealedState
          // Update the 3D cell state
          cell3D.revealed = newRevealedState

          // Kill any pending animation
          if (cardMesh.userData.pendingAnimation) {
            cardMesh.userData.pendingAnimation.kill()
            cardMesh.userData.pendingAnimation = null
            // Reset scale
            gsap.set(cardMesh.scale, { x: 1, y: 1, z: 1 })
          }

          // Trigger flip animation when reveal is confirmed
          if (newRevealedState) {
            console.log(
              `Reveal confirmed for card ${index}, triggering flip animation`,
            )
            inst.internalFlipCardVisuals?.(cardMesh, squareData)
          } else if (!newRevealedState) {
            // Card was unrevealed (board reset) - snap to face-down position
            cardMesh.rotation.y = cardMesh.userData.originalYRotation
          }
        }
      }
    })

    // Check for win condition and trigger animations if needed
    if (winAmount > 0) {
      // A win occurred - you can add win animation logic here
      // For now, just call the completion callback
      setTimeout(() => onWinSequenceComplete(winAmount), 500)
    }

    // Clear existing hint borders first
    inst.internalClearMatchHints?.()

    // Collect all matching groups
    const matchingGroups: { imageId: number; meshes: THREE.Mesh[] }[] = []
    const processedCards = new Set<number>()

    // Check for adjacent matches on each newly revealed card
    gridState.forEach((squareData, index) => {
      if (processedCards.has(index)) return

      const cell3D = inst.gridCells3D?.find(
        (c) => c.mesh.userData.index === index,
      )
      if (cell3D?.mesh && squareData.revealed) {
        const cardMesh = cell3D.mesh
        const row = Math.floor(index / gridWidth)
        const col = index % gridWidth

        // Check if this card is part of a matching combination
        const winResult = inst.internalCheckWinCondition?.(
          row,
          col,
          squareData.imageId,
        )

        if (winResult?.isWin) {
          // Found a winning combination (3+) - trigger fuse animation
          const winningMeshes = winResult.cards
            .map((card) => card.mesh)
            .filter(Boolean)

          if (winningMeshes.length >= REQUIRED_TO_WIN) {
            console.log(
              `Win detected for cards: ${winResult.cards.map((c) => c.index).join(", ")}`,
            )
            // Clear any hints that might be showing on these winning cards
            inst.internalClearMatchHints?.()
            // Only trigger animation if we haven't already animated this combination
            const hasExistingOutline = winningMeshes.some(
              (mesh) => mesh.userData.outlineMesh,
            )
            if (!hasExistingOutline) {
              inst.internalStartFuseAnimation?.(winningMeshes)
            }
            // Mark these cards as processed
            winResult.cards.forEach((card) => processedCards.add(card.index))
          }
        } else if (winResult && winResult.cards.length >= 2) {
          // Collect hint groups for 2+ card matches (but not wins)
          const hintMeshes = winResult.cards
            .map((card) => card.mesh)
            .filter(Boolean)

          // Check if this group overlaps with an existing group
          let foundGroup = false
          for (const group of matchingGroups) {
            if (
              group.imageId === squareData.imageId &&
              hintMeshes.some((mesh) => group.meshes.includes(mesh))
            ) {
              // Merge with existing group
              hintMeshes.forEach((mesh) => {
                if (!group.meshes.includes(mesh)) {
                  group.meshes.push(mesh)
                }
              })
              foundGroup = true
              break
            }
          }

          if (!foundGroup) {
            matchingGroups.push({
              imageId: squareData.imageId,
              meshes: hintMeshes,
            })
          }

          // Mark these cards as processed
          winResult.cards.forEach((card) => processedCards.add(card.index))
        }
      }
    })

    // Now show hints for each matching group with unique colors
    matchingGroups.forEach((group, groupIndex) => {
      // Generate unique colors for each group based on index and imageId
      const hue1 = (groupIndex * 137.5 + group.imageId * 30) % 360 // Golden angle for good distribution
      const hue2 = (hue1 + 30 + ((groupIndex * 20) % 60)) % 360 // Offset varies by group

      // Convert HSL to RGB for vibrant colors
      const color1 = new THREE.Color().setHSL(hue1 / 360, 0.8, 0.6)
      const color2 = new THREE.Color().setHSL(hue2 / 360, 0.8, 0.5)

      group.meshes.forEach((cardMesh) => {
        // Do not show hints for cards that are part of a win animation
        if (cardMesh.userData.outlineMesh) return

        // Remove existing hint outline if any
        if (cardMesh.userData.hintOutlineMesh) {
          inst.scene?.remove(cardMesh.userData.hintOutlineMesh)
          cardMesh.userData.hintOutlineMesh.geometry?.dispose()
          cardMesh.userData.hintOutlineMesh.material?.dispose()
          cardMesh.userData.hintOutlineMesh = null
        }

        // Create thicker hint outline mesh
        const outlineGeometry = new THREE.BoxGeometry(
          CARD_WIDTH * 1.08, // Thicker border
          CARD_HEIGHT * 1.08,
          CARD_DEPTH * 1.2,
        )

        const hintOutlineMaterial = new THREE.ShaderMaterial({
          uniforms: {
            time: { value: 0.0 },
            color1: { value: color1 },
            color2: { value: color2 },
            opacity: { value: 0.0 },
          },
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform float time;
            uniform vec3 color1;
            uniform vec3 color2;
            uniform float opacity;
            varying vec2 vUv;

            void main() {
              float stripe = smoothstep(0.4, 0.5, abs(sin(vUv.y * 10.0 - time * 5.0)));
              vec3 finalColor = mix(color1, color2, stripe);
              gl_FragColor = vec4(finalColor, opacity);
            }
          `,
          side: THREE.BackSide,
          transparent: true,
        })

        const hintOutlineMesh = new THREE.Mesh(
          outlineGeometry,
          hintOutlineMaterial,
        )
        hintOutlineMesh.position.copy(cardMesh.position)
        hintOutlineMesh.rotation.copy(cardMesh.rotation)
        hintOutlineMesh.scale.set(1, 1, 1) // Set to exact scale, no animation
        hintOutlineMesh.userData.isHintOutline = true

        // Start completely invisible
        hintOutlineMesh.visible = false

        cardMesh.userData.hintOutlineMesh = hintOutlineMesh
        inst.scene?.add(hintOutlineMesh)

        // Use requestAnimationFrame to ensure rendering has occurred before showing
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            // Double RAF to ensure the scene has been rendered with final positions
            hintOutlineMesh.position.copy(cardMesh.position)
            hintOutlineMesh.rotation.copy(cardMesh.rotation)
            hintOutlineMesh.visible = true

            // Fade in the hint border
            gsap.to(hintOutlineMaterial.uniforms.opacity, {
              value: 1,
              duration: 0.5,
              ease: "power2.out",
            })

            // Animate hint stripe effect
            gsap.to(hintOutlineMaterial.uniforms.time, {
              value: 1,
              duration: 2,
              repeat: -1,
              ease: "none",
            })

            // Start pulse effect after fade-in completes
            gsap.to(hintOutlineMesh.scale, {
              x: 1.05,
              y: 1.05,
              z: 1.05,
              duration: 1,
              delay: 0.5, // Wait for fade-in
              yoyo: true,
              repeat: -1,
              ease: "sine.inOut",
            })
          })
        })
      })
    })
  }, [
    gridState,
    loadingGrid,
    pendingRevealIndex,
    winAmount,
    gridWidth,
    onWinSequenceComplete,
  ])

  // Update gameActiveThreeJS based on isInteracting prop
  useEffect(() => {
    if (gameInstanceRef.current) {
      const inst = gameInstanceRef.current
      const shouldBeActive = !isInteracting && !loadingGrid
      inst.gameActiveThreeJS = shouldBeActive

      console.log(
        `Interaction state change: isInteracting=${isInteracting}, loadingGrid=${loadingGrid}, gameActiveThreeJS=${shouldBeActive}`,
      )

      // Animate the interaction overlay
      const overlay = inst.interactionOverlay
      if (overlay) {
        const material = overlay.material as THREE.ShaderMaterial
        const targetOpacity = isInteracting ? 0.6 : 0 // Slightly transparent

        if (isInteracting) {
          overlay.visible = true
        }

        gsap.to(material.uniforms.opacity, {
          value: targetOpacity,
          duration: 0.4,
          ease: "power2.inOut",
          onComplete: () => {
            if (!isInteracting) {
              overlay.visible = false
            }
          },
        })
      }
    }
  }, [isInteracting, loadingGrid])

  // Add an effect to ensure gameActiveThreeJS is properly initialized
  useEffect(() => {
    if (gameInstanceRef.current && !loadingGrid && !isInteracting) {
      gameInstanceRef.current.gameActiveThreeJS = true
    }
  }, [loadingGrid, isInteracting])

  // Effect to initialize hints when the board is first loaded with revealed cards
  useEffect(() => {
    const inst = gameInstanceRef.current
    if (
      !inst ||
      !inst.scene ||
      !inst.gridCells3D ||
      loadingGrid ||
      gridState.length === 0
    )
      return

    // Only run initialization once
    if (hasInitializedHints) return

    // Calculate the total animation time for all cards
    const lastCardIndex = gridState.length - 1
    const totalAnimationTime = 1500 + lastCardIndex * 30 + 500 // 1.5s base + stagger + buffer

    // Wait for all cards to finish animating to their positions
    const timeoutId = setTimeout(() => {
      console.log("Initializing hints for already revealed cards")

      // Clear any existing hints first
      inst.internalClearMatchHints?.()

      // Collect all matching groups
      const matchingGroups: { imageId: number; meshes: THREE.Mesh[] }[] = []
      const processedCards = new Set<number>()

      // Check for adjacent matches on each revealed card
      gridState.forEach((squareData, index) => {
        if (processedCards.has(index) || !squareData.revealed) return

        const cell3D = inst.gridCells3D?.find(
          (c) => c.mesh.userData.index === index,
        )
        if (cell3D?.mesh) {
          const row = Math.floor(index / gridWidth)
          const col = index % gridWidth

          // Check if this card is part of a matching combination
          const winResult = inst.internalCheckWinCondition?.(
            row,
            col,
            squareData.imageId,
          )

          if (winResult && winResult.cards.length >= 2 && !winResult.isWin) {
            // Collect hint groups for 2+ card matches (but not wins)
            const hintMeshes = winResult.cards
              .map((card) => card.mesh)
              .filter(Boolean)

            // Check if this group overlaps with an existing group
            let foundGroup = false
            for (const group of matchingGroups) {
              if (
                group.imageId === squareData.imageId &&
                hintMeshes.some((mesh) => group.meshes.includes(mesh))
              ) {
                // Merge with existing group
                hintMeshes.forEach((mesh) => {
                  if (!group.meshes.includes(mesh)) {
                    group.meshes.push(mesh)
                  }
                })
                foundGroup = true
                break
              }
            }

            if (!foundGroup) {
              matchingGroups.push({
                imageId: squareData.imageId,
                meshes: hintMeshes,
              })
            }

            // Mark these cards as processed
            winResult.cards.forEach((card) => processedCards.add(card.index))
          }
        }
      })

      // Now show hints for each matching group with unique colors
      matchingGroups.forEach((group, groupIndex) => {
        // Generate unique colors for each group based on index and imageId
        const hue1 = (groupIndex * 137.5 + group.imageId * 30) % 360 // Golden angle for good distribution
        const hue2 = (hue1 + 30 + ((groupIndex * 20) % 60)) % 360 // Offset varies by group

        // Convert HSL to RGB for vibrant colors
        const color1 = new THREE.Color().setHSL(hue1 / 360, 0.8, 0.6)
        const color2 = new THREE.Color().setHSL(hue2 / 360, 0.8, 0.5)

        group.meshes.forEach((cardMesh) => {
          // Do not show hints for cards that are part of a win animation
          if (
            cardMesh.userData.outlineMesh ||
            cardMesh.userData.hintOutlineMesh
          )
            return

          // Create thicker hint outline mesh
          const outlineGeometry = new THREE.BoxGeometry(
            CARD_WIDTH * 1.08, // Thicker border
            CARD_HEIGHT * 1.08,
            CARD_DEPTH * 1.2,
          )

          const hintOutlineMaterial = new THREE.ShaderMaterial({
            uniforms: {
              time: { value: 0.0 },
              color1: { value: color1 },
              color2: { value: color2 },
              opacity: { value: 0.0 },
            },
            vertexShader: `
              varying vec2 vUv;
              void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              uniform float time;
              uniform vec3 color1;
              uniform vec3 color2;
              uniform float opacity;
              varying vec2 vUv;

              void main() {
                float stripe = smoothstep(0.4, 0.5, abs(sin(vUv.y * 10.0 - time * 5.0)));
                vec3 finalColor = mix(color1, color2, stripe);
                gl_FragColor = vec4(finalColor, opacity);
              }
            `,
            side: THREE.BackSide,
            transparent: true,
          })

          const hintOutlineMesh = new THREE.Mesh(
            outlineGeometry,
            hintOutlineMaterial,
          )
          hintOutlineMesh.position.copy(cardMesh.position)
          hintOutlineMesh.rotation.copy(cardMesh.rotation)
          hintOutlineMesh.scale.set(1, 1, 1) // Set to exact scale, no animation
          hintOutlineMesh.userData.isHintOutline = true

          // Start completely invisible
          hintOutlineMesh.visible = false

          cardMesh.userData.hintOutlineMesh = hintOutlineMesh
          inst.scene?.add(hintOutlineMesh)

          // Use requestAnimationFrame to ensure rendering has occurred before showing
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              // Double RAF to ensure the scene has been rendered with final positions
              hintOutlineMesh.position.copy(cardMesh.position)
              hintOutlineMesh.rotation.copy(cardMesh.rotation)
              hintOutlineMesh.visible = true

              // Fade in the hint border
              gsap.to(hintOutlineMaterial.uniforms.opacity, {
                value: 1,
                duration: 0.5,
                ease: "power2.out",
              })

              // Animate hint stripe effect
              gsap.to(hintOutlineMaterial.uniforms.time, {
                value: 1,
                duration: 2,
                repeat: -1,
                ease: "none",
              })

              // Start pulse effect after fade-in completes
              gsap.to(hintOutlineMesh.scale, {
                x: 1.05,
                y: 1.05,
                z: 1.05,
                duration: 1,
                delay: 0.5, // Wait for fade-in
                yoyo: true,
                repeat: -1,
                ease: "sine.inOut",
              })
            })
          })
        })
      })

      // Mark initialization as complete
      setHasInitializedHints(true)
    }, totalAnimationTime) // Dynamic delay based on number of cards

    return () => clearTimeout(timeoutId)
  }, [gridState, loadingGrid, gridWidth, hasInitializedHints]) // Include necessary dependencies

  return (
    <div className="relative h-full w-full select-none">
      {loadingGrid && gridState.length === 0 && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70">
          <div className="pixel-text animate-pulse text-2xl text-cyan-400">
            LOADING GRID...
          </div>
        </div>
      )}
      <div
        ref={mountRef}
        className={`h-full w-full cursor-pointer ${loadingGrid && gridState.length === 0 ? "opacity-50" : ""}`}
      />
    </div>
  )
}

export default ThreeJsGame
