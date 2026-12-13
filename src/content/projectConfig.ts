/**
 * MERKEZİ YARIŞMA & İÇERİK KONFİGÜRASYONU
 * Active Theory × Buy a Neuron × Lusion Hibrit 3D Nöro-Mimari
 * --------------------------------------------------------------------
 * Yarışma konusu değiştiğinde yalnızca bu dosyayı güncelleyerek tüm
 * 5 bölgeli 3D beyin atlasını, kapsül profillerini ve metinleri uyarlayabilirsin.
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
  secondaryHex: string
  summary: string
  metrics: Array<{ label: string; value: string }>
  /** 3D beyin uzayında kameranın odaklanacağı yörünge açısı (radyan) ve mesafe */
  cameraYaw: number
  cameraPitch: number
  cameraDist: number
  /** 3D beyin koordinatlarında bölge çekirdek merkezi */
  focusCenter: [number, number, number]
}

export interface CapsuleProfile {
  id: 'gamma' | 'theta' | 'delta'
  code: string
  label: string
  band: string
  accentHex: string
  secondaryHex: string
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
    systemCode: 'AXON-01 // CORTEX ENGINE',
    tagline: 'Nöroplastisite & Moleküler Sinaps Mimarisi',
    qrUrl: '',
    qrCaption: 'Deneyimi mobilde aç',
  },

  nav: [
    { code: '01', label: 'Korteks', href: '#hero' },
    { code: '02', label: 'Atlas', href: '#atlas' },
    { code: '03', label: 'Kapsül', href: '#capsule' },
    { code: '04', label: 'Mimari', href: '#manifesto' },
  ],

  hero: {
    indexTag: '[[ 001 ]] · NÖROPLASTİSİTE MİMARİSİ · AXON-01',
    lines: ['ZİHNİN', 'YENİDEN', 'HARİTASI.'],
    lead: 'Sinaptik yoğunluğu ve kortikal odaklanmayı gerçek zamanlı yeniden kuran yeni nesil nöro-mimari. Keşfetmek için 3D beyni döndür veya herhangi bir loba tıkla.',
    primaryCta: 'Nöral Atlası Aç',
    secondaryCta: 'Darbe Ateşle',
    bottomLeft: 'SÜRÜKLE: 360° YÖRÜNGE · TIKLA: SİNAPTİK ŞOK DALGASI',
    bottomRight: 'KAYDIRARAK KEŞFET ↓',
  },

  atlas: {
    indexTag: '[[ 002 ]] · İNTERAKTİF 3D BEYİN ATLASI',
    title: 'BEŞ BÖLGE, TEK AĞ.',
    hint: 'Bir bölge seçerek kamerayı doğrudan o loba kilitle, uyarım frekansını artır ve 18.000 nöronun anlık tepkisini izle.',
    regions: [
      {
        id: 0,
        code: '01',
        shortLabel: 'Prefrontal',
        name: 'Prefrontal Korteks',
        lobeTag: 'ÖN LOB · YÜRÜTÜCÜ ODAK',
        frequencyHz: 40,
        bandLabel: '40 Hz GAMMA',
        accentHex: '#00E5FF',
        secondaryHex: '#63A4FF',
        summary:
          'Karar alma, derin odak ve çalışma belleğinin komuta merkezi. Yüksek frekanslı gamma senkronizasyonu kortikal gürültüyü bastırarak kesintisiz dikkat penceresi açar.',
        metrics: [
          { label: 'İLETİM GECİKMESİ', value: '3.2 ms' },
          { label: 'GAMMA SENKRON', value: '%96.4' },
          { label: 'AKTİF SİNAPS', value: '4.8K' },
        ],
        cameraYaw: 0.58,
        cameraPitch: 0.14,
        cameraDist: 5.5,
        focusCenter: [0.0, 0.28, 1.15],
      },
      {
        id: 1,
        code: '02',
        shortLabel: 'Hipokampus',
        name: 'Hipokampus & Derin Bellek',
        lobeTag: 'MEDİAL TEMPORAL · KODLAMA',
        frequencyHz: 8,
        bandLabel: '8 Hz THETA',
        accentHex: '#FFB84D',
        secondaryHex: '#FF7A45',
        summary:
          'Kısa süreli veriyi kalıcı sinaptik köprülere dönüştüren nöroplastisite çekirdeği. BDNF ekspresyonu ve ritmik theta dalgaları yeni dendritik dallanmayı hızlandırır.',
        metrics: [
          { label: 'PLASTİSİTE ARTIŞI', value: '+42%' },
          { label: 'BDNF İNDEKSİ', value: '1.84×' },
          { label: 'KODLAMA HIZI', value: '18 dk' },
        ],
        cameraYaw: -0.92,
        cameraPitch: -0.06,
        cameraDist: 5.2,
        focusCenter: [0.68, -0.18, 0.12],
      },
      {
        id: 2,
        code: '03',
        shortLabel: 'Parietal',
        name: 'Parietal & Motor Korteks',
        lobeTag: 'ÜST KORTEKS · MEKANSAL AKIŞ',
        frequencyHz: 20,
        bandLabel: '20 Hz BETA',
        accentHex: '#4CE8B8',
        secondaryHex: '#00C2FF',
        summary:
          'Duyusal entegrasyon, çoklu görev koordinasyonu ve hızla değişen uyaranlara refleksif adaptasyon. İki yarımküre arasındaki korpus kallozum trafiğini dengeler.',
        metrics: [
          { label: 'ÇAPRAZ İLETİM', value: '120 m/s' },
          { label: 'AKIŞ TUTARLILIĞI', value: '%94.1' },
          { label: 'AKSON YOLU', value: '380+' },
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
        bandLabel: '10 Hz ALPHA',
        accentHex: '#A78BFA',
        secondaryHex: '#38BDF8',
        summary:
          'Baskı ve zaman kısıtı altında aşırı kortizol ateşlenmesini sönümleyen denge devresi. Zihni yüksek uyarılma ile sakin berraklık arasındaki ideal eşikte tutar.',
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
        bandLabel: '14 Hz SMR',
        accentHex: '#38BDF8',
        secondaryHex: '#FFB84D',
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
    indexTag: '[[ 003 ]] · MOLEKÜLER TAŞIYICI · AXON-01',
    title: 'HASSASİYETLE MÜHÜRLENMİŞ.',
    lead: 'Sinaptik haritadan moleküler tasarıma. Anodize titanyum ve optik cam kubbe içinde askıda korunan 140 aktif mikro-küre, kaydırdıkça üç katmana ayrılır.',
    profiles: [
      {
        id: 'gamma',
        code: 'G-40',
        label: '40 Hz Gamma · Odak',
        band: '40 Hz',
        accentHex: '#00E5FF',
        secondaryHex: '#2F6BFF',
        releaseSpeed: 1.25,
        dosageDensity: 1.15,
        note: 'Yüksek yoğunluklu odak ve anlık yürütücü berraklık fazı.',
      },
      {
        id: 'theta',
        code: 'T-08',
        label: '8 Hz Theta · Hafıza',
        band: '8 Hz',
        accentHex: '#FFB84D',
        secondaryHex: '#FF7A45',
        releaseSpeed: 0.9,
        dosageDensity: 1.0,
        note: 'Hipokampal kodlama ve uzun süreli dendritik plastisite fazı.',
      },
      {
        id: 'delta',
        code: 'D-02',
        label: '2 Hz Delta · Onarım',
        band: '2 Hz',
        accentHex: '#A78BFA',
        secondaryHex: '#38BDF8',
        releaseSpeed: 0.62,
        dosageDensity: 0.85,
        note: 'Kortikal dinlenme, sinaptik temizlik ve gece yenilenme fazı.',
      },
    ] satisfies CapsuleProfile[],
    beats: [
      {
        code: '01',
        align: 'left',
        pose: 'KAPALI MÜHÜR · OPTİK CAM HAZNE',
        title: '140 ASKIDA MİKRO-KÜRE',
        subtitle: 'Sıfır oksidasyon, üç fazlı koruma.',
        body: 'Sıradan toz kapsüllerin aksine aktif nöro-bileşenler, şeffaf borosilikat kubbe içinde oksijenle temas etmeden üç yoğunluk katmanında askıda kalır.',
        points: [
          'Buz-siyan faz · 18 dakikada zihinsel berraklık eşiği',
          'Kehribar-altın faz · BDNF ve sinaptik köprü desteği',
          'Platin faz · 6 saat boyunca dalgalanmasız odak platosu',
        ],
        metricLabel: 'BİYOYARARLANIM',
        metricValue: '%94.2',
      },
      {
        code: '02',
        align: 'right',
        pose: 'PATLATILMIŞ CAD · ÇİFT SARMAL',
        title: 'HAVADA AYRILAN ÜÇ KATMAN',
        subtitle: 'Kapsülü tutup çevir, iç çekirdeği savur.',
        body: 'Üst optik cam kubbe ilk odak dalgasını serbest bırakırken, CNC işlenmiş anodize titanyum mühür çift sarmal iç taşıyıcıyı ikinci faza saklar.',
        points: [
          'Kafein çarpıntısı veya ani enerji çöküşü oluşturmaz',
          'pH-duyarlı kademeli salınım kinetiği',
          'Gerçek zamanlı 3D fiziksel mikro-küre dağılımı',
        ],
        metricLabel: 'SALINIM PENCERESİ',
        metricValue: '6.0 SAAT',
      },
      {
        code: '03',
        align: 'left',
        pose: 'KLİNİK KALİBRASYON · SAFLIK',
        title: 'MİKROGRAM HASSASİYETİ',
        subtitle: 'Sıfır dolgu maddesi, tam izlenebilirlik.',
        body: 'Her seri bağımsız spektrometri kalibrasyonuyla doğrulanır; laboratuvar standartlarında optik şeffaflık ve QR tabanlı dijital seri kimliği taşır.',
        points: [
          'Hava sızdırmaz fırçalanmış titanyum kilit yakası',
          'Bağımsız üçüncü parti saflık doğrulaması',
          'Mobil cihazdan tek taramayla canlı seri telemetrisi',
        ],
        metricLabel: 'SAFLIK ENDEKSİ',
        metricValue: '%99.9',
      },
    ] satisfies CapsuleStoryBeat[],
  },

  manifesto: {
    indexTag: '[[ 004 ]] · SİSTEM MİMARİSİ & BİLİMSEL ZEMİN',
    headline: 'KODLA ÇİZİLEN SİNAPSLAR. ÖLÇÜLEBİLİR BERRAKLIK.',
    lead: 'Gürültülü arayüzler yerine doğrudan insan zihninin mimarisine odaklanan dört mühendislik ilkesi.',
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
    indexTag: '[[ 005 ]] · LANSMAN & MOBİL DENEYİM',
    lines: ['ZİHNİNİ', 'YENİDEN', 'BAŞLAT.'],
    lead: 'Telefon kameranla QR kodu tarayarak etkileşimli 3D nöral atlası mobilde aç veya başa dönüp tüm korteksi yeniden keşfet.',
    primaryCta: 'Kortekse Dön ↑',
    copyCta: 'Bağlantıyı Kopyala',
    copiedLabel: 'Kopyalandı ✓',
    footerLeft: 'AXON-01 · NÖROPLASTİSİTE MİMARİSİ',
    footerRight: '2026 // LIVE WEBGL2',
  },
} as const
