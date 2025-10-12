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
  uniform float u_num_rings;
  uniform float u_show_outlines;

  int iabs(int x) {
    return x < 0 ? -x : x;
  }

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

  float getOuterCircleWeightBySpiral(vec2 pos) {
    const float PI = 3.14159265359;
    float angle = atan(pos.y, pos.x);
    float dist = length(pos);

    // Normalize angle to 0-2π range
    if (angle < 0.0) angle += 2.0 * PI;

    // Calculate spiral index: combine ring number and angular position
    // 6 circles per ring (hexagonal), so divide angle by 60 degrees
    float angularIndex = floor(angle / (PI / 3.0));
    float ringIndex = floor(dist / (u_radius * u_dist_from_center * 2.0));

    // Spiral index alternates as we go around and outward
    float spiralIndex = ringIndex * 6.0 + angularIndex;

    return (mod(spiralIndex, 2.0) < 1.0 ? 1.0 : -1.0) * (-1.0 + u_outer_weight_mod * 2.0);
  }

  float computeDensityField(vec2 uv, float offset) {
    float weight = 1.0;
    const float phi = 0.61803398875;

    float densityField = 0.0;

    const float PI = 3.14159265359;

    // Hexagonal grid tiling for Flower of Life
    // Each circle touches its neighbors, so spacing = 2 * radius
    float spacing = u_radius * u_dist_from_center * 2.0;
    float hexHeight = spacing * sqrt(3.0) / 2.0;

    int totalRings = int(u_num_rings);

    // Calculate outermost circle radius for early exit
    float maxDist = float(totalRings) * spacing + u_radius;
    vec2 uvWithOffset = uv - vec2(offset, 0.0);

    // Early exit if pixel is outside the outermost circle
    if (length(uvWithOffset) > maxDist) {
      return 0.0;
    }

    // Center circle
    densityField += circleDensity(uv, vec2(offset, 0.0), u_radius, u_center_weight);

    // Generate hexagonal grid - limit range based on rings
    int maxCoord = totalRings;
    for (int q = -3; q <= 3; q++) {
      if (iabs(q) > maxCoord) continue;

      for (int r = -3; r <= 3; r++) {
        if (iabs(r) > maxCoord) continue;
        if (iabs(q + r) > maxCoord) continue;
        if (q == 0 && r == 0) continue; // Skip center (already added)

        // Axial to cartesian conversion for hexagonal grid
        float x = spacing * (float(q) + float(r) * 0.5);
        float y = hexHeight * float(r);

        vec2 pos = vec2(x, y) + vec2(offset, 0.0);

        // Calculate weight based on spiral position
        float circleWeight = getOuterCircleWeightBySpiral(vec2(x, y));
        densityField += circleDensity(uv, pos, u_radius, circleWeight);
      }
    }

    return densityField;
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);

    uv *= u_scale;

    const float phi = 0.61803398875;

    // Apply rotation
    float rotAngle = atan(uv.y, uv.x);
    float rotDist = length(uv);
    rotAngle += u_rotation;
    uv = vec2(cos(rotAngle), sin(rotAngle)) * rotDist;

    // Twist UV coordinates with smooth falloff
    float dist = length(uv);
    float angle = atan(uv.y, uv.x);
    // Use squared distance for smoother, more elegant spiral
    float twist = dist * dist * u_twist * 2.;
    angle -= twist; // Clockwise rotation
    uv = vec2(cos(angle), sin(angle)) * dist;
    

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

      // Hexagonal grid tiling outlines
      float spacing = u_radius * u_dist_from_center * 2.0;
      float hexHeight = spacing * sqrt(3.0) / 2.0;

      int totalRings = int(u_num_rings);
      int maxCoord = totalRings;

      // Center circle outline
      outline = max(outline, circleOutline(uv, vec2(0.0, 0.0), u_radius));

      // Generate hexagonal grid outlines
      for (int q = -3; q <= 3; q++) {
        if (iabs(q) > maxCoord) continue;

        for (int r = -3; r <= 3; r++) {
          if (iabs(r) > maxCoord) continue;
          if (iabs(q + r) > maxCoord) continue;
          if (q == 0 && r == 0) continue; // Skip center (already added)

          // Axial to cartesian conversion
          float x = spacing * (float(q) + float(r) * 0.5);
          float y = hexHeight * float(r);

          vec2 pos = vec2(x, y);
          outline = max(outline, circleOutline(uv, pos, u_radius));
        }
      }

      // Mix red outlines with the color
      color = mix(color, vec3(1.0, 0.0, 0.0), outline);
    }

    gl_FragColor = vec4(color, 1.0);
  }
`;
