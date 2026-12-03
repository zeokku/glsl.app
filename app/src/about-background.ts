// @note animated WebGL background of the static /about/ page
import fragmentSource from "@/about-background.frag?minify";
import { initFullscreenTriangle } from "@/gl/fullscreenTriangle";

const createProgram = (gl: WebGL2RenderingContext) => {
  const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER)!;
  gl.shaderSource(fragmentShader, fragmentSource);
  gl.compileShader(fragmentShader);

  const program = gl.createProgram();
  gl.attachShader(program, initFullscreenTriangle(gl));
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.log(gl.getShaderInfoLog(fragmentShader), gl.getProgramInfoLog(program));
    return;
  }

  return program;
};

const canvas = document.querySelector<HTMLCanvasElement>(".background")!;

// @note without WebGL2 the page keeps its css background, which is the shader's dark color
const gl = canvas.getContext("webgl2", { antialias: false, depth: false });
const program = gl && createProgram(gl);

if (gl && program) {
  gl.useProgram(program);

  const resolutionLocation = gl.getUniformLocation(program, "u_resolution");
  const timeLocation = gl.getUniformLocation(program, "u_time");

  const startTime = performance.now();

  const draw = () => {
    gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
    gl.uniform1f(timeLocation, (performance.now() - startTime) / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const isAnimated = !matchMedia("(prefers-reduced-motion: reduce)").matches;

  // @note css pixels like the app's canvas, the soft gradient doesn't need device pixels
  new ResizeObserver(([{ contentRect }]) => {
    canvas.width = contentRect.width;
    canvas.height = contentRect.height;
    gl.viewport(0, 0, canvas.width, canvas.height);

    // @note resizing clears the canvas, a static frame is redrawn here
    if (!isAnimated) draw();
  }).observe(canvas);

  if (isAnimated) {
    requestAnimationFrame(function render() {
      requestAnimationFrame(render);
      draw();
    });
  }
}
