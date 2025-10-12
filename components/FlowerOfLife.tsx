import React, { useEffect, useRef, useState } from 'react';
import { Pane } from 'tweakpane';
import { vertexShader as vertexShaderSource, fragmentShader as fragmentShaderSource } from '@/shaders/flowerOfLife.glsl';
import GitHubButton from 'react-github-btn';

const DEFAULT_PARAMS = {
  scale: 1.0,
  rotation: Math.PI,
  twist: Math.PI,
  radius: 0.42,
  chromaticAberration: 0.013,
  threshold: 0.030,
  invert: false,
  distFromCenter: 0.50,
  centerWeight: 1.00,
  outerWeightMod: 0.79,
  numRings: 1,
  globalFalloff: 1.00,
  showOutlines: false,
};

const STORAGE_KEY = 'flowerOfLifeParams';

function loadParams() {
  if (typeof window === 'undefined') return DEFAULT_PARAMS;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      // Merge with defaults to handle new/deleted params
      return { ...DEFAULT_PARAMS, ...parsed };
    }
  } catch (e) {
    console.error('Failed to load params:', e);
  }
  return DEFAULT_PARAMS;
}

function saveParams(params: typeof DEFAULT_PARAMS) {
  if (typeof window === 'undefined') return;

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
  } catch (e) {
    console.error('Failed to save params:', e);
  }
}

