/* =========================================================
   Home page — Vucko-style layout hydration
   ========================================================= */
(function () {
    const { esc } = BM;
    const get = (obj, path) => path.split('.').reduce((o, k) => (o ? o[k] : undefined), obj);

    // ---------- Showreel & Hub GIF slots ----------
    async function initSlots() {
        let site = {};
        try { site = await BM.fetchJSON('data/site.json'); } catch (e) { /* noop */ }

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

    // ---------- Sidebar & Mobile Tile ----------
    function workTile(w) {
        const href = `work.html?slug=${encodeURIComponent(w.slug)}`;
        const thumb = w.thumbnail
            ? BM.mediaHTML(w.thumbnail, { poster: w.poster, alt: w.title, cls: 'absolute inset-0 w-full h-full object-cover' })
            : BM.placeholderCover('', BM.hash(w.slug));
        return `
        <a href="${href}" class="v-tile group">
            <span class="flex-1 min-w-0">
                <span class="block text-xs font-medium text-vucko-ink truncate">${esc(w.title.replace(/^Sample\s*[—-]\s*/i, ''))}</span>
                <span class="block text-xxs text-vucko-muted truncate mt-0.5">${esc(w.client || w.category || '')}</span>
            </span>
            <span class="v-tile-thumb">${thumb}</span>
        </a>`;
    }

    // ---------- Modal Work Card ----------
    function workModalCard(w) {
        const href = `work.html?slug=${encodeURIComponent(w.slug)}`;
        const thumb = w.thumbnail
            ? BM.mediaHTML(w.thumbnail, { poster: w.poster, alt: w.title, cls: 'v-thumb absolute inset-0 w-full h-full object-cover' })
            : BM.placeholderCover(w.client || w.title, BM.hash(w.slug));

        return `
        <a href="${href}" class="v-card group flex flex-col overflow-hidden" data-category="${esc(w.category || '')}">
            <div class="px-5 pt-5 pb-4 space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <div class="v-badge-pair">
                        ${w.category ? `<span class="v-badge">${esc(w.category)}</span>` : '<span class="v-badge">Work</span>'}
                        ${w.year ? `<span class="v-badge -sub">${esc(w.year)}</span>` : ''}
                    </div>
                    ${w.sample ? '<span class="px-2.5 py-1 rounded-full bg-amber-200 text-vucko-ink text-[10px] font-semibold">Sample</span>' : ''}
                </div>
                <h3 class="text-sm font-medium text-vucko-ink leading-snug">${esc(w.title)}</h3>
            </div>
            <div class="p-px mt-auto">
                <div class="relative aspect-[16/10] w-full rounded-b-[1.25rem] overflow-hidden bg-vucko-bg">
                    ${thumb}
                    <span class="v-hint-pill">View project</span>
                </div>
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

        // 1. Sidebar tiles + mobile strip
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

        // 2. Featured Hero Project overlay + media
        const hero = works[0];
        if (hero) {
            const sum = document.getElementById('heroSummary');
            const title = document.getElementById('heroTitle');
            const client = document.getElementById('heroClient');
            const link = document.getElementById('heroViewLink');
            const mediaBox = document.getElementById('heroMediaSlot');

            if (sum) sum.textContent = hero.summary || 'Crafting compelling visual stories & motion systems.';
            if (title) title.textContent = hero.title.replace(/^Sample\s*[—-]\s*/i, '');
            if (client) client.textContent = [hero.client, hero.year].filter(Boolean).join(' • ');
            if (link) link.href = `work.html?slug=${encodeURIComponent(hero.slug)}`;

            const heroMediaUrl = hero.thumbnail || (site && site.showreel && site.showreel.media);
            if (mediaBox && heroMediaUrl) {
                BM.fillSlot(mediaBox, heroMediaUrl, { poster: hero.poster || site?.showreel?.poster, eager: true });
            }
        }

        // 3. All Works Modal grid + filters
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

    // ---------- Creative Workflow / Tools (Vucko card geometry) ----------
    const APP_ICONS = {
        'after effects': 'ph-film-strip', 'blender': 'ph-cube', 'figma': 'ph-figma-logo',
        'photoshop': 'ph-image', 'illustrator': 'ph-pen-nib', 'ai agent': 'ph-cpu',
        'comfyui': 'ph-flow-arrow', 'premiere': 'ph-film-slate', 'cinema 4d': 'ph-cube-transparent'
    };

    function toolCard(t) {
        const icon = APP_ICONS[(t.app || '').toLowerCase()] || 'ph-puzzle-piece';
        const media = t.media
            ? BM.mediaHTML(t.media, { poster: t.poster, alt: t.name, cls: 'v-thumb absolute inset-0 w-full h-full object-cover' })
            : `<div class="v-thumb absolute inset-0 bg-[#121212] flex flex-col justify-between p-5 text-white">
                   <div class="flex items-center justify-between text-white/40 text-xxs">
                       <span>${esc(t.version ? 'v' + t.version : 'Workflow')}</span>
                       <span>${esc(t.price || '')}</span>
                   </div>
                   <div class="flex items-center justify-center">
                       <i class="ph-duotone ${icon} text-5xl text-white/75"></i>
                   </div>
                   <div class="text-[11px] text-white/55 truncate">${esc((t.features || [])[0] || t.type || '')}</div>
               </div>`;

        const tag = t.link ? 'a' : 'div';
        const attrs = t.link ? `href="${esc(t.link)}" target="_blank" rel="noopener noreferrer"` : '';
        const hint = t.link ? (t.linkLabel || 'Open tool') + ' ↗' : 'Coming soon';

        return `
        <${tag} ${attrs} class="reveal v-card group flex flex-col overflow-hidden">
            <div class="px-5 pt-5 pb-4 space-y-4">
                <div class="flex items-center justify-between gap-2">
                    <div class="v-badge-pair">
                        <span class="v-badge">${esc(t.app || 'Tool')}</span>
                        ${t.status ? `<span class="v-badge -sub">${esc(t.status)}</span>` : ''}
                    </div>
                    ${t.sample ? '<span class="px-2 py-0.5 rounded-full bg-amber-200 text-vucko-ink text-[10px] font-semibold">Sample</span>' : ''}
                </div>
                <div class="space-y-1">
                    <h3 class="text-sm font-medium text-vucko-ink leading-snug">${esc(t.name)}</h3>
                    ${t.description ? `<p class="text-xs text-vucko-muted line-clamp-2 leading-relaxed">${esc(t.description)}</p>` : ''}
                </div>
            </div>
            <div class="p-px mt-auto">
                <div class="relative aspect-[16/10] w-full rounded-b-[1.25rem] overflow-hidden bg-vucko-bg">
                    ${media}
                    <span class="v-hint-pill">${esc(hint)}</span>
                </div>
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
