import type { Currency, Language } from './types/index.ts';

export const TRANSLATIONS: Record<
  Language,
  {
    tagline: string;
    heroHeadline: string;
    heroSubhead: string;
    tryNow: string;
    openStudio: string;
    promptPlaceholder: string;
    dropImagesHere: string;
    navStudio: string;
    navModels: string;
    navEditor: string;
    navProjects: string;
    navPricing: string;
    signIn: string;
    dashboard: string;
    freeModeTitle: string;
    howItWorksTitle: string;
    faqTitle: string;
    modelsTitle: string;
    galleryTitle: string;
    generateVideo: string;
    enhancePrompt: string;
    planStoryboard: string;
    exportMp4: string;
    signOut: string;
  }
> = {
  en: {
    tagline: 'Create Beyond Imagination.',
    heroHeadline: 'Create Stunning AI Videos From Images and Text',
    heroSubhead:
      'Direct multi-scene cinema from text prompts or reference frames. Enhance scripts with Gemini, synthesize clips via Google Veo or open-source GPU workers, and finish on a real FFmpeg timeline.',
    tryNow: 'Try Now',
    openStudio: 'Open Studio',
    promptPlaceholder:
      'Describe your scene, camera movement, lighting, and atmosphere...',
    dropImagesHere: 'Drag & drop JPG, PNG, or WEBP reference frames',
    navStudio: 'Studio',
    navModels: 'Models',
    navEditor: 'Editor',
    navProjects: 'Projects',
    navPricing: 'Pricing',
    signIn: 'Sign In',
    dashboard: 'Dashboard',
    freeModeTitle: 'Transparent Free Mode & Open-Source Inference',
    howItWorksTitle: 'From Brief to Final Cut in Four Steps',
    faqTitle: 'Frequently Asked Questions',
    modelsTitle: 'Modular AI Video Engine',
    galleryTitle: 'Director Frame Blueprints',
    generateVideo: 'Generate Video',
    enhancePrompt: 'Enhance with AI',
    planStoryboard: 'Plan Multi-Scene Storyboard',
    exportMp4: 'Export MP4 via FFmpeg',
    signOut: 'Sign Out',
  },
  bn: {
    tagline: 'কল্পনার সীমানা ছাড়িয়ে নির্মাণ করুন।',
    heroHeadline: 'টেক্সট এবং ছবি থেকে অসাধারণ এআই ভিডিও তৈরি করুন',
    heroSubhead:
      'টেক্সট প্রম্পট বা রেফারেন্স ছবি থেকে সরাসরি মাল্টি-সিন সিনেমা তৈরি করুন। জেমিনি দিয়ে প্রম্পট উন্নত করুন, গুগল ভিও বা ওপেন-সোর্স জিপিইউ দিয়ে ক্লিপ জেনারেট করুন এবং এফএফএমপেগ টাইমলাইনে এডিট করুন।',
    tryNow: 'এখনই চেষ্টা করুন',
    openStudio: 'স্টুডিও খুলুন',
    promptPlaceholder:
      'আপনার দৃশ্য, ক্যামেরার মুভমেন্ট, আলো এবং পরিবেশ বর্ণনা করুন...',
    dropImagesHere: 'JPG, PNG বা WEBP ছবি এখানে ড্র্যাগ ও ড্রপ করুন',
    navStudio: 'স্টুডিও',
    navModels: 'মডেলসমূহ',
    navEditor: 'এডিটর',
    navProjects: 'প্রজেক্ট',
    navPricing: 'মূল্য তালিকা',
    signIn: 'লগইন',
    dashboard: 'ড্যাশবোর্ড',
    freeModeTitle: 'স্বচ্ছ ফ্রি মোড এবং ওপেন-সোর্স ইনফারেন্স',
    howItWorksTitle: 'চার ধাপে আপনার সম্পূর্ণ ভিডিও',
    faqTitle: 'সাধারণ জিজ্ঞাসা',
    modelsTitle: 'মডিউলার এআই ভিডিও ইঞ্জিন',
    galleryTitle: 'সিনেমাটিক ফ্রেম ব্লুপ্রিন্ট',
    generateVideo: 'ভিডিও তৈরি করুন',
    enhancePrompt: 'এআই দিয়ে প্রম্পট উন্নত করুন',
    planStoryboard: 'স্টোরিবোর্ড পরিকল্পনা করুন',
    exportMp4: 'MP4 এক্সপোর্ট করুন',
    signOut: 'লগ আউট',
  },
};

export function formatCurrency(usdAmount: number, currency: Currency, bdtRate = 120): string {
  if (usdAmount === 0) {
    return currency === 'BDT' ? '৳0' : '$0';
  }
  if (currency === 'BDT') {
    const bdt = Math.round(usdAmount * bdtRate);
    return `৳${bdt.toLocaleString('en-US')}`;
  }
  return `$${usdAmount.toLocaleString('en-US')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}
