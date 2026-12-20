/* =========================================================
   Works Archive Page (works.html) — Vucko-style 3-Col Masonry
   ========================================================= */
(function () {
    const { esc } = BM;

    // Default Vucko-inspired editorial cadence: 2 tall portraits + 2 landscapes + repeat
    const AUTO_PATTERN = ['portrait', 'portrait', 'landscape', 'landscape', 'portrait', 'portrait', 'landscape', 'portrait'];

    function resolveAspect(w, i) {
        if (w.cardAspect === 'portrait' || w.cardAspect === 'landscape') return w.cardAspect;
        return AUTO_PATTERN[i % AUTO_PATTERN.length];
    }

    function masonryCard(w, i, aspect) {
        const link = BM.workHref(w);
        const extAttrs = link.external ? ' target="_blank" rel="noopener noreferrer"' : '';
        const ratioCls = aspect === 'portrait' ? 'aspect-[4/5]' : 'aspect-[16/10]';
        const thumb = w.thumbnail
            ? BM.mediaHTML(w.thumbnail, { poster: w.poster, alt: w.title, cls: 'absolute inset-0 w-full h-full object-cover' })
            : BM.placeholderCover(w.client || w.title, BM.hash(w.slug));
        const pillText = link.external
            ? (w.externalLabel || `View on ${link.platform} ↗`)
            : 'View project';

        return `
        <a href="${esc(link.href)}"${extAttrs} class="bm-work-card is-entering group" style="--card-delay:${Math.min(i, 10) * 55}ms">
            <div class="px-5 pt-4 pb-3.5 flex items-start justify-between gap-3">
                <div class="min-w-0">
                    <h2 class="text-[15px] font-semibold text-vucko-ink leading-snug truncate">${esc(w.title.replace(/^Sample\s*[—-]\s*/i, ''))}</h2>
                    <p class="text-xs text-vucko-muted truncate mt-0.5">${esc(w.client || w.category || '')}</p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0 pt-0.5">
                    ${link.external ? `<span class="px-2 py-0.5 rounded-full bg-vucko-bg border border-vucko-border font-mono text-[9px] uppercase tracking-wider text-vucko-muted">${esc(link.platform)} ↗</span>` : ''}
                    ${w.sample ? '<span class="px-2 py-0.5 rounded-full bg-vucko-lime font-mono text-[9px] font-semibold text-vucko-ink">Sample</span>' : ''}
                </div>
            </div>
            <div class="p-1 pt-0 mt-auto">
                <div class="relative ${ratioCls} w-full rounded-[16px] overflow-hidden bg-vucko-bg">
                    <div class="bm-work-media absolute inset-0">${thumb}</div>
                    <span class="bm-hub-pill">${esc(pillText)}</span>
                </div>
            </div>
        </a>`;
    }

    function columnCount() {
        if (window.innerWidth >= 1280) return 3;
        if (window.innerWidth >= 640) return 2;
        return 1;
    }

    document.addEventListener('DOMContentLoaded', async () => {
        BM.initChrome();

        let site = {};
        try { site = await BM.fetchJSON('data/site.json'); } catch (e) { /* noop */ }
        BM.applySite(site);
        const owner = (site.profile && site.profile.name) || 'Bagas Muadun';
        document.title = `Selected Works — ${owner}`;

        let works = [];
        try { works = (await BM.fetchJSON('data/works.json')).works || []; } catch (e) { /* noop */ }
        works = works.filter((w) => w.published !== false);
        works = works.map((w, i) => ({ w, i }))
            .sort((a, b) => (b.w.featured ? 1 : 0) - (a.w.featured ? 1 : 0) || a.i - b.i)
            .map((x) => x.w);

        // Hydrate Left Studio Dock tiles + tuck-in scroll
        const sidebarList = document.getElementById('sidebarWorks');
        const sidebarCount = document.getElementById('sidebarCount');
        if (sidebarCount) sidebarCount.textContent = `${works.length}`;
        if (sidebarList) {
            sidebarList.innerHTML = works.length
                ? works.map((w, i) => BM.renderWorkTile(w, i)).join('')
                : '<p class="text-xxs text-vucko-muted px-2 py-4">No projects yet.</p>';
            BM.observeMedia(sidebarList);
            BM.initSidebarTuck();
        }

        const grid = document.getElementById('worksMasonry');
        const filters = document.getElementById('worksFilters');
        const empty = document.getElementById('worksEmpty');
        const countEl = document.getElementById('worksCount');

        let activeCat = 'All';
        let currentCols = columnCount();

        function renderMasonry(cat) {
            activeCat = cat;
            const list = cat === 'All' ? works : works.filter((w) => w.category === cat);
            if (countEl) countEl.textContent = `${list.length} ${list.length === 1 ? 'Project' : 'Projects'}`;

            if (!list.length) {
                grid.innerHTML = '';
                empty.classList.remove('hidden');
                return;
            }
            empty.classList.add('hidden');

            const n = columnCount();
            currentCols = n;
            const cols = Array.from({ length: n }, () => ({ weight: 0, html: [] }));

            // Place cards left-to-right into the shortest column (true balanced masonry)
            list.forEach((w, i) => {
                const aspect = resolveAspect(w, i);
                const weight = aspect === 'portrait' ? 1.38 : 0.76;
                let target = 0;
                for (let c = 1; c < n; c++) {
                    if (cols[c].weight < cols[target].weight) target = c;
                }
                cols[target].html.push(masonryCard(w, i, aspect));
                cols[target].weight += weight;
            });

            grid.innerHTML = cols.map((c) => `<div class="flex flex-col gap-4 min-w-0">${c.html.join('')}</div>`).join('');
            BM.observeMedia(grid);
        }

        // Category Filter Chips
        const cats = ['All', ...new Set(works.map((w) => w.category).filter(Boolean))];
        if (filters && cats.length > 2) {
            filters.innerHTML = cats.map((c, i) => `<button type="button" class="chip ${i === 0 ? 'is-active' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
            filters.addEventListener('click', (e) => {
                const b = e.target.closest('[data-cat]');
                if (!b || b.dataset.cat === activeCat) return;
                filters.querySelectorAll('.chip').forEach((c) => c.classList.toggle('is-active', c === b));
                renderMasonry(b.dataset.cat);
            });
        }

        renderMasonry('All');

        // Re-layout cleanly only when column count changes on resize
        window.addEventListener('resize', () => {
            if (columnCount() !== currentCols) renderMasonry(activeCat);
        }, { passive: true });
    });
})();
