/* =========================================================
   Case study renderer — shared by work.html & admin preview
   ========================================================= */
(function () {
    const { esc } = BM;

    BM.renderMarkdown = (md) => {
        if (!md) return '';
        const raw = window.marked ? window.marked.parse(md, { gfm: true, breaks: false }) : `<p>${esc(md)}</p>`;
        const clean = window.DOMPurify ? window.DOMPurify.sanitize(raw) : raw;
        const tpl = document.createElement('template');
        tpl.innerHTML = clean;
        const root = tpl.content;

        root.querySelectorAll('img').forEach((img) => {
            const src = img.getAttribute('src') || '';
            if (BM.isVideo(src)) {
                const v = document.createElement('video');
                v.src = BM.resolve(src);
                v.muted = true; v.loop = true; v.playsInline = true;
                v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('loop', '');
                v.setAttribute('preload', 'metadata');
                v.setAttribute('data-autoplay', '');
                img.replaceWith(v);
            } else {
                img.setAttribute('src', BM.resolve(src));
                img.setAttribute('loading', 'lazy');
            }
        });

        root.querySelectorAll('p').forEach((p) => {
            const text = p.textContent.trim();
            const onlyLink = p.children.length <= 1 && /^https?:\/\/\S+$/.test(text);
            if (onlyLink && BM.isEmbed(text)) {
                const div = document.createElement('div');
                div.className = 'embed';
                div.innerHTML = `<iframe src="${esc(BM.embedSrc(text))}" allow="fullscreen; picture-in-picture" allowfullscreen loading="lazy" title="Embedded video"></iframe>`;
                p.replaceWith(div);
            }
        });

        root.querySelectorAll('a[href^="http"]').forEach((a) => {
            a.setAttribute('target', '_blank');
            a.setAttribute('rel', 'noopener noreferrer');
        });

        const wrap = document.createElement('div');
        wrap.appendChild(root);
        return wrap.innerHTML;
    };

    function heroMedia(w) {
        if (w.video && BM.isEmbed(w.video)) {
            return `<iframe class="absolute inset-0 w-full h-full" src="${esc(BM.embedSrc(w.video))}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${esc(w.title)}"></iframe>`;
        }
        if (w.video && BM.isVideo(w.video)) {
            const poster = w.poster ? ` poster="${esc(BM.resolve(w.poster))}"` : '';
            return `<video class="absolute inset-0 w-full h-full object-cover bg-black" src="${esc(BM.resolve(w.video))}"${poster} controls playsinline preload="metadata"></video>`;
        }
        if (w.thumbnail) {
            return BM.mediaHTML(w.thumbnail, { poster: w.poster, alt: w.title, cls: 'absolute inset-0 w-full h-full object-cover', eager: true });
        }
        return BM.placeholderCover(w.client || w.title, BM.hash(w.slug || w.title));
    }

    function metaItem(label, value) {
        if (!value || (Array.isArray(value) && !value.length)) return '';
        const v = Array.isArray(value) ? value.join(', ') : value;
        return `<div class="p-4 rounded-xl bg-vucko-card border border-vucko-border">
            <span class="font-mono text-[10px] uppercase tracking-wider text-vucko-muted block">${esc(label)}</span>
            <span class="text-sm font-semibold text-vucko-ink mt-1 block">${esc(v)}</span>
        </div>`;
    }

    BM.renderCaseStudy = (w, opts = {}) => {
        const gallery = (w.gallery || []).filter(Boolean);
        const tags = (w.tags || []).map((t) => `<span class="px-2.5 py-1 rounded-full bg-vucko-bg border border-vucko-border font-mono text-[10px] text-vucko-muted">${esc(t)}</span>`).join('');
        const next = opts.next;

        return `
        <section class="max-w-[1220px] mx-auto px-5 sm:px-8 pt-8 pb-10">
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end pb-7">
                <div class="lg:col-span-8 space-y-3">
                    <div class="flex flex-wrap items-center gap-2">
                        ${w.category ? `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-vucko-ink text-vucko-card font-mono text-[10px] uppercase tracking-wider">${esc(w.category)}</span>` : ''}
                        ${w.year ? `<span class="px-3 py-1 rounded-full bg-vucko-card border border-vucko-border font-mono text-[10px] text-vucko-muted">${esc(w.year)}</span>` : ''}
                        ${w.sample ? `<span class="px-3 py-1 rounded-full bg-vucko-lime font-mono text-[10px] font-semibold text-vucko-ink">Sample — edit via dashboard</span>` : ''}
                    </div>
                    <h1 class="text-2xl sm:text-4xl font-bold tracking-tight leading-[1.14] text-vucko-ink">${esc(w.title)}</h1>
                </div>
                <div class="lg:col-span-4">
                    ${w.summary ? `<p class="text-sm text-vucko-muted leading-relaxed">${esc(w.summary)}</p>` : ''}
                </div>
            </div>

            <div class="rounded-2xl overflow-hidden bg-vucko-card border border-vucko-border p-1.5 shadow-sm">
                <div class="relative aspect-video w-full rounded-[11px] overflow-hidden bg-vucko-bg">
                    ${heroMedia(w)}
                </div>
            </div>

            <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
                ${metaItem('Client', w.client)}
                ${metaItem('Year', w.year)}
                ${metaItem('Role', w.role)}
                ${metaItem('Tools', w.tools)}
            </div>
        </section>

        <section class="max-w-[1220px] mx-auto px-5 sm:px-8 pb-10">
            <div class="rounded-2xl bg-vucko-card border border-vucko-border p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
                <aside class="lg:col-span-3 space-y-4 lg:sticky lg:top-24 self-start">
                    <span class="font-mono text-[10px] uppercase tracking-widest text-vucko-muted block">Case Study</span>
                    ${tags ? `<div class="flex flex-wrap gap-1.5">${tags}</div>` : ''}
                    ${w.externalUrl ? `<a href="${esc(w.externalUrl)}" target="_blank" rel="noopener noreferrer" class="bm-btn -dark -sm !w-full">${esc(w.externalLabel || 'View on ' + BM.externalPlatform(w.externalUrl))} ↗</a>` : ''}
                    ${w.video && BM.isEmbed(w.video) ? `<a href="${esc(w.video)}" target="_blank" rel="noopener noreferrer" class="bm-btn -sm !w-full">Watch on ${BM.youtubeId(w.video) ? 'YouTube' : 'Vimeo'} ↗</a>` : ''}
                </aside>
                <article class="lg:col-span-8 lg:col-start-5 prose-case">
                    ${BM.renderMarkdown(w.body) || (w.externalUrl
                        ? `<div class="p-6 sm:p-8 rounded-2xl bg-vucko-bg border border-vucko-border space-y-4">
                               <p class="text-vucko-ink font-semibold text-base">Full case study &amp; visual documentation available on ${esc(BM.externalPlatform(w.externalUrl))}.</p>
                               <a href="${esc(w.externalUrl)}" target="_blank" rel="noopener noreferrer" class="bm-btn -dark">${esc(w.externalLabel || 'Open on ' + BM.externalPlatform(w.externalUrl))} ↗</a>
                           </div>`
                        : '<p class="text-vucko-muted">Case study coming soon.</p>')}
                </article>
            </div>
        </section>

        ${gallery.length ? `
        <section class="max-w-[1220px] mx-auto px-5 sm:px-8 pb-10 space-y-4">
            <h2 class="font-mono text-[11px] uppercase tracking-widest font-semibold text-vucko-ink">Gallery</h2>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                ${gallery.map((g, i) => `
                    <div class="reveal relative ${i % 3 === 0 ? 'md:col-span-2 aspect-video' : 'aspect-[4/3]'} rounded-2xl overflow-hidden bg-vucko-card border border-vucko-border">
                        ${BM.mediaHTML(g, { cls: 'absolute inset-0 w-full h-full object-cover', alt: w.title + ' gallery ' + (i + 1) })}
                    </div>`).join('')}
            </div>
        </section>` : ''}

        ${w.credits ? `
        <section class="max-w-[1220px] mx-auto px-5 sm:px-8 pb-10">
            <div class="rounded-2xl bg-vucko-card border border-vucko-border p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-4">
                <span class="lg:col-span-3 font-mono text-[10px] uppercase tracking-widest text-vucko-muted">Credits</span>
                <p class="lg:col-span-8 lg:col-start-5 text-sm text-vucko-ink whitespace-pre-line leading-relaxed">${esc(w.credits)}</p>
            </div>
        </section>` : ''}

        ${next ? `
        <section class="max-w-[1220px] mx-auto px-5 sm:px-8 pb-12">
            <a href="work.html?slug=${encodeURIComponent(next.slug)}" class="group flex items-center justify-between gap-6 p-6 sm:p-8 rounded-2xl bg-vucko-ink text-vucko-card hover:bg-[#1a1a19] transition-colors">
                <div class="space-y-1 min-w-0">
                    <span class="font-mono text-[10px] uppercase tracking-widest text-white/50 block">Next Project</span>
                    <span class="text-lg sm:text-2xl font-bold tracking-tight block truncate">${esc(next.title)}</span>
                </div>
                <span class="w-11 h-11 rounded-full bg-vucko-lime text-vucko-ink group-hover:scale-105 flex items-center justify-center transition-transform shrink-0">
                    <i class="ph-bold ph-arrow-right text-base"></i>
                </span>
            </a>
        </section>` : ''}`;
    };
})();
