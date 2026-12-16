import { useWorkspace } from '../../context/WorkspaceContext';
import type { WorkspaceLanguage } from '../../types/workspace';

export type SupportedLocaleCode = 'en' | 'hi';

export interface TranslationDictionary {
  brandTagline: string;
  nav: {
    home: string;
    create: string;
    templates: string;
    projects: string;
    writer: string;
    bgRemover: string;
    designChecker: string;
    planner: string;
    library: string;
    brand: string;
    teams: string;
    plans: string;
    account: string;
    settings: string;
    admin: string;
    features: string;
    about: string;
    contact: string;
    help: string;
    privacy: string;
    terms: string;
    toolsGroup: string;
    workspaceGroup: string;
    more: string;
    signIn: string;
    signingIn: string;
    lightMode: string;
    darkMode: string;
  };
  hero: {
    eyebrow: string;
    headline: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    aiQuickLink: string;
  };
  templates: {
    sectionTitle: string;
    sectionSubtitle: string;
    searchPlaceholder: string;
    favoritesLabel: string;
    sortFeatured: string;
    sortRecent: string;
    sortMostUsed: string;
    preview: string;
    useTemplate: string;
    viewAllTemplates: string;
    emptyTitle: string;
    emptyDescription: string;
    emptyFavoritesTitle: string;
    emptyFavoritesDescription: string;
    resetFilters: string;
    countLabel: (shown: number, total: number) => string;
    projectNameLabel: string;
    openInEditor: string;
    editableCopyNote: string;
  };
  home: {
    quickActions: string;
    recentProjects: string;
    viewAll: string;
    noProjectsTitle: string;
    noProjectsDesc: string;
    startFirstDesign: string;
    creativeLibrary: string;
    openLibrary: string;
  };
  footer: {
    productHeading: string;
    companyHeading: string;
    legalHeading: string;
    languageLabel: string;
    draftNotice: string;
  };
}

const EN: TranslationDictionary = {
  brandTagline: 'Simple to Use. Powerful to Create.',
  nav: {
    home: 'Home',
    create: 'Create Design',
    templates: 'Templates',
    projects: 'My Projects',
    writer: 'AI Content Writer',
    bgRemover: 'Background Remover',
    designChecker: 'AI Design Checker',
    planner: 'Social Planner',
    library: 'Cloud Library',
    brand: 'Brand Workspace',
    teams: 'Team Workspace',
    plans: 'Pricing & Plans',
    account: 'Account',
    settings: 'Settings',
    admin: 'Admin Dashboard',
    features: 'Features',
    about: 'About PIXORA',
    contact: 'Contact',
    help: 'Help / FAQ',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    toolsGroup: 'Creative Tools',
    workspaceGroup: 'Workspace',
    more: 'More',
    signIn: 'Sign In',
    signingIn: 'Signing in...',
    lightMode: 'Light appearance',
    darkMode: 'Dark appearance',
  },
  hero: {
    eyebrow: 'PIXORA STUDIO · Simple to Use. Powerful to Create.',
    headline: 'Turn Your Ideas Into Professional Designs.',
    subtitle:
      'Create social posts, stories, YouTube thumbnails, business posters, marketing ads, and festival greetings in a fast browser editor with ready-to-edit templates, Hindi & English typography, and AI design tools.',
    primaryCta: 'Start Creating',
    secondaryCta: 'Browse Templates',
    aiQuickLink: 'AI Design Generator',
  },
  templates: {
    sectionTitle: 'Ready-to-Edit Templates',
    sectionSubtitle:
      'Every template opens as an editable copy in the canvas editor—customize text, photos, shapes, colors, and layers while keeping the original intact.',
    searchPlaceholder: 'Search templates (e.g. Instagram, poster, Holi, YouTube, ad)...',
    favoritesLabel: 'Saved',
    sortFeatured: 'Featured',
    sortRecent: 'Recently Added',
    sortMostUsed: 'Most Used by You',
    preview: 'Preview',
    useTemplate: 'Use Template',
    viewAllTemplates: 'View full gallery',
    emptyTitle: 'No templates match this filter yet',
    emptyDescription:
      'Try clearing your search terms or switching to another category to browse all available editable templates.',
    emptyFavoritesTitle: 'No saved templates match',
    emptyFavoritesDescription:
      'Tap the heart icon on any template card to keep your go-to layouts handy here.',
    resetFilters: 'Reset filters',
    countLabel: (shown, total) => `${shown} of ${total} editable templates`,
    projectNameLabel: 'Editable Copy Name',
    openInEditor: 'Use Template in Editor',
    editableCopyNote: 'Opens a private editable copy saved to My Projects. The original template stays unchanged.',
  },
  home: {
    quickActions: 'Quick Actions',
    recentProjects: 'Recently Created Projects',
    viewAll: 'View all',
    noProjectsTitle: 'No projects created yet',
    noProjectsDesc:
      'Pick any template above, start a blank canvas, or generate a layout with AI. Your editable designs appear here automatically.',
    startFirstDesign: 'Start Creating',
    creativeLibrary: 'Creative Library',
    openLibrary: 'Open library',
  },
  footer: {
    productHeading: 'Product',
    companyHeading: 'Resources',
    legalHeading: 'Trust & Legal',
    languageLabel: 'Language',
    draftNotice: 'Pre-launch workspace · Legal policies are drafts pending formal counsel review.',
  },
};

