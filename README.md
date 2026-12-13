# AXON-01 — 18K 3D Anatomik Beyin & İnteraktif Nöro-Mimari

Sıfır statik PNG/JPG görsel veya harici `.glb` modeli kullanmadan; **Active Theory** (Hydra WebGL post-processing), **Buy a Neuron** (5 bölgeli etkileşimli 3D beyin atlası) ve **Lusion** (editoryal kontrast) yaklaşımlarını tek bir saf kod motorunda birleştiren etkileşimli web deneyimi.

## Öne Çıkanlar
- **18.000 GPU GLSL Nöronlu 3D Anatomik Beyin (`src/scene/neuralCortexRig.ts`):** İki yarımküre, kortikal kıvrımlar (gyri/sulci), serebellum ve beyin sapı; 380 adet gezen ışık darbeli akson fiberi, fare manyetik girdabı ve tıklamada 3D küresel şok dalgası.
- **İnteraktif 5 Bölgeli Beyin Atlası (`#atlas`):** Prefrontal, Hipokampus, Parietal, Limbik ve Serebellum seçildiğinde 3D kamera `THREE.MathUtils.damp` ile doğrudan o loba kilitlenir, canlı **EEG osiloskop** (`src/components/NeuralOscilloscope.tsx`) ve uyarım hızı gerçek zamanlı güncellenir.
- **GPU Parçacık Morph → CNC 3D Biyo-Kapsül (`src/scene/capsuleGeometry.ts`):** 18.000 nöron eğimli kozmik bir halkaya dönüşürken anodize titanyum + optik cam 3D kapsül koyu Keynote ışıklandırmasında üç katmana ayrılır; `40 Hz Gamma / 8 Hz Theta / 2 Hz Delta` formülasyon profilleri canlı renk ve hız değiştirir.
- **Active Theory Post-Processing & FFT Ses (`src/scene/OpticalGlassStage.ts`, `src/engine/sound.ts`):** `postprocessing` `EffectComposer` (adaptif HDR Bloom, hız/şok/FFT Chromatic Aberration, analog film greni, ACES Filmic) ve Web Audio `AnalyserNode` FFT canlı görsel-işitsel senkronu (~17 draw call).
- **30 Saniyede Konu Uyarlama:** Tüm bölge metinleri, metrikler ve profiller tek dosyadadır: `src/content/projectConfig.ts`.

## Teknik Yığın
- **UI & Build:** Vite + React 19 + TypeScript + Tailwind CSS v4
- **3D & Post-Processing:** `three@0.187.0` + `postprocessing@6.39.6`
- **Hareket & Tek RAF:** `gsap@3.15.1` + `lenis@1.3.30` + `tempus@1.0.0` (tek `requestAnimationFrame` döngüsü)

## Çalıştırma
```bash
npm install
npm run dev      # Canlı geliştirme sunucusu
npm run lint     # Oxlint denetimi
npm run build    # TypeScript + üretim derlemesi
npm run preview  # Üretim önizlemesi
```
