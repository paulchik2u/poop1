/**
 * PBR (Physically Based Rendering) Shaders
 * Implements metallic-roughness workflow
 */

export const PBR_VERTEX_SHADER = `#version 300 es
precision highp float;

// Vertex attributes
layout(location = 0) in vec3 a_position;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec2 a_uv;
layout(location = 3) in vec3 a_tangent;
layout(location = 4) in vec3 a_bitangent;

// Uniforms
uniform mat4 u_modelMatrix;
uniform mat4 u_viewMatrix;
uniform mat4 u_projectionMatrix;
uniform mat4 u_normalMatrix;
uniform vec3 u_cameraPosition;

// Outputs to fragment shader
out vec3 v_worldPosition;
out vec3 v_normal;
out vec2 v_uv;
out vec3 v_tangent;
out vec3 v_bitangent;
out vec3 v_viewDir;

void main() {
    // Transform position to world space
    vec4 worldPosition = u_modelMatrix * vec4(a_position, 1.0);
    v_worldPosition = worldPosition.xyz;
    
    // Transform normal to world space
    v_normal = normalize(mat3(u_normalMatrix) * a_normal);
    
    // Pass through texture coordinates
    v_uv = a_uv;
    
    // Transform tangent and bitangent
    v_tangent = normalize(mat3(u_normalMatrix) * a_tangent);
    v_bitangent = normalize(mat3(u_normalMatrix) * a_bitangent);
    
    // Calculate view direction
    v_viewDir = normalize(u_cameraPosition - worldPosition.xyz);
    
    // Final position
    gl_Position = u_projectionMatrix * u_viewMatrix * worldPosition;
}
`;

