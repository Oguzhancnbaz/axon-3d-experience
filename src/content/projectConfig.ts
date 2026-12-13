/**
 * MERKEZİ YARIŞMA & İÇERİK KONFİGÜRASYONU
 * OFF+BRAND (landonorris.com) × Buy a Neuron × Lusion Sessiz Lüks Nöro-Mimari
 * -------------------------------------------------------------------------
 * Tek monokrom karbon (#0E1012) + sıcak kağıt (#F2F1EC) + tek imza vurgu (#D2FF00) sistemi.
 */

export interface BrainRegionInfo {
  id: number
  code: string
  shortLabel: string
  name: string
  lobeTag: string
  frequencyHz: number
  bandLabel: string
  accentHex: string
  summary: string
  metrics: Array<{ label: string; value: string }>
  cameraYaw: number
  cameraPitch: number
  cameraDist: number
  focusCenter: [number, number, number]
}

export interface CapsuleProfile {
  id: 'gamma' | 'theta' | 'delta'
  code: string
  label: string
  band: string
  accentHex: string
  releaseSpeed: number
  dosageDensity: number
  note: string
}

export interface CapsuleStoryBeat {
  code: string
  align: 'left' | 'right'
  pose: string
  title: string
  subtitle: string
  body: string
  points: string[]
  metricLabel: string
  metricValue: string
}

export interface ArchitectureRow {
  code: string
  title: string
  tag: string
  metric: string
  detail: string
}

