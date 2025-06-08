"use client"

import React, { useEffect, useRef, useState } from "react"
import * as THREE from "three"
import { gsap } from "gsap"
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js"
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js"
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js"

// Props interface
interface ThreeJsGameProps {
  gridState: { revealed: boolean; imageId: number; revealedBy: string }[]
  loadingGrid: boolean
  onCardClick: (index: number) => void
  isInteracting: boolean
  pendingRevealIndex: number | null
  onWinSequenceComplete: (amountWon: number) => void
  winAmount: number
  gridWidth: number
}

// Constants
const CARD_WIDTH = 5.0
const CARD_HEIGHT = 5.0
const CARD_DEPTH = 0.5
const SPACING = 0.8
const CARD_LIFT_AMOUNT = 2.0
const HINT_BORDER_SCALE = 1.08
const WIN_BORDER_SCALE = 1.07
const REQUIRED_TO_WIN = 3
const HINT_BORDER_Z_OFFSET = -0.3 // Behind the card
const WIN_BORDER_Z_OFFSET = -0.1

// Colors
const NEON_COLORS = [
  0xea00d9, // Vibrant Pink
  0x00bfff, // Electric Blue
  0x00ff7f, // Spring Green
  0xfff000, // Bright Yellow
  0xbf40bf, // Lavender Purple
  0xff6a00, // Neon Orange
]
const FACE_DOWN_COLOR = 0x1a1a2e
const FACE_DOWN_EMISSIVE = 0x00ffff
const WINNING_COLOR = 0x39ff14
const SCENE_BACKGROUND = 0x32305b // Darker background for better contrast

