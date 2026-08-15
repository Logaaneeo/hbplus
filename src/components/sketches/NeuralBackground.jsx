import { useEffect, useRef } from 'react'

export default function NeuralBackground({ etape }) {
  const canvasRef = useRef(null)
  const animRef = useRef(null)
  const nodesRef = useRef([])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')

    const resize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
    }
    resize()
    window.addEventListener('resize', resize)

    // Créer les neurones
    const count = 48
    nodesRef.current = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      r: Math.random() * 2.5 + 1.5,
      pulse: Math.random() * Math.PI * 2,
      pulseSpeed: Math.random() * 0.02 + 0.008,
    }))

    const colors = {
      1: { node: 'rgba(170, 59, 255,', line: 'rgba(170, 59, 255,' },
      2: { node: 'rgba(170, 59, 255,', line: 'rgba(170, 59, 255,' },
      3: { node: 'rgba(170, 59, 255,', line: 'rgba(170, 59, 255,' },
      4: { node: 'rgba(170, 59, 255,', line: 'rgba(170, 59, 255,' },
    }

    function draw() {
      const c = colors[etape] || colors[1]
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      const nodes = nodesRef.current

      // Mettre à jour positions
      nodes.forEach(node => {
        node.x += node.vx
        node.y += node.vy
        node.pulse += node.pulseSpeed

        if (node.x < 0 || node.x > canvas.width) node.vx *= -1
        if (node.y < 0 || node.y > canvas.height) node.vy *= -1
      })

      // Dessiner connexions
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[i].x - nodes[j].x
          const dy = nodes[i].y - nodes[j].y
          const dist = Math.sqrt(dx * dx + dy * dy)
          const maxDist = 160

          if (dist < maxDist) {
            const opacity = (1 - dist / maxDist) * 0.18
            ctx.beginPath()
            ctx.moveTo(nodes[i].x, nodes[i].y)
            ctx.lineTo(nodes[j].x, nodes[j].y)
            ctx.strokeStyle = `${c.line}${opacity})`
            ctx.lineWidth = 1
            ctx.stroke()
          }
        }
      }

      // Dessiner neurones
      nodes.forEach(node => {
        const pulse = Math.sin(node.pulse)
        const r = node.r + pulse * 0.8
        const opacity = 0.25 + pulse * 0.15

        // Halo
        const gradient = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, r * 5)
        gradient.addColorStop(0, `${c.node}${opacity * 0.6})`)
        gradient.addColorStop(1, `${c.node}0)`)
        ctx.beginPath()
        ctx.arc(node.x, node.y, r * 5, 0, Math.PI * 2)
        ctx.fillStyle = gradient
        ctx.fill()

        // Point central
        ctx.beginPath()
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2)
        ctx.fillStyle = `${c.node}${opacity + 0.2})`
        ctx.fill()
      })

      animRef.current = requestAnimationFrame(draw)
    }

    draw()

    return () => {
      window.removeEventListener('resize', resize)
      if (animRef.current) cancelAnimationFrame(animRef.current)
    }
  }, [etape])

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        opacity: 0.7,
      }}
    />
  )
}