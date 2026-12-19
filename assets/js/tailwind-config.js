// Shared Tailwind CDN config (loaded right after cdn.tailwindcss.com)
// Warm Stone editorial palette + Plus Jakarta Sans & JetBrains Mono
tailwind.config = {
    theme: {
        extend: {
            fontFamily: {
                sans: ['Plus Jakarta Sans', 'ui-sans-serif', 'system-ui', 'sans-serif'],
                display: ['Plus Jakarta Sans', 'ui-sans-serif', 'system-ui', 'sans-serif'],
                mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
            },
            fontSize: {
                xxs: ['0.6875rem', { lineHeight: '1.2' }],
                xs: ['0.8125rem', { lineHeight: '1.3' }],
                sm: ['0.875rem', { lineHeight: '1.45' }],
                md: ['1.25rem', { lineHeight: '1.25', letterSpacing: '-0.015em' }],
                lg: ['1.5rem', { lineHeight: '1.2', letterSpacing: '-0.02em' }],
            },
            colors: {
                vucko: {
                    bg: '#F5F4F0',
                    card: '#FFFFFF',
                    pill: '#ECEBE5',
                    border: '#E5E4DF',
                    ink: '#111110',
                    muted: '#666560',
                    coral: '#FD4040',
                    mint: '#00E676',
                    lime: '#D4FF00'
                }
            }
        }
    }
};
