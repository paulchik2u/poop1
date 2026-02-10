/**
 * Vegetation Shader - Grass and leaves with wind animation
 */

export const VEGETATION_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 a_position;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec2 a_uv;
layout(location = 3) in vec3 a_color;

uniform mat4 u_modelMatrix;
uniform mat4 u_viewMatrix;
uniform mat4 u_projectionMatrix;
uniform mat4 u_normalMatrix;
uniform vec3 u_cameraPosition;
uniform float u_time;
uniform float u_windStrength;
uniform vec2 u_windDirection;
uniform float u_windFrequency;
uniform float u_grassHeight;

out vec3 v_worldPosition;
out vec3 v_normal;
out vec2 v_uv;
out vec3 v_color;
out vec3 v_viewDir;

// Simplex noise
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
}

void main() {
    vec3 pos = a_position;
    
    // Height-based wind influence (more movement at top)
    float heightFactor = smoothstep(0.0, u_grassHeight, pos.y);
    
    // Wind animation using noise
    vec2 windUV = pos.xz * 0.1 + u_windDirection * u_time * 0.5;
    float windNoise = snoise(windUV * u_windFrequency);
    windNoise += snoise(windUV * u_windFrequency * 2.0) * 0.5;
    
    // Apply wind displacement
    float windEffect = windNoise * u_windStrength * heightFactor;
    pos.x += windEffect * u_windDirection.x;
    pos.z += windEffect * u_windDirection.y;
    
    // Add slight vertical movement
    pos.y += sin(u_time * 2.0 + pos.x * 0.5) * 0.02 * heightFactor;
    
    // Transform to world space
    vec4 worldPosition = u_modelMatrix * vec4(pos, 1.0);
    v_worldPosition = worldPosition.xyz;
    
    // Transform normal
    v_normal = normalize(mat3(u_normalMatrix) * a_normal);
    
    // Pass through
    v_uv = a_uv;
    v_color = a_color;
    v_viewDir = normalize(u_cameraPosition - worldPosition.xyz);
    
    gl_Position = u_projectionMatrix * u_viewMatrix * worldPosition;
}
`;

export const VEGETATION_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 v_worldPosition;
in vec3 v_normal;
in vec2 v_uv;
in vec3 v_color;
in vec3 v_viewDir;

uniform vec3 u_sunDirection;
uniform vec3 u_sunColor;
uniform float u_sunIntensity;
uniform vec3 u_ambientColor;
uniform sampler2D u_albedoMap;
uniform int u_useAlbedoMap;
uniform float u_alphaCutoff;

out vec4 fragColor;

void main() {
    // Get base color
    vec4 albedo;
    if (u_useAlbedoMap == 1) {
        albedo = texture(u_albedoMap, v_uv);
    } else {
        albedo = vec4(v_color, 1.0);
    }
    
    // Alpha test
    if (albedo.a < u_alphaCutoff) {
        discard;
    }
    
    // Lighting
    vec3 N = normalize(v_normal);
    vec3 L = normalize(u_sunDirection);
    vec3 V = normalize(v_viewDir);
    vec3 H = normalize(L + V);
    
    // Diffuse (Lambert)
    float NdotL = max(dot(N, L), 0.0);
    
    // Subsurface scattering approximation for leaves
    float wrap = 0.5;
    float NdotLWrap = max((dot(N, L) + wrap) / (1.0 + wrap), 0.0);
    
    // Translucency (back lighting)
    float translucency = max(0.0, dot(-V, L)) * 0.3;
    
    // Specular
    float NdotH = max(dot(N, H), 0.0);
    float specular = pow(NdotH, 32.0) * 0.3;
    
    // Combine lighting
    vec3 diffuse = albedo.rgb * NdotLWrap * u_sunColor * u_sunIntensity;
    vec3 ambient = albedo.rgb * u_ambientColor;
    vec3 subsurface = albedo.rgb * translucency * u_sunColor * u_sunIntensity;
    vec3 spec = specular * u_sunColor * u_sunIntensity;
    
    vec3 color = ambient + diffuse + subsurface + spec;
    
    // Gamma correction
    color = pow(color, vec3(1.0 / 2.2));
    
    fragColor = vec4(color, albedo.a);
}
`;

/**
 * Billboard grass shader for performance
 */
export const GRASS_BILLBOARD_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 a_position;
layout(location = 1) in vec2 a_uv;
layout(location = 2) in float a_height;

uniform mat4 u_viewMatrix;
uniform mat4 u_projectionMatrix;
uniform vec3 u_cameraPosition;
uniform float u_time;
uniform float u_windStrength;
uniform vec2 u_windDirection;

out vec2 v_uv;
out float v_height;

void main() {
    vec3 pos = a_position;
    
    // Billboard - face camera on XZ plane
    vec3 toCamera = normalize(u_cameraPosition - pos);
    float angle = atan(toCamera.x, toCamera.z);
    
    // Rotate billboard
    float c = cos(angle);
    float s = sin(angle);
    mat3 rotY = mat3(
        c, 0.0, s,
        0.0, 1.0, 0.0,
        -s, 0.0, c
    );
    
    // Apply wind
    float heightFactor = a_height;
    float wind = sin(pos.x * 0.5 + u_time * 2.0) * cos(pos.z * 0.5 + u_time * 1.5);
    pos.x += wind * u_windStrength * heightFactor * u_windDirection.x;
    pos.z += wind * u_windStrength * heightFactor * u_windDirection.y;
    
    v_uv = a_uv;
    v_height = a_height;
    
    gl_Position = u_projectionMatrix * u_viewMatrix * vec4(pos, 1.0);
}
`;

export const GRASS_BILLBOARD_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;
in float v_height;

uniform sampler2D u_grassTexture;
uniform vec3 u_grassColorBottom;
uniform vec3 u_grassColorTop;
uniform float u_alphaCutoff;

out vec4 fragColor;

void main() {
    vec4 texColor = texture(u_grassTexture, v_uv);
    
    // Gradient from bottom to top color
    vec3 color = mix(u_grassColorBottom, u_grassColorTop, v_uv.y);
    color *= texColor.rgb;
    
    // Alpha from texture
    float alpha = texColor.a;
    
    // Alpha test
    if (alpha < u_alphaCutoff) {
        discard;
    }
    
    // Fade at tips
    alpha *= smoothstep(1.0, 0.8, v_uv.y);
    
    fragColor = vec4(color, alpha);
}
`;

/**
 * Foliage instance data for instanced rendering
 */
export interface FoliageInstance {
  position: [number, number, number];
  rotation: number;
  scale: number;
  color: [number, number, number];
}

/**
 * Generate wind parameters based on weather
 */
export function calculateWindParameters(weatherIntensity: number): {
  strength: number;
  frequency: number;
  direction: [number, number];
} {
  return {
    strength: 0.1 + weatherIntensity * 0.3,
    frequency: 1.0 + weatherIntensity * 0.5,
    direction: [
      Math.sin(Date.now() * 0.0001),
      Math.cos(Date.now() * 0.0001)
    ]
  };
}
