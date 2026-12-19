/* Case study page controller: work.html?slug=... */
(function () {
    function notFound(root) {
        root.innerHTML = `
        <section class="max-w-[1400px] mx-auto px-6 sm:px-10 lg:px-14 py-32 text-center space-y-6">
            <h1 class="font-display font-extrabold text-4xl sm:text-5xl text-vucko-ink">Project not found.</h1>
            <p class="text-vucko-muted">The case study you're looking for may have moved or is not published yet.</p>
            <a href="index.html" class="bm-btn -dark">Back to home</a>
        </section>`;
    }

    document.addEventListener('DOMContentLoaded', async () => {
        BM.initChrome();
        const root = document.getElementById('caseRoot');
        const slug = new URLSearchParams(location.search).get('slug');

        let site = {};
        try { site = await BM.fetchJSON('data/site.json'); } catch (e) { /* noop */ }
        BM.applySite(site);

        let works = [];
        try { works = (await BM.fetchJSON('data/works.json')).works || []; } catch (e) { /* noop */ }
        const published = works.filter((w) => w.published !== false);
        const idx = published.findIndex((w) => w.slug === slug);
        if (idx < 0) return notFound(root);

        const w = published[idx];
        const next = published.length > 1 ? published[(idx + 1) % published.length] : null;

        const ownerName = (site.profile && site.profile.name) || 'Bagas Muadun';
        document.title = `${w.title} — ${ownerName}`;
        const desc = w.summary || `Case study: ${w.title}`;
        document.querySelector('meta[name="description"]').setAttribute('content', desc);
        document.querySelector('meta[property="og:title"]').setAttribute('content', document.title);

        root.innerHTML = BM.renderCaseStudy(w, { next });
        BM.observeReveal(root);
        BM.observeMedia(root);
        window.scrollTo(0, 0);
    });
})();
