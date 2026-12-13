/**
 * MERKEZİ YARIŞMA & İÇERİK KONFİGÜRASYONU (Premotio × Lusion Optik Cam Mimarisi)
 * ------------------------------------------------------------------------------
 * Yarışma konusu açıklandığında yalnızca bu dosyadaki başlık, adım ve kapsül
 * metinlerini güncelleyerek tüm 5 perdelik deneyimi 30 saniyede uyarlayabilirsin.
 */

export interface MechanismStep {
  code: string
  title: string
  body: string
  metric: string
}

export interface CapsuleStoryBeat {
  code: string
  align: 'left' | 'right'
  pose: string
  title: string
  accentWord: string
  body: string
  points: string[]
  metricLabel: string
  metricValue: string
}

export const SITE_CONFIG = {
  brand: {
    name: 'axon',
    tagline: 'Optik nöroplastisite & moleküler mimari',
    qrUrl: '',
    qrCaption: 'Deneyimi mobilde aç',
  },

  nav: [
    { label: 'Mekanizma', href: '#mechanism' },
    { label: 'Plazma 3D', href: '#optics' },
    { label: 'Kinetik', href: '#physics' },
    { label: 'Kapsül', href: '#capsule' },
  ],

  hero: {
    eyebrow: 'AXON-01 · %100 Saf Kod 3D Nöro-Mimari',
    line1: 'Düşünce',
    line2Prefix: 'artık',
    line2Paren: '(canlı)',
    lead: 'Sıfır statik görsel. Soldaki 3D optik cam sinapsı fareyle tutup çevirebilir, imleci plazma arklarına yaklaştırabilir veya tıklayarak nörotransmitter fırtınası başlatabilirsin.',
    primaryCta: 'Mekanizmayı izle',
    secondaryCta: 'Fizik alanına atla',
  },

  mechanism: {
    eyebrow: 'Nasıl çalışır',
    title: 'Bağlantıdan',
    titleMuted: '(kalıcılığa)',
    steps: [
      {
        code: '01',
        title: 'Sinaptik eşik',
        body: 'Kortikal gürültü süzülür; yalnızca yüksek öncelikli odak bağlantıları eşzamanlı olarak ateşlenir.',
        metric: '3.8 ms',
      },
      {
        code: '02',
        title: 'Optik iletim',
        body: 'Askıda tutulan 140 biyo-aktif mikro-kürecik sinaptik aralığı gecikmesiz geçerek reseptörleri uyarır.',
        metric: '%94.2',
      },
      {
        code: '03',
        title: 'Kalıcı plastisite',
        body: 'Tekrarlanan düşük gürültülü uyaran, yeni dentritik köprüleri yapısal olarak güçlendirir.',
        metric: '6.0 saat',
      },
    ] satisfies MechanismStep[],
  },

  optics: {
    eyebrow: 'Gerçek zamanlı 3D plazma & zaman kontrolü',
    titleLine1: 'Sinapsı',
    titleParen: '(yönet ve)',
    titleEnd: 'döndür',
    hint: '3D cam sinapsı sürükleyip çevir, tıklayarak enerji darbesi ateşle ya da Ağır Çekim modunda zamanı dondur.',
  },

  physics: {
    eyebrow: '44-cisimli gerçek zamanlı 3D fizik',
    titleLine1: 'Kinetik',
    titleParen: '(çarpışma)',
    titleEnd: 'alanı',
    hint: 'İmleci 3D cam küre ve mini-kapsüllerin içinden geçir, sahneye tıklayıp patlat ya da aşağıdan yerçekimini aç.',
  },

  capsule: {
    eyebrow: 'AXON-01 · 3D Biyo-Kapsül',
    title: 'Yazıları takip eden',
    titleParen: '(moleküler)',
    titleEnd: 'taşıyıcı',
    lead: 'Üç parçalı optik cam ve fırçalanmış titanyum tasarım. Aşağı kaydırdıkça kapsül açılır, döner ve yüzey temasını anlık değiştirir.',
    beats: [
      {
        code: '01',
        align: 'left',
        pose: 'Tam kapalı · Optik cam hazne',
        title: '140 askıda',
        accentWord: '(mikro-küre)',
        body: 'Sıradan toz kapsüllerin aksine etken bileşenler oksijenle temas etmeyen şeffaf optik cam içinde üç fazda askıda korunur.',
        points: [
          'Buz-siyan faz — hızlı zihinsel berraklık',
          'Şampanya-altın faz — BDNF plastisite desteği',
          'Kristal platin faz — 6 saat dalgalanmasız plato',
        ],
        metricLabel: 'Biyoyararlanım',
        metricValue: '%94.2',
      },
      {
        code: '02',
        align: 'right',
        pose: 'Patlatılmış CAD · Çift fazlı açılım',
        title: 'Havada ayrılan',
        accentWord: '(üç katman)',
        body: 'Üst optik cam kubbe ilk 18 dakikada odak fazını bırakırken, anodize titanyum mühür iç sarmal çekirdeği ikinci aşamaya saklar.',
        points: [
          'Ani çarpıntı veya enerji çöküşü oluşturmaz',
          'Çift sarmal iç taşıyıcı mekanizma',
          'Hassas pH-duyarlı zamanlı salınım',
        ],
        metricLabel: 'Salınım penceresi',
        metricValue: '6.0 saat',
      },
      {
        code: '03',
        align: 'left',
        pose: 'Mühürlü · Klinik doz standardı',
        title: 'Mikrogram',
        accentWord: '(hassasiyeti)',
        body: 'Her bir kapsül bağımsız laboratuvar kalibrasyonuyla mühürlenir; sıfır sentetik boya, tam izlenebilir biyoteknoloji standardı.',
        points: [
          'Hava sızdırmaz fırçalanmış titanyum kilit',
          'Klinik doğrulamalı saflık sertifikası',
          'Anlık mobil doğrulama ve QR izlenebilirlik',
        ],
        metricLabel: 'Saflık endeksi',
        metricValue: '%99.9',
      },
    ] satisfies CapsuleStoryBeat[],
  },

  finale: {
    eyebrow: 'AXON-01 · Lansman',
    line1: 'Zihnini',
    paren: '(yeni)',
    line2: 'çağa aç.',
    lead: 'Telefon kameranla QR kodu okutarak deneyimi mobilde açabilir veya başa dönüp tüm optik geçişleri yeniden izleyebilirsin.',
    primaryCta: 'Başa dön',
    copyCta: 'Bağlantıyı kopyala',
    copiedLabel: 'Kopyalandı',
    footerLeft: 'axon — optik nöroplastisite',
    footerRight: '2026',
  },
} as const
