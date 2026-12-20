/* =========================================================
   Home page — Warm Stone & Acid Lime hydration
   ========================================================= */
(function () {
    const { esc } = BM;
    const get = (obj, path) => path.split('.').reduce((o, k) => (o ? o[k] : undefined), obj);

    // ---------- Showreel, Texts & Hub GIF slots ----------
    async function initSlots() {
        let site = {};
        try { site = await BM.fetchJSON('data/site.json'); } catch (e) { /* noop */ }

        BM.applySite(site);

        document.querySelectorAll('[data-media-slot]').forEach((slot) => {
            const cfg = get(site, slot.dataset.mediaSlot);
            if (cfg && cfg.media) {
                BM.fillSlot(slot, cfg.media, {
                    poster: cfg.poster,
                    eager: slot.dataset.mediaSlot === 'showreel'
                });
            }
        });

        const reel = site.showreel || {};
        document.querySelectorAll('[data-showreel-trigger]').forEach((el) => {
            if (reel.youtube) {
                el.dataset.video = reel.youtube;
                if (el.tagName === 'A') el.href = reel.youtube;
            }
        });
        return site;
    }

    // ---------- Sidebar & Mobile Tile (staggered entrance + hover arrow) ----------
    function workTile(w, i = 0) {
        const link = BM.workHref(w);
        const extAttrs = link.external ? ' target="_blank" rel="noopener noreferrer"' : '';
        const thumb = w.thumbnail
            ? BM.mediaHTML(w.thumbnail, { poster: w.poster, alt: w.title, cls: 'absolute inset-0 w-full h-full object-cover' })
            : BM.placeholderCover('', BM.hash(w.slug));
        const sub = [w.client || w.category || '', link.external ? `${link.platform} ↗` : ''].filter(Boolean).join(' • ');
        const arrow = link.external ? '↗' : '→';
        return `
        <a href="${esc(link.href)}"${extAttrs} class="bm-tile group" style="--tile-delay:${Math.min(i, 8) * 55}ms">
            <span class="flex-1 min-w-0">
                <span class="flex items-center gap-1 text-xs font-semibold text-vucko-ink">
                    <span class="truncate">${esc(w.title.replace(/^Sample\s*[—-]\s*/i, ''))}</span>
                    <span class="bm-tile-arrow text-[11px] shrink-0">${arrow}</span>
                </span>
                <span class="block font-mono text-[10px] text-vucko-muted truncate mt-0.5">${esc(sub)}</span>
            </span>
            <span class="bm-tile-thumb">${thumb}</span>
        </a>`;
    }

    // ---------- Modal Work Card ----------
    function workModalCard(w) {
        const link = BM.workHref(w);
        const extAttrs = link.external ? ' target="_blank" rel="noopener noreferrer"' : '';
        const thumb = w.thumbnail
            ? BM.mediaHTML(w.thumbnail, { poster: w.poster, alt: w.title, cls: 'bm-thumb absolute inset-0 w-full h-full object-cover' })
            : BM.placeholderCover(w.client || w.title, BM.hash(w.slug));

        return `
        <a href="${esc(link.href)}"${extAttrs} class="bm-card p-2 flex flex-col group" data-category="${esc(w.category || '')}">
            <div class="relative aspect-[16/10] w-full rounded-[10px] overflow-hidden bg-vucko-bg">
                ${thumb}
                ${w.sample ? '<span class="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-full bg-vucko-lime text-vucko-ink font-mono text-[10px] font-semibold">Sample</span>' : ''}
                ${link.external ? `<span class="absolute top-2.5 right-2.5 z-10 px-2.5 py-0.5 rounded-full bg-vucko-ink/85 backdrop-blur-sm text-vucko-card font-mono text-[10px] font-semibold">${esc(link.platform)} ↗</span>` : ''}
            </div>
            <div class="px-2 pt-3 pb-1.5 space-y-1">
                <div class="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-vucko-muted">
                    <span>${esc(w.category || 'Case Study')}</span>
                    <span>${esc(w.year || (link.external ? link.platform + ' ↗' : '↗'))}</span>
                </div>
                <h3 class="text-sm font-semibold text-vucko-ink leading-snug">${esc(w.title)}</h3>
            </div>
        </a>`;
    }

    async function initWorks(site) {
        let works = [];
        try { works = (await BM.fetchJSON('data/works.json')).works || []; } catch (e) { /* noop */ }
        works = works.filter((w) => w.published !== false);
        works = works.map((w, i) => ({ w, i }))
            .sort((a, b) => (b.w.featured ? 1 : 0) - (a.w.featured ? 1 : 0) || a.i - b.i)
            .map((x) => x.w);

        const sidebarList = document.getElementById('sidebarWorks');
        const mobileStrip = document.getElementById('mobileWorks');
        if (sidebarList) {
            sidebarList.innerHTML = works.length
                ? works.map(workTile).join('')
                : '<p class="text-xxs text-vucko-muted px-2 py-4">No projects yet.</p>';
            BM.observeMedia(sidebarList);
        }
        if (mobileStrip) {
            mobileStrip.innerHTML = works.slice(0, 4).map(workTile).join('');
            BM.observeMedia(mobileStrip);
        }

        // Featured Hero Caption Bar + Media (supports explicit Showreel vs Featured Case Study mode)
        const heroMode = (site && site.hero && site.hero.mode) || 'auto';
        const featuredWork = works.find((w) => w.featured);
        const hero = heroMode === 'showreel'
            ? null
            : (heroMode === 'featured' ? (featuredWork || works[0] || null) : (featuredWork || null));

        const sum = document.getElementById('heroSummary');
        const title = document.getElementById('heroTitle');
        const client = document.getElementById('heroClient');
        const link = document.getElementById('heroViewLink');
        const mediaBox = document.getElementById('heroMediaSlot');
        const heroFrame = document.getElementById('heroFrameLink');
        const reel = (site && site.showreel) || {};

        if (hero) {
            if (sum) sum.textContent = hero.summary || 'Crafting compelling visual stories & motion systems.';
            if (title) title.textContent = hero.title.replace(/^Sample\s*[—-]\s*/i, '');
            if (client) client.textContent = [hero.client, hero.year, hero.category].filter(Boolean).join(' • ') || 'FEATURED PROJECT';
            if (link) {
                const h = BM.workHref(hero);
                link.onclick = null;
                link.href = h.href;
                if (h.external) {
                    link.target = '_blank';
                    link.rel = 'noopener noreferrer';
                    link.textContent = hero.externalLabel || `View on ${h.platform} ↗`;
                } else {
                    link.removeAttribute('target');
                    link.removeAttribute('rel');
                    link.textContent = 'View Case Study →';
                }
            }
            const heroMediaUrl = hero.thumbnail || reel.media;
            if (mediaBox && heroMediaUrl) {
                BM.fillSlot(mediaBox, heroMediaUrl, { poster: hero.poster || reel.poster, eager: true });
            }
            if (heroFrame && hero.video && BM.isEmbed(hero.video)) {
                heroFrame.dataset.video = hero.video;
                heroFrame.href = hero.video;
            }
        } else {
            const reelTitle = reel.title || 'Showreel 2023—2025';
            if (client) client.textContent = 'OFFICIAL SHOWREEL • MOTION & 3D';
            if (title) title.textContent = reelTitle;
            if (sum) sum.textContent = 'Click the reel to watch the full video, or explore selected works below.';
            if (link) {
                link.removeAttribute('target');
                link.removeAttribute('rel');
                link.href = '#works';
                link.textContent = 'All Works →';
                link.onclick = (e) => {
                    e.preventDefault();
                    if (window.openWorksModal) window.openWorksModal();
                };
            }
            if (mediaBox && reel.media) {
                BM.fillSlot(mediaBox, reel.media, { poster: reel.poster, eager: true });
            }
        }

        // All Works Modal grid + filters
        const modalGrid = document.getElementById('worksModalGrid');
        const modalFilters = document.getElementById('worksModalFilters');
        if (modalGrid) {
            const renderModal = (cat) => {
                const list = cat === 'All' ? works : works.filter((w) => w.category === cat);
                modalGrid.innerHTML = list.map(workModalCard).join('');
                BM.observeMedia(modalGrid);
            };
            const cats = ['All', ...new Set(works.map((w) => w.category).filter(Boolean))];
            if (modalFilters && cats.length > 2) {
                modalFilters.innerHTML = cats.map((c, i) => `<button type="button" class="chip ${i === 0 ? 'is-active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
                modalFilters.addEventListener('click', (e) => {
                    const b = e.target.closest('[data-cat]');
                    if (!b) return;
                    modalFilters.querySelectorAll('.chip').forEach((c) => c.classList.toggle('is-active', c === b));
                    renderModal(b.dataset.cat);
                });
            }
            renderModal('All');
        }
    }

    // ---------- Creative Workflow (Product-Card Style) ----------
    const APP_ICONS = {
        'after effects': 'ph-film-strip', 'blender': 'ph-cube', 'figma': 'ph-figma-logo',
        'photoshop': 'ph-image', 'illustrator': 'ph-pen-nib', 'ai agent': 'ph-cpu',
        'comfyui': 'ph-flow-arrow', 'premiere': 'ph-film-slate', 'cinema 4d': 'ph-cube-transparent'
    };
    const STATUS_BADGE = {
        'released': 'bg-vucko-lime text-vucko-ink',
        'beta': 'bg-vucko-ink text-vucko-card',
        'in development': 'bg-vucko-bg text-vucko-muted border border-vucko-border',
        'internal': 'bg-vucko-bg text-vucko-muted border border-vucko-border'
    };

    function toolCard(t) {
        const icon = APP_ICONS[(t.app || '').toLowerCase()] || 'ph-puzzle-piece';
        const statusKey = (t.status || '').toLowerCase();
        const media = t.media
            ? BM.mediaHTML(t.media, { poster: t.poster, alt: t.name, cls: 'bm-thumb absolute inset-0 w-full h-full object-cover' })
            : `<div class="bm-thumb absolute inset-0 bg-[#141413] flex items-center justify-between px-5 text-white">
                   <i class="ph-duotone ${icon} text-4xl text-vucko-lime"></i>
                   <span class="font-mono text-[11px] text-white/60 text-right max-w-[65%] truncate">${esc((t.features || [])[0] || t.type || '')}</span>
               </div>`;

        const tag = t.link ? 'a' : 'div';
        const attrs = t.link ? `href="${esc(t.link)}" target="_blank" rel="noopener noreferrer"` : '';
        const ver = t.version ? 'v' + String(t.version).trim().replace(/^v/i, '') : '';
        const meta = [t.app, t.type, ver].filter(Boolean).join(' • ');

        return `
        <${tag} ${attrs} class="reveal bm-card p-3.5 flex flex-col gap-3 group">
            <div class="flex items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-vucko-muted truncate">
                    <i class="bm-tool-icon ph ${icon} text-sm text-vucko-ink"></i>
                    ${esc(meta || 'Tool')}
                </span>
                ${t.status ? `<span class="px-2.5 py-0.5 rounded-full font-mono text-[10px] font-semibold shrink-0 ${STATUS_BADGE[statusKey] || 'bg-vucko-bg text-vucko-ink'}">${esc(t.status)}</span>` : ''}
            </div>

            <div class="space-y-1">
                <div class="flex items-center gap-2">
                    <h3 class="text-sm font-bold text-vucko-ink leading-snug truncate">${esc(t.name)}</h3>
                    ${t.sample ? '<span class="px-1.5 py-0.5 rounded bg-amber-200 text-vucko-ink font-mono text-[9px] font-semibold shrink-0">SAMPLE</span>' : ''}
                </div>
                ${t.description ? `<p class="text-xs text-vucko-muted line-clamp-2 leading-relaxed">${esc(t.description)}</p>` : ''}
            </div>

            <div class="relative aspect-[16/9] w-full rounded-[10px] overflow-hidden bg-vucko-bg mt-auto">
                ${media}
            </div>

            <div class="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider pt-0.5">
                <span class="text-vucko-muted">${esc(t.price || 'Tool')}</span>
                <span class="${t.link ? 'text-vucko-ink font-semibold group-hover:underline underline-offset-4' : 'text-vucko-muted'}">
                    ${t.link ? esc(t.linkLabel || 'Open') + ' ↗' : 'Coming soon'}
                </span>
            </div>
        </${tag}>`;
    }

    async function initTools() {
        const grid = document.getElementById('toolsGrid');
        if (!grid) return;
        let tools = [];
        try { tools = (await BM.fetchJSON('data/tools.json')).tools || []; } catch (e) { /* noop */ }
        tools = tools.filter((t) => t.published !== false);
        grid.innerHTML = tools.length
            ? tools.map(toolCard).join('')
            : '<p class="text-xs text-vucko-muted col-span-full py-6">Tools coming soon.</p>';
        BM.observeReveal(grid);
        BM.observeMedia(grid);
    }

    document.addEventListener('DOMContentLoaded', async () => {
        BM.initChrome();
        const site = await initSlots();
        await initWorks(site);
        await initTools();
    });
})();
