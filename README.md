# axon — %100 Saf Kod 3D Optik Sinaps & Fizik Deneyimi

Sıfır statik PNG/JPG görsel veya harici `.glb` modeli kullanmadan, tamamen prosedürel Three.js + özel GLSL shader ve gerçek zamanlı 3D fizik motoruyla kurulmuş etkileşimli web deneyimi.

## Öne Çıkanlar
- **Prosedürel 3D Optik Cam Sinaps (`src/scene/glassSynapseRig.ts`):** `LatheGeometry` kristal sinaps çanları, dallanan cam dendritler, fareye manyetik bükülen 14 plazma arkı, 64 fiziksel yaylı kesecik ve `Denge / Fırtına / Rezonans / Ağır Çekim (0.16x)` modları.
- **44-Cisimli Gerçek Zamanlı 3D Fizik Havuzu (`src/scene/physicsSwarm.ts`):** Küre-küre elastik çarpışma, imleç itme/savurma alanı ve `Mıknatıs / Sıfır Yerçekimi / Yerçekimi` modları.
- **Patlatılmış CAD 3D Biyo-Kapsül (`src/scene/capsuleGeometry.ts`):** CNC oluklu anodize titanyum + optik cam kubbe, tut-savur açısal momentumu, imlece fiziksel tepki veren 140 mikro-kürecik ve `İnci / Obsidyen / Safir` canlı stüdyo yüzeyleri.
- **Tek Dünya Geçiş Sistemi (`src/App.tsx`):** Kaydırmaya bağlı eşzamanlı arka plan, metin mürekkebi, cam navigasyon ve anlatısal 3D sahne devirleri.
- **30 Saniyede Konu Uyarlama:** Tüm başlıklar ve içerikler tek dosyadan yönetilir: `src/content/projectConfig.ts`.

## Teknik Yığın
- **UI & Build:** Vite + React 19 + TypeScript + Tailwind CSS v4
- **3D & Shader:** `three@0.187.0` + `postprocessing@6.39.6`
- **Hareket & Tek RAF:** `gsap@3.15.1` + `lenis@1.3.30` + `tempus@1.0.0` (tek `requestAnimationFrame` döngüsü)

## Çalıştırma
```bash
npm install
npm run dev      # Canlı geliştirme sunucusu
npm run lint     # Oxlint denetimi
npm run build    # TypeScript + üretim derlemesi
npm run preview  # Üretim önizlemesi
```
