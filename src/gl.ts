import common from './glsl/common.glsl?raw'
import clouds from './glsl/clouds.glsl?raw'
import landscape from './glsl/view.glsl?raw'
import glass from './glsl/glass.glsl?raw'
import { random } from './weather'

type GL = WebGL2RenderingContext
type Uniforms = Record<string, number | number[]>
export type ImageMap = Record<string, WebGLTexture>

function compile(gl: GL, type: number, src: string) {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, src)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
    throw Error('Shader compilation failed ' + gl.getShaderInfoLog(shader))
  return shader
}

// Fullscreen triangle. Intermediate passes use image pixel order (row zero is
// the top). Only the last triangle needs to map back to GL display space.
function pipeline(gl: GL, body: string, screen = false) {
  const program = gl.createProgram()!
  const vertex = compile(
    gl,
    gl.VERTEX_SHADER,
    `#version 300 es
  out vec2 p;
  void main(){
    vec2 pos=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    p=${screen ? 'vec2(pos.x,1.-pos.y)' : 'pos'};
    gl_Position=vec4(pos*2.-1.,0.,1.);
  }`,
  )
  const fragment = compile(gl, gl.FRAGMENT_SHADER, '#version 300 es\n' + common + '\n' + body)
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  gl.deleteShader(vertex)
  gl.deleteShader(fragment)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw Error('GL link failed ' + gl.getProgramInfoLog(program))
  const uniforms = Array.from({ length: gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) }, (_, index) => {
    const { name, type } = gl.getActiveUniform(program, index)!
    return { name, type, loc: gl.getUniformLocation(program, name) }
  })
  return (values: Uniforms, images: ImageMap, buffer?: Target) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, buffer?.fb ?? null)
    gl.viewport(0, 0, buffer?.w ?? gl.drawingBufferWidth, buffer?.h ?? gl.drawingBufferHeight)
    gl.useProgram(program)
    let unit = 0
    for (const { name, type, loc } of uniforms) {
      const value = values[name]
      if (type === gl.SAMPLER_2D || type === gl.SAMPLER_3D) {
        gl.activeTexture(gl.TEXTURE0 + unit)
        gl.bindTexture(type === gl.SAMPLER_2D ? gl.TEXTURE_2D : gl.TEXTURE_3D, images[name])
        gl.uniform1i(loc, unit++)
      } else if (Array.isArray(value)) {
        gl.uniform2f(loc, value[0], value[1])
      } else gl.uniform1f(loc, value || 0)
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
}

function texture(gl: GL, repeat = false, is3d = false) {
  const tex = gl.createTexture()!
  const mode = is3d ? gl.TEXTURE_3D : gl.TEXTURE_2D
  gl.bindTexture(mode, tex)
  gl.texParameteri(mode, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(mode, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(mode, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
  gl.texParameteri(mode, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE)
  if (is3d) gl.texParameteri(mode, gl.TEXTURE_WRAP_R, gl.REPEAT)
  return tex
}
class Target {
  tex: WebGLTexture
  fb: WebGLFramebuffer
  w = 0
  h = 0
  constructor(private gl: GL) {
    this.tex = texture(gl)
    this.fb = gl.createFramebuffer()!
  }
  resize(w: number, h: number) {
    if (this.w === w && this.h === h) return
    this.w = w
    this.h = h
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    // A dry frame can follow a wet one at a new resolution. Its former
    // mip levels are no longer valid until the diffusion pass rebuilds them.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('Framebuffer unavailable')
  }
}
export function createGL(gl: GL) {
  const vapor = pipeline(gl, clouds)
  const world = pipeline(gl, landscape)
  const pane = pipeline(gl, glass, true)
  const sky = new Target(gl),
    view = new Target(gl)
  const rng = random(349902)
  const randomTex = texture(gl, true)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.R8,
    256,
    256,
    0,
    gl.RED,
    gl.UNSIGNED_BYTE,
    Uint8Array.from({ length: 65536 }, () => rng() * 256),
  )
  const volume = texture(gl, true, true)
  gl.texImage3D(
    gl.TEXTURE_3D,
    0,
    gl.R8,
    64,
    64,
    64,
    0,
    gl.RED,
    gl.UNSIGNED_BYTE,
    Uint8Array.from({ length: 64 ** 3 }, () => rng() * 256),
  )
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  const maps: ImageMap = { randomTex, volume, vapor: sky.tex, landscape: view.tex }
  let lastSky = -1000
  gl.disable(gl.DITHER)
  const upload = (name: string, img: TexImageSource, mips = false) => {
    const tex = (maps[name] ??= texture(gl))
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img)
    if (mips) {
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    }
  }
  return {
    upload,
    draw: (values: Uniforms, force = false) => {
      const t = values.t as number
      const w = gl.drawingBufferWidth,
        h = gl.drawingBufferHeight
      if (view.w !== w || view.h !== h) {
        const q = Math.min(0.64, Math.sqrt(132000 / (w * h)))
        sky.resize(Math.round(w * q), Math.round(h * q * 0.81))
        view.resize(w, h)
        force = true
      }
      if (force || t - lastSky >= 0.083 || t < lastSky) {
        vapor(values, maps, sky)
        lastSky = t
      }
      world(values, maps, view)
      if (values.wet || values.fog) {
        gl.bindTexture(gl.TEXTURE_2D, view.tex)
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      }
      pane(values, maps)
    },
  }
}
