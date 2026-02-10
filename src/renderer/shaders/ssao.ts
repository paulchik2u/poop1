/**
 * SSAO (Screen Space Ambient Occlusion) Shaders
 * High-quality ambient occlusion effect
 */

export const SSAO_VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec2 a_position;
layout(location = 1) in vec2 a_uv;

out vec2 v_uv;

void main() {
    v_uv = a_uv;
    gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

export const SSAO_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;

uniform sampler2D u_gPosition;
uniform sampler2D u_gNormal;
uniform sampler2D u_texNoise;

uniform vec3 u_samples[64];
uniform mat4 u_projection;
uniform mat4 u_view;
uniform vec2 u_noiseScale;
uniform float u_radius;
uniform float u_bias;
uniform int u_kernelSize;

out float fragColor;

void main() {
    // Get G-buffer data
    vec3 fragPos = texture(u_gPosition, v_uv).xyz;
    vec3 normal = texture(u_gNormal, v_uv).rgb;
    
    // Transform normal to view space
    normal = normalize(mat3(u_view) * normal);
    
    // Transform position to view space
    vec4 viewPos = u_view * vec4(fragPos, 1.0);
    
    // Get random vector from noise texture
    vec3 randomVec = texture(u_texNoise, v_uv * u_noiseScale).xyz;
    
    // Create TBN matrix
    vec3 tangent = normalize(randomVec - normal * dot(randomVec, normal));
    vec3 bitangent = cross(normal, tangent);
    mat3 TBN = mat3(tangent, bitangent, normal);
    
    float occlusion = 0.0;
    
    for (int i = 0; i < 64; i++) {
        if (i >= u_kernelSize) break;
        
        // Get sample position
        vec3 sampleVec = TBN * u_samples[i];
        vec3 samplePos = viewPos.xyz + sampleVec * u_radius;
        
        // Project sample position
        vec4 offset = vec4(samplePos, 1.0);
        offset = u_projection * offset;
        offset.xyz /= offset.w;
        offset.xyz = offset.xyz * 0.5 + 0.5;
        
        // Get sample depth
        vec4 sampleDepthWorld = u_view * vec4(texture(u_gPosition, offset.xy).xyz, 1.0);
        float sampleDepth = sampleDepthWorld.z;
        
        // Range check & accumulate
        float rangeCheck = smoothstep(0.0, 1.0, u_radius / abs(viewPos.z - sampleDepth));
        occlusion += (sampleDepth >= samplePos.z + u_bias ? 1.0 : 0.0) * rangeCheck;
    }
    
    occlusion = 1.0 - (occlusion / float(u_kernelSize));
    fragColor = occlusion;
}
`;

export const SSAO_BLUR_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;

uniform sampler2D u_ssaoInput;
uniform int u_blurSize;

out float fragColor;

void main() {
    vec2 texelSize = 1.0 / vec2(textureSize(u_ssaoInput, 0));
    float result = 0.0;
    
    int halfBlur = u_blurSize / 2;
    
    for (int x = -4; x <= 4; x++) {
        for (int y = -4; y <= 4; y++) {
            if (abs(x) > halfBlur || abs(y) > halfBlur) continue;
            
            vec2 offset = vec2(float(x), float(y)) * texelSize;
            result += texture(u_ssaoInput, v_uv + offset).r;
        }
    }
    
    float blurArea = float((halfBlur * 2 + 1) * (halfBlur * 2 + 1));
    fragColor = result / blurArea;
}
`;

/**
 * Generate SSAO kernel samples
 */
export function generateSSAOKernel(kernelSize: number = 64): Float32Array {
    const kernel = new Float32Array(kernelSize * 3);
    
    for (let i = 0; i < kernelSize; i++) {
        // Random sample on hemisphere
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(Math.random() * 2 - 1);
        
        let x = Math.sin(phi) * Math.cos(theta);
        let y = Math.sin(phi) * Math.sin(theta);
        let z = Math.cos(phi);
        
        // Scale samples to be closer to origin
        const scale = i / kernelSize;
        const scaledScale = 0.1 + 0.9 * scale * scale;
        
        kernel[i * 3] = x * scaledScale;
        kernel[i * 3 + 1] = y * scaledScale;
        kernel[i * 3 + 2] = z * scaledScale;
    }
    
    return kernel;
}

/**
 * Generate SSAO noise texture data
 */
export function generateSSAONoise(noiseSize: number = 4): Float32Array {
    const noise = new Float32Array(noiseSize * noiseSize * 3);
    
    for (let i = 0; i < noiseSize * noiseSize; i++) {
        // Random direction on Z-plane (tangent space)
        const theta = Math.random() * Math.PI * 2;
        noise[i * 3] = Math.cos(theta);
        noise[i * 3 + 1] = Math.sin(theta);
        noise[i * 3 + 2] = 0;
    }
    
    return noise;
}
