export type AppLang = 'en' | 'hi' | 'bn';

export interface TranslationDict {
  nav: {
    allTools: string;
    examPresets: string;
    recent: string;
    privacyInfo: string;
  };
  header: {
    offlineBadge: string;
    offlineShort: string;
    shareApp: string;
    shareTool: string;
    historyTitle: string;
    switchToLight: string;
    switchToDark: string;
  };
  hero: {
    trustSpeed: string;
    trustZeroUploads: string;
    trustOfflinePwa: string;
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    resetFilters: string;
    noMatches: string;
    noMatchesHint: string;
    trustStrip: string;
    howPrivacyWorks: string;
    footerText: string;
  };
  filters: {
    all: string;
    popular: string;
    exam: string;
    pdf: string;
    imageQr: string;
  };
  card: {
    open: string;
  };
  tools: Record<
    string,
    {
      title: string;
      shortTitle: string;
      description: string;
      metaLabel: string;
    }
  >;
  examKit: {
    title: string;
    subtitle: string;
    trySamplePhoto: string;
    trySampleSignature: string;
    passportLabel: string;
    passportDesc: string;
    signatureLabel: string;
    signatureDesc: string;
    documentLabel: string;
    documentDesc: string;
    uploadPrefix: string;
    uploadHint: string;
    selectPhoto: string;
    addNameDateStrip: string;
    addNameDateDesc: string;
    candidateName: string;
    photoDate: string;
    paperFixer: string;
    paperFixerDesc: string;
    generateBtn: string;
    regenerateBtn: string;
    generatingBtn: string;
    changePhoto: string;
    downloadJpg: string;
    loadedPreset: string;
    switchPortal: string;
    resetDefault: string;
  };
  examPresetsPage: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    filterAll: string;
    filterCentral: string;
    filterBankingRail: string;
    filterEntrance: string;
    filterStateId: string;
    photoRules: string;
    signatureRules: string;
    dimensions: string;
    fileSize: string;
    background: string;
    nameDate: string;
    required: string;
    optional: string;
    usePreset: string;
    noResults: string;
  };
  recentPage: {
    title: string;
    drawerTitle: string;
    subtitle: string;
    privacyBadge: string;
    emptyTitle: string;
    emptyDesc: string;
    exploreTools: string;
    downloadAgain: string;
    clearAll: string;
    itemCount: string;
    justNow: string;
    close: string;
  };
  bulkRenamer: {
    title: string;
    subtitle: string;
    trySample: string;
    dropTitle: string;
    dropSubtitle: string;
    selectFiles: string;
    addMore: string;
    clearQueue: string;
    patternMode: string;
    sequentialMode: string;
    prefixSuffixMode: string;
    baseName: string;
    separator: string;
    startFrom: string;
    digits: string;
    prefix: string;
    suffix: string;
    replaceSpaces: string;
    lowercase: string;
    zipName: string;
    previewTitle: string;
    originalName: string;
    newName: string;
    startBtn: string;
    packagingBtn: string;
    downloadAgain: string;
    completedTitle: string;
  };
  privacyPage: {
    badge: string;
    title: string;
    subtitle: string;
    verifyTitle: string;
    verifyBody: string;
    verifyMetric: string;
  };
  pwaToast: {
    message: string;
    refresh: string;
  };
}

