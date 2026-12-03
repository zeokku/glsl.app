import defaultVertexShaderCode from "@/default.vert?raw";

/**
 * Compiles the default vertex shader and binds a vertex array with a fullscreen triangle:
 * position at location 0, uv at location 1 (see default.vert)
 * @returns the vertex shader to attach to a program
 */
export const initFullscreenTriangle = (gl: WebGL2RenderingContext) => {
  const vertexShader = gl.createShader(gl.VERTEX_SHADER)!;

  gl.shaderSource(vertexShader, defaultVertexShaderCode);
  gl.compileShader(vertexShader);

  if (!gl.getShaderParameter(vertexShader, gl.COMPILE_STATUS)) {
    console.log("vertex", gl.getShaderInfoLog(vertexShader));
  }

  // @note a single triangle covering the viewport, the part outside of it is clipped
  const positionBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const uvBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW);

  gl.bindVertexArray(gl.createVertexArray());

  // @note attrib pointer works on the currently bound gl.ARRAY_BUFFER
  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuffer);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

  return vertexShader;
};
