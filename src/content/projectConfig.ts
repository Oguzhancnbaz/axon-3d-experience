/**
 * MERKEZİ KLİNİK İÇERİK & FORMÜLASYON VERİLERİ
 * AXON Laboratories — AXON-01 Çift Fazlı Oral Nöro-Formülasyon
 * -------------------------------------------------------------------------
 * Palet: Mineral Obsidyen (#0B0D0E) <-> Klinik Arşiv Kağıdı (#F4F2EC)
 * Vurgu: Botanik Adaçayı (#89B8A0 / #24553F) & Sıcak Amber (#D4AE74 / #8C6329)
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
    legalName: 'AXON Laboratories',
    systemCode: 'AXON-01',
    lotNumber: 'Lot AX26-04',
    verifyDisplayUrl: 'axonlabs.ch/coa/AX26-04',
    qrUrl: '',
    qrCaption: 'Parti analiz sertifikası ve mobil özet',
  },

  nav: [
    { code: '01', label: 'Genel Bakış', href: '#hero' },
    { code: '02', label: 'Etki Alanları', href: '#atlas' },
    { code: '03', label: 'Formülasyon', href: '#capsule' },
    { code: '04', label: 'Klinik Veriler', href: '#manifesto' },
  ],

  hero: {
    indexTag: 'AXON-01 · Çift fazlı oral nöro-formülasyon',
    lines: ['Uzun süreli odak,', 'uyarıcısız formülasyonla.'],
    lead: 'Sitikolin (250 mg), standardize Hericium erinaceus ekstresi (300 mg) ve L-Teanin (200 mg) içeren, uyarıcısız çift fazlı kapsül. Her parti bağımsız ISO 17025 laboratuvar analizlidir.',
    primaryCta: 'Etki alanlarını incele',
    secondaryCta: 'Bileşen ve analiz raporu',
    bottomLeft: 'Modeli döndürmek için sürükleyin',
    bottomRight: 'Aşağı kaydırın',
  },

  atlas: {
    indexTag: 'Kortikal farmakoloji',
    title: 'Beş anatomik bölge, hedefe yönelik biyoyararlanım.',
    hint: 'Etken maddelerin hedeflenen beyin bölgelerindeki biyokimyasal etki yolaklarını incelemek için bir bölge seçin.',
    regions: [
      {
        id: 0,
        code: '01',
        shortLabel: 'Prefrontal',
        name: 'Prefrontal Korteks',
        lobeTag: 'Ön lob · Yürütücü işlev ve çalışma belleği',
        frequencyHz: 40,
        bandLabel: '40 Hz Gamma',
        accentHex: '#89B8A0',
        summary:
          'Karar alma, dikkat sürdürme ve çalışma belleğinin ana merkezi. Sitikolin (CDP-Kolin), kan-beyin bariyerini geçerek fosfatidilkolin ve asetilkolin sentezine doğrudan substrat sağlar.',
        metrics: [
          { label: 'Aktif bileşen', value: 'Sitikolin 250 mg' },
          { label: 'Etki yolağı', value: 'Asetilkolin sentezi' },
          { label: 'Pik plazma', value: '45 dk' },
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
        name: 'Hipokampus',
        lobeTag: 'Medial temporal · Bellek konsolidasyonu',
        frequencyHz: 8,
        bandLabel: '8 Hz Theta',
        accentHex: '#D4AE74',
        summary:
          'Yeni bilginin uzun süreli sinaptik bağlantılara dönüştürüldüğü temel yapı. %30 polisakkarit ve herisenon standartlı Hericium ekstresi nörotrofik büyüme faktörü (NGF/BDNF) yolaklarını destekler.',
        metrics: [
          { label: 'Aktif bileşen', value: 'Hericium 300 mg' },
          { label: 'Etki yolağı', value: 'NGF / BDNF desteği' },
          { label: 'Salınım fazı', value: 'Faz II · 6 saat' },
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
        name: 'Parietal Korteks',
        lobeTag: 'Üst korteks · Duyusal entegrasyon',
        frequencyHz: 20,
        bandLabel: '20 Hz Beta',
        accentHex: '#7AA8A6',
        summary:
          'Görsel-uzamsal entegrasyon ve karmaşık görev geçişlerini yöneten üst ağ. Ayçiçeği türevli fosfatidilserin, nöron zarındaki fosfolipid akışkanlığını ve reseptör iletim verimliliğini korur.',
        metrics: [
          { label: 'Aktif bileşen', value: 'Fosfatidilserin 100 mg' },
          { label: 'Etki yolağı', value: 'Zar akışkanlığı' },
          { label: 'Pik plazma', value: '60 dk' },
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
        name: 'Limbik Sistem',
        lobeTag: 'Amigdala hattı · Stres regülasyonu',
        frequencyHz: 10,
        bandLabel: '10 Hz Alpha',
        accentHex: '#A6A3BA',
        summary:
          'Yüksek bilişsel yük altında sempatik aşırı uyarılmayı dengeleyen duygusal düzenleme devresi. Saf L-Teanin izomeri, uyku hali oluşturmadan sakin alfa aktivitesini destekler.',
        metrics: [
          { label: 'Aktif bileşen', value: 'L-Teanin 200 mg' },
          { label: 'Etki yolağı', value: 'Alfa modülasyonu' },
          { label: 'Pik plazma', value: '30 dk' },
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
        name: 'Serebellum ve Oksipital',
        lobeTag: 'Arka lob · Zamanlama ve bilişsel dayanıklılık',
        frequencyHz: 14,
        bandLabel: '14 Hz SMR',
        accentHex: '#9DB49E',
        summary:
          'Uzun süreli görsel ve analitik çalışmalarda bilişsel ritim tutarlılığını sürdüren bölge. Kafeinsiz çift fazlı salınım profili, geç saatlerdeki zihinsel yorgunluk ve ani düşüş riskini azaltır.',
        metrics: [
          { label: 'Toplam aktif', value: '850 mg / 2 kapsül' },
          { label: 'Uyarıcı yükü', value: '0 mg kafein' },
          { label: 'Emilim penceresi', value: '6 saat' },
        ],
        cameraYaw: 2.55,
        cameraPitch: -0.12,
        cameraDist: 5.6,
        focusCenter: [0.0, -0.52, -1.08],
      },
    ] satisfies BrainRegionInfo[],
  },

  capsule: {
    indexTag: 'Galenik mimari',
    title: 'Çift fazlı enterik kapsül.',
    lead: 'Mide asidinde parçalanmayan bitkisel dış kılıf ve pH-duyarlı iç mikro-küreler, etken maddeleri altı saat boyunca dengeli bir plazma profilinde serbest bırakır.',
    profiles: [
      {
        id: 'gamma',
        code: 'Faz I',
        label: 'Hızlı emilim',
        band: '0–90 dk',
        accentHex: '#89B8A0',
        releaseSpeed: 1.15,
        dosageDensity: 1.1,
        note: 'Sitikolin ve L-Teanin için ilk 45 dakikada kolinerjik ve sakin odak başlangıcı.',
      },
      {
        id: 'theta',
        code: 'Faz II',
        label: 'Uzatılmış salınım',
        band: '90–360 dk',
        accentHex: '#D4AE74',
        releaseSpeed: 0.85,
        dosageDensity: 1.0,
        note: 'Hericium ve fosfatidilserin için ince bağırsakta kademeli salınım platosu.',
      },
      {
        id: 'delta',
        code: 'Onarım',
        label: 'Hücresel koruma',
        band: 'pH 6.8',
        accentHex: '#A6A3BA',
        releaseSpeed: 0.6,
        dosageDensity: 0.85,
        note: 'Oksidasyona karşı mühürlü kapsül içi stabilizasyon ve zar bütünlüğü desteği.',
      },
    ] satisfies CapsuleProfile[],
    beats: [
      {
        code: '01',
        align: 'left',
        pose: 'Enterik dış kabuk · Bitkisel HPMC',
        title: 'Mide asidine dayanıklı koruma',
        subtitle: 'Aktif bileşenlerin oksidasyon ve erken parçalanmaya karşı stabilizasyonu.',
        body: 'Standart toz takviyeler mide asidinde hızla çözünerek kısa süreli pik ve ardından keskin düşüş oluşturur. AXON-01, bitkisel enterik kapsül kabuğuyla etken maddeleri doğrudan emilim bölgesine taşır.',
        points: [
          'Düşük pH ortamında bütünlüğünü koruyan bitkisel kapsül duvarı',
          'Sentetik boya, titanyum dioksit ve dolgu maddesi içermez',
          'Hava sızdırmaz azot dolgulu blister ambalajlama',
        ],
        metricLabel: 'Çözünme eşiği',
        metricValue: 'pH 6.8',
      },
      {
        code: '02',
        align: 'right',
        pose: 'Çift fazlı mikro-küre çekirdeği',
        title: 'Zamanlı plazma salınımı',
        subtitle: 'Hızlı emilim ve altı saatlik uzatılmış salınım fazlarının koordinasyonu.',
        body: 'Dış mikro-küre katmanı ilk 30–45 dakikada L-Teanin ve Sitikolin salınımını başlatır. İç faz ise altı saat boyunca kararlı plazma konsantrasyonunu sürdürerek ani enerji düşüşünü önler.',
        points: [
          'Kafein veya sentetik uyarıcı içermez; çarpıntı ve tolerans yaratmaz',
          'İki aşamalı bağırsak emilim kinetiği',
          '6 saat boyunca dengeli bilişsel destek penceresi',
        ],
        metricLabel: 'Salınım süresi',
        metricValue: '6.0 saat',
      },
      {
        code: '03',
        align: 'left',
        pose: 'Parti izlenebilirliği · ISO 17025',
        title: 'Her partide şeffaf analiz',
        subtitle: 'Bağımsız akredite laboratuvar spektrometrisi ile doğrulanan içerik.',
        body: 'Her üretim serisi etken madde miktarı, ağır metal sınırları ve mikrobiyolojik saflık açısından bağımsız laboratuvarda test edilir. Parti numarasıyla analiz sertifikası doğrudan görüntülenebilir.',
        points: [
          'GMP ve ISO 22000 sertifikalı üretim altyapısı',
          'Kurşun, cıva ve arsenik taraması < 0.01 ppm sınırının altında',
          'Her kutuda doğrulanabilir seri ve analiz sertifikası (COA)',
        ],
        metricLabel: 'Ağır metal eşiği',
        metricValue: '< 0.01 ppm',
      },
    ] satisfies CapsuleStoryBeat[],
  },

  manifesto: {
    indexTag: 'Formülasyon ilkeleri',
    headline: 'Ölçülebilir formülasyon standartları.',
    lead: 'Kısa süreli uyarıcılar yerine sinaptik sağlığı ve günlük öğrenme kapasitesini desteklemek üzere belirlenen dört klinik ölçüt.',
    rows: [
      {
        code: '01',
        title: 'Enterik koruma',
        tag: 'Bitkisel HPMC matrisi',
        metric: 'pH 6.8',
        detail:
          'Mide asidinde çözünmeden ince bağırsağa ulaşan kapsül mimarisi, hassas nöro-bileşenlerin biyoyararlanımını korur.',
      },
      {
        code: '02',
        title: 'Çift fazlı salınım',
        tag: 'Dengeli plazma profili',
        metric: '6 saat',
        detail:
          'İlk 45 dakikada başlayan kolinerjik ve sakin odak fazı, ani bir pik ya da düşüş olmadan altı saatlik platoya bağlanır.',
      },
      {
        code: '03',
        title: 'Uyarıcısız içerik',
        tag: 'Kafein ve sentetik uyarıcı yok',
        metric: '0 mg',
        detail:
          'Merkezi sinir sistemini zorlamadan çalışır; uyku kalitesini bozmadan veya çarpıntı yaratmadan günlük kullanıma uygundur.',
      },
      {
        code: '04',
        title: 'Bağımsız laboratuvar onayı',
        tag: 'Parti bazlı COA şeffaflığı',
        metric: 'ISO 17025',
        detail:
          'Her seri ağır metal, mikrobiyoloji ve aktif dozaj doğruluğu bakımından bağımsız akredite laboratuvar tarafından onaylanır.',
      },
    ] satisfies ArchitectureRow[],
  },

  finale: {
    indexTag: 'Hakkımızda ve sıkça sorulanlar',
    lines: ['Açık etiket,', 'doğrulanabilir analiz.'],
    lead: 'Formülasyon içeriği, bağımsız laboratuvar doğrulaması ve günlük kullanım düzeni hakkında en sık sorulan sorular.',
    faqs: [
      {
        q: 'AXON Laboratories kimdir?',
        a: 'Nörofarmakoloji ve hücresel biyokimya odaklı bağımsız bir formülasyon ekibiyiz. Kısa süreli uyarıcılar yerine klinik literatürde karşılığı olan etken maddeleri açık dozaj ve parti bazlı analiz şeffaflığıyla geliştiriyoruz.',
      },
      {
        q: 'Kafein veya bağımlılık yapan uyarıcı içerir mi?',
        a: 'Hayır. AXON-01 formülasyonunda 0 mg kafein ve sentetik uyarıcı bulunur; çarpıntı, tolerans gelişimi veya gece uyku mimarisinde bozulma oluşturmadan günlük kullanıma uygundur.',
      },
      {
        q: 'Bağımsız laboratuvar analizine nasıl ulaşırım?',
        a: 'Her üretim partisi ISO 17025 akredite laboratuvarda ağır metal (< 0.01 ppm) ve aktif dozaj açısından test edilir. Sayfadaki Analiz Sertifikası dosyasından veya kutu üzerindeki seri numarasından raporu inceleyebilirsiniz.',
      },
      {
        q: 'Etkisi ne kadar sürede hissedilir?',
        a: 'L-Teanin ve Sitikolin içeren ilk faz yaklaşık 30–45 dakikada sakin ve dengeli bir odak penceresi açar; Hericium kaynaklı sinaptik esneklik desteği ise düzenli 4–6 haftalık kullanımda güçlenir.',
      },
    ],
    socials: [
      {
        id: 'question' as const,
        label: 'Biz kimiz?',
        handle: 'Sıkça sorulanlar',
      },
      {
        id: 'x' as const,
        label: 'X',
        handle: '@axonlabs',
      },
      {
        id: 'instagram' as const,
        label: 'Instagram',
        handle: '@axonlabs',
      },
      {
        id: 'brain' as const,
        label: 'Korteks',
        handle: 'Parti AX26-04',
      },
    ],
    primaryCta: 'Analiz sertifikasını aç',
    secondaryCta: 'Başa dön',
    copyCta: 'Bağlantıyı kopyala',
    copiedLabel: 'Kopyalandı',
    disclaimer:
      'AXON-01 takviye edici gıda konseptidir; hastalıkların önlenmesi veya tedavi edilmesi amacıyla kullanılmaz.',
    footerLeft: 'AXON Laboratories · Klinik Nöro-Formülasyon',
    footerRight: '2026 · GMP & ISO 17025',
  },
} as const