export const PBR_FRAGMENT_SHADER = `#version 300 es
precision highp float;

// Inputs from vertex shader
in vec3 v_worldPosition;
in vec3 v_normal;
in vec2 v_uv;
in vec3 v_tangent;
in vec3 v_bitangent;
in vec3 v_viewDir;

// PBR Material uniforms
uniform vec3 u_albedo;
uniform float u_metallic;
uniform float u_roughness;
uniform float u_ao;
uniform vec3 u_emissive;
uniform float u_emissiveStrength;

// Textures
uniform sampler2D u_albedoMap;
uniform sampler2D u_normalMap;
uniform sampler2D u_metallicMap;
uniform sampler2D u_roughnessMap;
uniform sampler2D u_aoMap;
uniform sampler2D u_emissiveMap;

// Texture flags
uniform int u_useAlbedoMap;
uniform int u_useNormalMap;
uniform int u_useMetallicMap;
uniform int u_useRoughnessMap;
uniform int u_useAoMap;
uniform int u_useEmissiveMap;

// Lighting uniforms
uniform vec3 u_lightPositions[4];
uniform vec3 u_lightColors[4];
uniform float u_lightIntensities[4];
uniform int u_lightCount;

// Environment
uniform samplerCube u_irradianceMap;
uniform samplerCube u_prefilterMap;
uniform sampler2D u_brdfLUT;
uniform int u_useIBL;

// Shadow
uniform sampler2D u_shadowMap;
uniform mat4 u_lightSpaceMatrix;
uniform int u_receiveShadows;
uniform float u_shadowBias;

// Fog
uniform vec3 u_fogColor;
uniform float u_fogNear;
uniform float u_fogFar;
uniform int u_useFog;

// Output
out vec4 fragColor;

const float PI = 3.14159265359;

// Distribution function (GGX/Trowbridge-Reitz)
float distributionGGX(vec3 N, vec3 H, float roughness) {
    float a = roughness * roughness;
    float a2 = a * a;
    float NdotH = max(dot(N, H), 0.0);
    float NdotH2 = NdotH * NdotH;
    
    float num = a2;
    float denom = (NdotH2 * (a2 - 1.0) + 1.0);
    denom = PI * denom * denom;
    
    return num / denom;
}

// Geometry function (Schlick-GGX)
float geometrySchlickGGX(float NdotV, float roughness) {
    float r = (roughness + 1.0);
    float k = (r * r) / 8.0;
    
    float num = NdotV;
    float denom = NdotV * (1.0 - k) + k;
    
    return num / denom;
}

// Geometry function (Smith's method)
float geometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
    float NdotV = max(dot(N, V), 0.0);
    float NdotL = max(dot(N, L), 0.0);
    float ggx2 = geometrySchlickGGX(NdotV, roughness);
    float ggx1 = geometrySchlickGGX(NdotL, roughness);
    
    return ggx1 * ggx2;
}

// Fresnel function (Schlick approximation)
vec3 fresnelSchlick(float cosTheta, vec3 F0) {
    return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

// Fresnel function with roughness (for IBL)
vec3 fresnelSchlickRoughness(float cosTheta, vec3 F0, float roughness) {
    return F0 + (max(vec3(1.0 - roughness), F0) - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

// Get normal from normal map
vec3 getNormalFromMap() {
    vec3 tangentNormal = texture(u_normalMap, v_uv).xyz * 2.0 - 1.0;
    
    vec3 N = normalize(v_normal);
    vec3 T = normalize(v_tangent);
    vec3 B = normalize(v_bitangent);
    mat3 TBN = mat3(T, B, N);
    
    return normalize(TBN * tangentNormal);
}

// Shadow calculation (PCF)
float calculateShadow(vec4 fragPosLightSpace, vec3 normal, vec3 lightDir) {
    if (u_receiveShadows == 0) return 0.0;
    
    // Perspective divide
    vec3 projCoords = fragPosLightSpace.xyz / fragPosLightSpace.w;
    projCoords = projCoords * 0.5 + 0.5;
    
    // Outside light frustum
    if (projCoords.z > 1.0) return 0.0;
    
    float currentDepth = projCoords.z;
    
    // Bias based on surface angle
    float bias = max(u_shadowBias * (1.0 - dot(normal, lightDir)), u_shadowBias * 0.1);
    
    // PCF filtering
    float shadow = 0.0;
    vec2 texelSize = 1.0 / vec2(textureSize(u_shadowMap, 0));
    for (int x = -2; x <= 2; ++x) {
        for (int y = -2; y <= 2; ++y) {
            float pcfDepth = texture(u_shadowMap, projCoords.xy + vec2(x, y) * texelSize).r;
            shadow += currentDepth - bias > pcfDepth ? 1.0 : 0.0;
        }
    }
    shadow /= 25.0;
    
    return shadow;
}

// Tone mapping (ACES)
vec3 toneMapACES(vec3 color) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((color * (a * color + b)) / (color * (c * color + d) + e), 0.0, 1.0);
}

void main() {
    // Get material properties
    vec3 albedo = u_useAlbedoMap == 1 
        ? pow(texture(u_albedoMap, v_uv).rgb, vec3(2.2)) 
        : pow(u_albedo, vec3(2.2));
    
    float metallic = u_useMetallicMap == 1 
        ? texture(u_metallicMap, v_uv).r 
        : u_metallic;
    
    float roughness = u_useRoughnessMap == 1 
        ? texture(u_roughnessMap, v_uv).r 
        : u_roughness;
    
    float ao = u_useAoMap == 1 
        ? texture(u_aoMap, v_uv).r 
        : u_ao;
    
    vec3 emissive = u_useEmissiveMap == 1 
        ? texture(u_emissiveMap, v_uv).rgb * u_emissiveStrength 
        : u_emissive * u_emissiveStrength;
    
    // Get normal
    vec3 N = u_useNormalMap == 1 ? getNormalFromMap() : normalize(v_normal);
    vec3 V = normalize(v_viewDir);
    
    // Calculate reflectance at normal incidence
    vec3 F0 = vec3(0.04);
    F0 = mix(F0, albedo, metallic);
    
    // Direct lighting
    vec3 Lo = vec3(0.0);
    
    for (int i = 0; i < 4; i++) {
        if (i >= u_lightCount) break;
        
        vec3 L = normalize(u_lightPositions[i] - v_worldPosition);
        vec3 H = normalize(V + L);
        
        float distance = length(u_lightPositions[i] - v_worldPosition);
        float attenuation = 1.0 / (distance * distance);
        vec3 radiance = u_lightColors[i] * u_lightIntensities[i] * attenuation;
        
        // Cook-Torrance BRDF
        float NDF = distributionGGX(N, H, roughness);
        float G = geometrySmith(N, V, L, roughness);
        vec3 F = fresnelSchlick(max(dot(H, V), 0.0), F0);
        
        vec3 numerator = NDF * G * F;
        float denominator = 4.0 * max(dot(N, V), 0.0) * max(dot(N, L), 0.0) + 0.0001;
        vec3 specular = numerator / denominator;
        
        // Energy conservation
        vec3 kS = F;
        vec3 kD = vec3(1.0) - kS;
        kD *= 1.0 - metallic;
        
        // Diffuse
        float NdotL = max(dot(N, L), 0.0);
        
        // Shadow
        vec4 fragPosLightSpace = u_lightSpaceMatrix * vec4(v_worldPosition, 1.0);
        float shadow = calculateShadow(fragPosLightSpace, N, L);
        
        Lo += (kD * albedo / PI + specular) * radiance * NdotL * (1.0 - shadow);
    }
    
    // Image-based lighting
    vec3 ambient = vec3(0.03) * albedo * ao;
    
    if (u_useIBL == 1) {
        vec3 R = reflect(-V, N);
        vec3 F = fresnelSchlickRoughness(max(dot(N, V), 0.0), F0, roughness);
        
        vec3 kS = F;
        vec3 kD = 1.0 - kS;
        kD *= 1.0 - metallic;
        
        // Irradiance (diffuse IBL)
        vec3 irradiance = texture(u_irradianceMap, N).rgb;
        vec3 diffuse = irradiance * albedo;
        
        // Prefilter (specular IBL)
        const float MAX_REFLECTION_LOD = 4.0;
        vec3 prefilteredColor = textureLod(u_prefilterMap, R, roughness * MAX_REFLECTION_LOD).rgb;
        
        // BRDF integration
        vec2 brdf = texture(u_brdfLUT, vec2(max(dot(N, V), 0.0), roughness)).rg;
        vec3 specular = prefilteredColor * (F * brdf.x + brdf.y);
        
        ambient = (kD * diffuse + specular) * ao;
    }
    
    // Combine lighting
    vec3 color = ambient + Lo + emissive;
    
    // HDR tonemapping
    color = toneMapACES(color);
    
    // Gamma correction
    color = pow(color, vec3(1.0 / 2.2));
    
    // Fog
    if (u_useFog == 1) {
        float depth = gl_FragCoord.z / gl_FragCoord.w;
        float fogFactor = smoothstep(u_fogNear, u_fogFar, depth);
        color = mix(color, u_fogColor, fogFactor);
    }
    
    fragColor = vec4(color, 1.0);
}
`;

