# Proje Kuralları ve Yığın Kilidi (AGENTS.md)

## 1. İzole Skill Kullanımı
- Bu projede **yalnızca proje içi** (`.agents/skills` ve varsa `.agent/skills`) skill'leri kullan; diğer tüm global skill'leri (`~/.gemini/` vb.) yoksay.

## 2. Yığın Kilidi (Stack Lock)
- **Build & UI:** Vite + React 19 + TypeScript + Tailwind CSS v4 (`@tailwindcss/vite`)
- **3D & Post-processing:** `three@0.187.0` + `postprocessing@6.39.6`
- **Animasyon & Scroll & RAF:** `gsap@3.15.1` + `lenis@1.3.30` + `tempus@1.0.0`

## 3. Döngü, Scroll ve Yasaklar
- **Tek `requestAnimationFrame` döngüsü:** Tüm render, animasyon ve Lenis/GSAP güncellemeleri **Tempus v1** (`{ time, deltaTime }`) üzerinden tek bir RAF döngüsünde çalıştırılmalıdır.
- **Yasaklar:** `framer-motion` (veya `motion`) kullanımı ve CSS `scroll-behavior: smooth` kesinlikle yasaktır.

## 4. WebGL / Three.js Performans ve Yaşam Döngüsü Zorunlulukları
- **DPR Sınırı:** Mobil cihazlarda `devicePixelRatio <= 1.35`, masaüstünde `<= 1.75` olarak sınırlandırılmalıdır.
- **Draw Call Bütçesi:** Sahne başına `draw call <= 100` tutulmalıdır.
- **Zorunlu Yaşam Döngüsü:** `renderer.compileAsync(...)` kullanımı, `webglcontextlost` (ve context restore) olaylarının ele alınması ve unmount/temizlikte tüm geometry, material, texture, composer/pass ve renderer kaynakları için `.dispose()` çağrısı zorunludur.
