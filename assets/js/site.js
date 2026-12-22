/* =========================================================
   Bagas Muadun Portfolio — shared helpers (all pages)
   ========================================================= */
(function () {
    const BM = {};
    BM.base = window.BM_BASE || '';
    BM.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    BM.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    BM.resolve = (p) => {
        if (!p) return '';
        if (/^(https?:|data:|blob:|\/)/.test(p)) return p;
        return BM.base + p;
    };

    BM.fetchJSON = async (path) => {
        const res = await fetch(BM.resolve(path), { cache: 'no-cache' });
        if (!res.ok) throw new Error('Failed to load ' + path);
        return res.json();
    };

    BM.isVideo = (url) => /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url || '');

    BM.youtubeId = (url) => {
        const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
        return m ? m[1] : null;
    };
    BM.vimeoId = (url) => {
        const m = String(url || '').match(/vimeo\.com\/(?:video\/)?(\d+)/);
        return m ? m[1] : null;
    };
    BM.isEmbed = (url) => !!(BM.youtubeId(url) || BM.vimeoId(url));

    BM.externalPlatform = (url) => {
        const u = String(url || '').toLowerCase();
        if (u.includes('behance.net')) return 'Behance';
        if (u.includes('instagram.com')) return 'Instagram';
        if (u.includes('youtube.com') || u.includes('youtu.be')) return 'YouTube';
        if (u.includes('dribbble.com')) return 'Dribbble';
        if (u.includes('vimeo.com')) return 'Vimeo';
        return 'External';
    };

    BM.workHref = (w) => {
        if (w && w.openExternal && w.externalUrl) {
            return { href: w.externalUrl, external: true, platform: BM.externalPlatform(w.externalUrl) };
        }
        return { href: `work.html?slug=${encodeURIComponent(w.slug)}`, external: false, platform: '' };
    };

    BM.embedSrc = (url, autoplay = false) => {
        const yt = BM.youtubeId(url);
        if (yt) return `https://www.youtube-nocookie.com/embed/${yt}?rel=0&modestbranding=1${autoplay ? '&autoplay=1' : ''}`;
        const vm = BM.vimeoId(url);
        if (vm) return `https://player.vimeo.com/video/${vm}?title=0&byline=0&portrait=0${autoplay ? '&autoplay=1' : ''}`;
        return null;
    };

    BM.mediaHTML = (url, opts = {}) => {
        if (!url) return '';
        const src = BM.esc(BM.resolve(url));
        const cls = BM.esc(opts.cls || 'w-full h-full object-cover');
        const alt = BM.esc(opts.alt || '');
        if (BM.isVideo(url)) {
            const poster = opts.poster ? ` poster="${BM.esc(BM.resolve(opts.poster))}"` : '';
            return `<video class="${cls}" src="${src}"${poster} muted loop playsinline preload="metadata" data-autoplay aria-label="${alt}"></video>`;
        }
        return `<img class="${cls}" src="${src}" alt="${alt}" loading="${opts.eager ? 'eager' : 'lazy'}" decoding="async">`;
    };

    const videoObserver = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
            const v = e.target;
            if (e.isIntersecting && !BM.reducedMotion) {
                const p = v.play();
                if (p && p.catch) p.catch(() => {});
            } else {
                v.pause();
            }
        });
    }, { threshold: 0.1 });

    BM.observeMedia = (root = document) => {
        root.querySelectorAll('video[data-autoplay]').forEach((v) => {
            if (v.dataset.observed) return;
            v.dataset.observed = '1';
            videoObserver.observe(v);
        });
    };

    const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');
                revealObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.06 });

    BM.observeReveal = (root = document) => {
        root.querySelectorAll('.reveal:not(.active)').forEach((el) => revealObserver.observe(el));
    };

    BM.fillSlot = (slot, url, opts = {}) => {
        if (!slot || !url) return;
        slot.innerHTML = BM.mediaHTML(url, opts);
        const el = slot.firstElementChild;
        const ready = () => slot.classList.add('is-ready');
        if (el.tagName === 'VIDEO') {
            el.addEventListener('loadeddata', ready, { once: true });
        } else {
            el.complete ? ready() : el.addEventListener('load', ready, { once: true });
        }
        el.addEventListener('error', () => slot.remove(), { once: true });
        BM.observeMedia(slot);
    };

    // ---------- Toast ----------
    BM.toast = (msg) => {
        let box = document.getElementById('bmToast');
        if (!box) {
            box = document.createElement('div');
            box.id = 'bmToast';
            box.className = 'fixed bottom-5 left-1/2 -translate-x-1/2 z-[80] px-4 py-2.5 rounded-full bg-vucko-ink text-vucko-card text-xs font-medium shadow-lg transition-all duration-300 opacity-0 translate-y-2 pointer-events-none';
            document.body.appendChild(box);
        }
        box.textContent = msg;
        requestAnimationFrame(() => box.classList.remove('opacity-0', 'translate-y-2'));
        clearTimeout(box._t);
        box._t = setTimeout(() => box.classList.add('opacity-0', 'translate-y-2'), 2400);
    };

    // ---------- Video lightbox (YouTube / Vimeo / MP4) ----------
    BM.openVideo = (url) => {
        let box = document.getElementById('videoLightbox');
        if (!box) {
            box = document.createElement('div');
            box.id = 'videoLightbox';
            box.className = 'fixed inset-0 z-[70] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-10';
            box.innerHTML = `
                <button type="button" data-close class="absolute top-5 right-5 w-11 h-11 rounded-full bg-vucko-card text-vucko-ink flex items-center justify-center hover:scale-105 transition-transform" aria-label="Close video">
                    <i class="ph-bold ph-x text-lg"></i>
                </button>
                <div class="w-full max-w-6xl aspect-video rounded-[1.25rem] overflow-hidden bg-black shadow-2xl" data-frame></div>`;
            document.body.appendChild(box);
            box.addEventListener('click', (e) => {
                if (e.target === box || e.target.closest('[data-close]')) BM.closeVideo();
            });
        }
        const frame = box.querySelector('[data-frame]');
        const embed = BM.embedSrc(url, true);
        frame.innerHTML = embed
            ? `<iframe src="${BM.esc(embed)}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="Video player"></iframe>`
            : `<video src="${BM.esc(BM.resolve(url))}" controls autoplay playsinline></video>`;
        box.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    };
    BM.closeVideo = () => {
        const box = document.getElementById('videoLightbox');
        if (!box) return;
        box.querySelector('[data-frame]').innerHTML = '';
        box.classList.add('hidden');
        document.body.style.overflow = '';
    };

    // ---------- Placeholder cover ----------
    const PALETTES = [
        ['#FD4040', '#FF9500'], ['#0057FF', '#7C3AED'], ['#059669', '#10B981'],
        ['#080808', '#3A3A37'], ['#EC4899', '#F59E0B'], ['#0EA5E9', '#22D3EE']
    ];
    BM.placeholderCover = (title, seed = 0) => {
        const [a, b] = PALETTES[Math.abs(seed) % PALETTES.length];
        return `<div class="placeholder-cover" style="background-image:linear-gradient(135deg, ${a}, ${b}, ${a})">
            ${title ? `<span class="font-medium text-white/95 text-sm sm:text-base leading-tight tracking-tight">${BM.esc(title)}</span>` : ''}
        </div>`;
    };
    BM.hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0);

    // ---------- Digital Jakarta Clock ----------
    BM.clockSuffix = 'WIB • JKT';
    BM.refreshClock = null;
    BM.initClock = () => {
        const dig = document.getElementById('clockDigital');
        if (!dig) return;
        const fmt = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Asia/Jakarta',
            hour: '2-digit', minute: '2-digit', hour12: false
        });
        const tick = () => { dig.textContent = `${fmt.format(new Date())} ${BM.clockSuffix}`; };
        BM.refreshClock = tick;
        tick();
        setInterval(tick, 15000);
    };

    BM.get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

    /** Hydrate all editable texts, links, contact details & CV blocks from data/site.json */
    BM.applySite = (site) => {
        if (!site) return;
        document.querySelectorAll('[data-site-text]').forEach((el) => {
            const val = BM.get(site, el.dataset.siteText);
            if (val != null && val !== '') el.textContent = val;
        });
        document.querySelectorAll('[data-site-href]').forEach((el) => {
            const val = BM.get(site, el.dataset.siteHref);
            if (val) el.href = val;
        });
        document.querySelectorAll('[data-site-mailto]').forEach((el) => {
            const val = BM.get(site, el.dataset.siteMailto);
            if (val) el.href = `mailto:${val}`;
        });
        document.querySelectorAll('[data-site-wa]').forEach((el) => {
            const raw = String(BM.get(site, el.dataset.siteWa) || '').replace(/[^\d]/g, '');
            if (raw) el.href = `https://wa.me/${raw}`;
        });
        if (site.profile && site.profile.email) {
            BM.siteEmail = site.profile.email;
        }
        if (site.profile && site.profile.timezone) {
            BM.clockSuffix = site.profile.timezone;
            if (BM.refreshClock) BM.refreshClock();
        }
        if (site.profile && site.profile.name && document.body.dataset.page === 'home') {
            const role = (site.info && site.info.subtitle) || (site.profile && site.profile.role) || 'Motion Designer';
            document.title = `${site.profile.name} — ${role}`;
        }

        // Info & CV metrics strip
        const metricsBox = document.getElementById('infoMetrics');
        const metrics = site.info && Array.isArray(site.info.metrics) ? site.info.metrics : null;
        if (metricsBox && metrics && metrics.length) {
            metricsBox.innerHTML = metrics.map((m) => `
                <div class="p-4 rounded-xl bg-vucko-bg border border-vucko-border">
                    <span class="font-bold text-xl block">${BM.esc(m.value || '')}</span>
                    <span class="font-mono text-[10px] uppercase text-vucko-muted">${BM.esc(m.label || '')}</span>
                </div>`).join('');
        }

        // Info & CV work experience list
        const expBox = document.getElementById('infoExperience');
        const exp = site.info && Array.isArray(site.info.experience) ? site.info.experience : null;
        if (expBox && exp && exp.length) {
            expBox.innerHTML = exp.map((e) => `
                <div class="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div>
                        <strong class="block font-semibold">${BM.esc(e.company || '')}</strong>
                        <span class="text-xs text-vucko-muted">${BM.esc(e.role || '')}</span>
                    </div>
                    <span class="font-mono text-[11px] ${e.current ? 'font-medium text-emerald-700' : 'text-vucko-muted'}">${BM.esc(e.period || '')}</span>
                </div>`).join('');
        }
    };

    // ---------- Modals (Info & CV, All Works) ----------
    function toggleModal(id, open) {
        const m = document.getElementById(id);
        if (!m) return;
        m.classList.toggle('hidden', !open);
        document.body.style.overflow = open ? 'hidden' : '';
    }
    window.openInfoModal = () => { BM.closeDrawer(); toggleModal('infoModal', true); };
    window.closeInfoModal = () => toggleModal('infoModal', false);
    window.openWorksModal = () => { BM.closeDrawer(); toggleModal('worksModal', true); };
    window.closeWorksModal = () => toggleModal('worksModal', false);
    window.openCVModal = window.openInfoModal;
    window.closeCVModal = window.closeInfoModal;

    // ---------- Mobile Sidebar Drawer ----------
    BM.openDrawer = () => {
        const p = document.getElementById('sidebarPanel');
        if (!p) return;
        p.classList.remove('hidden');
        p.classList.add('fixed', 'inset-0', 'z-50', 'bg-vucko-bg', 'overflow-y-auto', 'p-5');
        document.body.style.overflow = 'hidden';
    };
    BM.closeDrawer = () => {
        const p = document.getElementById('sidebarPanel');
        if (!p) return;
        p.classList.add('hidden');
        p.classList.remove('fixed', 'inset-0', 'z-50', 'bg-vucko-bg', 'overflow-y-auto', 'p-5');
        document.body.style.overflow = '';
    };

    BM.siteEmail = 'muadunbagas@gmail.com';
    window.copyText = function (text, btnEl) {
        const actual = text === 'EMAIL' ? BM.siteEmail : text;
        const done = () => {
            BM.toast('Email copied: ' + actual);
            if (btnEl) {
                btnEl.classList.add('is-copied');
                const lbl = btnEl.querySelector('[data-copy-label]');
                const orig = lbl ? lbl.textContent : '';
                if (lbl) lbl.textContent = 'Copied ✓';
                setTimeout(() => {
                    btnEl.classList.remove('is-copied');
                    if (lbl) lbl.textContent = orig;
                }, 1800);
            }
        };
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(actual).then(done, done);
        } else {
            const t = document.createElement('textarea');
            t.value = actual;
            document.body.appendChild(t);
            t.select();
            document.execCommand('copy');
            t.remove();
            done();
        }
    };

    // ---------- Shared Sidebar Tile Renderer & Vucko-style Tuck-in Scroll ----------
    BM.renderWorkTile = (w, i = 0) => {
        const link = BM.workHref(w);
        const extAttrs = link.external ? ' target="_blank" rel="noopener noreferrer"' : '';
        const thumb = w.thumbnail
            ? BM.mediaHTML(w.thumbnail, { poster: w.poster, alt: w.title, cls: 'absolute inset-0 w-full h-full object-cover' })
            : BM.placeholderCover('', BM.hash(w.slug));
        const sub = [w.client || w.category || '', link.external ? `${link.platform} ↗` : ''].filter(Boolean).join(' • ');
        const arrow = link.external ? '↗' : '→';
        return `
        <a href="${BM.esc(link.href)}"${extAttrs} class="bm-tile group" style="--tile-delay:${Math.min(i, 8) * 50}ms">
            <span class="flex-1 min-w-0">
                <span class="flex items-center gap-1 text-xs font-semibold text-vucko-ink">
                    <span class="truncate">${BM.esc(w.title.replace(/^Sample\s*[—-]\s*/i, ''))}</span>
                    <span class="bm-tile-arrow text-[11px] shrink-0">${arrow}</span>
                </span>
                <span class="block font-mono text-[10px] text-vucko-muted truncate mt-0.5">${BM.esc(sub)}</span>
            </span>
            <span class="bm-tile-thumb">${thumb}</span>
        </a>`;
    };

    BM.initSidebarTuck = () => {
        const scroller = document.getElementById('sidebarWorksScroll') || document.getElementById('sidebarPanel');
        const list = document.getElementById('sidebarWorks');
        if (!scroller || !list || BM.reducedMotion) return;

        let raf = 0;
        const update = () => {
            raf = 0;
            const tiles = list.querySelectorAll('.bm-tile');
            if (!tiles.length) return;
            const overflows = scroller.scrollHeight > scroller.clientHeight + 8;
            const hint = document.getElementById('sidebarScrollHint');
            const nearBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 20;
            if (hint) hint.classList.toggle('hidden', !overflows || nearBottom);

            if (!overflows) {
                tiles.forEach((t) => {
                    t.style.setProperty('--tuck-scale', '1');
                    t.style.setProperty('--tuck-opacity', '1');
                });
                return;
            }
            const rect = scroller.getBoundingClientRect();
            const zone = 68;
            tiles.forEach((t) => {
                const tr = t.getBoundingClientRect();
                const distBottom = rect.bottom - tr.bottom;
                const distTop = tr.top - rect.top;
                const edgeDist = Math.min(distBottom, distTop);
                if (edgeDist < zone) {
                    const p = Math.max(0, Math.min(1, edgeDist / zone));
                    const scale = 0.94 + 0.06 * p;
                    const opacity = 0.48 + 0.52 * p;
                    t.style.setProperty('--tuck-scale', scale.toFixed(3));
                    t.style.setProperty('--tuck-opacity', opacity.toFixed(3));
                } else {
                    t.style.setProperty('--tuck-scale', '1');
                    t.style.setProperty('--tuck-opacity', '1');
                }
            });
        };

        const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };
        if (!scroller.dataset.tuckBound) {
            scroller.dataset.tuckBound = '1';
            scroller.addEventListener('scroll', schedule, { passive: true });
            window.addEventListener('resize', schedule, { passive: true });
        }
        schedule();
    };

    BM.initChrome = () => {
        const openBtn = document.getElementById('mobileMenuBtn');
        const closeBtn = document.getElementById('mobileMenuClose');
        if (openBtn) openBtn.addEventListener('click', BM.openDrawer);
        if (closeBtn) closeBtn.addEventListener('click', BM.closeDrawer);
        document.querySelectorAll('.drawer-link').forEach((l) => l.addEventListener('click', BM.closeDrawer));

        const year = document.getElementById('yearSpan');
        if (year) year.textContent = new Date().getFullYear();

        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                BM.closeVideo();
                BM.closeDrawer();
                window.closeInfoModal();
                window.closeWorksModal();
            }
        });

        document.addEventListener('click', (e) => {
            const t = e.target.closest('[data-video]');
            if (!t) return;
            const url = t.getAttribute('data-video');
            if (!url) return;
            e.preventDefault();
            BM.openVideo(url);
        });

        ['infoModal', 'worksModal'].forEach((id) => {
            const m = document.getElementById(id);
            if (m) m.addEventListener('click', (e) => { if (e.target.id === id) toggleModal(id, false); });
        });

        BM.initClock();
        BM.observeReveal();
        BM.observeMedia();
    };

    window.BM = BM;
})();
