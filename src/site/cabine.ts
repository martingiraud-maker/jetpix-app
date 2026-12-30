// La cabine en 360° : deux panoramas équirectangulaires (aujourd'hui / avant réfection), même point de vue.
// Le shader mélange les deux de part et d'autre d'une ligne et grave l'immatriculation sur la plaque de cloison.
const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`
const FRAG = `#version 300 es
precision highp float;
uniform vec2 res, wipe; uniform vec3 cam; uniform sampler2D neuf, ancien, plaque; uniform float pret;
out vec4 o;
const float PI=3.14159265;
void main(){
  vec2 s=(gl_FragCoord.xy*2.-res)/res.y;
  vec3 d=normalize(vec3(s*tan(cam.z*.5),1.));
  float c=cos(cam.y), q=sin(cam.y); d.yz=vec2(c*d.y+q*d.z, c*d.z-q*d.y);
  c=cos(cam.x); q=sin(cam.x); d.xz=vec2(c*d.x+q*d.z, c*d.z-q*d.x);
  // panoramas rendus de -60° à +60° de site
  vec2 uv=vec2(atan(d.x,d.z)/(2.*PI)+.5, .5-asin(d.y)/(PI*2./3.));
  float x=gl_FragCoord.x/res.x;
  bool vieux = pret>.5 && x>wipe.x && x<wipe.y;
  vec3 col = vieux ? textureLod(ancien,uv,0.).rgb : textureLod(neuf,uv,0.).rgb;
  if(d.z>0.){ // plaque : plan à 2,615 m devant l'objectif
    vec2 h=(d.xy/d.z*2.615-vec2(-.60,.09))/vec2(.36,.11)+.5;
    if(all(greaterThan(h,vec2(0.)))&&all(lessThan(h,vec2(1.)))) col*=1.-.82*texture(plaque,vec2(h.x,1.-h.y)).a;
  }
  if(!vieux) col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,1.07)*1.05;
  o=vec4(col,1.);
}`

export interface Cabine { yaw: number; pitch: number; zoom: number; wipe: [number, number]; graver(t: string): void; dessiner(): void }

const charger = (src: string) => new Promise<HTMLImageElement>((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.decoding = 'async'; i.src = src })

export async function ouvrirCabine(cv: HTMLCanvasElement, neuf: string, ancien: string): Promise<Cabine | null> {
  const gl = cv.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' })
  if (!gl) return null
  const pr = gl.createProgram()!
  for (const [t, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s)
  }
  gl.linkProgram(pr)
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null
  gl.useProgram(pr)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const u = (n: string) => gl.getUniformLocation(pr, n)
  const U = { res: u('res'), cam: u('cam'), wipe: u('wipe'), pret: u('pret') }
  const max = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
  const tex = (unit: number, src: TexImageSource & { width: number; height: number }, repeat: boolean) => {
    let s: TexImageSource = src
    if (src.width > max) { const c = document.createElement('canvas'); c.width = max; c.height = Math.round(src.height * max / src.width); c.getContext('2d')!.drawImage(src as CanvasImageSource, 0, 0, c.width, c.height); s = c }
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  }
  ;['neuf', 'ancien', 'plaque'].forEach((n, i) => gl.uniform1i(u(n), i))
  const pl = document.createElement('canvas'); pl.width = 720; pl.height = 220
  const cx = pl.getContext('2d')!
  tex(0, await charger(neuf), true)
  let pret = 0
  charger(ancien).then((i) => { tex(1, i, true); pret = 1 }).catch(() => {})
  const c: Cabine = {
    yaw: 0, pitch: 0, zoom: 1, wipe: [1, 1],
    graver(t) {
      cx.clearRect(0, 0, 720, 220); cx.fillStyle = '#000'; cx.textAlign = 'center'; cx.textBaseline = 'middle'
      let px = 150; do { cx.font = `600 ${px}px "Inter Tight", sans-serif`; px -= 4 } while (cx.measureText(t).width > 660 && px > 40)
      cx.fillText(t, 360, 118); tex(2, pl, false)
    },
    dessiner() {
      const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr)
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h) }
      // champ : 96° de large au plus, 84° de haut au plus
      const a = w / h, vf = Math.min(2 * Math.atan(Math.tan(.84) / a), 1.34) * c.zoom
      const lim = Math.max(0, Math.PI / 3 - vf / 2 - .02)
      c.pitch = Math.max(-lim, Math.min(lim, c.pitch))
      gl.uniform2f(U.res, w, h); gl.uniform3f(U.cam, c.yaw, c.pitch, vf); gl.uniform2f(U.wipe, c.wipe[0], c.wipe[1]); gl.uniform1f(U.pret, pret)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
  }
  return c
}
