// Shared Tailwind CDN config (loaded right after cdn.tailwindcss.com)
// Palette & type scale modelled after vucko.co: neutral grey canvas, off-white cards,
// near-black ink, one grotesk family at book weight.
tailwind.config = {
    theme: {
        extend: {
            fontFamily: {
                sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
                display: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
            },
            fontSize: {
                xxs: ['0.6875rem', { lineHeight: '1.2' }],
                xs: ['0.8125rem', { lineHeight: '1.25' }],
                sm: ['0.875rem', { lineHeight: '1.4' }],
                md: ['1.25rem', { lineHeight: '1.2', letterSpacing: '-0.01em' }],
                lg: ['1.4375rem', { lineHeight: '1.2', letterSpacing: '-0.02em' }],
            },
            colors: {
                vucko: {
                    bg: '#EEEEEE',
                    card: '#FDFDFC',
                    pill: '#EEEEEE',
                    border: '#E4E4E2',
                    ink: '#080808',
                    muted: '#646464',
                    coral: '#FD4040',
                    mint: '#00E676'
                }
            },
            borderRadius: {
                card: '1.25rem',
                cta: '1rem'
            }
        }
    }
};
