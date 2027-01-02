export type WebsiteSection = 'about' | 'contact';

export const WEBSITE_SECTIONS: readonly WebsiteSection[] = ['about', 'contact'];
export const WEBSITE_SECTION_LABELS: Record<WebsiteSection, string> = {
  about: 'درباره ما', contact: 'راه‌های ارتباطی',
};

export interface WebsiteContent {
  title: string; description: string;
  sections?: WebsiteSection[] | null;
  about?: string | null; contactPhone?: string | null; contactAddress?: string | null;
}

export function websiteSections(content: WebsiteContent | null | undefined): WebsiteSection[] {
  return [...(content?.sections ?? WEBSITE_SECTIONS)];
}
