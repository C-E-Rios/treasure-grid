"use client"

import React, { useEffect, useRef, useState, useCallback } from "react"
import * as THREE from "three"
import * as TWEEN from "@tweenjs/tween.js"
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
        cardMesh.position.set(
          col * (CARD_WIDTH + SPACING),
          row * (CARD_HEIGHT + SPACING),
          0,
        )
        cardMesh.userData = {
          index: index,
          row: row,
          col: col,
          type: squareData.imageId,
          revealed: squareData.revealed,
          originalYRotation: cardMesh.rotation.y,
          originalEmissiveIntensity: materials[5].emissiveIntensity,
          originalFaceUpColor: faceUpColor.clone(),
          originalScale: { x: 1, y: 1, z: 1 },
        }

        // Load character texture for face-up side
        createCharacterTexture(squareData.imageId).then((texture) => {
          const faceUpMaterial = materials[5] as THREE.MeshStandardMaterial // Back face for face-up state
          faceUpMaterial.map = texture
          faceUpMaterial.color.setHex(0xffffff) // Pure white to show texture at full brightness
          faceUpMaterial.emissive.setHex(0x000000) // No emissive for pure texture colors
          faceUpMaterial.emissiveIntensity = 0
          faceUpMaterial.needsUpdate = true
        })

        // Initial visual state based on gridState prop
        if (squareData.revealed) {
          cardMesh.rotation.y = Math.PI // Face up
        }
        cardMesh.scale.set(1, 1, 1)
        cardMesh.visible = true // Explicitly ensure visibility
        materials.forEach((m) => {
          m.opacity = 1
        })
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

    // Simplified flip card visual logic
    inst.internalFlipCardVisuals = (cardMesh: THREE.Mesh, cardData: any) => {
      // This is a purely visual function; it should not gate itself or manage game state.
      if (!cardMesh || !cardMesh.userData) return
      console.log("Starting flip animation visual")

      const originalZ = cardMesh.position.z
      const liftZ = originalZ + CARD_LIFT_AMOUNT
      const currentRotationY = cardMesh.rotation.y
      const targetRotationY = cardMesh.userData.revealed
        ? cardMesh.userData.originalYRotation + Math.PI
        : cardMesh.userData.originalYRotation

      const faceMaterial = (
        cardMesh.material as THREE.Material[]
      )[5] as THREE.MeshStandardMaterial // Back face material
      const cardColor = cardMesh.userData.originalFaceUpColor

      // Ensure texture is loaded for the reveal
      if (cardMesh.userData.revealed && !faceMaterial.map) {
        createCharacterTexture(cardData.imageId).then((texture) => {
          faceMaterial.map = texture
          faceMaterial.color.setHex(0xffffff)
          faceMaterial.emissive.setHex(0x000000)
          faceMaterial.emissiveIntensity = 0
          faceMaterial.needsUpdate = true
        })
      }

      // Lift and start rotate
      new TWEEN.Tween({
        rotY: currentRotationY,
        posZ: cardMesh.position.z,
        scale: cardMesh.scale.x,
      })
        .to(
          {
            rotY:
              currentRotationY +
              ((targetRotationY > currentRotationY ? 1 : -1) * Math.PI) / 2,
            posZ: liftZ,
            scale: 1.15,
          },
          300,
        )
        .easing(TWEEN.Easing.Exponential.Out)
        .onUpdate((obj: any) => {
          cardMesh.rotation.y = obj.rotY
          cardMesh.position.z = obj.posZ
          cardMesh.scale.setScalar(obj.scale)
        })
        .onComplete(() => {
          cardMesh.rotation.y = targetRotationY
          cardMesh.scale.set(1, 1, 1)
          console.log("Flip animation complete")
        })
        .start()
    }

    // Placeholder implementations for other required methods
    inst.internalCheckWinCondition = (
      row: number,
      col: number,
      type: number,
    ) => {
      if (!inst.gridCells3D) return { isWin: false, cards: [] }

      const GRID_ROWS = Math.ceil(gridState.length / gridWidth)
      const visited = new Set<string>()
      const matchingCards: any[] = []

      // Find all connected cards of the same type using flood fill
      const floodFill = (r: number, c: number) => {
        const key = `${r}-${c}`
        if (
          visited.has(key) ||
          r < 0 ||
          r >= GRID_ROWS ||
          c < 0 ||
          c >= gridWidth
        ) {
          return
        }

        const cellIndex = r * gridWidth + c
        const cell = inst.gridCells3D?.find(
          (cell) => cell.mesh.userData.index === cellIndex,
        )

        if (!cell || !cell.revealed || cell.type !== type) {
          return
        }

        visited.add(key)
        matchingCards.push({
          mesh: cell.mesh,
          row: r,
          col: c,
          type: cell.type,
          index: cellIndex,
        })

        // Check all 8 directions (including diagonals)
        const directions = [
          [-1, -1],
          [-1, 0],
          [-1, 1],
          [0, -1],
          [0, 1],
          [1, -1],
          [1, 0],
          [1, 1],
        ]

        directions.forEach(([dr, dc]) => {
          floodFill(r + dr, c + dc)
        })
      }

      floodFill(row, col)

      // Check if we have enough matches to win (3 or more)
      const isWin = matchingCards.length >= REQUIRED_TO_WIN

      // If it's a win, we return all matching cards.
      // If not, we check if there are 2 matches to hint.
      if (isWin) {
        return { isWin, cards: matchingCards }
      } else {
        const hintCards = matchingCards.length >= 2 ? matchingCards : []
        return { isWin: false, cards: hintCards }
      }
    }

    inst.internalAnimateWinningCards = (winningCardMeshes: THREE.Mesh[]) => {
      if (!inst.scene) return
      console.log("Starting final win animation sequence.")

      // 1. All non-winning cards fade out
      inst.gridCells3D?.forEach((cell) => {
        if (!winningCardMeshes.includes(cell.mesh)) {
          new TWEEN.Tween(cell.mesh.scale)
            .to({ x: 0.01, y: 0.01, z: 0.01 }, NON_WINNING_FADE_DURATION)
            .easing(TWEEN.Easing.Exponential.In)
            .start()
        }
      })

      // 2. Winning cards do a dramatic pulse
      winningCardMeshes.forEach((cardMesh, index) => {
        new TWEEN.Tween(cardMesh.scale)
          .to({ x: 1.3, y: 1.3, z: 1.3 }, 400)
          .delay(index * 100)
          .easing(TWEEN.Easing.Elastic.Out)
          .yoyo(true)
          .repeat(1)
          .onComplete(() => {
            // After the final pulse, on the last card, trigger the completion callback
            if (index === winningCardMeshes.length - 1) {
              setTimeout(() => {
                console.log(
                  "Win animation complete. Calling onWinSequenceComplete.",
                )
                onWinSequenceComplete(winAmount)
              }, 500) // Delay before notification
            }
          })
          .start()

        inst.createParticles?.(
          200,
          cardMesh.position,
          cardMesh.userData.originalFaceUpColor,
          0.2,
          10,
          1.5,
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

        // Animate the fuse effect - sequential lighting up of borders
        const delay = index * FUSE_ANIMATION_DURATION_PER_CARD

        // Start with invisible outline
        const material = outlineMesh.material as THREE.MeshBasicMaterial
        material.opacity = 0

        // Animate fuse traveling to this card
        new TWEEN.Tween({ opacity: 0, intensity: 0 })
          .to({ opacity: 1, intensity: 2 }, FUSE_ANIMATION_DURATION_PER_CARD)
          .delay(delay)
          .easing(TWEEN.Easing.Quadratic.Out)
          .onUpdate((obj: any) => {
            material.opacity = obj.opacity
            // Create pulsing brightness effect
            const brightness = 1 + obj.intensity * Math.sin(Date.now() * 0.01)
            material.color.copy(WINNING_STROKE_COLOR).multiplyScalar(brightness)
          })
          .onComplete(() => {
            // After fuse reaches this card, maintain pulsing glow
            const pulseAnimation = () => {
              new TWEEN.Tween({ pulse: 0 })
                .to({ pulse: Math.PI * 2 }, 1000)
                .easing(TWEEN.Easing.Linear.None)
                .onUpdate((obj: any) => {
                  const brightness = 1 + 0.5 * Math.sin(obj.pulse)
                  material.color
                    .copy(WINNING_STROKE_COLOR)
                    .multiplyScalar(brightness)
                })
                .onComplete(pulseAnimation) // Loop the pulsing
                .start()
            }
            pulseAnimation()
          })
          .start()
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

        // Bright flash animation
        new TWEEN.Tween({ scale: 1, brightness: 1 })
          .to({ scale: 1.2, brightness: 3 }, 200)
          .easing(TWEEN.Easing.Exponential.Out)
          .onUpdate((obj: any) => {
            outlineMesh.scale.setScalar(obj.scale)
            material.color.copy(FUSE_FLASH_COLOR).multiplyScalar(obj.brightness)
            material.opacity = Math.min(1, obj.brightness * 0.5)
          })
          .yoyo(true)
          .repeat(2) // Flash 3 times total
          .onComplete(() => {
            // After flash, fade out the outline
            new TWEEN.Tween({ opacity: material.opacity })
              .to({ opacity: 0 }, 500)
              .onUpdate((obj: any) => {
                material.opacity = obj.opacity
              })
              .onComplete(() => {
                // Remove outline mesh after animation
                inst.scene?.remove(outlineMesh)
                outlineMesh.geometry?.dispose()
                outlineMesh.material?.dispose()
                cardMesh.userData.outlineMesh = null
              })
              .start()
          })
          .start()
      })

      // Trigger final win sequence animation after the pulse
      setTimeout(() => {
        inst.internalAnimateWinningCards?.(winningCardMeshes)
      }, 1200) // Allow time for flash animations to complete
    }

    inst.internalResetGameVisuals = () => {
      // Placeholder for reset game visuals
    }

    // Function to create hint borders for 2+ card matches
    inst.internalShowMatchHints = (matchingCardMeshes: THREE.Mesh[]) => {
      if (!matchingCardMeshes.length) return

      console.log(`Showing match hints for ${matchingCardMeshes.length} cards`)

      matchingCardMeshes.forEach((cardMesh) => {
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
            color1: { value: new THREE.Color(0xffff00) }, // Yellow
            color2: { value: new THREE.Color(0xff8800) }, // Orange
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
            varying vec2 vUv;

            void main() {
              float stripe = smoothstep(0.4, 0.5, abs(sin(vUv.y * 10.0 - time * 5.0)));
              vec3 finalColor = mix(color1, color2, stripe);
              gl_FragColor = vec4(finalColor, 1.0);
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
        hintOutlineMesh.userData.isHintOutline = true

        cardMesh.userData.hintOutlineMesh = hintOutlineMesh
        inst.scene?.add(hintOutlineMesh)

        // Fuse animation for hint
        new TWEEN.Tween({ time: 0 })
          .to({ time: 1 }, 2000)
          .repeat(Number.POSITIVE_INFINITY)
          .onUpdate((obj: any) => {
            hintOutlineMaterial.uniforms.time.value = obj.time
          })
          .start()
      })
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

          // Trigger flip animation immediately for better UX
          // The card will show the character image based on its imageId
          const cardData = gridState[clickedObject.userData.index]
          if (cardData) {
            console.log("Starting flip animation for pending reveal")
            // Temporarily update userData to trigger flip
            clickedObject.userData.revealed = true
            inst.internalFlipCardVisuals?.(clickedObject, cardData)
          }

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
  }, []) // Initial setup

  // Effect to update Three.js visuals when gridState (from useGrid) changes
  useEffect(() => {
    const inst = gameInstanceRef.current
    if (!inst || !inst.scene || loadingGrid) return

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

          // Trigger flip animation if this is a new reveal and not from a pending click
          if (newRevealedState && index !== pendingRevealIndex) {
            console.log(
              `Triggering flip animation for card ${index} (state sync)`,
            )
            inst.internalFlipCardVisuals?.(cardMesh, squareData)
          } else if (newRevealedState && index === pendingRevealIndex) {
            // This is the pending reveal completing - just update the rotation without animation
            console.log(
              `Pending reveal ${index} completed - snapping to revealed state`,
            )
            cardMesh.rotation.y = Math.PI
            cardMesh.userData.revealed = true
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

    // Check for adjacent matches on each newly revealed card
    gridState.forEach((squareData, index) => {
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
          }
        } else if (winResult && winResult.cards.length >= 2) {
          // Show hint borders for 2+ card matches (but not wins)
          const hintMeshes = winResult.cards
            .map((card) => card.mesh)
            .filter(Boolean)
          inst.internalShowMatchHints?.(hintMeshes)
        }
      }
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
        const duration = 400

        if (isInteracting) {
          overlay.visible = true
        }

        new TWEEN.Tween(material.uniforms.opacity)
          .to({ value: targetOpacity }, duration)
          .easing(TWEEN.Easing.Quadratic.InOut)
          .onComplete(() => {
            if (!isInteracting) {
              overlay.visible = false
            }
          })
          .start()
      }
    }
  }, [isInteracting, loadingGrid])

  // Add an effect to ensure gameActiveThreeJS is properly initialized
  useEffect(() => {
    if (gameInstanceRef.current && !loadingGrid && !isInteracting) {
      gameInstanceRef.current.gameActiveThreeJS = true
    }
  }, [loadingGrid, isInteracting])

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
