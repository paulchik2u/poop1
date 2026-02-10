/**
 * Water Shader - Realistic water with reflections and refractions
 */

export const WATER_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 a_position;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec2 a_uv;

uniform mat4 u_modelMatrix;
uniform mat4 u_viewMatrix;
uniform mat4 u_projectionMatrix;
uniform float u_time;
uniform vec2 u_windDirection;
uniform float u_windSpeed;

out vec3 v_worldPosition;
out vec3 v_normal;
out vec2 v_uv;
out vec4 v_clipPosition;
out vec4 v_worldPositionPrev;
out vec4 v_worldPositionCurr;

// Simplex noise for wave displacement
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    
    i = mod289(i);
    vec4 p = permute(permute(permute(
        i.z + vec4(0.0, i1.z, i2.z, 1.0))
        + i.y + vec4(0.0, i1.y, i2.y, 1.0))
        + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;
    
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float getWaveHeight(vec2 pos, float time) {
    float height = 0.0;
    
    // Large waves
    height += snoise(vec3(pos * 0.1 + time * 0.05 * u_windSpeed, time * 0.1)) * 0.5;
    
    // Medium waves
    height += snoise(vec3(pos * 0.3 + time * 0.1 * u_windSpeed, time * 0.2)) * 0.2;
    
    // Small ripples
    height += snoise(vec3(pos * 0.8 + time * 0.2 * u_windSpeed, time * 0.3)) * 0.05;
    
    return height;
}

void main() {
    vec3 pos = a_position;
    
    // Calculate wave displacement
    float waveHeight = getWaveHeight(pos.xz + u_windDirection * u_time, u_time);
    pos.y += waveHeight;
    
    // Calculate normal from neighboring heights
    float eps = 0.1;
    float hL = getWaveHeight(pos.xz + vec2(-eps, 0.0) + u_windDirection * u_time, u_time);
    float hR = getWaveHeight(pos.xz + vec2(eps, 0.0) + u_windDirection * u_time, u_time);
    float hD = getWaveHeight(pos.xz + vec2(0.0, -eps) + u_windDirection * u_time, u_time);
    float hU = getWaveHeight(pos.xz + vec2(0.0, eps) + u_windDirection * u_time, u_time);
    
    vec3 normal = normalize(vec3(hL - hR, 2.0 * eps, hD - hU));
    
    // Previous frame position for velocity
    v_worldPositionPrev = u_modelMatrix * vec4(a_position + vec3(0.0, getWaveHeight(a_position.xz + u_windDirection * (u_time - 0.016), u_time - 0.016), 0.0), 1.0);
    
    // Current world position
    vec4 worldPosition = u_modelMatrix * vec4(pos, 1.0);
    v_worldPositionCurr = worldPosition;
    v_worldPosition = worldPosition.xyz;
    v_normal = normalize(mat3(u_modelMatrix) * normal);
    v_uv = a_uv;
    
    // Clip position for refraction
    v_clipPosition = u_projectionMatrix * u_viewMatrix * worldPosition;
    
    gl_Position = v_clipPosition;
}
`;

export const WATER_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 v_worldPosition;
in vec3 v_normal;
in vec2 v_uv;
in vec4 v_clipPosition;
in vec4 v_worldPositionPrev;
in vec4 v_worldPositionCurr;

uniform vec3 u_cameraPosition;
uniform sampler2D u_reflectionMap;
uniform sampler2D u_refractionMap;
uniform sampler2D u_depthMap;
uniform vec3 u_waterColor;
uniform float u_waterAlpha;
uniform float u_fresnelPower;
uniform float u_refractionDistortion;
uniform float u_specularPower;
uniform float u_specularIntensity;
uniform vec3 u_sunDirection;
uniform vec3 u_sunColor;
uniform float u_time;

out vec4 fragColor;

// Fresnel-Schlick approximation
float fresnel(vec3 viewDir, vec3 normal, float power) {
    return pow(1.0 - max(dot(viewDir, normal), 0.0), power);
}

// Calculate screen space UV from clip position
vec2 getScreenUV(vec4 clipPos) {
    vec2 uv = clipPos.xy / clipPos.w;
    return uv * 0.5 + 0.5;
}

void main() {
    vec3 N = normalize(v_normal);
    vec3 V = normalize(u_cameraPosition - v_worldPosition);
    vec3 L = normalize(u_sunDirection);
    
    // Fresnel effect
    float fresnelFactor = fresnel(V, N, u_fresnelPower);
    
    // Screen space UV
    vec2 screenUV = getScreenUV(v_clipPosition);
    
    // Distortion for refraction
    vec2 distortion = N.xz * u_refractionDistortion;
    vec2 distortedUV = clamp(screenUV + distortion, 0.001, 0.999);
    
    // Sample reflection and refraction
    vec4 reflection = texture(u_reflectionMap, vec2(screenUV.x, 1.0 - screenUV.y) + distortion * 0.5);
    vec4 refraction = texture(u_refractionMap, distortedUV);
    
    // Depth-based alpha
    float depth = texture(u_depthMap, screenUV).r;
    float waterDepth = gl_FragCoord.z;
    float depthDiff = abs(depth - waterDepth);
    float depthAlpha = clamp(depthDiff * 10.0, 0.3, 1.0);
    
    // Mix reflection and refraction based on fresnel
    vec4 waterColor = mix(refraction, reflection, fresnelFactor);
    
    // Add water tint
    waterColor = mix(waterColor, vec4(u_waterColor, 1.0), 0.2);
    
    // Specular highlight
    vec3 H = normalize(V + L);
    float specular = pow(max(dot(N, H), 0.0), u_specularPower) * u_specularIntensity;
    waterColor.rgb += u_sunColor * specular;
    
    // Subsurface scattering approximation
    float sss = max(0.0, dot(V, -L)) * 0.3;
    waterColor.rgb += u_waterColor * sss;
    
    // Foam at edges (based on depth difference)
    float foam = smoothstep(0.01, 0.0, depthDiff) * 0.5;
    waterColor.rgb = mix(waterColor.rgb, vec3(1.0), foam);
    
    // Final alpha
    float alpha = mix(u_waterAlpha, 1.0, fresnelFactor) * depthAlpha;
    
    fragColor = vec4(waterColor.rgb, alpha);
}
`;

/**
 * Underwater distortion effect shader
 */
export const UNDERWATER_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;

uniform sampler2D u_sceneTexture;
uniform float u_time;
uniform float u_distortionStrength;
uniform vec3 u_underwaterTint;

out vec4 fragColor;

void main() {
    // Wavy distortion
    vec2 uv = v_uv;
    uv.x += sin(uv.y * 20.0 + u_time * 2.0) * u_distortionStrength * 0.01;
    uv.y += cos(uv.x * 20.0 + u_time * 2.0) * u_distortionStrength * 0.01;
    
    vec4 color = texture(u_sceneTexture, uv);
    
    // Underwater tint
    color.rgb = mix(color.rgb, u_underwaterTint, 0.3);
    
    // Caustics simulation
    float caustics = sin(v_uv.x * 50.0 + u_time) * sin(v_uv.y * 50.0 + u_time * 0.7) * 0.1;
    color.rgb += caustics;
    
    fragColor = color;
}
`;
