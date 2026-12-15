# AXON-01 — İnteraktif 3D Nöroplastisite Web Deneyimi

**AXON-01**, nöroplastisiteyi destekleyen kurgusal bir çift fazlı takviye konsepti için geliştirilmiş, tamamen tarayıcı içinde **kodla üretilen** interaktif bir 3D web deneyimidir.

Bu projede dışarıdan indirilmiş hiçbir 3D model dosyası (`.glb` / `.gltf`), hazır animasyon veya arka plan videosu bulunmaz. Ekranda gördüğünüz nöron bulutu, kan-beyin bariyeri tüneli, içinde sıvı çalkalanan kapsül ve 3D tipografi **gerçek zamanlı matematik ve WebGL shader kodlarıyla** çizilir.

### Canlı Önizleme

- **Vercel:** https://axon-3d-experience.vercel.app
- **AWS Amplify:** https://axon-dist-amplify.amplify.app

![AXON-01 — 3D Beyin ve Nöro-Formülasyon Önizlemesi](./public/og-image.png)

---

## Proje Ne Anlatıyor?

Standart ürün tanıtım siteleri genellikle statik görseller ve metin bloklarından oluşur. **AXON-01** ise ziyaretçiyi bir takviyenin vücuttaki yolculuğuna doğrudan ortak eder: önce sinaptik aralıktan ve kan-beyin bariyerinden geçersiniz, ardından 3D beyin üzerinde etki bölgelerini incelersiniz, sonra kapsülün katmanlarını parçalayarak içindeki sıvı ve mikro-küreleri 360° çevirip dozaj planlayıcısıyla 6 saatlik etki eğrisini canlı olarak test edersiniz.

> **Not:** *AXON Laboratories* ve *AXON-01* kurgusal bir ürün ve arayüz tasarım konseptidir; tıbbi tavsiye veya gerçek bir sağlık ürünü iddiası taşımaz.

---

## 5 Bölümde Deneyim Akışı

| Bölüm | Neler Göreceksiniz? |
| :--- | :--- |
| **1. Beyin İçi Açılış Yürüyüşü** | Sayfa 4 perdeli bir birinci şahıs yürüyüşüyle açılır: *Sinaptik aralık (20 nm)* → *Sitikolin ve lipozom taşıyıcılar* → *Kan-beyin bariyeri geçidi* → *Piramidal nöronlu korteks tüneli*. İlerleme hızı tamamen sizin elinizdedir; dilerseniz sağ üstten **Girişi geç** diyerek doğrudan ana ekrana atlayabilirsiniz. |
| **2. 3D Beyin Atlası (`#atlas`)** | 20.000 parçacık ve 440 akson fiberinden oluşan anatomik 3D beyin modeli. *Prefrontal, Hipokampus, Parietal, Limbik* ve *Serebellum* bölgelerinden birini seçtiğinizde kamera yumuşakça o bölgeye odaklanır, canlı EEG dalga çizimi ve bölgeye özel bileşen verileri güncellenir. |
| **3. Çift Fazlı `Duocap®` 3D Kapsül (`#capsule`)** | Aşağı kaydırdıkça 3 aşamada açılan ve elle 360° döndürülebilen enterik kapsül. İçindeki buzlu cam ampulde eğime göre fiziksel olarak çalkalanan kehribar lipit sıvısı, 360 mikro-küre ve seçili beyin bölgesi / salınım fazına (*Faz I, Faz II, Onarım*) göre şekil değiştiren 3D eliptik parçacık yörüngeleri bulunur. |
| **4. Klinik Arşiv & Dozaj Planlayıcısı (`#manifesto`)** | Koyu obsidyen (`#0B0D0E`) arka plan, aşağı indikçe sıcak klinik arşiv kağıdına (`#F4F2EC`) dönüşür. 3D mürekkep noktalarından oluşan teknik başlıkların ardından, ekrana geldiğinizde önce eğriyi canlı çizen sonra alt alanını boyayan iki aşamalı etki süresi grafiği ve ISO 17025 Analiz Sertifikası (COA) penceresi açılır. |
| **5. Noktasal Sembol Kapanışı & Sonsuz Döngü** | Sayfa sonunda 20.000 parçacık seçiminize göre `?`, `X`, `Instagram` ve `Korteks` 3D formlarına dönüşür. Sıkça sorulan sorular, dinamik QR doğrulama kartı ve en alttan kaydırarak başa kesintisiz dönüş bu bölümde yer alır. |

---

## Siteyi Nasıl Gezersiniz? (Kontroller)

| Eylem | Masaüstü | Mobil / Dokunmatik |
| :--- | :--- | :--- |
| **Açılış yürüyüşünde ilerle / geri git** | Fare tekerleği, `W` / `S`, `↑` / `↓`, `Boşluk` veya **Basılı tut** butonu | Yukarı/aşağı kaydırma veya **Basılı tut** butonu |
| **Açılışı atla** | `Esc` tuşu veya **Girişi geç** butonu | **Girişi geç** butonu |
| **3D beyin ve kapsülü çevir** | Model üzerinde basılı tutup sürükle | Parmağınla sürükle |
| **Kamera açısını değiştir** | `C` tuşu (*Birinci şahıs / Geniş lens / Yörünge* ve *Klinik / Makro / Üst kesit*) | Alt çubuktaki kamera butonları |
| **Beyin bölgesi seç** | `1–5` rakam tuşları, `←` / `→` okları veya model üzerindeki pinler | Alt bölge seçici veya model pinleri |
| **Hareket azaltma** | Sayfa altındaki **Hareket: Açık / Sakin** anahtarı | Sayfa altındaki **Hareket: Açık / Sakin** anahtarı |

