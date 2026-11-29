// ITConnect Internationalization (i18n) Engine
// Supports English, Hindi (हिंदी), and Marathi (मराठी)

export type SupportedLanguage = 'en' | 'hi' | 'mr';

export interface Translations {
  appName: string;
  home: string;
  personalChats: string;
  meetings: string;
  channels: string;
  directMessages: string;
  groups: string;
  settings: string;
  profile: string;
  adminCenter: string;
  logOut: string;
  online: string;
  away: string;
  dnd: string;
  offline: string;
  searchPlaceholder: string;
  typeMessage: string;
  send: string;
  reply: string;
  edit: string;
  delete: string;
  blockUser: string;
  unblockUser: string;
  reportUser: string;
  saveChanges: string;
  cancel: string;
  e2eProtected: string;
}

export const translations: Record<SupportedLanguage, Translations> = {
  en: {
    appName: 'ITConnect',
    home: 'Home',
    personalChats: 'Personal Chats',
    meetings: 'Meetings & Calls',
    channels: 'Channels',
    directMessages: 'Direct Messages',
    groups: 'Groups',
    settings: 'Settings',
    profile: 'Profile',
    adminCenter: 'Admin Center',
    logOut: 'Log out',
    online: 'Online',
    away: 'Away',
    dnd: 'Do Not Disturb',
    offline: 'Offline',
    searchPlaceholder: 'Search messages, channels, files... (Ctrl+K)',
    typeMessage: 'Type a message...',
    send: 'Send',
    reply: 'Reply',
    edit: 'Edit',
    delete: 'Delete',
    blockUser: 'Block User',
    unblockUser: 'Unblock User',
    reportUser: 'Report User',
    saveChanges: 'Save Changes',
    cancel: 'Cancel',
    e2eProtected: 'Messages and calls are end-to-end encrypted.',
  },
  hi: {
    appName: 'आईटीकनेक्ट',
    home: 'होम',
    personalChats: 'व्यक्तिगत चैट',
    meetings: 'मीटिंग और कॉल्स',
    channels: 'चैनल्स',
    directMessages: 'सीधे संदेश',
    groups: 'समूह (ग्रुप्स)',
    settings: 'सेटिंग्स',
    profile: 'प्रोफ़ाइल',
    adminCenter: 'एडमिन सेंटर',
    logOut: 'लॉग आउट',
    online: 'ऑनलाइन',
    away: 'दूर (Away)',
    dnd: 'परेशान न करें',
    offline: 'ऑफ़लाइन',
    searchPlaceholder: 'संदेश, चैनल खोजें... (Ctrl+K)',
    typeMessage: 'संदेश लिखें...',
    send: 'भेजें',
    reply: 'उत्तर दें',
    edit: 'संपादित करें',
    delete: 'हटाएं',
    blockUser: 'ब्लॉक करें',
    unblockUser: 'अनब्लॉक करें',
    reportUser: 'रिपोर्ट करें',
    saveChanges: 'बदलाव सहेजें',
    cancel: 'रद्द करें',
    e2eProtected: 'संदेश और कॉल एंड-टू-एंड एन्क्रिप्टेड हैं।',
  },
  mr: {
    appName: 'आयटीकनेक्ट',
    home: 'मुख्यपृष्ठ',
    personalChats: 'वैयक्तिक चॅट्स',
    meetings: 'मीटिंग्ज आणि कॉल्स',
    channels: 'चॅनेल्स',
    directMessages: 'थेट संदेश',
    groups: 'गट (ग्रुप्स)',
    settings: 'सेटिंग्ज',
    profile: 'प्रोफाइल',
    adminCenter: 'प्रशासक केंद्र (Admin)',
    logOut: 'लॉग आऊट',
    online: 'ऑनलाइन',
    away: 'व्यस्त (Away)',
    dnd: 'त्रास देऊ नका',
    offline: 'ऑफलाइन',
    searchPlaceholder: 'संदेश, चॅनेल्स शोधा... (Ctrl+K)',
    typeMessage: 'संदेश टाइप करा...',
    send: 'पाठवा',
    reply: 'उत्तर द्या',
    edit: 'संपादित करा',
    delete: 'हटवा',
    blockUser: 'ब्लॉक करा',
    unblockUser: 'अनब्लॉक करा',
    reportUser: 'तक्रार करा',
    saveChanges: 'बदल जतन करा',
    cancel: 'रद्द करा',
    e2eProtected: 'संदेश आणि कॉल्स पूर्णपणे एनक्रिप्ट केलेले आहेत.',
  },
};

const LANG_KEY = 'itconnect-language';

export function getCurrentLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') return 'en';
  const saved = localStorage.getItem(LANG_KEY) as SupportedLanguage | null;
  if (saved && (saved === 'en' || saved === 'hi' || saved === 'mr')) {
    return saved;
  }
  return 'en';
}

export function setLanguage(lang: SupportedLanguage) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(LANG_KEY, lang);
  window.dispatchEvent(new Event('languagechange'));
}

export function useI18n(): { t: Translations; lang: SupportedLanguage; setLang: (l: SupportedLanguage) => void } {
  const [lang, setLangState] = React.useState<SupportedLanguage>(getCurrentLanguage);

  React.useEffect(() => {
    const handle = () => setLangState(getCurrentLanguage());
    window.addEventListener('languagechange', handle);
    return () => window.removeEventListener('languagechange', handle);
  }, []);

  const setLang = (l: SupportedLanguage) => {
    setLanguage(l);
    setLangState(l);
  };

  return { t: translations[lang] || translations.en, lang, setLang };
}

import React from 'react';
