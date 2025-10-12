const glsl = (x: TemplateStringsArray) => x.join('');

export const vertexShader = glsl`
  attribute vec2 a_position;
  void main() {
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

export const fragmentShader = glsl`
  precision highp float;
  uniform vec2 u_resolution;
  uniform float u_time;
  uniform float u_scale;
  uniform float u_rotation;
  uniform float u_twist;
  uniform float u_radius;
  uniform float u_chromaticAberration;
  uniform float u_threshold;
  uniform float u_invert;
  uniform float u_dist_from_center;
  uniform float u_center_weight;
  uniform float u_outer_weight_mod;
  uniform float u_show_outlines;

  float circleDensity(vec2 uv, vec2 position, float radius, float weight) {
    float dist = length(uv - position);
    float radiusInfluence = 1.0 - smoothstep(0.0, radius, dist);
    return radiusInfluence * weight;
  }

  float circleOutline(vec2 uv, vec2 position, float radius) {
    float dist = length(uv - position);
    float lineWidth = 0.005;
    return smoothstep(lineWidth, 0.0, abs(dist - radius));
  }

  float getOuterCircleWeight(int i) {
    // const float PI = 3.14159265359;
    // float phase = 0.5 * PI;
    // return sin(float(circleIndex) * phase  * .1+ u_outer_weight_mod*10.);

    return (mod(float(i), 2.0) == 0.0 ? 1.0 : -1.0) * (-1.0 + u_outer_weight_mod*2.0);
  }

  float computeDensityField(vec2 uv, float offset) {
    float weight = 1.0;
    const float phi = 0.61803398875;

    float densityField = 0.0;

    const float PI = 3.14159265359;

    // Center circle - smaller
    densityField += circleDensity(uv, vec2(0.0, 0.0) + vec2(offset, 0.0), u_radius, u_center_weight);

    // 6 circles around center with modulated weights
    for (int i = 0; i < 6; i++) {
      float angle = float(i) * (2.0 * PI / 6.0);
      vec2 pos = vec2(cos(angle), sin(angle)) * u_radius * u_dist_from_center + vec2(offset, 0.0);
      float circleWeight = getOuterCircleWeight(i);
      densityField += circleDensity(uv, pos, u_radius, circleWeight);
    }

    return densityField;
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);

    uv *= u_scale;

    // Apply rotation
    float rotAngle = atan(uv.y, uv.x);
    float rotDist = length(uv);
    rotAngle += u_rotation;
    uv = vec2(cos(rotAngle), sin(rotAngle)) * rotDist;

    // Twist UV coordinates clockwise
    float dist = length(uv);
    float angle = atan(uv.y, uv.x);
    float twist = dist * u_twist;
    angle -= twist; // Clockwise rotation
    uv = vec2(cos(angle), sin(angle)) * dist;
    
    const float phi = 0.61803398875;

    // Compute density field with RGB offsets for chromatic aberration effect
    float densityR = computeDensityField(uv, u_chromaticAberration);
    float densityG = computeDensityField(uv, 0.0);
    float densityB = computeDensityField(uv, -u_chromaticAberration);

    // Apply threshold to each channel
    float r = smoothstep(phi - u_threshold, phi + u_threshold, densityR);
    float g = smoothstep(phi - u_threshold, phi + u_threshold, densityG);
    float b = smoothstep(phi - u_threshold, phi + u_threshold, densityB);

    // Invert
    vec3 color = u_invert > 0.5 ? vec3(1.0 - r, 1.0 - g, 1.0 - b) : vec3(r, g, b);

    // Draw circle outlines if enabled
    if (u_show_outlines > 0.5) {
      const float PI = 3.14159265359;
      float outline = 0.0;

      // Center circle outline
      outline = max(outline, circleOutline(uv, vec2(0.0, 0.0), u_radius));

      // 6 outer circles outlines
      for (int i = 0; i < 6; i++) {
        float angle = float(i) * (2.0 * PI / 6.0);
        vec2 pos = vec2(cos(angle), sin(angle)) * u_radius * u_dist_from_center;
        outline = max(outline, circleOutline(uv, pos, u_radius));
      }

      // Mix red outlines with the color
      color = mix(color, vec3(1.0, 0.0, 0.0), outline);
    }

    gl_FragColor = vec4(color, 1.0);
  }
`;