/**
 * Simple PBR shader without IBL (for blocks)
 */
export const SIMPLE_PBR_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec3 v_worldPosition;
in vec3 v_normal;
in vec2 v_uv;
in vec3 v_viewDir;

uniform vec3 u_albedo;
uniform float u_metallic;
uniform float u_roughness;
uniform float u_ao;

uniform sampler2D u_albedoMap;
uniform int u_useAlbedoMap;

uniform vec3 u_sunDirection;
uniform vec3 u_sunColor;
uniform float u_sunIntensity;

uniform vec3 u_ambientColor;

out vec4 fragColor;

const float PI = 3.14159265359;

void main() {
    vec3 albedo = u_useAlbedoMap == 1 
        ? pow(texture(u_albedoMap, v_uv).rgb, vec3(2.2)) 
        : pow(u_albedo, vec3(2.2));
    
    vec3 N = normalize(v_normal);
    vec3 V = normalize(v_viewDir);
    vec3 L = normalize(u_sunDirection);
    vec3 H = normalize(V + L);
    
    // Simple diffuse
    float NdotL = max(dot(N, L), 0.0);
    
    // Simple specular (Blinn-Phong)
    float NdotH = max(dot(N, H), 0.0);
    float specular = pow(NdotH, 32.0 / (u_roughness * u_roughness + 0.1));
    
    // Combine
    vec3 diffuse = albedo * NdotL * u_sunColor * u_sunIntensity;
    vec3 spec = specular * u_sunColor * u_sunIntensity * (1.0 - u_roughness);
    vec3 ambient = albedo * u_ambientColor * u_ao;
    
    vec3 color = ambient + diffuse + spec * (1.0 - u_metallic);
    
    // Gamma correction
    color = pow(color, vec3(1.0 / 2.2));
    
    fragColor = vec4(color, 1.0);
}
`;