export const TRANSLATIONS: Record<AppLang, TranslationDict> = {
  en: {
    nav: {
      allTools: 'All Tools',
      examPresets: 'Exam Presets',
      recent: 'Recent',
      privacyInfo: 'Privacy & Info',
    },
    header: {
      offlineBadge: '100% Offline & Private',
      offlineShort: 'Offline',
      shareApp: 'Share App',
      shareTool: 'Share This Tool',
      historyTitle: 'Recent Local Files',
      switchToLight: 'Switch to light mode',
      switchToDark: 'Switch to dark mode',
    },
    hero: {
      trustSpeed: '⚡ < 1.5s Local Speed',
      trustZeroUploads: '🔒 Zero Server Uploads',
      trustOfflinePwa: '📱 Offline PWA',
      title: 'Private Image, Exam & PDF Tools — Right on Your Device',
      subtitle:
        'Compress to exact KB, prep SSC/UPSC exam forms, scan crooked documents, merge ID cards, batch rename ZIPs & edit PDFs with zero uploads.',
      searchPlaceholder: 'Search tools... e.g. SSC 20KB, Merge PDF, Rename ZIP',
      resetFilters: 'Reset Filters',
      noMatches: 'No tools matched',
      noMatchesHint: 'Try keywords like 20KB, Aadhaar, PDF, Rename, or UPI QR.',
      trustStrip:
        'Files never leave your browser memory. Every tool runs sequentially offline with manual processing confirmation.',
      howPrivacyWorks: 'How privacy works →',
      footerText: 'PixelVault · 18 Tools · 100% Client-Side Processing',
    },
    filters: {
      all: 'All',
      popular: 'Popular',
      exam: 'Exam Kit',
      pdf: 'PDF Suite',
      imageQr: 'Image & Utility',
    },
    card: {
      open: 'Open',
    },
    tools: {
      compressor: {
        title: 'Smart Image Compressor',
        shortTitle: 'Image Compressor',
        description:
          'Shrink JPG, PNG & WebP by quality slider or exact KB/MB target with split comparison and bulk ZIP.',
        metaLabel: 'Exact KB · Bulk ZIP',
      },
      'bg-remover': {
        title: 'AI Background Remover',
        shortTitle: 'BG Remover',
        description:
          'Studio-quality client-side AI cutout with smooth 0–4px edge feathering, transparent PNG, or White/Sky Blue backdrops.',
        metaLabel: 'AI Cutout · Edge Feather',
      },
      'exam-kit': {
        title: 'Indian Exam Photo & Signature Kit',
        shortTitle: 'Exam Photo & Sign',
        description:
          'One-tap Passport (20–50 KB), Signature (10–20 KB), Name & Date strip, and white paper fixer.',
        metaLabel: 'SSC · UPSC · PAN',
      },
      'doc-scanner': {
        title: 'Document Scanner & Clean-Up',
        shortTitle: 'Doc Scanner',
        description:
          '4-corner perspective warp, Magic Color / Crisp B&W paper filters, and high-res JPG or PDF export.',
        metaLabel: '4-Corner Warp · B&W',
      },
      'id-card-merger': {
        title: 'ID Card Front + Back Merger',
        shortTitle: 'ID Card Merger',
        description:
          'Place Front & Back of Aadhaar, PAN, or Voter ID onto one clean A4 sheet and export PDF or JPG.',
        metaLabel: 'A4 Sheet · <200KB Portal',
      },
      'images-to-pdf': {
        title: 'Images to PDF',
        shortTitle: 'Images to PDF',
        description:
          'Combine photos & certificates into a crisp high-quality PDF or cap under <500 KB / <1 MB.',
        metaLabel: 'Print / High / Size Cap',
      },
      'merge-split-pdf': {
        title: 'Merge & Split PDF',
        shortTitle: 'Merge & Split PDF',
        description:
          'Merge multiple PDFs together or extract specific page ranges locally with zero server upload.',
        metaLabel: 'Merge · Page Range',
      },
      'organize-pdf': {
        title: 'PDF Page Organizer',
        shortTitle: 'Organize PDF',
        description:
          'Visual page thumbnails to reorder, rotate 90°, and delete unwanted PDF pages without quality loss.',
        metaLabel: 'Reorder · Rotate · Delete',
      },
      'pdf-compressor': {
        title: 'PDF Compressor',
        shortTitle: 'PDF Compressor',
        description:
          'Shrink oversized PDFs with Low, Medium, High presets or an exact target KB/MB size in your browser.',
        metaLabel: 'Presets · Target KB/MB',
      },
      'pdf-to-images': {
        title: 'PDF to Images',
        shortTitle: 'PDF to Images',
        description:
          'Convert every page of a PDF into sharp JPG or PNG images with 1-click Download All (.ZIP).',
        metaLabel: 'JPG / PNG · Bulk ZIP',
      },
      'pdf-password': {
        title: 'Unlock & Protect PDF',
        shortTitle: 'Unlock / Protect PDF',
        description:
          'Unlock e-Aadhaar, PAN & bank statement PDFs locally or encrypt any PDF with a strong password.',
        metaLabel: 'Unlock · AES Encrypt',
      },
      'sign-pdf': {
        title: 'Sign, Fill & Self-Attest PDF',
        shortTitle: 'Sign & Self-Attest',
        description:
          'Draw or upload a signature, generate a 1-tap Self-Attested ink stamp with date, and place on any PDF.',
        metaLabel: 'Draw Sign · Self-Attest',
      },
      'pdf-stamp': {
        title: 'PDF Watermark & Page Numbering',
        shortTitle: 'Watermark & Numbers',
        description:
          'Add Page 1 of N numbering and semi-transparent text watermarks across all PDF pages via pdf-lib.',
        metaLabel: 'Page Numbers · Watermark',
      },
      'qr-studio': {
        title: 'QR Code Studio',
        shortTitle: 'QR Studio',
        description:
          'Generate 1024px PNG & vector SVG QR codes for URLs, UPI, Wi-Fi & WhatsApp, plus scan QR images.',
        metaLabel: '1024px PNG · SVG · Scan',
      },
      'social-cropper': {
        title: 'Social Cropper & Format Converter',
        shortTitle: 'Social & Convert',
        description:
          'Convert JPG, PNG & WebP or frame for 4:5, 9:16, 16:9, 1:1 with No-Crop blurred backdrop.',
        metaLabel: '4:5 · 9:16 · WebP',
      },
      'watermark-privacy': {
        title: 'Bulk Watermark & EXIF Privacy Cleaner',
        shortTitle: 'Watermark & EXIF',
        description:
          'Stamp custom text watermarks across multiple photos and strip hidden EXIF/GPS camera metadata.',
        metaLabel: 'Watermark · Strip EXIF',
      },
      'blur-redact': {
        title: 'Privacy Redactor & Aadhaar Masker',
        shortTitle: 'Redact & Mask',
        description:
          'Drag-to-draw Gaussian Blur, Pixelate, or Solid Black Bar boxes—plus 1-tap Aadhaar 8-digit mask.',
        metaLabel: 'Blur · Pixelate · Aadhaar',
      },
      'bulk-renamer': {
        title: 'Batch File Renamer & ZIP Organizer',
        shortTitle: 'Batch Renamer',
        description:
          'Rename multiple files with sequential numbers, prefix/suffix or underscore cleanup and bundle into a .ZIP.',
        metaLabel: 'Sequential · Prefix · ZIP',
      },
    },
    examKit: {
      title: 'Indian Exam Photo & Signature Kit',
      subtitle: 'Format Passport photos, Signatures & ID scans to exact SSC, UPSC & PAN limits.',
      trySamplePhoto: 'Try Sample Photo',
      trySampleSignature: 'Try Sample Signature',
      passportLabel: 'Passport Photo',
      passportDesc: '3.5 × 4.5 cm (SSC, UPSC, IBPS, NEET)',
      signatureLabel: 'Signature',
      signatureDesc: 'Pure #FFFFFF paper + crisp blue/black ink',
      documentLabel: 'PAN / Aadhaar Doc',
      documentDesc: 'Crisp document scan under 200 KB',
      uploadPrefix: 'Upload your',
      uploadHint: 'Configure Name/DOP strip or paper cleanup before generating your portal JPG.',
      selectPhoto: 'Select Photo',
      addNameDateStrip: 'Add Name & Date Strip',
      addNameDateDesc: 'Adds a crisp white label strip at the bottom',
      candidateName: 'Candidate Name',
      photoDate: 'Date of Photo (DOP)',
      paperFixer: 'Clean White Paper Fixer',
      paperFixerDesc: 'Turns grey shadows into pure #FFFFFF while keeping blue/black ink dark',
      generateBtn: 'Generate',
      regenerateBtn: 'Regenerate',
      generatingBtn: 'Generating Exam JPG…',
      changePhoto: 'Change Photo',
      downloadJpg: 'Download JPG',
      loadedPreset: 'Active Portal Preset',
      switchPortal: 'Change Portal',
      resetDefault: 'Reset Default',
    },
    examPresetsPage: {
      title: 'Indian Exam Portal Preset Directory',
      subtitle:
        'Exact photo dimensions, KB ranges, signature limits, and Name/Date rules for major portals. Tap Use Preset to auto-configure the resizer.',
      searchPlaceholder: 'Search exam portal... e.g. SSC, UPSC, NEET, WBPSC, PAN',
      filterAll: 'All Portals',
      filterCentral: 'Central Govt',
      filterBankingRail: 'Banking & Rail',
      filterEntrance: 'Medical & Engg',
      filterStateId: 'State & ID',
      photoRules: 'Passport Photo',
      signatureRules: 'Signature',
      dimensions: 'Dimensions',
      fileSize: 'File Size',
      background: 'Background',
      nameDate: 'Name & Date',
      required: 'Required',
      optional: 'Optional / Not Required',
      usePreset: 'Use Preset',
      noResults: 'No exam portals matched your search.',
    },
    recentPage: {
      title: 'Local Recent Files Vault',
      drawerTitle: 'Recent Files',
      subtitle:
        'Your last 10 processed outputs are cached privately inside browser IndexedDB. Nothing is ever uploaded.',
      privacyBadge: 'Stored locally in IndexedDB · Never uploaded',
      emptyTitle: 'No recent processed files yet',
      emptyDesc:
        'Process or download any photo, exam signature, merged ID card, or PDF and your last 10 outputs will appear here.',
      exploreTools: 'Browse All Tools',
      downloadAgain: 'Download Again',
      clearAll: 'Clear All Local History',
      itemCount: 'saved locally',
      justNow: 'Just now',
      close: 'Close',
    },
    bulkRenamer: {
      title: 'Batch File Renamer & ZIP Organizer',
      subtitle:
        'Apply sequential numbering, prefix/suffix, or underscore cleanup and bundle everything into one clean .ZIP.',
      trySample: 'Try Sample Files',
      dropTitle: 'Drop multiple files here to rename & zip',
      dropSubtitle: 'Supports images, PDFs, certificates, or any document — 100% offline',
      selectFiles: 'Select Files',
      addMore: 'Add More Files',
      clearQueue: 'Clear Queue',
      patternMode: 'Naming Pattern',
      sequentialMode: 'Sequential (Doc_01)',
      prefixSuffixMode: 'Prefix / Suffix',
      baseName: 'Base Name',
      separator: 'Separator',
      startFrom: 'Start From',
      digits: 'Number Padding',
      prefix: 'Prefix',
      suffix: 'Suffix',
      replaceSpaces: 'Replace Spaces with Underscores (_)',
      lowercase: 'Convert Names to Lowercase',
      zipName: 'Output ZIP Filename',
      previewTitle: 'Filename Preview',
      originalName: 'Original',
      newName: 'Renamed',
      startBtn: 'Rename & Download ZIP',
      packagingBtn: 'Packaging ZIP Archive…',
      downloadAgain: 'Download ZIP Again',
      completedTitle: 'ZIP Archive Ready!',
    },
    privacyPage: {
      badge: 'Local-First Architecture',
      title: 'Privacy by Design — Nothing Leaves Your Device',
      subtitle:
        'PixelVault was built for sensitive personal documents like exam applications, identity cards, and private PDFs. Every byte is processed inside your browser sandbox.',
      verifyTitle: 'Verify Offline Mode Yourself',
      verifyBody:
        'Turn on Airplane Mode or disconnect Wi-Fi — all eighteen tools continue running at full speed.',
      verifyMetric: '0 network uploads',
    },
    pwaToast: {
      message: '✨ New PixelVault update ready — Tap to refresh',
      refresh: 'Refresh',
    },
  },
  hi: {
    nav: {
      allTools: 'सभी टूल',
      examPresets: 'परीक्षा नियम',
      recent: 'हाल की फ़ाइलें',
      privacyInfo: 'गोपनीयता',
    },
    header: {
      offlineBadge: '100% ऑफ़लाइन और निजी',
      offlineShort: 'ऑफ़लाइन',
      shareApp: 'शेयर करें',
      shareTool: 'टूल शेयर करें',
      historyTitle: 'हाल की स्थानीय फ़ाइलें',
      switchToLight: 'लाइट मोड चालू करें',
      switchToDark: 'डार्क मोड चालू करें',
    },
    hero: {
      trustSpeed: '⚡ < 1.5s तेज़ गति',
      trustZeroUploads: '🔒 कोई सर्वर अपलोड नहीं',
      trustOfflinePwa: '📱 ऑफ़लाइन PWA',
      title: 'निजी इमेज, परीक्षा फ़ॉर्म और PDF टूल — सीधे आपके डिवाइस पर',
      subtitle:
        'सटीक KB में इमेज कम्प्रेस करें, SSC/UPSC फ़ोटो तैयार करें, दस्तावेज़ स्कैन करें, ID कार्ड जोड़ें और PDF एडिट करें — बिना किसी अपलोड के।',
      searchPlaceholder: 'टूल खोजें... जैसे SSC 20KB, Merge PDF, Rename',
      resetFilters: 'फ़िल्टर रीसेट करें',
      noMatches: 'कोई टूल नहीं मिला',
      noMatchesHint: '20KB, Aadhaar, PDF, Rename या UPI QR जैसे शब्द आज़माएं।',
      trustStrip:
        'आपकी फ़ाइलें ब्राउज़र से बाहर नहीं जातीं। हर टूल पूरी तरह ऑफ़लाइन और सुरक्षित चलता है।',
      howPrivacyWorks: 'गोपनीयता कैसे काम करती है →',
      footerText: 'PixelVault · 18 टूल · 100% ब्राउज़र प्रोसेसिंग',
    },
    filters: {
      all: 'सभी',
      popular: 'लोकप्रिय',
      exam: 'परीक्षा किट',
      pdf: 'PDF सूट',
      imageQr: 'इमेज और यूटिलिटी',
    },
    card: {
      open: 'खोलें',
    },
    tools: {
      compressor: {
        title: 'स्मार्ट इमेज कम्प्रेसर',
        shortTitle: 'इमेज कम्प्रेसर',
        description:
          'सटीक KB/MB लक्ष्य या क्वालिटी स्लाइडर से JPG, PNG और WebP का आकार घटाएं और ZIP डाउनलोड करें।',
        metaLabel: 'सटीक KB · बल्क ZIP',
      },
      'bg-remover': {
        title: 'AI बैकग्राउंड रिमूवर',
        shortTitle: 'BG रिमूवर',
        description:
          'स्मूथ 0–4px एज फेदरिंग, ट्रांसपेरेंट PNG या पासपोर्ट सफ़ेद/नीले बैकग्राउंड के साथ ऑफ़लाइन AI कटआउट।',
        metaLabel: 'AI कटआउट · एज फेदर',
      },
      'exam-kit': {
        title: 'परीक्षा फ़ोटो और हस्ताक्षर किट',
        shortTitle: 'परीक्षा फ़ोटो/साइन',
        description:
          'पासपोर्ट फ़ोटो (20–50 KB), हस्ताक्षर (10–20 KB), नाम व तारीख पट्टी और सफ़ेद पेपर क्लीनर।',
        metaLabel: 'SSC · UPSC · PAN',
      },
      'doc-scanner': {
        title: 'डॉक्यूमेंट स्कैनर और क्लीन-अप',
        shortTitle: 'डॉक स्कैनर',
        description:
          '4-कॉर्नर क्रॉप, मैजिक कलर / क्रिस्प B&W फ़िल्टर और साफ़ JPG या PDF एक्सपोर्ट।',
        metaLabel: '4-कॉर्नर क्रॉप · B&W',
      },
      'id-card-merger': {
        title: 'ID कार्ड फ्रंट + बैक मर्जर',
        shortTitle: 'ID कार्ड मर्जर',
        description:
          'आधार, पैन या वोटर ID के आगे-पीछे को एक साफ़ A4 शीट पर जोड़कर PDF या JPG बनाएं।',
        metaLabel: 'A4 शीट · <200KB पोर्टल',
      },
      'images-to-pdf': {
        title: 'इमेज से PDF बनाएं',
        shortTitle: 'इमेज से PDF',
        description:
          'प्रमाणपत्र और फ़ोटो को उच्च क्वालिटी PDF में बदलें या <500 KB / <1 MB सीमा में रखें।',
        metaLabel: 'प्रिंट · साइज कैप',
      },
      'merge-split-pdf': {
        title: 'PDF जोड़ें और अलग करें',
        shortTitle: 'मर्ज और स्प्लिट PDF',
        description:
          'कई PDF फाइलों को जोड़ें या चुनिंदा पेज रेंज को बिना अपलोड किए अलग करें।',
        metaLabel: 'मर्ज · पेज रेंज',
      },
      'organize-pdf': {
        title: 'PDF पेज ऑर्गनाइज़र',
        shortTitle: 'PDF व्यवस्थित करें',
        description:
          'विज़ुअल थंबनेल से PDF पेज का क्रम बदलें, 90° घुमाएं और अनावश्यक पेज हटाएं।',
        metaLabel: 'क्रम · रोटेट · डिलीट',
      },
      'pdf-compressor': {
        title: 'PDF कम्प्रेसर',
        shortTitle: 'PDF कम्प्रेसर',
        description:
          'बड़े PDF को Low/Medium/High प्रीसेट या सटीक KB/MB सीमा में छोटा करें।',
        metaLabel: 'प्रीसेट · टारगेट KB/MB',
      },
      'pdf-to-images': {
        title: 'PDF से इमेज',
        shortTitle: 'PDF से इमेज',
        description:
          'PDF के हर पेज को साफ़ JPG या PNG इमेज में बदलें और एक क्लिक में .ZIP डाउनलोड करें।',
        metaLabel: 'JPG / PNG · बल्क ZIP',
      },
      'pdf-password': {
        title: 'PDF अनलॉक और प्रोटेक्ट',
        shortTitle: 'अनलॉक / लॉक PDF',
        description:
          'ई-आधार, पैन व बैंक स्टेटमेंट PDF अनलॉक करें या किसी भी PDF को मजबूत पासवर्ड से लॉक करें।',
        metaLabel: 'अनलॉक · AES लॉक',
      },
      'sign-pdf': {
        title: 'साइन, फ़िल और सेल्फ़-अटेस्ट PDF',
        shortTitle: 'साइन और सेल्फ़-अटेस्ट',
        description:
          'हस्ताक्षर बनाएं या अपलोड करें, तारीख के साथ 1-टैप सेल्फ़-अटेस्टेड स्टैम्प PDF पर लगाएं।',
        metaLabel: 'हस्ताक्षर · सेल्फ़-अटेस्ट',
      },
      'pdf-stamp': {
        title: 'PDF वॉटरमार्क और पेज नंबरिंग',
        shortTitle: 'वॉटरमार्क और नंबर',
        description:
          'pdf-lib से PDF के सभी पेजों पर पेज नंबर (Page 1 of 10) और पारदर्शी टेक्स्ट वॉटरमार्क जोड़ें।',
        metaLabel: 'पेज नंबर · वॉटरमार्क',
      },
      'qr-studio': {
        title: 'QR कोड स्टूडियो',
        shortTitle: 'QR स्टूडियो',
        description:
          'URL, UPI, Wi-Fi और WhatsApp के लिए 1024px PNG व SVG QR कोड बनाएं और स्कैन करें।',
        metaLabel: '1024px PNG · SVG · स्कैन',
      },
      'social-cropper': {
        title: 'सोशल क्रॉपर और फ़ॉर्मेट कन्वर्टर',
        shortTitle: 'सोशल क्रॉपर',
        description:
          '4:5, 9:16, 16:9 में बिना क्रॉप ब्लर बैकड्रॉप के फ़ोटो फ्रेम करें या JPG/PNG/WebP बदलें।',
        metaLabel: '4:5 · 9:16 · WebP',
      },
      'watermark-privacy': {
        title: 'बल्क वॉटरमार्क और EXIF क्लीनर',
        shortTitle: 'वॉटरमार्क और EXIF',
        description:
          'फ़ोटो पर कस्टम वॉटरमार्क लगाएं और छिपा हुआ GPS/कैमरा EXIF डेटा हटाएं।',
        metaLabel: 'वॉटरमार्क · EXIF हटाएं',
      },
      'blur-redact': {
        title: 'प्राइवेसी रिडैक्टर और आधार मास्कर',
        shortTitle: 'ब्लर और मास्क',
        description:
          'संवेदनशील नंबर या चेहरे छिपाने के लिए गॉसियन ब्लर, पिक्सलेट, काला बार या आधार 8-अंक मास्क लगाएं।',
        metaLabel: 'ब्लर · पिक्सलेट · आधार',
      },
      'bulk-renamer': {
        title: 'बैच फ़ाइल रीनेमर और ZIP टूल',
        shortTitle: 'बैच रीनेमर',
        description:
          'कई फ़ाइलों को क्रम संख्या, प्रीफ़िक्स/सफ़िक्स या अंडरस्कोर नियम से नाम बदलकर .ZIP बनाएं।',
        metaLabel: 'क्रम संख्या · प्रीफ़िक्स · ZIP',
      },
    },
    examKit: {
      title: 'भारतीय परीक्षा फ़ोटो और हस्ताक्षर किट',
      subtitle: 'SSC, UPSC, IBPS, NEET और PAN सीमा के अनुसार फ़ोटो और हस्ताक्षर तैयार करें।',
      trySamplePhoto: 'सैंपल फ़ोटो आज़माएं',
      trySampleSignature: 'सैंपल हस्ताक्षर आज़माएं',
      passportLabel: 'पासपोर्ट फ़ोटो',
      passportDesc: '3.5 × 4.5 सेमी (SSC, UPSC, IBPS, NEET)',
      signatureLabel: 'हस्ताक्षर',
      signatureDesc: 'शुद्ध #FFFFFF पेपर + साफ़ नीली/काली स्याही',
      documentLabel: 'PAN / आधार दस्तावेज़',
      documentDesc: '200 KB से कम में साफ़ दस्तावेज़ स्कैन',
      uploadPrefix: 'अपलोड करें:',
      uploadHint: 'पोर्टल JPG बनाने से पहले नाम/तारीख पट्टी या पेपर सफ़ाई सेट करें।',
      selectPhoto: 'फ़ोटो चुनें',
      addNameDateStrip: 'नाम और तारीख पट्टी जोड़ें',
      addNameDateDesc: 'फ़ोटो के नीचे साफ़ सफ़ेद पट्टी जोड़ता है',
      candidateName: 'अभ्यर्थी का नाम',
      photoDate: 'फ़ोटो की तारीख (DOP)',
      paperFixer: 'सफ़ेद पेपर क्लीनर',
      paperFixerDesc: 'धूसर छाया हटाकर शुद्ध #FFFFFF पृष्ठभूमि और गहरी स्याही बनाता है',
      generateBtn: 'तैयार करें:',
      regenerateBtn: 'फिर से बनाएं:',
      generatingBtn: 'परीक्षा JPG बन रही है…',
      changePhoto: 'फ़ोटो बदलें',
      downloadJpg: 'JPG डाउनलोड करें',
      loadedPreset: 'चयनित पोर्टल प्रीसेट',
      switchPortal: 'पोर्टल बदलें',
      resetDefault: 'डिफ़ॉल्ट रीसेट',
    },
    examPresetsPage: {
      title: 'भारतीय परीक्षा पोर्टल प्रीसेट निर्देशिका',
      subtitle:
        'प्रमुख परीक्षा पोर्टलों के लिए सटीक फ़ोटो आकार, KB सीमा, हस्ताक्षर और नाम/तारीख नियम। रीसाइज़र में ऑटो-लोड करने के लिए प्रीसेट चुनें।',
      searchPlaceholder: 'पोर्टल खोजें... जैसे SSC, UPSC, NEET, WBPSC, PAN',
      filterAll: 'सभी पोर्टल',
      filterCentral: 'केंद्र सरकार',
      filterBankingRail: 'बैंकिंग और रेलवे',
      filterEntrance: 'मेडिकल और इंजी.',
      filterStateId: 'राज्य और ID',
      photoRules: 'पासपोर्ट फ़ोटो',
      signatureRules: 'हस्ताक्षर',
      dimensions: 'आयाम',
      fileSize: 'फ़ाइल आकार',
      background: 'पृष्ठभूमि',
      nameDate: 'नाम और तारीख',
      required: 'अनिवार्य',
      optional: 'वैकल्पिक / आवश्यक नहीं',
      usePreset: 'प्रीसेट उपयोग करें',
      noResults: 'खोज के अनुसार कोई परीक्षा पोर्टल नहीं मिला।',
    },
    recentPage: {
      title: 'स्थानीय हाल की फ़ाइलें (Vault)',
      drawerTitle: 'हाल की फ़ाइलें',
      subtitle:
        'आपकी पिछली 10 प्रोसेस की गई फ़ाइलें निजी रूप से ब्राउज़र IndexedDB में सुरक्षित रहती हैं। कोई अपलोड नहीं होता।',
      privacyBadge: 'IndexedDB में स्थानीय रूप से सहेजा गया · कोई अपलोड नहीं',
      emptyTitle: 'अभी कोई हाल की फ़ाइल नहीं है',
      emptyDesc:
        'किसी भी फ़ोटो, परीक्षा हस्ताक्षर, ID कार्ड या PDF को प्रोसेस करें — आपकी पिछली 10 फ़ाइलें यहाँ दिखेंगी।',
      exploreTools: 'सभी टूल देखें',
      downloadAgain: 'फिर डाउनलोड करें',
      clearAll: 'सारा स्थानीय इतिहास मिटाएं',
      itemCount: 'स्थानीय रूप से सहेजी गईं',
      justNow: 'अभी-अभी',
      close: 'बंद करें',
    },
    bulkRenamer: {
      title: 'बैच फ़ाइल रीनेमर और ZIP ऑर्गनाइज़र',
      subtitle:
        'क्रम संख्या, प्रीफ़िक्स/सफ़िक्स या अंडरस्कोर पैटर्न से कई फ़ाइलों के नाम बदलें और एक साफ़ .ZIP डाउनलोड करें।',
      trySample: 'सैंपल फ़ाइलें आज़माएं',
      dropTitle: 'नाम बदलने और ZIP करने के लिए फ़ाइलें यहाँ छोड़ें',
      dropSubtitle: 'इमेज, PDF, सर्टिफ़िकेट या कोई भी फ़ाइल — 100% ऑफ़लाइन',
      selectFiles: 'फ़ाइलें चुनें',
      addMore: 'और फ़ाइलें जोड़ें',
      clearQueue: 'सूची साफ़ करें',
      patternMode: 'नामकरण पैटर्न',
      sequentialMode: 'क्रम संख्या (Doc_01)',
      prefixSuffixMode: 'प्रीफ़िक्स / सफ़िक्स',
      baseName: 'मुख्य नाम',
      separator: 'विभाजक',
      startFrom: 'शुरुआती संख्या',
      digits: 'अंक पैडिंग',
      prefix: 'प्रीफ़िक्स (आगे)',
      suffix: 'सफ़िक्स (पीछे)',
      replaceSpaces: 'स्पेस को अंडरस्कोर (_) से बदलें',
      lowercase: 'नाम छोटे अक्षरों (lowercase) में करें',
      zipName: 'आउटपुट ZIP फ़ाइल नाम',
      previewTitle: 'नए फ़ाइल नाम का पूर्वावलोकन',
      originalName: 'मूल नाम',
      newName: 'नया नाम',
      startBtn: 'नाम बदलें और ZIP डाउनलोड करें',
      packagingBtn: 'ZIP आर्काइव बन रहा है…',
      downloadAgain: 'ZIP फिर डाउनलोड करें',
      completedTitle: 'ZIP आर्काइव तैयार है!',
    },
    privacyPage: {
      badge: 'लोकल-फ़र्स्ट आर्किटेक्चर',
      title: 'डिज़ाइन से गोपनीयता — कुछ भी आपके डिवाइस से बाहर नहीं जाता',
      subtitle:
        'PixelVault संवेदनशील दस्तावेज़ों जैसे परीक्षा फ़ॉर्म, पहचान पत्र और निजी PDF के लिए बनाया गया है। सारा काम आपके ब्राउज़र में होता है।',
      verifyTitle: 'ऑफ़लाइन मोड स्वयं जांचें',
      verifyBody:
        'एयरप्लेन मोड चालू करें या वाई-फ़ाई बंद करें — सभी 18 टूल पूरी गति से चलते रहेंगे।',
      verifyMetric: '0 नेटवर्क अपलोड',
    },
    pwaToast: {
      message: '✨ नया PixelVault अपडेट तैयार है — रीफ़्रेश करने के लिए टैप करें',
      refresh: 'रीफ़्रेश',
    },
  },
  bn: {
    nav: {
      allTools: 'সব টুলস',
      examPresets: 'পরীক্ষার নিয়ম',
      recent: 'সাম্প্রতিক',
      privacyInfo: 'গোপনীয়তা',
    },
    header: {
      offlineBadge: '১০০% অফলাইন ও নিরাপদ',
      offlineShort: 'অফলাইন',
      shareApp: 'শেয়ার করুন',
      shareTool: 'টুল শেয়ার করুন',
      historyTitle: 'সাম্প্রতিক ফাইল',
      switchToLight: 'লাইট মোড চালু করুন',
      switchToDark: 'ডার্ক মোড চালু করুন',
    },
    hero: {
      trustSpeed: '⚡ < ১.৫ সে. লোকাল স্পিড',
      trustZeroUploads: '🔒 কোনো সার্ভার আপলোড নয়',
      trustOfflinePwa: '📱 অফলাইন PWA',
      title: 'ব্যক্তিগত ছবি, পরীক্ষা ও PDF টুলস — সরাসরি আপনার ডিভাইসে',
      subtitle:
        'সঠিক KB-তে ছবি কম্প্রেস করুন, SSC/WBPSC/UPSC ফর্মের ছবি তৈরি করুন, ডকুমেন্ট স্ক্যান করুন, আইডি কার্ড মার্জ ও PDF এডিট করুন সম্পূর্ণ অফলাইনে।',
      searchPlaceholder: 'টুল খুঁজুন... যেমন SSC 20KB, Merge PDF, Rename',
      resetFilters: 'ফিল্টার রিসেট করুন',
      noMatches: 'কোনো টুল পাওয়া যায়নি',
      noMatchesHint: '20KB, Aadhaar, PDF, Rename বা UPI QR লিখে খুঁজুন।',
      trustStrip:
        'আপনার ফাইল কখনো ব্রাউজারের বাইরে যায় না। প্রতিটি টুল সম্পূর্ণ অফলাইনে নিরাপদে কাজ করে।',
      howPrivacyWorks: 'গোপনীয়তা কীভাবে কাজ করে →',
      footerText: 'PixelVault · ১৮টি টুল · ১০০% ব্রাউজার প্রসেসিং',
    },
    filters: {
      all: 'সবগুলো',
      popular: 'জনপ্রিয়',
      exam: 'পরীক্ষা কিট',
      pdf: 'PDF সুইট',
      imageQr: 'ছবি ও ইউটিলিটি',
    },
    card: {
      open: 'খুলুন',
    },
    tools: {
      compressor: {
        title: 'স্মার্ট ইমেজ কম্প্রেসর',
        shortTitle: 'ইমেজ কম্প্রেসর',
        description:
          'সঠিক KB/MB লক্ষ্য বা কোয়ালিটি স্লাইডারে JPG, PNG ও WebP ছোট করুন এবং একসাথে ZIP ডাউনলোড করুন।',
        metaLabel: 'সঠিক KB · বাল্ক ZIP',
      },
      'bg-remover': {
        title: 'AI ব্যাকগ্রাউন্ড রিমুভার',
        shortTitle: 'BG রিমুভার',
        description:
          'মসৃণ ০–৪px এজ ফেদারিং, স্বচ্ছ PNG বা সাদা/নীল পাসপোর্ট ব্যাকগ্রাউন্ড সহ অফলাইন AI কাটআউট।',
        metaLabel: 'AI কাটআউট · এজ ফেদার',
      },
      'exam-kit': {
        title: 'পরীক্ষার ছবি ও স্বাক্ষর কিট',
        shortTitle: 'পরীক্ষার ছবি/স্বাক্ষর',
        description:
          'পাসপোর্ট ছবি (20–50 KB), স্বাক্ষর (10–20 KB), নাম ও তারিখ পট্টি এবং সাদা কাগজ ক্লিনার।',
        metaLabel: 'SSC · WBPSC · UPSC',
      },
      'doc-scanner': {
        title: 'ডকুমেন্ট স্ক্যানার ও ক্লিন-আপ',
        shortTitle: 'ডক স্ক্যানার',
        description:
          '৪-কোনা ক্রপ, ম্যাজিক কালার / ক্রিস্প B&W ফিল্টার এবং ঝকঝকে JPG বা PDF এক্সপোর্ট।',
        metaLabel: '৪-কোনা ক্রপ · B&W',
      },
      'id-card-merger': {
        title: 'আইডি কার্ড ফ্রন্ট + ব্যাক মার্জার',
        shortTitle: 'আইডি কার্ড মার্জার',
        description:
          'আধার, প্যান বা ভোটার আইডির সামনের ও পেছনের দিক একটি A4 পেজে সাজিয়ে PDF বা JPG বানান।',
        metaLabel: 'A4 পেজ · <200KB পোর্টাল',
      },
      'images-to-pdf': {
        title: 'ছবি থেকে PDF',
        shortTitle: 'ছবি থেকে PDF',
        description:
          'সার্টিফিকেট ও ছবিগুলোকে উন্নত মানের PDF বানান অথবা <500 KB / <1 MB সীমার মধ্যে রাখুন।',
        metaLabel: 'প্রিন্ট · সাইজ ক্যাপ',
      },
      'merge-split-pdf': {
        title: 'PDF মার্জ ও স্প্লিট',
        shortTitle: 'মার্জ ও স্প্লিট PDF',
        description:
          'একাধিক PDF একত্রিত করুন অথবা নির্দিষ্ট পেজ রেঞ্জ আলাদা করুন কোনো আপলোড ছাড়াই।',
        metaLabel: 'মার্জ · পেজ রেঞ্জ',
      },
      'organize-pdf': {
        title: 'PDF পেজ অর্গানাইজার',
        shortTitle: 'PDF সাজান',
        description:
          'ভিজ্যুয়াল থাম্বনেইল দেখে PDF পেজ সাজান, ৯০° ঘোরান এবং অপ্রয়োজনীয় পেজ মুছুন।',
        metaLabel: 'ক্রমানুসার · রোটেট · ডিলিট',
      },
      'pdf-compressor': {
        title: 'PDF কম্প্রেসর',
        shortTitle: 'PDF কম্প্রেসর',
        description:
          'বড় PDF ফাইলকে Low/Medium/High প্রিসেট বা নির্দিষ্ট KB/MB সীমায় ছোট করুন।',
        metaLabel: 'প্রিসেট · টার্গেট KB/MB',
      },
      'pdf-to-images': {
        title: 'PDF থেকে ছবি',
        shortTitle: 'PDF থেকে ছবি',
        description:
          'PDF-এর প্রতিটি পেজ ঝকঝকে JPG বা PNG ছবিতে রূপান্তর করুন ও .ZIP ডাউনলোড করুন।',
        metaLabel: 'JPG / PNG · বাল্ক ZIP',
      },
      'pdf-password': {
        title: 'PDF আনলক ও প্রোটেক্ট',
        shortTitle: 'আনলক / লক PDF',
        description:
          'ই-আধার, প্যান ও ব্যাংক স্টেটমেন্ট PDF আনলক করুন বা পাসওয়ার্ড দিয়ে নিরাপদে লক করুন।',
        metaLabel: 'আনলক · AES লক',
      },
      'sign-pdf': {
        title: 'সাইন, ফিল ও সেল্ফ-অ্যাটেস্ট PDF',
        shortTitle: 'সাইন ও সেল্ফ-অ্যাটেস্ট',
        description:
          'স্বাক্ষর আঁকুন বা আপলোড করুন, তারিখসহ ১-ট্যাপ সেল্ফ-অ্যাটেস্টেড স্ট্যাম্প PDF পেজে বসান।',
        metaLabel: 'স্বাক্ষর · সেল্ফ-অ্যাটেস্ট',
      },
      'pdf-stamp': {
        title: 'PDF ওয়াটারমার্ক ও পেজ নম্বর',
        shortTitle: 'ওয়াটারমার্ক ও নম্বর',
        description:
          'pdf-lib দিয়ে PDF-এর সব পেজে পেজ নম্বর (Page 1 of 10) এবং হালকা টেক্সট ওয়াটারমার্ক যোগ করুন।',
        metaLabel: 'পেজ নম্বর · ওয়াটারমার্ক',
      },
      'qr-studio': {
        title: 'QR কোড স্টুডিও',
        shortTitle: 'QR স্টুডিও',
        description:
          'URL, UPI, Wi-Fi ও WhatsApp-এর জন্য 1024px PNG ও ভেক্টর SVG QR কোড তৈরি ও স্ক্যান করুন।',
        metaLabel: '1024px PNG · SVG · স্ক্যান',
      },
      'social-cropper': {
        title: 'সোশ্যাল ক্রপার ও কনভার্টার',
        shortTitle: 'সোশ্যাল ক্রপার',
        description:
          '4:5, 9:16, 16:9 মাপে নো-ক্রপ ব্লার ব্যাকগ্রাউন্ড সহ ছবি সাজান বা JPG/PNG/WebP বদলান।',
        metaLabel: '4:5 · 9:16 · WebP',
      },
      'watermark-privacy': {
        title: 'বাল্ক ওয়াটারমার্ক ও EXIF ক্লিনার',
        shortTitle: 'ওয়াটারমার্ক ও EXIF',
        description:
          'একাধিক ছবিতে কাস্টম ওয়াটারমার্ক দিন এবং গোপন GPS/ক্যামেরা EXIF ডেটা মুছে ফেলুন।',
        metaLabel: 'ওয়াটারমার্ক · EXIF মুছুন',
      },
      'blur-redact': {
        title: 'প্রাইভেসি রিড্যাক্টর ও আধার মাস্কার',
        shortTitle: 'ব্লার ও মাস্ক',
        description:
          'গোপন নম্বর বা মুখ ঢাকতে গাউসিয়ান ব্লার, পিক্সেলেট, কালো বার বা আধার ৮-অঙ্ক মাস্ক বসান।',
        metaLabel: 'ব্লার · পিক্সেলেট · আধার',
      },
      'bulk-renamer': {
        title: 'ব্যাচ ফাইল রিনেমার ও ZIP টুল',
        shortTitle: 'ব্যাচ রিনেমার',
        description:
          'ক্রমিক নম্বর, প্রিফিক্স/সাফিক্স বা আন্ডারস্কোর দিয়ে একাধিক ফাইলের নাম বদলে .ZIP তৈরি করুন।',
        metaLabel: 'ক্রমিক · প্রিফিক্স · ZIP',
      },
    },
    examKit: {
      title: 'ভারতীয় পরীক্ষার ছবি ও স্বাক্ষর কিট',
      subtitle: 'SSC, UPSC, WBPSC, IBPS ও PAN নিয়ম অনুযায়ী পাসপোর্ট ছবি ও স্বাক্ষর তৈরি করুন।',
      trySamplePhoto: 'স্যাম্পল ছবি দেখুন',
      trySampleSignature: 'স্যাম্পল স্বাক্ষর দেখুন',
      passportLabel: 'পাসপোর্ট ছবি',
      passportDesc: '৩.৫ × ৪.৫ সেমি (SSC, UPSC, WBPSC, NEET)',
      signatureLabel: 'স্বাক্ষর',
      signatureDesc: 'পরিষ্কার #FFFFFF কাগজ + গাঢ় নীল/কালো কালি',
      documentLabel: 'PAN / আধার ডকুমেন্ট',
      documentDesc: '২০০ KB-এর নিচে পরিষ্কার ডকুমেন্ট স্ক্যান',
      uploadPrefix: 'আপলোড করুন:',
      uploadHint: 'পোর্টাল JPG তৈরির আগে নাম/তারিখ পট্টি বা কাগজ পরিষ্কার করার অপশন বেছে নিন।',
      selectPhoto: 'ছবি বেছে নিন',
      addNameDateStrip: 'নাম ও তারিখ পট্টি যোগ করুন',
      addNameDateDesc: 'ছবির নিচে পরিষ্কার সাদা ব্যানারে নাম ও তারিখ যোগ করে',
      candidateName: 'প্রার্থীর নাম',
      photoDate: 'ছবি তোলার তারিখ (DOP)',
      paperFixer: 'সাদা কাগজ পরিষ্কারক',
      paperFixerDesc: 'ধূসর ছায়া সরিয়ে বিশুদ্ধ #FFFFFF পটভূমি ও স্পষ্ট কালি তৈরি করে',
      generateBtn: 'তৈরি করুন:',
      regenerateBtn: 'আবার তৈরি করুন:',
      generatingBtn: 'পরীক্ষার JPG তৈরি হচ্ছে…',
      changePhoto: 'ছবি বদলান',
      downloadJpg: 'JPG ডাউনলোড করুন',
      loadedPreset: 'সক্রিয় পোর্টাল প্রিসেট',
      switchPortal: 'পোর্টাল বদলান',
      resetDefault: 'ডিফল্ট রিসেট',
    },
    examPresetsPage: {
      title: 'ভারতীয় পরীক্ষা পোর্টাল প্রিসেট ডিরেক্টরি',
      subtitle:
        'প্রধান পরীক্ষা পোর্টালের সঠিক ছবির মাপ, KB সীমা, স্বাক্ষর এবং নাম/তারিখের নিয়ম। রিসাইজারে অটো-লোড করতে প্রিসেট ব্যবহার করুন।',
      searchPlaceholder: 'পোর্টাল খুঁজুন... যেমন WBPSC, SSC, UPSC, NEET, PAN',
      filterAll: 'সব পোর্টাল',
      filterCentral: 'কেন্দ্রীয় সরকার',
      filterBankingRail: 'ব্যাংক ও রেল',
      filterEntrance: 'মেডিকেল ও ইঞ্জি.',
      filterStateId: 'রাজ্য ও আইডি',
      photoRules: 'পাসপোর্ট ছবি',
      signatureRules: 'স্বাক্ষর',
      dimensions: 'মাপ (Dimensions)',
      fileSize: 'ফাইল সাইজ',
      background: 'ব্যাকগ্রাউন্ড',
      nameDate: 'নাম ও তারিখ',
      required: 'আবশ্যক',
      optional: 'ঐচ্ছিক / আবশ্যক নয়',
      usePreset: 'প্রিসেট ব্যবহার করুন',
      noResults: 'আপনার খোঁজের সাথে কোনো পোর্টাল মেলেনি।',
    },
    recentPage: {
      title: 'লোকাল সাম্প্রতিক ফাইল ভল্ট',
      drawerTitle: 'সাম্প্রতিক ফাইল',
      subtitle:
        'আপনার শেষ ১০টি প্রসেস করা ফাইল ব্যক্তিগতভাবে ব্রাউজারের IndexedDB-তে সংরক্ষিত থাকে। কোনো সার্ভারে পাঠানো হয় না।',
      privacyBadge: 'IndexedDB-তে লোকাল সেভ করা · কোনো আপলোড নয়',
      emptyTitle: 'এখনো কোনো সাম্প্রতিক ফাইল নেই',
      emptyDesc:
        'যেকোনো ছবি, পরীক্ষার স্বাক্ষর, আইডি কার্ড বা PDF প্রসেস করুন — শেষ ১০টি আউটপুট এখানে দেখা যাবে।',
      exploreTools: 'সব টুলস দেখুন',
      downloadAgain: 'আবার ডাউনলোড',
      clearAll: 'সব লোকাল হিস্ট্রি মুছুন',
      itemCount: 'লোকালি সেভ করা',
      justNow: 'এইমাত্র',
      close: 'বন্ধ করুন',
    },
    bulkRenamer: {
      title: 'ব্যাচ ফাইল রিনেমার ও ZIP অর্গানাইজার',
      subtitle:
        'ক্রমিক নম্বর, প্রিফিক্স/সাফিক্স বা আন্ডারস্কোর দিয়ে ফাইলের নাম বদলান এবং একটি .ZIP ফাইলে ডাউনলোড করুন।',
      trySample: 'স্যাম্পল ফাইল দেখুন',
      dropTitle: 'নাম বদলাতে ও ZIP করতে ফাইল এখানে ছাড়ুন',
      dropSubtitle: 'ছবি, PDF, সার্টিফিকেট বা যেকোনো ডকুমেন্ট — ১০০% অফলাইন',
      selectFiles: 'ফাইল বেছে নিন',
      addMore: 'আরও ফাইল যোগ করুন',
      clearQueue: 'তালিকা মুছুন',
      patternMode: 'নামকরণের ধরন',
      sequentialMode: 'ক্রমিক নম্বর (Doc_01)',
      prefixSuffixMode: 'প্রিফিক্স / সাফিক্স',
      baseName: 'মূল নাম',
      separator: 'সেপারেটর',
      startFrom: 'শুরুর নম্বর',
      digits: 'অঙ্কের সংখ্যা',
      prefix: 'প্রিফিক্স (শুরুতে)',
      suffix: 'সাফিক্স (শেষে)',
      replaceSpaces: 'স্পেসের বদলে আন্ডারস্কোর (_) বসান',
      lowercase: 'সব অক্ষর ছোট হাতের (lowercase) করুন',
      zipName: 'আউটপুট ZIP ফাইলের নাম',
      previewTitle: 'নতুন ফাইলের নামের প্রিভিউ',
      originalName: 'আসল নাম',
      newName: 'নতুন নাম',
      startBtn: 'নাম বদলে ZIP ডাউনলোড করুন',
      packagingBtn: 'ZIP আর্কাইভ তৈরি হচ্ছে…',
      downloadAgain: 'ZIP আবার ডাউনলোড করুন',
      completedTitle: 'ZIP আর্কাইভ তৈরি!',
    },
    privacyPage: {
      badge: 'লোকাল-ফার্স্ট আর্কিটেকচার',
      title: 'ডিজাইনেই গোপনীয়তা — কোনো ডেটা ডিভাইসের বাইরে যায় না',
      subtitle:
        'পরীক্ষার ফর্ম, পরিচয়পত্র ও ব্যক্তিগত PDF-এর মতো সংবেদনশীল ডকুমেন্টের জন্য PixelVault তৈরি। প্রতিটি কাজ আপনার ব্রাউজারেই সম্পন্ন হয়।',
      verifyTitle: 'নিজেই অফলাইন মোড যাচাই করুন',
      verifyBody:
        'এয়ারপ্লেন মোড চালু করুন বা ওয়াই-ফাই বন্ধ করুন — ১৮টি টুলই সম্পূর্ণ গতিতে চলবে।',
      verifyMetric: '০ নেটওয়ার্ক আপলোড',
    },
    pwaToast: {
      message: '✨ PixelVault-এর নতুন আপডেট প্রস্তুত — রিফ্রেশ করতে ট্যাপ করুন',
      refresh: 'রিফ্রেশ',
    },
  },
};
