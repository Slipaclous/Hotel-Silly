import { HOTEL, absoluteUrl, cleanText, pick } from '@/lib/hotel-info';
import { localizedUrl, SITE_URL } from '@/lib/seo';

type EventRow = {
    id: number;
    title: string;
    description: string;
    imageUrl: string;
    date: Date | null;
    bookingUrl?: string | null;
    [key: string]: unknown;
};

/** Premier prix en euros trouvé dans un texte ("55 € par adulte" -> 55). */
function firstEuroPrice(text: string): number | undefined {
    const m = text.match(/(\d+(?:[.,]\d{1,2})?)\s*€|€\s*(\d+(?:[.,]\d{1,2})?)/);
    const v = m?.[1] ?? m?.[2];
    return v ? Number(v.replace(',', '.')) : undefined;
}

/** Durée en heures lue dans un texte ("3h", "2 h 30", "4 heures") ; 3 h par défaut. */
function durationHours(text: string): number {
    const m = text.match(/(\d+(?:[.,]\d+)?)\s*(?:h|heures?|hours?|uur)\s*(\d{1,2})?/i);
    if (!m) return 3;
    const h = Number(m[1].replace(',', '.')) + (m[2] ? Number(m[2]) / 60 : 0);
    return h > 0 && h <= 24 ? h : 3;
}

/**
 * Données structurées schema.org/Event pour les événements datés à venir
 * (brunchs…) : éligibles aux résultats « Événements » de Google.
 * Les formules permanentes (sans date) ne sont pas des événements.
 */
export default function EventsJsonLd({ events, locale }: { events: EventRow[]; locale: string }) {
    const pageUrl = localizedUrl(locale, '/evenements');
    const dated = events.filter((e) => e.date);
    if (dated.length === 0) return null;

    const data = dated.map((e) => {
        const description = cleanText(pick(e, 'description', locale)).replace(/\n+/g, ' ');
        const price = firstEuroPrice(description);
        const bookingUrl = pick(e, 'bookingUrl', locale);
        const name = pick(e, 'title', locale);
        const start = e.date!;
        const end = new Date(start.getTime() + durationHours(cleanText(pick(e, 'duration', locale))) * 3_600_000);
        const created = e.createdAt instanceof Date ? e.createdAt : null;
        const validFrom = (created && created < start ? created : new Date(start.getTime() - 30 * 86_400_000)).toISOString();
        const image = absoluteUrl(e.imageUrl || HOTEL.image);
        const hotelOrg = { '@type': 'Organization', name: HOTEL.name, url: SITE_URL };
        return {
            '@context': 'https://schema.org',
            '@type': 'Event',
            name,
            description: (description || `${name} — ${HOTEL.name}`).slice(0, 500),
            startDate: start.toISOString(),
            endDate: end.toISOString(),
            eventStatus: 'https://schema.org/EventScheduled',
            eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
            image: [image],
            url: pageUrl,
            location: {
                '@type': 'Place',
                name: HOTEL.name,
                address: { '@type': 'PostalAddress', ...HOTEL.address },
                geo: { '@type': 'GeoCoordinates', ...HOTEL.geo },
            },
            organizer: hotelOrg,
            performer: hotelOrg,
            ...(price
                ? {
                    offers: {
                        '@type': 'Offer',
                        price,
                        priceCurrency: 'EUR',
                        url: bookingUrl || pageUrl,
                        availability: 'https://schema.org/InStock',
                        validFrom,
                    },
                }
                : {}),
        };
    });

    return (
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
        />
    );
}