export const SITE_CONFIG = {
  brand: {
    name: 'AXON',
    systemCode: 'AXON-01',
    tagline: 'Klinik Nöroplastisite & Sinaptik Destek Biyoteknolojisi',
    qrUrl: '',
    qrCaption: 'Seri raporu ve mobil atlas',
  },

  nav: [
    { code: '01', label: 'Korteks', href: '#hero' },
    { code: '02', label: 'Etki Atlası', href: '#atlas' },
    { code: '03', label: 'AXON-01', href: '#capsule' },
    { code: '04', label: 'Bilim', href: '#manifesto' },
  ],

  hero: {
    indexTag: '001 / KLİNİK NÖROPLASTİSİTE · AXON LABS',
    lines: ['ZİHNİNİ', 'YENİDEN', 'ŞEKİLLENDİR.'],
    lead: 'Sinaptik bağlantıları güçlendiren ve öğrenme plastisitesini hücresel düzeyde destekleyen yeni nesil nöro-formülasyon. Etki alanlarını 3D beyin modeli üzerinde incele.',
    primaryCta: 'Etki Alanlarını İncele',
    secondaryCta: 'AXON-01 Formülü',
    bottomLeft: 'SÜRÜKLE: 360° İNCELEME · 1–5: BÖLGE SEÇİMİ',
    bottomRight: 'KAYDIRARAK KEŞFET ↓',
  },

  atlas: {
    indexTag: '002 / HEDEF BEYİN BÖLGELERİ',
    title: 'BEŞ BÖLGE, HEDEF ODAKLI ETKİ.',
    hint: 'AXON-01 aktif bileşenlerinin her beyin bölgesindeki sinaptik etkisini görmek için bir lob seç.',
    regions: [
      {
        id: 0,
        code: '01',
        shortLabel: 'Prefrontal',
        name: 'Prefrontal Korteks',
        lobeTag: 'ÖN LOB · YÜRÜTÜCÜ ODAK',
        frequencyHz: 40,
        bandLabel: '40 HZ GAMMA',
        accentHex: '#D2FF00',
        summary:
          'Karar alma, derin odak ve çalışma belleğinin komuta merkezi. Yüksek frekanslı gamma senkronizasyonu kortikal gürültüyü süzerek kesintisiz dikkat penceresi açar.',
        metrics: [
          { label: 'İLETİM GECİKMESİ', value: '3.2 ms' },
          { label: 'GAMMA SENKRON', value: '%96.4' },
          { label: 'AKTİF SİNAPS', value: '4.8K' },
        ],
        cameraYaw: 0.56,
        cameraPitch: 0.14,
        cameraDist: 5.5,
        focusCenter: [0.0, 0.28, 1.14],
      },
      {
        id: 1,
        code: '02',
        shortLabel: 'Hipokampus',
        name: 'Hipokampus & Derin Bellek',
        lobeTag: 'MEDİAL TEMPORAL · KODLAMA',
        frequencyHz: 8,
        bandLabel: '8 HZ THETA',
        accentHex: '#F5B952',
        summary:
          'Kısa süreli veriyi kalıcı sinaptik köprülere dönüştüren nöroplastisite çekirdeği. BDNF ekspresyonu ve ritmik theta dalgaları yeni dendritik dallanmayı hızlandırır.',
        metrics: [
          { label: 'PLASTİSİTE ARTIŞI', value: '+42%' },
          { label: 'BDNF İNDEKSİ', value: '1.84×' },
          { label: 'KODLAMA HIZI', value: '18 dk' },
        ],
        cameraYaw: -0.92,
        cameraPitch: -0.06,
        cameraDist: 5.25,
        focusCenter: [0.68, -0.18, 0.12],
      },
      {
        id: 2,
        code: '03',
        shortLabel: 'Parietal',
        name: 'Parietal & Motor Korteks',
        lobeTag: 'ÜST KORTEKS · MEKANSAL AKIŞ',
        frequencyHz: 20,
        bandLabel: '20 HZ BETA',
        accentHex: '#5EEAD4',
        summary:
          'Duyusal entegrasyon, çoklu görev koordinasyonu ve hızla değişen uyaranlara refleksif adaptasyon. İki yarımküre arasındaki korpus kallozum trafiğini dengeler.',
        metrics: [
          { label: 'ÇAPRAZ İLETİM', value: '120 m/s' },
          { label: 'AKIŞ TUTARLILIĞI', value: '%94.1' },
          { label: 'AKSON YOLU', value: '440+' },
        ],
        cameraYaw: 0.15,
        cameraPitch: 0.62,
        cameraDist: 5.4,
        focusCenter: [0.0, 0.96, -0.12],
      },
      {
        id: 3,
        code: '04',
        shortLabel: 'Limbik',
        name: 'Limbik & Duygusal Denge',
        lobeTag: 'AMİGDALA HATTI · STRES FİLTRESİ',
        frequencyHz: 10,
        bandLabel: '10 HZ ALPHA',
        accentHex: '#C4B5FD',
        summary:
          'Yüksek baskı ve zaman kısıtı altında aşırı kortizol ateşlenmesini sönümleyen denge devresi. Zihni yüksek performans ile sakin berraklık arasındaki ideal eşikte tutar.',
        metrics: [
          { label: 'GÜRÜLTÜ FİLTRESİ', value: '-38 dB' },
          { label: 'ALPHA DENGESİ', value: '%91.8' },
          { label: 'TOPARLANMA', value: '4.5 sn' },
        ],
        cameraYaw: 1.12,
        cameraPitch: -0.08,
        cameraDist: 5.3,
        focusCenter: [-0.72, -0.14, 0.16],
      },
      {
        id: 4,
        code: '05',
        shortLabel: 'Serebellum',
        name: 'Serebellum & Oksipital',
        lobeTag: 'ARKA LOB · GÖRSEL ZAMANLAMA',
        frequencyHz: 14,
        bandLabel: '14 HZ SMR',
        accentHex: '#7DD3FC',
        summary:
          'Milisaniye hassasiyetinde görsel-uzamsal işleme ve bilişsel ritim senkronizasyonu. Uzun oturumlarda mental yorgunluğu geciktiren otonom dengeleyici.',
        metrics: [
          { label: 'ZAMAN HASSASİYETİ', value: '0.8 ms' },
          { label: 'PLATO SÜRESİ', value: '6.0 sa' },
          { label: 'SENKRON ORANI', value: '%98.2' },
        ],
        cameraYaw: 2.55,
        cameraPitch: -0.12,
        cameraDist: 5.6,
        focusCenter: [0.0, -0.52, -1.08],
      },
    ] satisfies BrainRegionInfo[],
  },

  capsule: {
    indexTag: '003 / KLİNİK FORMÜLASYON · AXON-01',
    title: 'ÇİFT FAZLI NÖRO-KAPSÜL.',
    lead: 'Kan-beyin bariyerini yüksek biyoyararlanımla aşmak üzere geliştirilen AXON-01, iki aşamalı mikro-küre salınımıyla gün boyu dengeli bilişsel destek sunar.',
    profiles: [
      {
        id: 'gamma',
        code: 'G-40',
        label: '40 Hz Gamma · Odak',
        band: '40 Hz',
        accentHex: '#D2FF00',
        releaseSpeed: 1.25,
        dosageDensity: 1.15,
        note: 'Yüksek yoğunluklu odak ve yürütücü berraklık fazı.',
      },
      {
        id: 'theta',
        code: 'T-08',
        label: '8 Hz Theta · Hafıza',
        band: '8 Hz',
        accentHex: '#F5B952',
        releaseSpeed: 0.9,
        dosageDensity: 1.0,
        note: 'Hipokampal kodlama ve dendritik plastisite fazı.',
      },
      {
        id: 'delta',
        code: 'D-02',
        label: '2 Hz Delta · Onarım',
        band: '2 Hz',
        accentHex: '#C4B5FD',
        releaseSpeed: 0.62,
        dosageDensity: 0.85,
        note: 'Kortikal dinlenme ve gece yenilenme fazı.',
      },
    ] satisfies CapsuleProfile[],
    beats: [
      {
        code: '01',
        align: 'left',
        pose: 'MİKRO-ENKAPSÜLASYON · KORUYUCU HAZNE',
        title: '140 AKTİF MİKRO-KÜRE',
        subtitle: 'Sıfır oksidasyon, üç fazlı hücresel koruma.',
        body: 'Sıradan toz takviyelerin aksine Sitikolin, L-Teanin ve BDNF öncülleri, oksijenle temas etmeden üç yoğunluk katmanında stabilize edilerek korunur.',
        points: [
          'Hızlı faz · 18 dakikada zihinsel berraklık eşiği',
          'Plastisite fazı · BDNF ve sinaptik köprü desteği',
          'Plato fazı · 6 saat boyunca dalgalanmasız odak dengesi',
        ],
        metricLabel: 'BİYOYARARLANIM',
        metricValue: '%94.2',
      },
      {
        code: '02',
        align: 'right',
        pose: 'ÇİFT FAZLI SALINIM · İÇ MEKANİZMA',
        title: 'KADEMELİ BİYOLOJİK SALINIM',
        subtitle: 'Kapsülü çevirerek iç taşıyıcı yapıyı incele.',
        body: 'İlk salınım katmanı hızlı dikkat penceresini açarken, pH-duyarlı iç taşıyıcı çekirdek ikinci fazı zamana yayarak kafein çarpıntısı ve ani düşüşü önler.',
        points: [
          'Kafein çarpıntısı veya ani enerji çöküşü oluşturmaz',
          'pH-duyarlı kademeli bağırsak emilim kinetiği',
          'Kesintisiz 6 saatlik dengeli plazma konsantrasyonu',
        ],
        metricLabel: 'SALINIM PENCERESİ',
        metricValue: '6.0 SAAT',
      },
      {
        code: '03',
        align: 'left',
        pose: 'KLİNİK KALİBRASYON · SAFLIK',
        title: 'MİKROGRAM HASSASİYETİ',
        subtitle: 'Sıfır dolgu maddesi, tam parti izlenebilirliği.',
        body: 'Her üretim serisi bağımsız laboratuvar spektrometrisi ile doğrulanır; sentetik boya veya koruyucu içermez ve QR seri koduyla klinik analiz raporuna bağlanır.',
        points: [
          'GMP ve ISO 22000 klinik üretim standartları',
          'Bağımsız üçüncü parti ağır metal ve saflık testi',
          'Tek QR taramasıyla canlı parti analiz sertifikası',
        ],
        metricLabel: 'KLİNİK SAFLIK',
        metricValue: '%99.9',
      },
    ] satisfies CapsuleStoryBeat[],
  },

  manifesto: {
    indexTag: '004 / BİLİMSEL ZEMİN & KLİNİK İLKELER',
    headline: 'SİNAPSLARI GÜÇLENDİR. ZİHNİNİ YENİDEN KUR.',
    lead: 'Geçici uyarıcılar yerine sinaptik yeniden yapılanmayı hücresel düzeyde destekleyen dört klinik formülasyon ilkesi.',
    rows: [
      {
        code: '01',
        title: 'SEÇİCİ SİNAPTİK FİLTRE',
        tag: 'PREFRONTAL · 40 HZ',
        metric: '3.2 ms',
        detail:
          'Arka plan uyaranlarını bastırıp yüksek öncelikli bilişsel ağların eşzamanlı ateşlenmesini hızlandırır.',
      },
      {
        code: '02',
        title: 'ÇİFT FAZLI ZAMANLI SALINIM',
        tag: 'HİPOKAMPUS · 6 SAAT',
        metric: '%94.2',
        detail:
          'İlk 18 dakikada başlayan keskin odak fazı, ani düşüş yaşamadan 6 saatlik dengeli platoya bağlanır.',
      },
      {
        code: '03',
        title: 'NÖROPLASTİSİTE DÖNGÜSÜ',
        tag: 'BDNF · DENDRİTİK AĞ',
        metric: '+42%',
        detail:
          'Tekrarlı odak oturumlarında yeni sinaptik bağlantıların yapısal olarak güçlenmesini destekler.',
      },
      {
        code: '04',
        title: 'SIFIR GÜRÜLTÜLÜ FORMÜL',
        tag: 'KLİNİK SAFLIK · AXON-01',
        metric: '%99.9',
        detail:
          'Sentetik boya ve gereksiz dolgu maddesi olmadan mikrogram seviyesinde kalibre edilmiş saf bileşenler.',
      },
    ] satisfies ArchitectureRow[],
  },

  finale: {
    indexTag: '005 / KLİNİK ERİŞİM & SERİ DOĞRULAMA',
    lines: ['ZİHNİNİ', 'GÜÇLENDİR,', 'SINIRINI AŞ.'],
    lead: 'Telefon kameranla QR kodu tarayarak AXON-01 parti analiz raporunu ve etkileşimli etki atlasını mobilde incele.',
    primaryCta: 'Başa Dön ↑',
    copyCta: 'Bağlantıyı Kopyala',
    copiedLabel: 'Kopyalandı ✓',
    footerLeft: 'AXON LABS · NÖROPLASTİSİTE BİYOTEKNOLOJİSİ',
    footerRight: '2026 // GMP & KLİNİK ARAŞTIRMA',
  },
} as const