const HI: TranslationDictionary = {
  brandTagline: 'उपयोग में सरल। निर्माण में शक्तिशाली।',
  nav: {
    home: 'होम',
    create: 'नया डिज़ाइन बनाएँ',
    templates: 'टेम्पलेट्स',
    projects: 'मेरे प्रोजेक्ट्स',
    writer: 'AI कंटेंट राइटर',
    bgRemover: 'बैकग्राउंड रिमूवर',
    designChecker: 'AI डिज़ाइन चेकर',
    planner: 'सोशल प्लानर',
    library: 'क्लाउड लाइब्रेरी',
    brand: 'ब्रांड वर्कस्पेस',
    teams: 'टीम वर्कस्पेस',
    plans: 'प्लान और मूल्य',
    account: 'अकाउंट',
    settings: 'सेटिंग्स',
    admin: 'एडमिन डैशबोर्ड',
    features: 'फीचर्स',
    about: 'PIXORA के बारे में',
    contact: 'संपर्क करें',
    help: 'सहायता / FAQ',
    privacy: 'गोपनीयता नीति',
    terms: 'सेवा की शर्तें',
    toolsGroup: 'क्रिएटिव टूल्स',
    workspaceGroup: 'वर्कस्पेस',
    more: 'अधिक',
    signIn: 'साइन इन',
    signingIn: 'साइन इन हो रहा है...',
    lightMode: 'लाइट थीम',
    darkMode: 'डार्क थीम',
  },
  hero: {
    eyebrow: 'PIXORA STUDIO · उपयोग में सरल। निर्माण में शक्तिशाली।',
    headline: 'अपने विचारों को प्रोफेशनल डिज़ाइन में बदलें।',
    subtitle:
      'सोशल पोस्ट, पोस्टर, यूट्यूब थंबनेल और बिज़नेस प्रमोशन एक तेज़ एडिटर में बनाएँ—रियल एडिटेबल टेम्पलेट्स, हिंदी व अंग्रेज़ी फ़ॉन्ट्स और वैकल्पिक AI सहायता के साथ।',
    primaryCta: 'डिज़ाइन बनाएँ',
    secondaryCta: 'टेम्पलेट्स देखें',
    aiQuickLink: 'AI से बनाएँ',
  },
  templates: {
    sectionTitle: 'प्रमुख एडिटेबल टेम्पलेट्स',
    sectionSubtitle:
      'हर टेम्पलेट एडिटर में एक स्वतंत्र एडिटेबल कॉपी के रूप में खुलता है—टेक्स्ट, फ़ोटो, रंग, शेप्स और लेयर्स आसानी से बदलें।',
    searchPlaceholder: 'टेम्पलेट खोजें (जैसे: रेस्टोरेंट, त्योहार, पोस्टर, YouTube)...',
    favoritesLabel: 'सेव किए गए',
    sortFeatured: 'प्रमुख',
    sortRecent: 'नवीनतम',
    sortMostUsed: 'सबसे अधिक उपयोग किए गए',
    preview: 'प्रीव्यू',
    useTemplate: 'टेम्पलेट चुनें',
    viewAllTemplates: 'सभी टेम्पलेट्स देखें',
    emptyTitle: 'इस फ़िल्टर से कोई टेम्पलेट नहीं मिला',
    emptyDescription:
      'सभी उपलब्ध एडिटेबल टेम्पलेट्स देखने के लिए खोज शब्द बदलें या दूसरी श्रेणी चुनें।',
    emptyFavoritesTitle: 'कोई सेव किया गया टेम्पलेट नहीं मिला',
    emptyFavoritesDescription:
      'अपने पसंदीदा लेआउट्स को यहाँ सहेजने के लिए किसी भी टेम्पलेट पर हार्ट आइकन दबाएँ।',
    resetFilters: 'फ़िल्टर रीसेट करें',
    countLabel: (shown, total) => `${total} में से ${shown} एडिटेबल टेम्पलेट्स`,
    projectNameLabel: 'आपके प्रोजेक्ट का नाम',
    openInEditor: 'एडिटर में टेम्पलेट खोलें',
    editableCopyNote: 'आपके प्रोजेक्ट्स में एक निजी एडिटेबल कॉपी सेव होती है। मूल टेम्पलेट सुरक्षित रहता है।',
  },
  home: {
    quickActions: 'त्वरित कार्य',
    recentProjects: 'हाल के प्रोजेक्ट्स',
    viewAll: 'सभी देखें',
    noProjectsTitle: 'अभी कोई सेव किया गया प्रोजेक्ट नहीं है',
    noProjectsDesc:
      'ऊपर दिए गए किसी भी टेम्पलेट को चुनें, नया कैनवास शुरू करें, या AI से डिज़ाइन बनाएँ।',
    startFirstDesign: 'पहला डिज़ाइन शुरू करें',
    creativeLibrary: 'क्रिएटिव लाइब्रेरी',
    openLibrary: 'लाइब्रेरी खोलें',
  },
  footer: {
    productHeading: 'प्रोडक्ट',
    companyHeading: 'संसाधन',
    legalHeading: 'विश्वास और नीतियाँ',
    languageLabel: 'भाषा',
    draftNotice: 'प्री-लॉन्च वर्कस्पेस · कानूनी नीतियाँ औपचारिक समीक्षा के लिए ड्राफ्ट हैं।',
  },
};

export function resolveLocaleCode(language: WorkspaceLanguage): SupportedLocaleCode {
  return language === 'hi-IN' ? 'hi' : 'en';
}

export function getTranslations(language: WorkspaceLanguage): TranslationDictionary {
  return resolveLocaleCode(language) === 'hi' ? HI : EN;
}

export function useI18n() {
  const { settings, updateSettings } = useWorkspace();
  const localeCode = resolveLocaleCode(settings.language);
  const t = getTranslations(settings.language);

  const toggleHindiEnglish = () => {
    updateSettings({ language: localeCode === 'hi' ? 'en-US' : 'hi-IN' });
  };

  return {
    localeCode,
    language: settings.language,
    isHindi: localeCode === 'hi',
    t,
    toggleHindiEnglish,
  };
}