// Helper to create character texture
const loadCharacterTexture = (imageId: number): Promise<THREE.Texture> => {
  return new Promise((resolve) => {
    const loader = new THREE.TextureLoader()
    loader.load(
      `/character-icons/${imageId}.jpg`,
      (texture) => {
        texture.magFilter = THREE.NearestFilter
        texture.minFilter = THREE.NearestFilter
        texture.needsUpdate = true
        resolve(texture)
      },
      undefined,
      () => {
        // Fallback colored texture
        const canvas = document.createElement("canvas")
        canvas.width = 64
        canvas.height = 64
        const ctx = canvas.getContext("2d")!
        ctx.fillStyle = `#${new THREE.Color(
          NEON_COLORS[imageId % NEON_COLORS.length],
        ).getHexString()}`
        ctx.fillRect(0, 0, 64, 64)
        const texture = new THREE.CanvasTexture(canvas)
        texture.needsUpdate = true
        resolve(texture)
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
  const sceneRef = useRef<THREE.Scene | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const composerRef = useRef<EffectComposer | null>(null)
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null)
  const cardsRef = useRef<Map<number, THREE.Mesh>>(new Map())
  const hintBordersRef = useRef<Map<number, THREE.Mesh>>(new Map())
  const winBordersRef = useRef<Map<number, THREE.Mesh>>(new Map())
  const overlayRef = useRef<THREE.Mesh | null>(null)
  const animationIdRef = useRef<number | null>(null)
  const [isInitialized, setIsInitialized] = useState(false)
  const [isInitialAnimationComplete, setIsInitialAnimationComplete] =
    useState(false)

  // Store current values in refs to avoid re-initializing
  const gridStateRef = useRef(gridState)
  const isInteractingRef = useRef(isInteracting)
  const onCardClickRef = useRef(onCardClick)

  useEffect(() => {
    gridStateRef.current = gridState
  }, [gridState])

  useEffect(() => {
    isInteractingRef.current = isInteracting
  }, [isInteracting])

  useEffect(() => {
    onCardClickRef.current = onCardClick
  }, [onCardClick])

  // Calculate grid dimensions
  const gridRows = Math.max(1, Math.ceil(gridState.length / gridWidth))
  const boardWidth = Math.max(
    CARD_WIDTH,
    gridWidth * (CARD_WIDTH + SPACING) - SPACING,
  )
  const boardHeight = Math.max(
    CARD_HEIGHT,
    gridRows * (CARD_HEIGHT + SPACING) - SPACING,
  )

  // Initialize Three.js scene
  useEffect(() => {
    if (!mountRef.current || isInitialized) return

    let handleResize: (() => void) | null = null
    let handleClick: ((event: MouseEvent) => void) | null = null
    let localAnimationId: number | null = null

    // Small delay to ensure DOM is ready
    const initTimeout = setTimeout(() => {
      if (!mountRef.current) return

      const mount = mountRef.current

      // Check if we already have a canvas
      const existingCanvas = mount.querySelector("canvas")
      if (existingCanvas) {
        existingCanvas.remove()
      }

      // Scene
      const scene = new THREE.Scene()
      scene.background = new THREE.Color(SCENE_BACKGROUND)
      sceneRef.current = scene

      // Camera - centered on the origin
      const aspect = mount.clientWidth / mount.clientHeight
      const frustumSize = Math.max(boardWidth, boardHeight) * 1.1
      const camera = new THREE.OrthographicCamera(
        (frustumSize * aspect) / -2,
        (frustumSize * aspect) / 2,
        frustumSize / 2,
        frustumSize / -2,
        0.1,
        1000,
      )
      camera.position.set(0, 0, 50)
      camera.lookAt(0, 0, 0)
      cameraRef.current = camera

      // Renderer
      const renderer = new THREE.WebGLRenderer({ antialias: true })
      renderer.setSize(mount.clientWidth, mount.clientHeight)
      renderer.setPixelRatio(window.devicePixelRatio)
      renderer.domElement.style.position = "absolute"
      renderer.domElement.style.top = "0"
      renderer.domElement.style.left = "0"
      renderer.domElement.style.width = "100%"
      renderer.domElement.style.height = "100%"
      mount.appendChild(renderer.domElement)
      rendererRef.current = renderer

      // Post-processing
      const composer = new EffectComposer(renderer)
      composer.addPass(new RenderPass(scene, camera))
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(mount.clientWidth, mount.clientHeight),
        0.5,
        0.4,
        0.3,
      )
      composer.addPass(bloomPass)
      composerRef.current = composer

      // Lighting
      const ambientLight = new THREE.AmbientLight(0xffffff, 0.8)
      scene.add(ambientLight)
      const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0)
      directionalLight.position.set(10, 10, 10)
      scene.add(directionalLight)

      // Create interaction overlay
      const overlayGeometry = new THREE.PlaneGeometry(boardWidth, boardHeight)
      const overlayMaterial = new THREE.ShaderMaterial({
        uniforms: {
          time: { value: 0 },
          opacity: { value: 0 },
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
        varying vec2 vUv;
        void main() {
            float scanline = sin(vUv.y * 300.0 - time * 2.0) * 0.04;
          vec3 color = vec3(0.05, 0.05, 0.15) + scanline * vec3(0.0, 1.0, 1.0);
            gl_FragColor = vec4(color, opacity);
        }
      `,
        transparent: true,
        depthTest: false,
      })
      const overlay = new THREE.Mesh(overlayGeometry, overlayMaterial)
      overlay.position.set(0, 0, 20) // Centered
      overlay.visible = false
      scene.add(overlay)
      overlayRef.current = overlay

      // Handle window resize
      handleResize = () => {
        if (!mount || !camera || !renderer || !composer) return
        const aspect = mount.clientWidth / mount.clientHeight
        const frustumSize = Math.max(boardWidth, boardHeight) * 1.1
        camera.left = (frustumSize * aspect) / -2
        camera.right = (frustumSize * aspect) / 2
        camera.updateProjectionMatrix()
        renderer.setSize(mount.clientWidth, mount.clientHeight)
        composer.setSize(mount.clientWidth, mount.clientHeight)
      }
      window.addEventListener("resize", handleResize)

      // Handle clicks
      const raycaster = new THREE.Raycaster()
      const mouse = new THREE.Vector2()

      handleClick = (event: MouseEvent) => {
        if (isInteractingRef.current || !mount) return

        const rect = mount.getBoundingClientRect()
        mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
        mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1

        raycaster.setFromCamera(mouse, camera)
        const cards = Array.from(cardsRef.current.values())
        const intersects = raycaster.intersectObjects(cards)

        if (intersects.length > 0) {
          const card = intersects[0].object as THREE.Mesh
          const index = card.userData.index
          const state = gridStateRef.current[index]

          if (!state?.revealed) {
            onCardClickRef.current(index)
          }
        }
      }
      mount.addEventListener("click", handleClick)

      // Animation loop
      let animationTime = 0
      const animate = () => {
        localAnimationId = requestAnimationFrame(animate)
        animationIdRef.current = localAnimationId

        animationTime += 0.016 // ~60fps

        // Update overlay animation
        if (overlay.visible && overlayMaterial.uniforms) {
          overlayMaterial.uniforms.time.value = animationTime
        }

        // Update hint border animations
        hintBordersRef.current.forEach((border) => {
          const material = border.material as THREE.ShaderMaterial
          if (material.uniforms) {
            material.uniforms.time.value = animationTime
          }
        })

        if (composerRef.current) {
          composerRef.current.render()
        }
      }
      animate()

      setIsInitialized(true)
    }, 100) // 100ms delay

    // Cleanup
    return () => {
      clearTimeout(initTimeout)
      if (handleResize) {
        window.removeEventListener("resize", handleResize)
      }
      if (mountRef.current && handleClick) {
        mountRef.current.removeEventListener("click", handleClick)
      }
      if (localAnimationId) {
        cancelAnimationFrame(localAnimationId)
      }
      if (mountRef.current && rendererRef.current) {
        rendererRef.current.dispose()
        if (mountRef.current.contains(rendererRef.current.domElement)) {
          mountRef.current.removeChild(rendererRef.current.domElement)
        }
      }
    }
  }, []) // Empty dependency array - only run once on mount

  // Create/update cards based on grid state
  useEffect(() => {
    if (!sceneRef.current || !isInitialized) return

    // Small delay to ensure scene is ready
    const createCards = setTimeout(() => {
      const scene = sceneRef.current
      if (!scene) return

      const existingCards = cardsRef.current

      // Center the grid by calculating offsets
      const offsetX = -((gridWidth - 1) * (CARD_WIDTH + SPACING)) / 2
      const offsetY = -((gridRows - 1) * (CARD_HEIGHT + SPACING)) / 2

      const entranceTimeline = gsap.timeline({
        onComplete: () => {
          setIsInitialAnimationComplete(true)
        },
      })

      // Create cards for new indices
      gridState.forEach((state, index) => {
        if (!existingCards.has(index)) {
          const row = Math.floor(index / gridWidth)
          const col = index % gridWidth

          // Card geometry
          const geometry = new THREE.BoxGeometry(
            CARD_WIDTH,
            CARD_HEIGHT,
            CARD_DEPTH,
          )

          // Materials for each face
          const materials = [
            new THREE.MeshStandardMaterial({ color: FACE_DOWN_COLOR }), // right
            new THREE.MeshStandardMaterial({ color: FACE_DOWN_COLOR }), // left
            new THREE.MeshStandardMaterial({ color: FACE_DOWN_COLOR }), // top
            new THREE.MeshStandardMaterial({ color: FACE_DOWN_COLOR }), // bottom
            new THREE.MeshStandardMaterial({
              color: FACE_DOWN_COLOR,
              emissive: FACE_DOWN_EMISSIVE,
              emissiveIntensity: 0.3,
            }), // front
            new THREE.MeshStandardMaterial({ color: 0xffffff }), // back
          ]

          const card = new THREE.Mesh(geometry, materials)
          card.userData = { index, row, col }

          // Target position (centered)
          const targetX = col * (CARD_WIDTH + SPACING) + offsetX
          const targetY = row * (CARD_HEIGHT + SPACING) + offsetY

          // Start position - off-screen for fly-in animation
          const angle = (index / gridState.length) * Math.PI * 2
          const distance = 30
          card.position.set(
            targetX + Math.cos(angle) * distance,
            targetY + Math.sin(angle) * distance,
            -10,
          )
          card.rotation.set(
            Math.random() * Math.PI,
            Math.random() * Math.PI,
            Math.random() * Math.PI,
          )
          card.scale.set(0.01, 0.01, 0.01)

          // Animate to position using the master timeline
          entranceTimeline.to(
            card.position,
            {
              x: targetX,
              y: targetY,
              z: 0,
              duration: 1.5,
              ease: "power3.out",
            },
            index * 0.03,
          )
          entranceTimeline.to(
            card.rotation,
            {
              x: 0,
              y: state.revealed ? Math.PI : 0,
              z: 0,
              duration: 1.5,
              ease: "power3.out",
            },
            "<",
          )
          entranceTimeline.to(
            card.scale,
            {
              x: 1,
              y: 1,
              z: 1,
              duration: 1.5,
              ease: "elastic.out(1, 0.5)",
            },
            "<",
          )

          scene.add(card)
          existingCards.set(index, card)

          // Load texture if revealed
          if (state.revealed) {
            loadCharacterTexture(state.imageId).then((texture) => {
              const materials = card.material as THREE.MeshStandardMaterial[]
              materials[5].map = texture
              materials[5].needsUpdate = true
            })
          }
        }
      })
    }, 200) // 200ms delay

    return () => {
      clearTimeout(createCards)
    }
  }, [gridState, gridWidth, isInitialized])

  // Update card states and handle animations
  useEffect(() => {
    if (!sceneRef.current || !isInitialized) return

    const cards = cardsRef.current

    gridState.forEach((state, index) => {
      const card = cards.get(index)
      if (!card) return

      const isRevealed = card.userData.revealed || false
      const isPending = pendingRevealIndex === index

      // Handle pending state
      if (isPending && !card.userData.pendingAnimation) {
        // Add pending pulse animation
        card.userData.pendingAnimation = gsap.to(card.scale, {
          x: 1.05,
          y: 1.05,
          z: 1.05,
          duration: 0.5,
          yoyo: true,
          repeat: -1,
          ease: "sine.inOut",
        })
      } else if (!isPending && card.userData.pendingAnimation) {
        // Remove pending animation
        card.userData.pendingAnimation.kill()
        card.userData.pendingAnimation = undefined
        gsap.set(card.scale, { x: 1, y: 1, z: 1 })
      }

      // Handle reveal state change
      if (state.revealed !== isRevealed) {
        card.userData.revealed = state.revealed

        if (state.revealed) {
          // Flip to reveal
          gsap
            .timeline()
            .to(card.position, {
              z: CARD_LIFT_AMOUNT,
              duration: 0.3,
              ease: "power2.out",
            })
            .to(
              card.rotation,
              {
                y: Math.PI,
                duration: 0.6,
                ease: "power2.inOut",
              },
              "<",
            )
            .to(card.position, {
              z: 0,
              duration: 0.3,
              ease: "bounce.out",
            })

          // Load texture
          loadCharacterTexture(state.imageId).then((texture) => {
            const materials = card.material as THREE.MeshStandardMaterial[]
            materials[5].map = texture
            materials[5].needsUpdate = true
          })
        } else {
          // Reset to face-down
          gsap.set(card.rotation, { y: 0 })
          gsap.set(card.scale, { x: 1, y: 1, z: 1 })
        }
      }
    })
  }, [gridState, pendingRevealIndex, isInitialized])

  // Handle hint borders
  useEffect(() => {
    if (
      !sceneRef.current ||
      !isInitialized ||
      loadingGrid ||
      !isInitialAnimationComplete
    )
      return

    const cards = cardsRef.current
    const hintBorders = hintBordersRef.current

    // Clear existing hint borders
    hintBorders.forEach((border, index) => {
      const card = cards.get(index)
      if (card) {
        card.remove(border)
      }
      border.geometry.dispose()
      ;(border.material as THREE.Material).dispose()
    })
    hintBorders.clear()

    // Find matching groups (2+ adjacent cards, not winning combinations)
    const matchGroups: Map<string, number[]> = new Map()

    gridState.forEach((state, index) => {
      if (!state.revealed) return

      const row = Math.floor(index / gridWidth)
      const col = index % gridWidth

      // Check all 8 directions for matches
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

      const matches: number[] = [index]

      directions.forEach(([dr, dc]) => {
        const newRow = row + dr
        const newCol = col + dc
        if (
          newRow >= 0 &&
          newRow < gridRows &&
          newCol >= 0 &&
          newCol < gridWidth
        ) {
          const newIndex = newRow * gridWidth + newCol
          const neighbor = gridState[newIndex]
          if (neighbor?.revealed && neighbor.imageId === state.imageId) {
            matches.push(newIndex)
          }
        }
      })

      if (matches.length >= 2) {
        // Create a unique key for this group
        const sortedMatches = [...matches].sort((a, b) => a - b)
        const key = `${state.imageId}-${sortedMatches.join(",")}`

        if (!matchGroups.has(key)) {
          matchGroups.set(key, sortedMatches)
        }
      }
    })

    // Create hint borders for each group
    let groupIndex = 0
    matchGroups.forEach((indices, key) => {
      const imageId = Number.parseInt(key.split("-")[0])

      // Generate unique colors for this group
      const hue1 = (groupIndex * 137.5 + imageId * 30) % 360
      const hue2 = (hue1 + 30 + ((groupIndex * 20) % 60)) % 360
      const color1 = new THREE.Color().setHSL(hue1 / 360, 0.8, 0.6)
      const color2 = new THREE.Color().setHSL(hue2 / 360, 0.8, 0.5)

      indices.forEach((index) => {
        const card = cards.get(index)
        if (!card) return

        // Don't add hint if card has win border
        if (winBordersRef.current.has(index)) return

        const geometry = new THREE.BoxGeometry(
          CARD_WIDTH * HINT_BORDER_SCALE,
          CARD_HEIGHT * HINT_BORDER_SCALE,
          CARD_DEPTH * 1.2,
        )

        const material = new THREE.ShaderMaterial({
          uniforms: {
            time: { value: 0 },
            color1: { value: color1 },
            color2: { value: color2 },
            opacity: { value: 0 },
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
              vec3 color = mix(color1, color2, stripe);
              gl_FragColor = vec4(color, opacity);
            }
          `,
          side: THREE.BackSide,
          transparent: true,
          depthTest: true,
        })

        const border = new THREE.Mesh(geometry, material)
        card.add(border)
        hintBorders.set(index, border)

        // Fade in
        gsap.to(material.uniforms.opacity, {
          value: 1,
          duration: 0.5,
          ease: "power2.out",
        })

        // Pulse animation
        gsap.to(border.scale, {
          x: 1.05,
          y: 1.05,
          z: 1.05,
          duration: 1,
          delay: 0.5,
          yoyo: true,
          repeat: -1,
          ease: "sine.inOut",
        })
      })

      groupIndex++
    })
  }, [
    gridState,
    gridWidth,
    gridRows,
    isInitialized,
    loadingGrid,
    isInitialAnimationComplete,
  ])

  // Handle win animations
  useEffect(() => {
    if (!sceneRef.current || !isInitialized || winAmount <= 0) return

    const cards = cardsRef.current
    const winBorders = winBordersRef.current

    // Find winning combinations (3+ in a line)
    const winningIndices: Set<number> = new Set()

    gridState.forEach((state, index) => {
      if (!state.revealed) return

      const row = Math.floor(index / gridWidth)
      const col = index % gridWidth

      // Check 4 directions (horizontal, vertical, diagonal down-right, diagonal down-left)
      const directions = [
        [0, 1], // Horizontal
        [1, 0], // Vertical
        [1, 1], // Diagonal down-right
        [1, -1], // Diagonal down-left
      ]

      directions.forEach(([dr, dc]) => {
        const line: number[] = [index]

        // Check forward
        for (let i = 1; i < REQUIRED_TO_WIN; i++) {
          const newRow = row + dr * i
          const newCol = col + dc * i
          if (
            newRow >= 0 &&
            newRow < gridRows &&
            newCol >= 0 &&
            newCol < gridWidth
          ) {
            const newIndex = newRow * gridWidth + newCol
            const neighbor = gridState[newIndex]
            if (neighbor?.revealed && neighbor.imageId === state.imageId) {
              line.push(newIndex)
            } else {
              break
            }
          }
        }

        if (line.length >= REQUIRED_TO_WIN) {
          line.forEach((idx) => winningIndices.add(idx))
        }
      })
    })

    if (winningIndices.size === 0) return

    // Clear hint borders on winning cards
    winningIndices.forEach((index) => {
      const hintBorder = hintBordersRef.current.get(index)
      if (hintBorder) {
        const card = cards.get(index)
        if (card) {
          card.remove(hintBorder)
        }
        hintBorder.geometry.dispose()
        ;(hintBorder.material as THREE.Material).dispose()
        hintBordersRef.current.delete(index)
      }
    })

    // Animate non-winning cards
    cards.forEach((card, index) => {
      if (!winningIndices.has(index) && gridState[index]?.revealed) {
        gsap.to(card.scale, {
          x: 0.01,
          y: 0.01,
          z: 0.01,
          duration: 0.5,
          ease: "power2.in",
        })
      }
    })

    // Create win borders and animate winning cards
    winningIndices.forEach((index) => {
      const card = cards.get(index)
      if (!card) return

      // Create win border
      const geometry = new THREE.BoxGeometry(
        CARD_WIDTH * WIN_BORDER_SCALE,
        CARD_HEIGHT * WIN_BORDER_SCALE,
        CARD_DEPTH * WIN_BORDER_SCALE,
      )

      const material = new THREE.MeshBasicMaterial({
        color: WINNING_COLOR,
        transparent: true,
        opacity: 0,
        side: THREE.BackSide,
      })

      const border = new THREE.Mesh(geometry, material)
      card.add(border)
      winBorders.set(index, border)

      // Animate border
      gsap.to(material, {
        opacity: 1,
        duration: 0.3,
        ease: "power2.out",
      })

      gsap.to(border.scale, {
        x: 1.1,
        y: 1.1,
        z: 1.1,
        duration: 0.5,
        yoyo: true,
        repeat: -1,
        ease: "sine.inOut",
      })

      // Animate winning card
      gsap
        .timeline()
        .to(card.position, {
          z: 2,
          duration: 0.5,
          ease: "power2.out",
        })
        .to(
          card.scale,
          {
            x: 1.5,
            y: 1.5,
            z: 1.5,
            duration: 0.5,
            ease: "elastic.out(1, 0.3)",
          },
          "<",
        )
        .to(card.rotation, {
          y: card.rotation.y + Math.PI * 2,
          z: Math.PI * 0.1,
          duration: 1,
          ease: "power2.inOut",
        })
        .to(card.scale, {
          x: 1.3,
          y: 1.3,
          z: 1.3,
          duration: 0.3,
          yoyo: true,
          repeat: 2,
          ease: "power2.inOut",
          onComplete: () => {
            onWinSequenceComplete(winAmount)
          },
        })
    })
  }, [
    winAmount,
    gridState,
    gridWidth,
    gridRows,
    isInitialized,
    onWinSequenceComplete,
  ])

  // Handle interaction overlay
  useEffect(() => {
    if (!overlayRef.current) return

    const overlay = overlayRef.current
    const material = overlay.material as THREE.ShaderMaterial

    if (isInteracting) {
      overlay.visible = true
      gsap.to(material.uniforms.opacity, {
        value: 0.6,
        duration: 0.4,
        ease: "power2.out",
      })
    } else {
      gsap.to(material.uniforms.opacity, {
        value: 0,
        duration: 0.4,
        ease: "power2.out",
        onComplete: () => {
          overlay.visible = false
        },
      })
    }
  }, [isInteracting])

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
        className="relative h-full w-full cursor-pointer"
        style={{ minHeight: "400px" }}
      />
    </div>
  )
}

export default ThreeJsGame