---

## Teknik Altyapı ve Mühendislik Kararları

Projenin hem masaüstünde hem de mobil cihazlarda akıcı çalışması için her katman belirli performans sınırları içinde tasarlanmıştır:

| Katman | Kullanılan Teknolojiler |
| :--- | :--- |
| **Arayüz & Derleme** | Vite 8 · React 19 · TypeScript · Tailwind CSS v4 |
| **3D Grafik & Efektler** | `three@0.187.0` · `postprocessing@6.39.6` · Özel GLSL Shader'lar |
| **Animasyon & Kaydırma** | `gsap@3.15.1` (ScrollTrigger) · `lenis@1.3.30` · `tempus@1.0.0` |
| **Tipografi (Yerel Fontlar)** | `Newsreader` (başlık) · `IBM Plex Sans` (arayüz) · `IBM Plex Mono` (klinik veriler) |
| **Kod Kalitesi** | `oxlint` · TypeScript strict derleme |

### Öne Çıkan Performans ve Uyumluluk Önlemleri
- **Tek Animasyon Döngüsü:** Tüm 3D çizimler, Lenis yumuşak kaydırma ve GSAP zaman çizelgeleri `Tempus v1` üzerinden tek bir `requestAnimationFrame` döngüsünde senkron çalışır (`framer-motion` ve CSS `scroll-behavior: smooth` kullanılmaz).
- **Düşük Çizim Maliyeti:** Tüm prosedürel 3D sahneler toplamda `<= 39` draw call ile çalışır (bütçe sınırı: `100`).
- **Ekrana Göre Çözünürlük Sınırı:** GPU yükünü dengede tutmak için `devicePixelRatio` mobilde `<= 1.35`, masaüstünde `<= 1.75` ile sınırlandırılmıştır.
- **iOS Safari & Apple Metal Kararlılığı:** Tüm özel shader'lar Apple Metal'in negatif tabanlı `pow()` `NaN` hatalarına karşı korunmuştur; mobilde hafifletilmiş 8-bit bloom hattı, `100lvh` sabit tuval kilidi ve araç çubuğu sıçramalarını filtreleyen yeniden boyutlandırma mantığı kullanılır.
- **Temiz Bellek Yönetimi:** `renderer.compileAsync(...)` ile ilk kare öncesi shader derlemesi, `webglcontextlost / restored` kurtarma akışı ve bileşen kapanışında tüm geometri, materyal, doku ve post-processing kaynakları için eksiksiz `.dispose()` temizliği uygulanır.

---

## Klasör Yapısı

```text
src/
├── content/
│   └── projectConfig.ts      # Tüm metinler, 5 beyin bölgesi, kapsül fazları ve SSS verileri
├── engine/
│   ├── ticker.ts             # Tekil Tempus v1 RAF döngüsü
│   └── motion.ts             # Lenis + GSAP ScrollTrigger entegrasyonu
├── scene/
│   ├── OpticalGlassStage.ts  # Ana WebGL sahne ve kamera orkestrasyonu
│   ├── synapticPrologueRig.ts# 4 perdeli birinci şahıs yürüyüş ve korteks tüneli
│   ├── molecularChamberRig.ts# Sitikolin, lipozom ve Kan-Beyin Bariyeri geçidi
│   ├── neuralCortexRig.ts    # 20.000 nöronluk beyin + eliptik yörünge parçacıkları
│   ├── capsuleGeometry.ts    # Sıvı çekirdekli ve 360 mikro-küreli Duocap® 3D kapsül
│   ├── manifestoInkWordsRig.ts# Kağıt bölümündeki 3D nokta tipografisi
│   ├── symbolPointClouds.ts  # Kapanış ?, X, Instagram 3D parçacık heykelleri
│   └── topographicField.ts   # Arka plan topografik yükselti katmanı
├── sections/                 # Hero, Atlas, Kapsül, Manifesto, Finale ve üst menü
└── components/               # Canlı EEG, Dozaj Simülatörü, COA penceresi, QR ve pinler
```

> **Hızlı Özelleştirme:** Projeyi farklı bir konu veya ürün için uyarlamak isterseniz yalnızca [`src/content/projectConfig.ts`](src/content/projectConfig.ts) dosyasındaki metinleri, bölge verilerini ve soruları düzenlemeniz yeterlidir.

---

## Yerel Kurulum ve Çalıştırma

Bilgisayarınızda **Node.js 20+** kurulu olması yeterlidir.

```bash
# 1. Depoyu klonlayın
git clone https://github.com/Oguzhancnbaz/axon-3d-experience.git
cd axon-3d-experience

# 2. Bağımlılıkları yükleyin
npm install

# 3. Geliştirme sunucusunu başlatın
npm run dev
```

Tarayıcıda genellikle `http://localhost:5173` adresinden açılır.

### Diğer Komutlar

```bash
npm run lint     # Oxlint ile statik kod denetimi
npm run build    # TypeScript kontrolü + üretim (dist/) derlemesi
npm run preview  # Üretim derlemesini yerelde önizleme
```
