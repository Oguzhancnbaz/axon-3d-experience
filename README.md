https://axon-3d-experience.vercel.app
https://axon-dist-amplify.amplify.app

# AXON-01 — 20K 3D Anatomik Beyin & Sessiz Lüks Nöro-Mimari

Sıfır statik görsel, sıfır `.glb` bağımlılığı ve sıfır ses/tıklama efekti gürültüsü olmadan; **OFF+BRAND (`landonorris.com`)** monokrom karbon + sıcak galeri kağıdı + tek spot volt (`#D2FF00`) tasarım dilini **20.000 GPU nöronlu 3D anatomik beyin** ve **patlatılmış CAD 3D biyo-kapsül** ile birleştiren etkileşimli web deneyimi.

## Öne Çıkanlar
- **Nöro-Topografik Kontur Sahnesi (`src/scene/topographicField.ts`):** Mat karbon (`#0E1012`) ve sıcak galeri kağıdı (`#F2F1EC`) yüzeylerinde GPU üzerinde akan ultra-ince topografik yükselti çizgileri + 3D odak nesnesini fiziksel olarak takip eden stüdyo ışığı.
- **20.000 Platin-Grafit Nöronlu 3D Anatomik Beyin (`src/scene/neuralCortexRig.ts`):** İki yarımküre, orta hat yarığı, kortikal kıvrımlar (*gyri/sulci*), serebellum ve beyin sapı; 440 yüzey-saran akson fiberi ve seçili lobda `#D2FF00` Volt vurgusu.
- **5 Bölgeli İnteraktif Beyin Atlası (`#atlas`):** Beyin üstündeki canlı 3D pinlerden, alt çubuktan veya `1–5` / `← →` tuşlarından lob seçildiğinde kamera pürüzsüzce o loba kilitlenir; canlı **EEG osiloskopu** ve kalibrasyon hızı güncellenir.
- **CNC 3D Biyo-Kapsül (`src/scene/capsuleGeometry.ts`):** Karbon-titanyum + optik cam kubbe + 140 askıda mikro-küre; kaydırmayla 3 katmana ayrılır, 360° tutulup çevrilebilir.
- **30 Saniyede Konu Uyarlama:** Tüm metinler, bölge verileri ve QR URL’si tek dosyadadır: `src/content/projectConfig.ts`.

## Teknik Yığın
- **UI & Build:** Vite + React 19 + TypeScript + Tailwind CSS v4
- **3D & Post-Processing:** `three@0.187.0` + `postprocessing@6.39.6` (~16 draw call, DPR sınırları ve eksiksiz `.dispose()`)
- **Hareket & Tek RAF:** `gsap@3.15.1` + `lenis@1.3.30` + `tempus@1.0.0` (tek `requestAnimationFrame` döngüsü)

## Çalıştırma
```bash
npm install
npm run dev      # Canlı geliştirme sunucusu
npm run lint     # Oxlint denetimi
npm run build    # TypeScript + üretim derlemesi
npm run preview  # Üretim önizlemesi
```
