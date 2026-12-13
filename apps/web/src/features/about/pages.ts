import type { Locale } from '../../lib/locale';
import { messages, type Messages } from '../../lib/messages';
import type { AboutPage } from './about-redirects';

type PageKey = keyof Messages['aboutUs']['pages'];

/** The message group (messages/*.json, aboutUs.pages) of each About page. */
export const PAGE_KEYS: Record<AboutPage, PageKey> = {
  '': 'home',
  '/about': 'about',
  '/how-it-works': 'howItWorks',
  '/for-buyers': 'forBuyers',
  '/for-property-owners': 'forPropertyOwners',
  '/for-agents': 'forAgents',
  '/for-professionals': 'forProfessionals',
  '/for-developers': 'forDevelopers',
  '/for-construction': 'forConstruction',
  '/for-design': 'forDesign',
  '/verification': 'verification',
  '/aqarati-broker': 'aqaratiBroker',
  '/ecosystem': 'ecosystem',
  '/faq': 'faq',
  '/contact': 'contact',
};

export function pageTexts(locale: Locale, page: AboutPage): { title: string; description: string } {
  return messages(locale).aboutUs.pages[PAGE_KEYS[page]];
}

/** The old site's numbers: the service fee rate and the example transaction of the fee card. */
export const FEE_PERCENT = 2;
export const EXAMPLE_TRANSACTION_OMR = 125_000;
