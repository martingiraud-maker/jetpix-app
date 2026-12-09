// Visionneuse 360° WebGL2 minimale : projection équirectangulaire → perspective, dans un shader.
import { useEffect, useRef, useState } from 'react'

const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p; gl_Position = vec4(p, 0.0, 1.0); }`

const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D tex; uniform float yaw; uniform float pitch; uniform float fov; uniform float aspect;
const float PI = 3.14159265;
void main(){
  float f = tan(fov * 0.5);
  vec3 d = normalize(vec3(uv.x * f * aspect, uv.y * f, -1.0));
  float cp = cos(pitch), sp = sin(pitch);
  d = vec3(d.x, d.y * cp - d.z * sp, d.y * sp + d.z * cp);
  float cy = cos(yaw), sy = sin(yaw);
  d = vec3(d.x * cy + d.z * sy, d.y, -d.x * sy + d.z * cy);
  float lon = atan(d.x, -d.z);
  float lat = asin(clamp(d.y, -1.0, 1.0));
  vec2 t = vec2(lon / (2.0 * PI) + 0.5, 0.5 - lat / PI);
  o = texture(tex, t);
}`

export function PanoViewer({ src, label, children }: { src: string | null; label?: string; children?: React.ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef({ yaw: 0, pitch: -0.05, fov: 1.5, auto: true })
  const [fallback, setFallback] = useState(false)
  const [hint, setHint] = useState(true)

  useEffect(() => {
    const c = canvas.current
    if (!c || !src) return
    const gl = c.getContext('webgl2', { antialias: true, preserveDrawingBuffer: false })
    if (!gl) { setFallback(true); return }
    const sh = (type: number, code: string) => {
      const x = gl.createShader(type)!; gl.shaderSource(x, code); gl.compileShader(x); return x
    }
    const prog = gl.createProgram()!
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { setFallback(true); return }
    gl.useProgram(prog)
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    const u = (n: string) => gl.getUniformLocation(prog, n)
    let ready = false
    const img = new Image()
    img.onload = () => { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); ready = true }
    img.src = src

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let last = performance.now()
    const frame = (t: number) => {
      const dt = (t - last) / 1000; last = t
      const v = view.current
      if (v.auto && !reduce) v.yaw += dt * 0.12
      const dpr = Math.min(2, devicePixelRatio || 1)
      const w = Math.round(c.clientWidth * dpr), h = Math.round(c.clientHeight * dpr)
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
      gl.viewport(0, 0, w, h)
      if (ready) {
        gl.uniform1f(u('yaw'), v.yaw); gl.uniform1f(u('pitch'), v.pitch)
        gl.uniform1f(u('fov'), v.fov); gl.uniform1f(u('aspect'), w / h)
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    let drag: { x: number; y: number } | null = null
    const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY }; view.current.auto = false; setHint(false); c.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => {
      if (!drag) return
      const k = view.current.fov / c.clientHeight
      view.current.yaw -= (e.clientX - drag.x) * k
      view.current.pitch = Math.max(-1.4, Math.min(1.4, view.current.pitch + (e.clientY - drag.y) * k))
      drag = { x: e.clientX, y: e.clientY }
    }
    const up = () => { drag = null }
    const wheel = (e: WheelEvent) => { e.preventDefault(); view.current.fov = Math.max(0.6, Math.min(2.1, view.current.fov + e.deltaY * 0.001)) }
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move)
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up)
    c.addEventListener('wheel', wheel, { passive: false })
    return () => {
      cancelAnimationFrame(raf)
      c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move)
      c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up)
      c.removeEventListener('wheel', wheel)
      gl.deleteTexture(tex); gl.deleteProgram(prog)
    }
  }, [src])

  const key = (e: React.KeyboardEvent) => {
    const v = view.current
    const step = 0.12
    if (e.key === 'ArrowLeft') v.yaw -= step
    else if (e.key === 'ArrowRight') v.yaw += step
    else if (e.key === 'ArrowUp') v.pitch = Math.min(1.4, v.pitch + step)
    else if (e.key === 'ArrowDown') v.pitch = Math.max(-1.4, v.pitch - step)
    else if (e.key === '+') v.fov = Math.max(0.6, v.fov - 0.1)
    else if (e.key === '-') v.fov = Math.min(2.1, v.fov + 0.1)
    else return
    v.auto = false; setHint(false); e.preventDefault()
  }

  return (
    <div className="pano" tabIndex={0} onKeyDown={key} role="img" aria-label={label ? `Vue 360° : ${label}` : 'Vue 360°'}>
      {fallback && src ? <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <canvas ref={canvas} />}
      {!src && <div className="pano-hint pulse">Chargement de la vue…</div>}
      {src && <div className="pano-hint" style={{ opacity: hint ? 1 : 0 }}>Glissez pour regarder autour</div>}
      <div className="pano-hud">{children}</div>
    </div>
  )
}
