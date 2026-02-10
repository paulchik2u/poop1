# VoxelEngine Next-Gen

A professional-grade Minecraft clone with advanced graphics and engine features, built with TypeScript and WebGL2.

## 🚀 Features

### Graphics 2.0
- **PBR Materials** - Physically Based Rendering for realistic block surfaces
- **SSAO** - Screen Space Ambient Occlusion for depth perception
- **Soft Shadows** - PCF filtered shadow mapping
- **Water Shaders** - Real-time reflections and refractions
- **Vegetation Animation** - Procedural wind effects on grass and leaves
- **Volumetric Fog** - Atmospheric depth and mood
- **HDR Sky** - Dynamic sky with gradient transitions

### Engine
- **ECS Architecture** - Entity Component System for scalability
- **WebWorkers** - Infinite terrain generation without main thread blocking
- **DDA Raycasting** - Efficient voxel intersection testing
- **Biome System** - Deserts, jungles, snowy mountains, crystal caves
- **Chunk Streaming** - Seamless infinite world

### Living World
- **10+ Entity Types** - Animals, monsters, NPCs
- **A* Pathfinding** - Intelligent navigation
- **State Machine AI** - Hunt, flee, breed, idle behaviors

## 📁 Project Structure

```
voxel-engine/
├── src/
│   ├── core/               # Core engine systems
│   │   ├── ecs/           # Entity Component System
│   │   ├── events/        # Event bus
│   │   ├── math/          # Math utilities
│   │   └── utils/         # Helper functions
│   ├── renderer/          # Graphics pipeline
│   │   ├── shaders/       # GLSL shaders
│   │   ├── passes/        # Render passes
│   │   └── materials/     # PBR materials
│   ├── world/             # Voxel world
│   │   ├── chunks/        # Chunk management
│   │   ├── generation/    # Terrain generation
│   │   └── biomes/        # Biome definitions
│   ├── entities/          # Entity system
│   │   ├── ai/            # AI behaviors
│   │   └── components/    # Entity components
│   ├── workers/           # WebWorker scripts
│   └── assets/            # Textures, models
├── docs/                  # Documentation
└── tests/                 # Test suites
```

## 🛠️ Technology Stack

- **TypeScript** - Type-safe development
- **WebGL2** - Modern graphics API
- **Web Workers** - Parallel processing
- **glMatrix** - Vector math
- **Simplex Noise** - Terrain generation

## 🎮 Controls

| Key | Action |
|-----|--------|
| W/A/S/D | Movement |
| Space | Jump |
| Shift | Sprint |
| Mouse | Look around |
| Left Click | Break block |
| Right Click | Place block |
| E | Inventory |
| 1-9 | Hotbar selection |

## 📊 Performance Targets

- 60 FPS on mid-range hardware
- View distance: 16 chunks (256 blocks)
- Chunk generation: <50ms
- Memory usage: <512MB

## 🔧 Building

```bash
npm install
npm run dev
npm run build
```

## 📜 License

MIT License - See LICENSE file for details.