const FlowerOfLife = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paneRef = useRef<Pane | null>(null);
  const [params, setParams] = useState(loadParams);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Set canvas size to match window
    const resizeCanvas = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);

    const gl = canvas.getContext('webgl');

    if (!gl) {
      console.error('WebGL not supported');
      return;
    }

    function createShader(gl: WebGLRenderingContext, type: number, source: string) {
      const shader = gl.createShader(type);
      if (!shader) return null;

      gl.shaderSource(shader, source);
      gl.compileShader(shader);

      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compile error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }

    function createProgram(gl: WebGLRenderingContext, vertexShader: WebGLShader, fragmentShader: WebGLShader) {
      const program = gl.createProgram();
      if (!program) return null;

      gl.attachShader(program, vertexShader);
      gl.attachShader(program, fragmentShader);
      gl.linkProgram(program);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        console.error('Program link error:', gl.getProgramInfoLog(program));
        gl.deleteProgram(program);
        return null;
      }
      return program;
    }

    const vertexShader = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);

    if (!vertexShader || !fragmentShader) return;

    const program = createProgram(gl, vertexShader, fragmentShader);
    if (!program) return;

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );

    const positionLocation = gl.getAttribLocation(program, 'a_position');
    const resolutionLocation = gl.getUniformLocation(program, 'u_resolution');
    const timeLocation = gl.getUniformLocation(program, 'u_time');
    const scaleLocation = gl.getUniformLocation(program, 'u_scale');
    const rotationLocation = gl.getUniformLocation(program, 'u_rotation');
    const twistLocation = gl.getUniformLocation(program, 'u_twist');
    const radiusLocation = gl.getUniformLocation(program, 'u_radius');
    const chromaticAberrationLocation = gl.getUniformLocation(program, 'u_chromaticAberration');
    const thresholdLocation = gl.getUniformLocation(program, 'u_threshold');
    const invertLocation = gl.getUniformLocation(program, 'u_invert');
    const showOutlinesLocation = gl.getUniformLocation(program, 'u_show_outlines');
    const distFromCenterLocation = gl.getUniformLocation(program, 'u_dist_from_center');
    const centerWeightLocation = gl.getUniformLocation(program, 'u_center_weight');
    const outerWeightModLocation = gl.getUniformLocation(program, 'u_outer_weight_mod');
    const numRingsLocation = gl.getUniformLocation(program, 'u_num_rings');

    // Setup Tweakpane
    if (!paneRef.current) {
      const pane = new Pane({ title: 'Controls' });

      pane.addBinding(params, 'scale', { min: 0.5, max: 5.0, step: 0.1 }).on('change', () => saveParams(params));
      pane.addBinding(params, 'rotation', { min: 0.0, max: Math.PI * 2, step: 0.01 }).on('change', () => saveParams(params));
      pane.addBinding(params, 'twist', { min: -Math.PI, max: Math.PI, step: 0.1 }).on('change', () => saveParams(params));
      pane.addBinding(params, 'radius', { min: 0.1, max: 1.0, step: 0.01 }).on('change', () => saveParams(params));
      pane.addBinding(params, 'distFromCenter', { min: 0.0, max: 1.0, step: 0.01 }).on('change', () => saveParams(params));

      pane.addButton({ title: 'Reset distFromCenter' }).on('click', () => {
        params.distFromCenter = 0.5;
        pane.refresh();
        saveParams(params);
      });
      pane.addButton({ title: 'Reset twist' }).on('click', () => {
        params.twist = 0.0;
        pane.refresh();
        saveParams(params);
      });

      pane.addBinding(params, 'centerWeight', { min: -2.0, max: 2.0, step: 0.01 }).on('change', () => saveParams(params));
      pane.addBinding(params, 'outerWeightMod', { min: 0.0, max: 1.0, step: 0.01 }).on('change', () => saveParams(params));
      pane.addBinding(params, 'numRings', { min: 1, max: 5, step: 1 }).on('change', () => saveParams(params));

      pane.addBlade({ view: 'separator' });

      pane.addBinding(params, 'chromaticAberration', { min: 0.0, max: 0.1, step: 0.001 }).on('change', () => saveParams(params));
      pane.addBinding(params, 'threshold', { min: 0.001, max: 0.05, step: 0.001 }).on('change', () => saveParams(params));
      pane.addBinding(params, 'invert').on('change', () => saveParams(params));
      pane.addBinding(params, 'showOutlines').on('change', () => saveParams(params));

      pane.addButton({ title: 'Reset to Default' }).on('click', () => {
        Object.assign(params, DEFAULT_PARAMS);
        pane.refresh();
        saveParams(params);
      });

      paneRef.current = pane;
    }

    let animationId: number;

    function render(time: number) {
      if (!canvas || !gl || !program) return;

      time *= 0.001; // Convert to seconds

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(program);

      gl.enableVertexAttribArray(positionLocation);
      gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
      gl.uniform1f(timeLocation, time);
      gl.uniform1f(scaleLocation, params.scale);
      gl.uniform1f(rotationLocation, params.rotation);
      gl.uniform1f(twistLocation, params.twist);
      gl.uniform1f(radiusLocation, params.radius);
      gl.uniform1f(chromaticAberrationLocation, params.chromaticAberration);
      gl.uniform1f(thresholdLocation, params.threshold);
      gl.uniform1f(invertLocation, params.invert ? 1.0 : 0.0);
      gl.uniform1f(showOutlinesLocation, params.showOutlines ? 1.0 : 0.0);
      gl.uniform1f(distFromCenterLocation, params.distFromCenter);
      gl.uniform1f(centerWeightLocation, params.centerWeight);
      gl.uniform1f(outerWeightModLocation, params.outerWeightMod);
      gl.uniform1f(numRingsLocation, params.numRings);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      animationId = requestAnimationFrame(render);
    }

    animationId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationId);
      if (paneRef.current) {
        paneRef.current.dispose();
        paneRef.current = null;
      }
    };
  }, [params]);

  return (
    <div className="w-full h-screen bg-black flex items-center justify-center">
      <canvas
        ref={canvasRef}
        width={600}
        height={600}
        className="max-w-full max-h-full"
      />
      <div className="fixed bottom-8 left-1/2 -translate-x-1/2">
        <GitHubButton
          href="https://github.com/lerp-io/seed-of-life"
          data-color-scheme="no-preference: light; light: light; dark: dark;"
          data-size="large"
          data-show-count="true"
          aria-label="Star lerp-io/seed-of-life on GitHub"
        >
          Star
        </GitHubButton>
      </div>
    </div>
  );
};

export default FlowerOfLife;
