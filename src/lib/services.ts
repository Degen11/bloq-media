import type { INTERESTS } from '@lib/contact';
import type { IconName } from '@lib/icons';

// The three services, shared by the Services section, JSON-LD and /llms.txt.

export interface Service {
  title: string;
  description: string;
  icon: IconName;
  /** Says where the row goes: the contact form, with this service picked */
  cta: string;
  /** Option picked in the contact form when this service is clicked */
  interest: (typeof INTERESTS)[number];
}

export const services: Service[] = [
  {
    title: 'Content strategy',
    description:
      "A clear editorial plan tailored to your audience, goals, and the platforms they use. We map out what to publish, where, and how to measure whether it's working.",
    icon: 'pencil',
    cta: 'Ask about content strategy',
    interest: 'Content strategy',
  },
  {
    title: 'Digital marketing',
    description:
      'SEO, social, and targeted campaigns designed for the tech and blockchain audience. We get your brand in front of founders, investors, and early adopters, where they actually spend time.',
    icon: 'megaphone',
    cta: 'Ask about digital marketing',
    interest: 'Digital marketing',
  },
  {
    title: 'News & thought leadership',
    description:
      'Original articles, market reports, and op-eds that earn attention rather than fill column inches. We help you say something worth reading and build the credibility that comes with it.',
    icon: 'newspaper',
    cta: 'Ask about thought leadership',
    interest: 'Thought leadership',
  },
];
