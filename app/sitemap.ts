import { MetadataRoute } from 'next';
import { getClubs } from '@/lib/services/clubs.service';
import { buildMicUrl } from '@/lib/utils/micUrl';
import { allMics } from '@/lib/data/micsSnapshot';

const boroughs = ['manhattan', 'brooklyn', 'queens', 'bronx', 'staten-island'];
const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const clubUrl = (name: string) =>
  `https://findopenmyc.com/clubs/${name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')}`;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Built from the in-memory snapshot + club seed, never Neon — the sitemap is
  // crawled routinely and a DB read here was a recurring compute wake. Records
  // without a recovered id (id 0) are skipped rather than emit /mics/0-...
  const micPages: MetadataRoute.Sitemap = allMics()
    .filter((m) => m.id)
    .map((m) => ({
      url: buildMicUrl(m),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));

  const clubPages: MetadataRoute.Sitemap = (await getClubs()).map((c) => ({
    url: clubUrl(c.name),
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  const boroughPages = boroughs.map((b) => ({
    url: `https://findopenmyc.com/mics/${b}`,
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }));

  const boroughDayPages = boroughs.flatMap((b) =>
    days.map((d) => ({
      url: `https://findopenmyc.com/mics/${b}/${d}`,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }))
  );

  return [
    {
      url: 'https://findopenmyc.com',
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: 'https://findopenmyc.com/mics',
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: 'https://findopenmyc.com/mics/tonight',
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: 'https://findopenmyc.com/mics/free',
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: 'https://findopenmyc.com/clubs',
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    ...clubPages,
    ...boroughPages,
    ...boroughDayPages,
    {
      url: 'https://findopenmyc.com/about',
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: 'https://findopenmyc.com/submit',
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: 'https://findopenmyc.com/contact',
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: 'https://findopenmyc.com/privacy',
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: 'https://findopenmyc.com/terms',
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    ...micPages,
  ];
}
