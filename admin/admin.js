/* =========================================================
   Portfolio Dashboard — edits data/*.json + uploads media,
   then publishes everything as ONE commit via the GitHub API.
   No server needed: works on GitHub Pages.
   ========================================================= */
(function () {
    const { esc } = BM;
    const $ = (s, r = document) => r.querySelector(s);
    const $$ = (s, r = document) => [...r.querySelectorAll(s)];

    const FILES = { site: 'data/site.json', works: 'data/works.json', tools: 'data/tools.json' };
    const CONN_KEY = 'bm-admin-conn';
    const DRAFT_KEY = 'bm-admin-draft';
    const MAX_MB = 95;
    const WARN_MB = 25;

    const state = {
        conn: JSON.parse(localStorage.getItem(CONN_KEY) || 'null'),
        data: { site: {}, works: { works: [] }, tools: { tools: [] } },
        shas: {},
        dirty: new Set(),
        uploads: new Map(), // path -> { file, url, published }
        view: 'works',
        editIndex: -1,
        editTab: 'details',
        profileTab: 'identity',
        connected: false
    };

    // Media previews: show freshly-uploaded files from memory
    const baseResolve = BM.resolve;
    BM.resolve = (p) => (state.uploads.has(p) ? state.uploads.get(p).url : baseResolve(p));

    // ---------- Utilities ----------
    function toast(msg, type = 'info', ms = 3500) {
        const colors = { info: 'bg-vucko-ink text-white', ok: 'bg-[#00E676] text-vucko-ink', err: 'bg-red-600 text-white', warn: 'bg-amber-300 text-vucko-ink' };
        const el = document.createElement('div');
        el.className = `px-4 py-3 rounded-xl shadow-lg text-xs font-bold max-w-sm ${colors[type] || colors.info}`;
        el.textContent = msg;
        $('#toasts').appendChild(el);
        setTimeout(() => el.remove(), ms);
    }

    const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'untitled';

    const uniqueSlug = (base, list, self) => {
        let s = base, n = 2;
        while (list.some((x) => x !== self && x.slug === s)) s = `${base}-${n++}`;
        return s;
    };

    const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
    const setPath = (obj, path, val) => {
        const keys = path.split('.');
        let o = obj;
        keys.slice(0, -1).forEach((k, i) => {
            if (o[k] == null) o[k] = /^\d+$/.test(keys[i + 1]) ? [] : {};
            o = o[k];
        });
        o[keys[keys.length - 1]] = val;
    };

    // Internal editor flags (prefixed with _) are never written to the repo
    const toJSON = (v) => JSON.stringify(v, (k, val) => (k.startsWith('_') ? undefined : val), 2) + '\n';

    const b64ToUtf8 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
    const fileToB64 = (file) => new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result).split(',')[1]);
        r.onerror = reject;
        r.readAsDataURL(file);
    });

    function markDirty(key) {
        state.dirty.add(key);
        saveDraft();
        updatePublish();
    }

    function pendingUploads() {
        const json = JSON.stringify(state.data);
        return [...state.uploads.entries()].filter(([p, u]) => !u.published && json.includes(p));
    }

    function changeCount() {
        return state.dirty.size + pendingUploads().length;
    }

    function updatePublish() {
        const n = changeCount();
        const btn = $('#publishBtn');
        btn.disabled = n === 0;
        $('#publishLabel').textContent = state.connected
            ? (n ? `Publish (${n})` : 'Tersimpan')
            : (n ? `Export JSON (${state.dirty.size})` : 'Export JSON');
        btn.classList.toggle('btn-lime', n > 0);
        btn.classList.toggle('btn-dark', n === 0);
    }

    let draftTimer;
    function saveDraft() {
        clearTimeout(draftTimer);
        draftTimer = setTimeout(() => {
            localStorage.setItem(DRAFT_KEY, JSON.stringify({ data: state.data, dirty: [...state.dirty], at: Date.now() }));
        }, 400);
    }

    window.addEventListener('beforeunload', (e) => {
        if (changeCount() > 0) { e.preventDefault(); e.returnValue = ''; }
    });

    // ---------- GitHub API ----------
    async function gh(path, opts = {}) {
        const c = state.conn;
        const res = await fetch(`https://api.github.com/repos/${c.owner}/${c.repo}${path}`, {
            method: opts.method || 'GET',
            headers: {
                Authorization: `Bearer ${c.token}`,
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28',
                ...(opts.body ? { 'Content-Type': 'application/json' } : {})
            },
            body: opts.body ? JSON.stringify(opts.body) : undefined,
            cache: 'no-store'
        });
        if (!res.ok) {
            let msg = res.statusText;
            try { msg = (await res.json()).message || msg; } catch (e) { /* noop */ }
            const err = new Error(`${res.status}: ${msg}`);
            err.status = res.status;
            throw err;
        }
        return res.status === 204 ? null : res.json();
    }

    async function ghGetFile(path) {
        try {
            const f = await gh(`/contents/${path}?ref=${encodeURIComponent(state.conn.branch)}`);
            return { sha: f.sha, text: b64ToUtf8(f.content) };
        } catch (e) {
            if (e.status === 404) return { sha: null, text: null };
            throw e;
        }
    }

    async function connect(conn, silent) {
        state.conn = conn;
        try {
            const c = state.conn;
            const res = await fetch(`https://api.github.com/repos/${c.owner}/${c.repo}`, {
                headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json' }
            });
            if (!res.ok) throw new Error(res.status === 404 ? 'Repo tidak ditemukan / token tidak punya akses' : `GitHub error ${res.status}`);
            const repo = await res.json();
            if (repo.permissions && !repo.permissions.push) throw new Error('Token tidak punya izin write (Contents: Read & write)');
            localStorage.setItem(CONN_KEY, JSON.stringify(conn));
            state.connected = true;
            await loadData();
            if (!silent) toast('Terhubung ke GitHub ✓', 'ok');
            return true;
        } catch (e) {
            state.connected = false;
            toast(e.message, 'err', 6000);
            return false;
        }
    }

    async function loadData() {
        if (state.connected) {
            for (const [key, path] of Object.entries(FILES)) {
                const f = await ghGetFile(path);
                state.shas[path] = f.sha;
                if (f.text) state.data[key] = JSON.parse(f.text);
            }
        } else {
            for (const [key, path] of Object.entries(FILES)) {
                try { state.data[key] = await BM.fetchJSON(path); } catch (e) { /* keep default */ }
            }
        }
        normalize();
        state.dirty.clear();

        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
        if (draft && draft.dirty && draft.dirty.length) {
            const when = new Date(draft.at).toLocaleString('id-ID');
            if (confirm(`Ada draft yang belum di-publish (${when}). Pulihkan?\n\nCatatan: file media yang di-upload sebelum reload harus di-upload ulang.`)) {
                state.data = draft.data;
                normalize();
                draft.dirty.forEach((d) => state.dirty.add(d));
            } else {
                localStorage.removeItem(DRAFT_KEY);
            }
        }

        $('#repoStatus').textContent = state.connected
            ? `${state.conn.owner}/${state.conn.repo} • ${state.conn.branch}`
            : 'Mode lokal (tanpa GitHub) — hasil di-export sebagai JSON';
        updatePublish();
        render();
    }

    const SITE_DEFAULTS = {
        profile: {
            monogram: 'BM', name: 'BAGAS MUADUN', role: 'Motion & AI Workflow', status: 'DANA Indonesia',
            timezone: 'WIB • JKT', ctaLabel: 'New project', aboutNavLabel: 'About', email: 'muadunbagas@gmail.com',
            whatsapp: '6289527334972', whatsappLabel: '(+62) 895-2733-4972',
            linkedin: 'https://www.linkedin.com/in/bagasmuadun', linkedinLabel: 'linkedin.com/in/bagasmuadun'
        },
        hero: {
            mode: 'showreel',
            badge: '01 / MOTION • 3D • AI WORKFLOW',
            headline: 'Crafting visual stories & motion systems for brands & digital products.',
            bio: 'Over 5 years of experience in visual storytelling, combining 2D/3D Motion Design, Art Direction, Hybrid VFX, and AI-driven creative & agent workflows.'
        },
        sections: {
            worksLabel: 'Selected Works', hubLabel: '02 / Portfolio Hub', hubSub: '4 platforms',
            workflowLabel: '03 / Creative Workflow', workflowSub: 'Plugins, scripts & AI tools I build'
        },
        showreel: { title: 'Showreel 2023—2025', youtube: 'https://www.youtube.com/watch?v=mA4j09rvzUY', media: '', poster: '' },
        hub: {
            behance: { index: '01 / Behance', title: 'Case Studies & Art Direction', url: 'https://www.behance.net/muadunbaga8cd1', media: '', poster: '' },
            youtube: { index: '02 / YouTube', title: 'Showreels & Commercials', url: 'https://www.youtube.com/@saitamaking4276/videos', media: '', poster: '' },
            instagram: { index: '03 / Instagram', title: '3D Experiments & Daily Loops', url: 'https://www.instagram.com/bagasstudio/', media: '', poster: '' },
            dribbble: { index: '04 / Dribbble', title: 'UI Motion & Lottie Shots', url: 'https://dribbble.com/bagasmuadun', media: '', poster: '' }
        },
        info: {
            modalTitle: 'About',
            subtitle: 'Motion Designer • Art Direction',
            about: 'Over 5 years of experience in visual storytelling, combining 2D/3D Motion Design, Art Direction, Hybrid VFX, and AI-driven creative & agent workflows.',
            metrics: [
                { value: '5+ Yr', label: 'Experience' }, { value: '20+', label: 'Major Brands' },
                { value: '2D/3D', label: '& AI Workflow' }, { value: '3.32', label: 'PNJ Honor GPA' }
            ],
            experience: [
                { company: 'DANA Indonesia', role: 'Motion Graphic Designer — Marketing & Creative Team', period: 'Sept 2025 — Present', current: true },
                { company: 'Trans Digital Media — detikcom', role: 'Motion Graphic Designer — Marketing Brand Studio', period: 'Nov 2020 — Sept 2025', current: false }
            ],
            educationPeriod: 'Education (2016 — 2020)', school: 'Politeknik Negeri Jakarta',
            degree: 'B.A. Multimedia Digital Engineering • Honor Graduate (GPA 3.32 / 4.00)',
            focus: 'Art Direction, 2D/3D Motion, 3D Anamorphic OOH, In-App Lottie, AI Agent Workflows',
            tools: 'After Effects, Blender 3D, Illustrator, Photoshop, LottieFiles, AI Video'
        },
        footer: {
            tagline: 'Motion Designer at DANA Indonesia, previously at detikcom.',
            credit: 'Bagas Muadun • Dibuat dengan cinta'
        }
    };

    function fillDefaults(target, defaults) {
        Object.entries(defaults).forEach(([k, v]) => {
            if (target[k] == null) target[k] = structuredClone(v);
            else if (v && typeof v === 'object' && !Array.isArray(v)) fillDefaults(target[k], v);
        });
    }

    function normalize() {
        const d = state.data;
        d.site = d.site || {};
        fillDefaults(d.site, SITE_DEFAULTS);
        d.works = d.works && Array.isArray(d.works.works) ? d.works : { works: [] };
        d.tools = d.tools && Array.isArray(d.tools.tools) ? d.tools : { tools: [] };
    }

    // ---------- Publish ----------
    async function publish() {
        if (!state.connected) return exportJSON();
        const uploads = pendingUploads();
        const dirty = [...state.dirty];
        if (!dirty.length && !uploads.length) return;

        const big = uploads.filter(([, u]) => u.file.size > WARN_MB * 1024 * 1024);
        if (big.length && !confirm(`${big.length} file berukuran > ${WARN_MB}MB. Upload tetap dilanjutkan?`)) return;

        const btn = $('#publishBtn');
        btn.disabled = true;
        const label = $('#publishLabel');
        try {
            label.textContent = 'Mengecek…';
            const { branch } = state.conn;
            const ref = await gh(`/git/ref/heads/${encodeURIComponent(branch)}`);
            const baseCommit = await gh(`/git/commits/${ref.object.sha}`);

            // Conflict check: did someone edit data files on GitHub since we loaded?
            for (const key of dirty) {
                const path = FILES[key];
                const remote = await ghGetFile(path);
                if (remote.sha !== state.shas[path]) {
                    if (!confirm(`${path} sudah berubah di GitHub sejak dashboard dibuka. Timpa dengan versi dashboard?`)) {
                        throw new Error('Publish dibatalkan');
                    }
                }
            }

            const tree = [];
            let i = 0;
            for (const [path, u] of uploads) {
                label.textContent = `Upload ${++i}/${uploads.length}…`;
                const content = await fileToB64(u.file);
                const blob = await gh('/git/blobs', { method: 'POST', body: { content, encoding: 'base64' } });
                tree.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
            }
            for (const key of dirty) {
                const blob = await gh('/git/blobs', { method: 'POST', body: { content: toJSON(state.data[key]), encoding: 'utf-8' } });
                tree.push({ path: FILES[key], mode: '100644', type: 'blob', sha: blob.sha });
            }

            label.textContent = 'Commit…';
            const newTree = await gh('/git/trees', { method: 'POST', body: { base_tree: baseCommit.tree.sha, tree } });
            const summary = [
                dirty.length ? `update ${dirty.join(', ')}` : '',
                uploads.length ? `${uploads.length} media` : ''
            ].filter(Boolean).join(' + ');
            const commit = await gh('/git/commits', {
                method: 'POST',
                body: { message: `Dashboard: ${summary}`, tree: newTree.sha, parents: [ref.object.sha] }
            });
            await gh(`/git/refs/heads/${encodeURIComponent(branch)}`, { method: 'PATCH', body: { sha: commit.sha } });

            // Refresh shas
            for (const key of dirty) state.shas[FILES[key]] = (await ghGetFile(FILES[key])).sha;
            uploads.forEach(([, u]) => { u.published = true; });
            state.dirty.clear();
            localStorage.removeItem(DRAFT_KEY);
            toast('Berhasil publish! Website akan update ±1–2 menit.', 'ok', 6000);
        } catch (e) {
            toast('Gagal publish — ' + e.message, 'err', 8000);
        } finally {
            updatePublish();
        }
    }

    function exportJSON() {
        const keys = state.dirty.size ? [...state.dirty] : Object.keys(FILES);
        keys.forEach((key) => {
            const blob = new Blob([toJSON(state.data[key])], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `${key}.json`;
            a.click();
        });
        toast('JSON di-download. Taruh di folder /data lalu push ke GitHub.', 'info', 6000);
        if (pendingUploads().length) toast('File media yang di-upload juga perlu kamu salin manual ke path yang tertera.', 'warn', 8000);
    }

    // ---------- Uploads ----------
    let uploadCallback = null;
    $('#fileInput').addEventListener('change', (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file || !uploadCallback) return;
        const mb = file.size / 1024 / 1024;
        if (mb > MAX_MB) return toast(`File ${mb.toFixed(1)}MB terlalu besar (maks ${MAX_MB}MB). Upload ke YouTube/Vimeo lalu tempel link-nya.`, 'err', 7000);
        if (mb > WARN_MB) toast(`File ${mb.toFixed(1)}MB cukup besar — pertimbangkan kompres (lihat Pengaturan → Tips).`, 'warn', 6000);
        if (/\.gif$/i.test(file.name) && mb > 8) toast('Tips: GIF besar bikin web lambat. MP4 loop bisa 10x lebih kecil.', 'warn', 6000);
        const cb = uploadCallback;
        uploadCallback = null;
        cb(file);
    });

    function pickFile(folder, accept, onPath) {
        const input = $('#fileInput');
        input.accept = accept || 'image/*,video/mp4,video/webm,video/quicktime';
        uploadCallback = (file) => {
            const ext = (file.name.match(/\.[a-z0-9]+$/i) || [''])[0].toLowerCase();
            const base = slugify(file.name.replace(/\.[^.]+$/, '')).slice(0, 40);
            const path = `assets/media/${folder}/${Date.now().toString(36)}-${base}${ext}`;
            state.uploads.set(path, { file, url: URL.createObjectURL(file), published: false });
            onPath(path, file);
            updatePublish();
        };
        input.click();
    }

    // ---------- Field builders ----------
    const field = (label, bind, value, opts = {}) => `
        <label class="block ${opts.cls || ''}">
            <span class="field-label">${label}</span>
            ${opts.textarea
                ? `<textarea class="field ${opts.inputCls || ''}" rows="${opts.rows || 3}" data-bind="${bind}" data-type="${opts.type || 'text'}" placeholder="${esc(opts.placeholder || '')}">${esc(value ?? '')}</textarea>`
                : `<input class="field" type="text" data-bind="${bind}" data-type="${opts.type || 'text'}" value="${esc(value ?? '')}" placeholder="${esc(opts.placeholder || '')}" ${opts.list ? `list="${opts.list}"` : ''}>`}
            ${opts.hint ? `<span class="block text-[11px] text-vucko-muted mt-1.5">${opts.hint}</span>` : ''}
        </label>`;

    const select = (label, bind, value, options) => `
        <label class="block">
            <span class="field-label">${label}</span>
            <select class="field" data-bind="${bind}">
                ${options.map((o) => `<option value="${esc(o)}" ${o === (value || '') ? 'selected' : ''}>${esc(o || '—')}</option>`).join('')}
            </select>
        </label>`;

    const toggle = (label, bind, value, hint) => `
        <label class="flex items-start gap-3 p-4 rounded-2xl bg-white border border-vucko-border cursor-pointer">
            <input type="checkbox" class="toggle mt-0.5" data-bind="${bind}" data-type="bool" ${value ? 'checked' : ''}>
            <span><span class="font-bold text-sm block">${label}</span>${hint ? `<span class="text-[11px] text-vucko-muted">${hint}</span>` : ''}</span>
        </label>`;

    const list = (v) => (Array.isArray(v) ? v : []);

    function mediaPreview(value, cls = 'absolute inset-0 w-full h-full object-cover') {
        if (!value) return `<div class="absolute inset-0 flex flex-col items-center justify-center text-vucko-muted gap-1"><i class="ph ph-image text-3xl"></i><span class="text-[10px] font-bold uppercase tracking-wider">Kosong</span></div>`;
        if (BM.isEmbed(value)) return `<iframe class="absolute inset-0 w-full h-full" src="${esc(BM.embedSrc(value))}" allowfullscreen></iframe>`;
        return BM.mediaHTML(value, { cls });
    }

    /** Media field: preview + path/URL input + upload button. */
    const mediaField = (label, bind, value, folder, opts = {}) => `
        <div class="media-field" data-media-field="${bind}" data-folder="${esc(folder)}" data-accept="${esc(opts.accept || '')}">
            <span class="field-label">${label}</span>
            <div class="flex gap-3 items-start">
                <div class="relative w-36 sm:w-44 aspect-[16/10] rounded-xl overflow-hidden bg-vucko-bg border border-vucko-border shrink-0" data-preview>
                    ${mediaPreview(value)}
                </div>
                <div class="flex-1 min-w-0 space-y-2">
                    <input class="field" type="text" data-bind="${bind}" data-media-input value="${esc(value || '')}" placeholder="${esc(opts.placeholder || 'Upload file atau tempel URL')}">
                    <div class="flex flex-wrap gap-2">
                        <button type="button" class="btn btn-dark" data-upload><i class="ph-bold ph-upload-simple"></i> Upload</button>
                        ${value ? `<button type="button" class="btn btn-light" data-clear><i class="ph ph-x"></i> Hapus</button>` : ''}
                        ${opts.removable ? `<button type="button" class="btn btn-danger" data-remove-item><i class="ph ph-trash"></i></button>` : ''}
                    </div>
                    ${opts.hint ? `<span class="block text-[11px] text-vucko-muted">${opts.hint}</span>` : ''}
                    ${value && state.uploads.has(value) && !state.uploads.get(value).published ? `<span class="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded bg-amber-200">Belum di-publish</span>` : ''}
                </div>
            </div>
        </div>`;

    // ---------- Binding (generic, scoped to the object being edited) ----------
    let scope = null;     // object currently edited
    let scopeKey = null;  // 'works' | 'tools' | 'site'

    function bindView(root) {
        root.addEventListener('input', onInput);
        root.addEventListener('change', onInput);
        root.addEventListener('click', onMediaClick);
    }

    function readValue(el) {
        const t = el.dataset.type;
        if (t === 'bool') return el.checked;
        if (t === 'csv') return el.value.split(',').map((s) => s.trim()).filter(Boolean);
        if (t === 'lines') return el.value.split('\n').map((s) => s.trim()).filter(Boolean);
        return el.value;
    }

    function onInput(e) {
        const el = e.target;
        if (!el.dataset || !el.dataset.bind || !scope) return;
        if (e.type === 'change' && el.type !== 'checkbox' && el.tagName !== 'SELECT' && !el.hasAttribute('data-media-input')) return;
        const val = readValue(el);
        if (JSON.stringify(getPath(scope, el.dataset.bind)) === JSON.stringify(val)) return;
        setPath(scope, el.dataset.bind, val);

        // Auto slug for new items until slug is touched manually
        if (el.dataset.bind === 'slug') scope._slugTouched = true;
        if ((el.dataset.bind === 'title' || el.dataset.bind === 'name') && !scope._slugTouched && scope._isNew) {
            const arr = scopeKey === 'works' ? state.data.works.works : state.data.tools.tools;
            scope.slug = uniqueSlug(slugify(val), arr, scope);
            const s = $('[data-bind="slug"]');
            if (s) s.value = scope.slug;
        }
        if (el.dataset.bind === 'title' || el.dataset.bind === 'name') {
            const h = $('#editorTitle');
            if (h) h.textContent = val || 'Tanpa judul';
        }
        if (el.hasAttribute('data-media-input')) refreshMediaField(el.closest('[data-media-field]'));
        if (el.dataset.bind === 'body') scheduleProsePreview();
        markDirty(scopeKey);
    }

    function refreshMediaField(box) {
        if (!box) return;
        const bind = box.dataset.mediaField;
        const value = getPath(scope, bind) || '';
        const label = box.querySelector('.field-label').textContent;
        const hint = box.querySelector('span.block.text-\\[11px\\]');
        const removable = !!box.querySelector('[data-remove-item]');
        const tmp = document.createElement('div');
        tmp.innerHTML = mediaField(label, bind, value, box.dataset.folder, { hint: hint ? hint.innerHTML : '', removable, accept: box.dataset.accept });
        const fresh = tmp.firstElementChild;
        // keep focus/caret in the text input if typing
        const active = document.activeElement;
        if (active && box.contains(active) && active.hasAttribute('data-media-input')) {
            box.querySelector('[data-preview]').innerHTML = fresh.querySelector('[data-preview]').innerHTML;
        } else {
            box.replaceWith(fresh);
        }
        BM.observeMedia(document);
    }

    function onMediaClick(e) {
        const box = e.target.closest('[data-media-field]');
        if (!box || !scope) return;
        const bind = box.dataset.mediaField;
        if (e.target.closest('[data-upload]')) {
            pickFile(folderFor(box.dataset.folder), box.dataset.accept, (path) => {
                setPath(scope, bind, path);
                markDirty(scopeKey);
                refreshMediaField(box);
            });
        } else if (e.target.closest('[data-clear]')) {
            setPath(scope, bind, '');
            markDirty(scopeKey);
            refreshMediaField(box);
        } else if (e.target.closest('[data-remove-item]')) {
            const [arrKey, idx] = bind.split('.');
            scope[arrKey].splice(Number(idx), 1);
            markDirty(scopeKey);
            renderGallery();
        }
    }

    // Folder is resolved at upload time so it follows slug changes
    const folderFor = (f) => f.replace('{slug}', (scope && scope.slug) || 'misc');

    // ---------- Views ----------
    function render() {
        $$('.nav-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.nav === state.view.split('-')[0]));
        const v = $('#view');
        const fresh = v.cloneNode(false); // drop old listeners
        v.replaceWith(fresh);
        scope = null;
        if (!state.conn && state.view !== 'settings' && !state.localMode) {
            state.view = 'settings';
        }
        ({
            works: renderWorksList,
            'works-edit': renderWorkEditor,
            tools: renderToolsList,
            'tools-edit': renderToolEditor,
            profile: renderProfile,
            site: renderSite,
            settings: renderSettings
        }[state.view] || renderWorksList)(fresh);
        BM.observeMedia(fresh);
        window.scrollTo({ top: 0 });
    }

    function go(view, index = -1) {
        state.view = view;
        state.editIndex = index;
        state.editTab = 'details';
        render();
    }

    $('#sideNav').addEventListener('click', (e) => {
        const b = e.target.closest('[data-nav]');
        if (b) go(b.dataset.nav);
    });
    $('#publishBtn').addEventListener('click', publish);

    const pageHead = (title, desc, actions = '') => `
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6">
            <div>
                <h1 class="font-extrabold text-2xl sm:text-3xl tracking-tight">${title}</h1>
                ${desc ? `<p class="text-sm text-vucko-muted mt-1 max-w-2xl">${desc}</p>` : ''}
            </div>
            <div class="flex gap-2">${actions}</div>
        </div>`;

    const extPlatform = (url) => {
        if (BM.externalPlatform) return BM.externalPlatform(url);
        const u = String(url || '').toLowerCase();
        if (u.includes('behance.net')) return 'Behance';
        if (u.includes('instagram.com')) return 'Instagram';
        if (u.includes('youtube.com') || u.includes('youtu.be')) return 'YouTube';
        if (u.includes('dribbble.com')) return 'Dribbble';
        if (u.includes('vimeo.com')) return 'Vimeo';
        return 'External';
    };

    function listRow(item, i, total, kind) {
        const thumb = kind === 'works' ? item.thumbnail : item.media;
        const badges = [
            item.published === false ? '<span class="px-2 py-0.5 rounded bg-vucko-pill text-[10px] font-bold uppercase">Draft</span>' : '<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold uppercase">Live</span>',
            item.featured ? '<span class="px-2 py-0.5 rounded bg-[#D4FF00] text-[10px] font-bold uppercase">Featured</span>' : '',
            item.externalUrl ? `<span class="px-2 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-bold uppercase">${esc(extPlatform(item.externalUrl))} ↗</span>` : '',
            item.sample ? '<span class="px-2 py-0.5 rounded bg-amber-200 text-[10px] font-bold uppercase">Sample</span>' : ''
        ].join(' ');
        const sub = kind === 'works'
            ? [item.client, item.year, item.category].filter(Boolean).join(' • ')
            : [item.app, item.type, item.status].filter(Boolean).join(' • ');
        return `
        <div class="flex items-center gap-4 p-3 rounded-2xl bg-white border border-vucko-border hover:border-vucko-ink transition-colors">
            <button class="relative w-24 sm:w-32 aspect-[16/10] rounded-xl overflow-hidden bg-vucko-bg shrink-0" data-edit="${i}">
                ${thumb ? mediaPreview(thumb) : BM.placeholderCover('', BM.hash(item.slug || String(i)))}
            </button>
            <button class="flex-1 min-w-0 text-left" data-edit="${i}">
                <span class="font-bold text-sm sm:text-base block truncate">${esc(item.title || item.name || 'Tanpa judul')}</span>
                <span class="text-xs text-vucko-muted block truncate mt-0.5">${esc(sub)}</span>
                <span class="flex flex-wrap gap-1 mt-2">${badges}</span>
            </button>
            <div class="flex items-center gap-1 shrink-0">
                <button class="btn btn-light !px-2.5" data-move="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''} title="Naik"><i class="ph ph-arrow-up"></i></button>
                <button class="btn btn-light !px-2.5" data-move="${i}" data-dir="1" ${i === total - 1 ? 'disabled' : ''} title="Turun"><i class="ph ph-arrow-down"></i></button>
                <button class="btn btn-danger !px-2.5" data-del="${i}" title="Hapus"><i class="ph ph-trash"></i></button>
            </div>
        </div>`;
    }

    function wireList(root, arr, key) {
        root.addEventListener('click', (e) => {
            const ed = e.target.closest('[data-edit]');
            const mv = e.target.closest('[data-move]');
            const del = e.target.closest('[data-del]');
            if (ed) go(`${key}-edit`, Number(ed.dataset.edit));
            if (mv) {
                const i = Number(mv.dataset.move), j = i + Number(mv.dataset.dir);
                [arr[i], arr[j]] = [arr[j], arr[i]];
                markDirty(key);
                render();
            }
            if (del) {
                const i = Number(del.dataset.del);
                const name = arr[i].title || arr[i].name;
                if (confirm(`Hapus "${name}"? (Bisa dibatalkan dengan tidak menekan Publish lalu reload)`)) {
                    arr.splice(i, 1);
                    markDirty(key);
                    render();
                }
            }
        });
    }

    function heroStatusInfo() {
        const s = state.data.site;
        const mode = (s.hero && s.hero.mode) || 'auto';
        const arr = state.data.works.works || [];
        const featured = arr.find((w) => w.published !== false && w.featured);
        const showingFeatured = mode === 'featured' ? !!arr.find((w) => w.published !== false) : (mode === 'auto' && !!featured);
        const activeWork = showingFeatured ? (featured || arr.find((w) => w.published !== false)) : null;
        return { mode, showingFeatured, activeWork };
    }

    function renderHeroSwitchBar() {
        const { showingFeatured, activeWork } = heroStatusInfo();
        return `
        <div class="mb-5 p-4 sm:p-5 rounded-2xl bg-white border border-vucko-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div class="min-w-0 space-y-1">
                <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full ${showingFeatured ? 'bg-amber-400' : 'bg-[#00E676]'}"></span>
                    <span class="text-[10px] font-bold uppercase tracking-widest text-vucko-muted">Tampilan Hero Halaman Utama</span>
                </div>
                <p class="font-bold text-sm text-vucko-ink truncate">
                    ${showingFeatured
                        ? `Featured Case Study: ${esc(activeWork.title || 'Tanpa judul')}`
                        : `Showreel (${esc(state.data.site.showreel.title || 'Showreel')})`}
                </p>
            </div>
            <div class="flex flex-wrap gap-2 shrink-0">
                <button type="button" class="btn ${!showingFeatured ? 'btn-lime' : 'btn-light'}" id="heroUseShowreel">
                    <i class="ph-bold ph-play-circle"></i> Back to Showreel
                </button>
                <button type="button" class="btn ${showingFeatured ? 'btn-dark' : 'btn-light'}" id="heroUseFeatured">
                    <i class="ph-bold ph-star"></i> Pakai Featured Case Study
                </button>
            </div>
        </div>`;
    }

    function wireHeroSwitch(root) {
        const reelBtn = $('#heroUseShowreel', root);
        const featBtn = $('#heroUseFeatured', root);
        if (reelBtn) reelBtn.addEventListener('click', () => {
            state.data.site.hero.mode = 'showreel';
            markDirty('site');
            toast('Hero diganti ke Showreel — klik Publish untuk menyimpan.', 'ok', 4000);
            render();
        });
        if (featBtn) featBtn.addEventListener('click', () => {
            state.data.site.hero.mode = 'featured';
            const arr = state.data.works.works || [];
            if (!arr.some((w) => w.published !== false && w.featured)) {
                const firstPub = arr.find((w) => w.published !== false);
                if (firstPub) { firstPub.featured = true; markDirty('works'); }
            }
            markDirty('site');
            toast('Hero diganti ke Featured Case Study — klik Publish untuk menyimpan.', 'ok', 4000);
            render();
        });
    }

    // ----- Works -----
    function renderWorksList(root) {
        const arr = state.data.works.works;
        root.innerHTML = pageHead('Case Studies', 'Urutan di sini = urutan di website. Pilih di bawah apakah Hero menampilkan Showreel atau Featured Case Study.',
            `<button class="btn btn-dark" id="newWork"><i class="ph-bold ph-plus"></i> Case study baru</button>`) +
            renderHeroSwitchBar() +
            `<div class="space-y-3">${arr.length ? arr.map((w, i) => listRow(w, i, arr.length, 'works')).join('') : emptyState('Belum ada case study.')}</div>`;
        wireHeroSwitch(root);
        wireList(root, arr, 'works');
        $('#newWork', root).addEventListener('click', () => {
            const w = {
                slug: uniqueSlug('project-baru', arr), title: '', client: '', year: String(new Date().getFullYear()), category: '', role: '',
                tools: [], tags: [], summary: '', thumbnail: '', poster: '', video: '',
                externalUrl: '', externalLabel: '', openExternal: false, cardAspect: 'auto',
                body: CASE_TEMPLATE, gallery: [], credits: '',
                featured: false, published: false, sample: false, date: new Date().toISOString().slice(0, 10), _isNew: true
            };
            arr.unshift(w);
            markDirty('works');
            go('works-edit', 0);
        });
    }

    const emptyState = (msg) => `<div class="p-10 rounded-2xl border border-dashed border-vucko-border text-center text-sm text-vucko-muted">${msg}</div>`;

    const CASE_TEMPLATE = `## Overview
Ringkasan project: brand, tujuan, dan peran kamu.

## The Challenge
Brief / masalah utama yang harus dipecahkan.

## Approach
Ide besar & arah visual.

## Process
1. Moodboard & styleframes
2. Storyboard & animatic
3. Production
4. Delivery

## Result
Dampak: views, engagement, award, feedback klien.
`;

    function renderWorkEditor(root) {
        const arr = state.data.works.works;
        const w = arr[state.editIndex];
        if (!w) return go('works');
        scope = w; scopeKey = 'works';
        const cats = [...new Set(arr.map((x) => x.category).filter(Boolean))];

        root.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-3 pb-5">
            <div class="flex items-center gap-3 min-w-0">
                <button class="btn btn-light" data-back><i class="ph ph-arrow-left"></i></button>
                <h1 id="editorTitle" class="font-extrabold text-xl sm:text-2xl tracking-tight truncate">${esc(w.title || 'Tanpa judul')}</h1>
            </div>
            <div class="flex gap-1.5 p-1 rounded-xl bg-white border border-vucko-border">
                ${[['details', 'Detail'], ['story', 'Cerita'], ['media', 'Media'], ['preview', 'Preview']].map(([k, l]) =>
                    `<button class="tab-btn btn !py-2 ${state.editTab === k ? 'is-active' : ''}" data-tab="${k}">${l}</button>`).join('')}
            </div>
        </div>

        <datalist id="catList">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>

        <section data-panel="details" class="${state.editTab === 'details' ? '' : 'hidden'} grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div class="xl:col-span-2 p-6 rounded-2xl bg-white border border-vucko-border grid grid-cols-1 sm:grid-cols-2 gap-5">
                ${field('Judul project', 'title', w.title, { cls: 'sm:col-span-2', placeholder: 'mis. DANA — Ramadan 3D OOH Campaign' })}
                ${field('Slug (URL)', 'slug', w.slug, { cls: 'sm:col-span-2', hint: `Link: <code>work.html?slug=${esc(w.slug)}</code> — huruf kecil & tanda minus saja` })}
                ${field('Klien / Brand', 'client', w.client)}
                ${field('Tahun', 'year', w.year)}
                ${field('Kategori', 'category', w.category, { list: 'catList', hint: 'Dipakai untuk filter, mis. 3D / OOH, UI Motion, AI / VFX' })}
                ${field('Peran kamu', 'role', w.role, { placeholder: 'Art Direction, 3D Motion' })}
                ${field('Software / tools', 'tools', list(w.tools).join(', '), { type: 'csv', hint: 'Pisahkan dengan koma' })}
                ${field('Tags', 'tags', list(w.tags).join(', '), { type: 'csv', hint: 'Pisahkan dengan koma' })}
                ${field('Ringkasan singkat', 'summary', w.summary, { textarea: true, rows: 3, cls: 'sm:col-span-2', hint: 'Muncul di kartu & bagian atas halaman (1–2 kalimat)' })}
                ${field('Link Eksternal (Behance / Instagram)', 'externalUrl', w.externalUrl || '', { cls: 'sm:col-span-2', placeholder: 'https://www.behance.net/gallery/...' , hint: 'Opsional — untuk project yang sudah lengkap di Behance atau Instagram.' })}
                ${field('Label tombol eksternal', 'externalLabel', w.externalLabel || '', { cls: 'sm:col-span-2', placeholder: 'View on Behance (otomatis jika kosong)' })}
                ${field('Credits', 'credits', w.credits, { textarea: true, rows: 3, cls: 'sm:col-span-2', placeholder: 'Agency: …\nProducer: …' })}
            </div>
            <div class="space-y-3">
                ${toggle('Tampilkan di website', 'published', w.published !== false, 'Matikan untuk menyimpan sebagai draft')}
                ${toggle('Featured', 'featured', w.featured, 'Ditampilkan di Hero saat mode "Featured Case Study" aktif (kalau semua mati, otomatis balik ke Showreel).')}
                ${toggle('Langsung buka link eksternal', 'openExternal', w.openExternal, 'Jika aktif, klik kartu langsung membuka Behance/Instagram di tab baru')}
                ${toggle('Tandai sebagai contoh (Sample)', 'sample', w.sample, 'Matikan setelah isi diganti dengan project asli')}
                ${select('Rasio kartu (halaman ALL Works)', 'cardAspect', w.cardAspect || 'auto', ['auto', 'portrait', 'landscape'])}
                ${field('Tanggal', 'date', w.date, { placeholder: 'YYYY-MM-DD' })}
            </div>
        </section>

        <section data-panel="story" class="${state.editTab === 'story' ? '' : 'hidden'} grid grid-cols-1 2xl:grid-cols-2 gap-6">
            <div class="p-4 rounded-2xl bg-white border border-vucko-border space-y-3">
                <div class="flex flex-wrap gap-1.5" id="mdToolbar">
                    <button class="btn btn-light" data-md="h2">H2</button>
                    <button class="btn btn-light" data-md="h3">H3</button>
                    <button class="btn btn-light" data-md="bold"><i class="ph-bold ph-text-b"></i></button>
                    <button class="btn btn-light" data-md="italic"><i class="ph-bold ph-text-italic"></i></button>
                    <button class="btn btn-light" data-md="quote"><i class="ph-bold ph-quotes"></i></button>
                    <button class="btn btn-light" data-md="list"><i class="ph-bold ph-list-bullets"></i></button>
                    <button class="btn btn-light" data-md="link"><i class="ph-bold ph-link"></i></button>
                    <button class="btn btn-dark" data-md="media"><i class="ph-bold ph-image"></i> Gambar / GIF / Video</button>
                    <button class="btn btn-light" data-md="youtube"><i class="ph-bold ph-youtube-logo"></i> YouTube/Vimeo</button>
                </div>
                <textarea id="mdBody" class="field md-editor" data-bind="body" spellcheck="false">${esc(w.body || '')}</textarea>
                <p class="text-[11px] text-vucko-muted">Format Markdown. <code>## Judul</code>, <code>**tebal**</code>, <code>&gt; kutipan</code>. File .mp4/.webm otomatis jadi video loop; link YouTube/Vimeo di baris sendiri jadi player.</p>
            </div>
            <div class="p-6 sm:p-8 rounded-2xl bg-white border border-vucko-border overflow-auto max-h-[80vh]">
                <span class="field-label">Live preview</span>
                <div id="prosePreview" class="prose-case"></div>
            </div>
        </section>

        <section data-panel="media" class="${state.editTab === 'media' ? '' : 'hidden'} space-y-6">
            <div class="p-6 rounded-2xl bg-white border border-vucko-border space-y-6">
                ${mediaField('Thumbnail kartu (GIF / MP4 loop / gambar)', 'thumbnail', w.thumbnail, 'works/{slug}', { hint: 'Rasio 16:10, durasi 3–6 detik. MP4 loop lebih ringan dari GIF.' })}
                ${mediaField('Poster (gambar diam untuk video)', 'poster', w.poster, 'works/{slug}', { accept: 'image/*', hint: 'Opsional — ditampilkan sebelum video termuat' })}
                ${mediaField('Video utama', 'video', w.video, 'works/{slug}', { accept: 'video/mp4,video/webm', placeholder: 'Link YouTube / Vimeo, atau upload MP4', hint: 'Disarankan link YouTube/Vimeo untuk video panjang (GitHub maks ±100MB per file).' })}
            </div>
            <div class="p-6 rounded-2xl bg-white border border-vucko-border space-y-4">
                <div class="flex items-center justify-between">
                    <span class="font-bold text-sm">Gallery (styleframes, BTS, GIF)</span>
                    <button class="btn btn-dark" id="addGallery"><i class="ph-bold ph-plus"></i> Tambah</button>
                </div>
                <div id="galleryList" class="space-y-4"></div>
            </div>
        </section>

        <section data-panel="preview" class="${state.editTab === 'preview' ? '' : 'hidden'}">
            <div id="preview" class="rounded-2xl overflow-hidden border border-vucko-border bg-vucko-bg"></div>
        </section>`;

        bindView(root);
        renderGallery();
        updateProsePreview();

        root.addEventListener('click', (e) => {
            if (e.target.closest('[data-back]')) return go('works');
            const tab = e.target.closest('[data-tab]');
            if (tab) {
                state.editTab = tab.dataset.tab;
                $$('[data-tab]', root).forEach((b) => b.classList.toggle('is-active', b === tab));
                $$('[data-panel]', root).forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== state.editTab));
                if (state.editTab === 'preview') {
                    $('#preview').innerHTML = BM.renderCaseStudy(w);
                    BM.observeMedia($('#preview'));
                }
                if (state.editTab === 'story') updateProsePreview();
            }
            const md = e.target.closest('[data-md]');
            if (md) mdAction(md.dataset.md);
            if (e.target.closest('#addGallery')) {
                pickFile(folderFor('works/{slug}'), '', (path) => {
                    w.gallery = list(w.gallery);
                    w.gallery.push(path);
                    markDirty('works');
                    renderGallery();
                });
            }
        });
    }

    function renderGallery() {
        const box = $('#galleryList');
        if (!box || !scope) return;
        const g = list(scope.gallery);
        box.innerHTML = g.length
            ? g.map((item, i) => mediaField(`Item ${i + 1}`, `gallery.${i}`, item, 'works/{slug}', { removable: true })).join('')
            : '<p class="text-xs text-vucko-muted">Belum ada item.</p>';
        BM.observeMedia(box);
    }

    let proseTimer;
    function scheduleProsePreview() {
        clearTimeout(proseTimer);
        proseTimer = setTimeout(updateProsePreview, 250);
    }
    function updateProsePreview() {
        const p = $('#prosePreview');
        if (!p || !scope) return;
        p.innerHTML = BM.renderMarkdown(scope.body || '');
        BM.observeMedia(p);
    }

    function mdInsert(before, after = '', placeholder = '') {
        const ta = $('#mdBody');
        const { selectionStart: s, selectionEnd: e, value } = ta;
        const sel = value.slice(s, e) || placeholder;
        ta.value = value.slice(0, s) + before + sel + after + value.slice(e);
        ta.focus();
        ta.selectionStart = s + before.length;
        ta.selectionEnd = s + before.length + sel.length;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function mdLine(prefix, placeholder) {
        const ta = $('#mdBody');
        const s = ta.selectionStart;
        const lineStart = ta.value.lastIndexOf('\n', s - 1) + 1;
        const nl = ta.value.indexOf('\n', lineStart);
        const lineText = ta.value.slice(lineStart, nl === -1 ? undefined : nl);
        ta.selectionStart = ta.selectionEnd = lineStart;
        mdInsert(prefix, '', lineText.trim() ? '' : placeholder);
    }
    function mdAction(a) {
        switch (a) {
            case 'h2': return mdLine('## ', 'Judul bagian');
            case 'h3': return mdLine('### ', 'Sub judul');
            case 'quote': return mdLine('> ', 'Kutipan');
            case 'list': return mdLine('- ', 'Poin');
            case 'bold': return mdInsert('**', '**', 'teks tebal');
            case 'italic': return mdInsert('_', '_', 'teks miring');
            case 'link': {
                const url = prompt('URL link:');
                if (url) mdInsert('[', `](${url})`, 'teks link');
                return;
            }
            case 'youtube': {
                const url = prompt('Tempel link YouTube / Vimeo:');
                if (url) mdInsert(`\n\n${url.trim()}\n\n`);
                return;
            }
            case 'media':
                return pickFile(folderFor('works/{slug}'), '', (path, file) => {
                    const cap = file.name.replace(/\.[^.]+$/, '');
                    mdInsert(`\n\n![${cap}](${path})\n\n`);
                });
        }
    }

    // ----- Tools -----
    function renderToolsList(root) {
        const arr = state.data.tools.tools;
        root.innerHTML = pageHead('Creative Workflow', 'Plugin, script, add-on, dan AI workflow yang kamu buat. Tampil di section "Tools I Build".',
            `<button class="btn btn-dark" id="newTool"><i class="ph-bold ph-plus"></i> Tool baru</button>`) +
            `<div class="space-y-3">${arr.length ? arr.map((t, i) => listRow(t, i, arr.length, 'tools')).join('') : emptyState('Belum ada tool.')}</div>`;
        wireList(root, arr, 'tools');
        $('#newTool', root).addEventListener('click', () => {
            arr.unshift({
                slug: uniqueSlug('tool-baru', arr), name: '', type: 'Plugin', app: 'After Effects', version: '1.0', status: 'Released', price: 'Free',
                description: '', features: [], media: '', poster: '', link: '', linkLabel: 'Download', published: false, sample: false, _isNew: true
            });
            markDirty('tools');
            go('tools-edit', 0);
        });
    }

    function renderToolEditor(root) {
        const t = state.data.tools.tools[state.editIndex];
        if (!t) return go('tools');
        scope = t; scopeKey = 'tools';
        root.innerHTML = `
        <div class="flex items-center gap-3 pb-5">
            <button class="btn btn-light" data-back><i class="ph ph-arrow-left"></i></button>
            <h1 id="editorTitle" class="font-extrabold text-xl sm:text-2xl tracking-tight truncate">${esc(t.name || 'Tanpa judul')}</h1>
        </div>
        <datalist id="typeList">${['Plugin', 'Script', 'Add-on', 'Extension', 'Preset', 'Template', 'Workflow'].map((x) => `<option value="${x}">`).join('')}</datalist>
        <datalist id="appList">${['After Effects', 'Blender', 'Figma', 'Photoshop', 'Illustrator', 'Premiere', 'Cinema 4D', 'ComfyUI', 'AI Agent'].map((x) => `<option value="${x}">`).join('')}</datalist>
        <div class="grid grid-cols-1 xl:grid-cols-3 gap-6">
            <div class="xl:col-span-2 space-y-6">
                <div class="p-6 rounded-2xl bg-white border border-vucko-border grid grid-cols-1 sm:grid-cols-2 gap-5">
                    ${field('Nama tool', 'name', t.name, { cls: 'sm:col-span-2' })}
                    ${field('Jenis', 'type', t.type, { list: 'typeList' })}
                    ${field('Aplikasi', 'app', t.app, { list: 'appList', hint: 'Ikon otomatis untuk AE, Blender, Figma, dll.' })}
                    ${select('Status', 'status', t.status, ['Released', 'Beta', 'In Development', 'Internal'])}
                    ${field('Versi', 'version', t.version, { placeholder: '1.0' })}
                    ${select('Harga', 'price', t.price, ['', 'Free', 'Paid', 'Pay what you want'])}
                    ${field('Label tombol', 'linkLabel', t.linkLabel, { placeholder: 'Download / View on GitHub / Buy on Gumroad' })}
                    ${field('Link (GitHub, Gumroad, aescripts, dll.)', 'link', t.link, { cls: 'sm:col-span-2', hint: 'Kosongkan untuk menampilkan "Coming soon"' })}
                    ${field('Deskripsi', 'description', t.description, { textarea: true, rows: 3, cls: 'sm:col-span-2' })}
                    ${field('Fitur utama (satu per baris)', 'features', list(t.features).join('\n'), { textarea: true, rows: 4, type: 'lines', cls: 'sm:col-span-2' })}
                </div>
                <div class="p-6 rounded-2xl bg-white border border-vucko-border space-y-6">
                    ${mediaField('Demo GIF / MP4 loop', 'media', t.media, 'tools/{slug}', { hint: 'Rekaman layar plugin saat dipakai, 16:10, 3–8 detik' })}
                    ${mediaField('Poster (opsional)', 'poster', t.poster, 'tools/{slug}', { accept: 'image/*' })}
                </div>
            </div>
            <div class="space-y-3">
                ${toggle('Tampilkan di website', 'published', t.published !== false)}
                ${toggle('Tandai sebagai contoh (Sample)', 'sample', t.sample, 'Matikan setelah diganti data asli')}
            </div>
        </div>`;
        bindView(root);
        root.addEventListener('click', (e) => { if (e.target.closest('[data-back]')) go('tools'); });
    }

    // ----- Profil & Teks Web -----
    function renderProfile(root) {
        const s = state.data.site;
        scope = s; scopeKey = 'site';

        const metricRow = (m, i) => `
            <div class="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
                ${field('Angka / Nilai', `info.metrics.${i}.value`, m.value, { placeholder: '5+ Yr' })}
                ${field('Label', `info.metrics.${i}.label`, m.label, { placeholder: 'Experience' })}
                <button type="button" class="btn btn-danger !px-3 h-[42px]" data-del-metric="${i}" title="Hapus"><i class="ph ph-trash"></i></button>
            </div>`;

        const expRow = (e, i, total) => `
            <div class="p-4 rounded-xl bg-vucko-bg border border-vucko-border space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-[10px] font-bold uppercase tracking-wider text-vucko-muted">Pengalaman #${i + 1}</span>
                    <div class="flex items-center gap-1">
                        <button type="button" class="btn btn-light !px-2 !py-1.5" data-move-exp="${i}" data-dir="-1" title="Naik" aria-label="Naik" ${i === 0 ? 'disabled' : ''}><i class="ph ph-arrow-up"></i></button>
                        <button type="button" class="btn btn-light !px-2 !py-1.5" data-move-exp="${i}" data-dir="1" title="Turun" aria-label="Turun" ${i === total - 1 ? 'disabled' : ''}><i class="ph ph-arrow-down"></i></button>
                        <button type="button" class="btn btn-danger !px-2 !py-1.5" data-del-exp="${i}" title="Hapus" aria-label="Hapus"><i class="ph ph-trash"></i></button>
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    ${field('Perusahaan', `info.experience.${i}.company`, e.company)}
                    ${field('Periode', `info.experience.${i}.period`, e.period, { placeholder: 'Sept 2025 — Present' })}
                    ${field('Jabatan / Role', `info.experience.${i}.role`, e.role, { cls: 'sm:col-span-2' })}
                </div>
                <label class="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" class="toggle" data-bind="info.experience.${i}.current" data-type="bool" ${e.current ? 'checked' : ''}>
                    <span>Sedang bekerja di sini (warna hijau)</span>
                </label>
            </div>`;

        root.innerHTML = pageHead('Profil & Teks Web', 'Edit nama, bio, kontak, pengalaman kerja, CV, judul section, dan teks footer di website.', `
            <div class="flex gap-1.5 p-1 rounded-xl bg-white border border-vucko-border">
                ${[['identity', 'Identitas & Hero'], ['cv', 'About & CV'], ['sections', 'Section & Footer']].map(([k, l]) =>
                    `<button type="button" class="tab-btn btn !py-2 ${state.profileTab === k ? 'is-active' : ''}" data-ptab="${k}">${l}</button>`).join('')}
            </div>`) + `

        <section data-ppanel="identity" class="${state.profileTab === 'identity' ? '' : 'hidden'} space-y-6">
            <div class="p-6 rounded-2xl bg-white border border-vucko-border grid grid-cols-1 sm:grid-cols-2 gap-5">
                <span class="font-bold text-sm sm:col-span-2">Identitas &amp; Sidebar Dock</span>
                ${field('Monogram (logo kotak)', 'profile.monogram', s.profile.monogram, { placeholder: 'BM' })}
                ${field('Nama tampilan', 'profile.name', s.profile.name, { placeholder: 'BAGAS MUADUN' })}
                ${field('Sub-role (di bawah nama)', 'profile.role', s.profile.role)}
                ${field('Status / Perusahaan aktif', 'profile.status', s.profile.status)}
                ${field('Label jam / kota', 'profile.timezone', s.profile.timezone, { placeholder: 'WIB • JKT' })}
                ${field('Label tombol CTA', 'profile.ctaLabel', s.profile.ctaLabel, { placeholder: 'New project' })}
                ${field('Label tombol About (di navigasi & footer)', 'profile.aboutNavLabel', s.profile.aboutNavLabel, { placeholder: 'About' })}
            </div>

            <div class="p-6 rounded-2xl bg-white border border-vucko-border grid grid-cols-1 sm:grid-cols-2 gap-5">
                <span class="font-bold text-sm sm:col-span-2">Hero (Bagian Atas Halaman)</span>
                ${field('Badge mono', 'hero.badge', s.hero.badge, { cls: 'sm:col-span-2' })}
                ${field('Headline utama', 'hero.headline', s.hero.headline, { textarea: true, rows: 2, cls: 'sm:col-span-2' })}
                ${field('Paragraf bio', 'hero.bio', s.hero.bio, { textarea: true, rows: 3, cls: 'sm:col-span-2' })}
            </div>

            <div class="p-6 rounded-2xl bg-white border border-vucko-border grid grid-cols-1 sm:grid-cols-2 gap-5">
                <span class="font-bold text-sm sm:col-span-2">Kontak &amp; Sosial</span>
                ${field('Email', 'profile.email', s.profile.email, { cls: 'sm:col-span-2' })}
                ${field('Nomor WhatsApp (angka saja, awali 62)', 'profile.whatsapp', s.profile.whatsapp, { placeholder: '6289527334972' })}
                ${field('Teks tampil WhatsApp', 'profile.whatsappLabel', s.profile.whatsappLabel, { placeholder: '(+62) 895-2733-4972' })}
                ${field('URL LinkedIn', 'profile.linkedin', s.profile.linkedin)}
                ${field('Teks tampil LinkedIn', 'profile.linkedinLabel', s.profile.linkedinLabel)}
            </div>
        </section>

        <section data-ppanel="cv" class="${state.profileTab === 'cv' ? '' : 'hidden'} space-y-6">
            <div class="p-6 rounded-2xl bg-white border border-vucko-border space-y-5">
                <span class="font-bold text-sm block">Ringkasan About &amp; CV</span>
                ${field('Judul header popup About', 'info.modalTitle', s.info.modalTitle, { placeholder: 'About' })}
                ${field('Sub-judul CV', 'info.subtitle', s.info.subtitle)}
                ${field('Tentang saya (About)', 'info.about', s.info.about, { textarea: true, rows: 4 })}
            </div>

            <div class="p-6 rounded-2xl bg-white border border-vucko-border space-y-4">
                <div class="flex items-center justify-between">
                    <span class="font-bold text-sm">Kartu Metrik (4 kotak angka)</span>
                    <button type="button" class="btn btn-dark" id="addMetric"><i class="ph-bold ph-plus"></i> Tambah</button>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${s.info.metrics.map(metricRow).join('')}
                </div>
            </div>

            <div class="p-6 rounded-2xl bg-white border border-vucko-border space-y-4">
                <div class="flex items-center justify-between">
                    <span class="font-bold text-sm">Pengalaman Kerja</span>
                    <button type="button" class="btn btn-dark" id="addExp"><i class="ph-bold ph-plus"></i> Tambah</button>
                </div>
                <div class="space-y-3">
                    ${s.info.experience.map((e, i) => expRow(e, i, s.info.experience.length)).join('')}
                </div>
            </div>

            <div class="p-6 rounded-2xl bg-white border border-vucko-border grid grid-cols-1 sm:grid-cols-2 gap-5">
                <span class="font-bold text-sm sm:col-span-2">Pendidikan &amp; Keahlian</span>
                ${field('Label periode pendidikan', 'info.educationPeriod', s.info.educationPeriod)}
                ${field('Kampus / Sekolah', 'info.school', s.info.school)}
                ${field('Jurusan & IPK', 'info.degree', s.info.degree, { cls: 'sm:col-span-2' })}
                ${field('Fokus / Keahlian', 'info.focus', s.info.focus, { textarea: true, rows: 2, cls: 'sm:col-span-2' })}
                ${field('Software & Tools', 'info.tools', s.info.tools, { textarea: true, rows: 2, cls: 'sm:col-span-2' })}
            </div>
        </section>

        <section data-ppanel="sections" class="${state.profileTab === 'sections' ? '' : 'hidden'} space-y-6">
            <div class="p-6 rounded-2xl bg-white border border-vucko-border grid grid-cols-1 sm:grid-cols-2 gap-5">
                <span class="font-bold text-sm sm:col-span-2">Judul Section di Halaman Utama</span>
                ${field('Judul Selected Works (Sidebar & Mobile)', 'sections.worksLabel', s.sections.worksLabel, { cls: 'sm:col-span-2' })}
                ${field('Judul Portfolio Hub', 'sections.hubLabel', s.sections.hubLabel)}
                ${field('Keterangan kanan Hub', 'sections.hubSub', s.sections.hubSub)}
                ${field('Judul Creative Workflow', 'sections.workflowLabel', s.sections.workflowLabel)}
                ${field('Keterangan kanan Workflow', 'sections.workflowSub', s.sections.workflowSub)}
            </div>

            <div class="p-6 rounded-2xl bg-white border border-vucko-border grid grid-cols-1 sm:grid-cols-2 gap-5">
                <span class="font-bold text-sm sm:col-span-2">Footer</span>
                ${field('Tagline footer', 'footer.tagline', s.footer.tagline, { cls: 'sm:col-span-2' })}
                ${field('Teks copyright / credit (setelah tahun)', 'footer.credit', s.footer.credit, { cls: 'sm:col-span-2' })}
            </div>
        </section>`;

        bindView(root);
        root.addEventListener('click', (e) => {
            const tab = e.target.closest('[data-ptab]');
            if (tab) {
                state.profileTab = tab.dataset.ptab;
                $$('[data-ptab]', root).forEach((b) => b.classList.toggle('is-active', b === tab));
                $$('[data-ppanel]', root).forEach((p) => p.classList.toggle('hidden', p.dataset.ppanel !== state.profileTab));
            }
            if (e.target.closest('#addMetric')) {
                s.info.metrics.push({ value: '', label: '' });
                markDirty('site'); render();
            }
            const dm = e.target.closest('[data-del-metric]');
            if (dm) {
                s.info.metrics.splice(Number(dm.dataset.delMetric), 1);
                markDirty('site'); render();
            }
            if (e.target.closest('#addExp')) {
                s.info.experience.unshift({ company: '', role: '', period: '', current: false });
                markDirty('site'); render();
            }
            const de = e.target.closest('[data-del-exp]');
            if (de) {
                s.info.experience.splice(Number(de.dataset.delExp), 1);
                markDirty('site'); render();
            }
            const me = e.target.closest('[data-move-exp]');
            if (me) {
                const i = Number(me.dataset.moveExp), j = i + Number(me.dataset.dir);
                [s.info.experience[i], s.info.experience[j]] = [s.info.experience[j], s.info.experience[i]];
                markDirty('site'); render();
            }
        });
    }

    // ----- Showreel & Hub -----
    function renderSite(root) {
        const s = state.data.site;
        scope = s; scopeKey = 'site';
        const hubs = [['behance', 'Behance'], ['youtube', 'YouTube'], ['instagram', 'Instagram'], ['dribbble', 'Dribbble']];
        root.innerHTML = pageHead('Showreel & Portfolio Hub', 'Edit GIF / video loop, judul, serta link untuk Showreel dan 4 kartu Portfolio Hub.') +
            renderHeroSwitchBar() + `
        <div class="space-y-6">
            <div class="p-6 rounded-2xl bg-white border border-vucko-border space-y-6">
                <span class="font-bold text-sm block">Showreel (Hero)</span>
                ${field('Judul / label showreel', 'showreel.title', s.showreel.title)}
                ${mediaField('Loop showreel (GIF / MP4, tanpa suara)', 'showreel.media', s.showreel.media, 'showreel', { hint: 'Rasio 16:9, potongan 6–12 detik terbaik dari reel. Klik di website = buka video lengkap.' })}
                ${mediaField('Poster (opsional)', 'showreel.poster', s.showreel.poster, 'showreel', { accept: 'image/*' })}
                ${field('Link video showreel lengkap (YouTube / Vimeo)', 'showreel.youtube', s.showreel.youtube)}
            </div>
            <div class="space-y-4">
                ${hubs.map(([k, l]) => `
                <div class="p-6 rounded-2xl bg-white border border-vucko-border space-y-5">
                    <span class="font-bold text-sm block">Kartu ${l}</span>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        ${field('Label indeks', `hub.${k}.index`, s.hub[k].index, { placeholder: '01 / ' + l })}
                        ${field('Judul kartu', `hub.${k}.title`, s.hub[k].title)}
                        ${field('Link tujuan (URL)', `hub.${k}.url`, s.hub[k].url, { cls: 'sm:col-span-2' })}
                    </div>
                    ${mediaField(`GIF / MP4 loop ${l}`, `hub.${k}.media`, s.hub[k].media, 'hub', { hint: 'Rasio vertikal 4:5 (atau 16:10 akan otomatis ter-crop rapi)' })}
                </div>`).join('')}
            </div>
        </div>`;
        wireHeroSwitch(root);
        bindView(root);
    }

    // ----- Settings / Connect -----
    function renderSettings(root) {
        const c = state.conn || { owner: 'bagasmuadun', repo: 'portfolio', branch: 'main', token: '' };
        root.innerHTML = pageHead('Pengaturan', '') + `
        <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <form id="connForm" class="p-6 rounded-2xl bg-white border border-vucko-border space-y-5">
                <div>
                    <span class="font-bold text-sm block">Koneksi GitHub</span>
                    <span class="text-xs text-vucko-muted">${state.connected ? '✓ Terhubung' : 'Hubungkan agar tombol Publish langsung update website.'}</span>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <label class="block"><span class="field-label">Username</span><input class="field" name="owner" value="${esc(c.owner)}" required></label>
                    <label class="block"><span class="field-label">Repo</span><input class="field" name="repo" value="${esc(c.repo)}" required></label>
                    <label class="block"><span class="field-label">Branch</span><input class="field" name="branch" value="${esc(c.branch)}" required></label>
                </div>
                <label class="block"><span class="field-label">Personal access token</span>
                    <input class="field" type="password" name="token" value="${esc(c.token)}" placeholder="github_pat_…" required autocomplete="off">
                    <span class="block text-[11px] text-vucko-muted mt-1.5">Token hanya disimpan di browser ini (localStorage), tidak dikirim ke mana pun selain api.github.com.</span>
                </label>
                <div class="flex flex-wrap gap-2">
                    <button class="btn btn-dark" type="submit"><i class="ph-bold ph-plug"></i> ${state.connected ? 'Simpan & hubungkan ulang' : 'Hubungkan'}</button>
                    ${state.connected ? '<button class="btn btn-danger" type="button" id="disconnect">Putuskan</button>' : '<button class="btn btn-light" type="button" id="localMode">Coba tanpa GitHub (mode lokal)</button>'}
                </div>
            </form>

            <div class="p-6 rounded-2xl bg-white border border-vucko-border space-y-3 text-sm">
                <span class="font-bold text-sm block">Cara membuat token (sekali saja)</span>
                <ol class="list-decimal pl-5 space-y-1.5 text-vucko-muted">
                    <li>Buka <a class="underline text-vucko-ink" target="_blank" href="https://github.com/settings/personal-access-tokens/new">github.com/settings/personal-access-tokens/new</a></li>
                    <li>Token name: <b class="text-vucko-ink">portfolio-dashboard</b>, Expiration: sesuai kebutuhan (mis. 1 tahun)</li>
                    <li>Repository access → <b class="text-vucko-ink">Only select repositories</b> → pilih <b class="text-vucko-ink">portfolio</b></li>
                    <li>Permissions → Repository → <b class="text-vucko-ink">Contents: Read and write</b></li>
                    <li>Generate, salin, tempel di form ini.</li>
                </ol>
            </div>

            <div class="p-6 rounded-2xl bg-white border border-vucko-border space-y-3 text-sm xl:col-span-2">
                <span class="font-bold text-sm block">Tips media GIF / loop</span>
                <ul class="list-disc pl-5 space-y-1.5 text-vucko-muted">
                    <li><b class="text-vucko-ink">MP4 loop &gt; GIF.</b> Tampil sama persis (autoplay, tanpa suara, berulang) tapi ukurannya bisa 5–10x lebih kecil. Upload .mp4 di field mana pun.</li>
                    <li>Target ukuran: thumbnail &amp; hub &lt; 3MB, showreel loop &lt; 8MB. Resolusi 1280px lebar sudah cukup.</li>
                    <li>Konversi cepat dari Terminal (di folder repo): <code>./tools/make-loop.sh showreel.mov 0:12 8</code> → menghasilkan .mp4, .webm, dan .gif yang optimal.</li>
                    <li>Video panjang (case study penuh) → upload ke YouTube/Vimeo, lalu tempel link-nya.</li>
                </ul>
                <div class="pt-2 flex gap-2">
                    <button class="btn btn-light" id="exportAll"><i class="ph ph-download-simple"></i> Backup semua JSON</button>
                    <button class="btn btn-light" id="reloadData"><i class="ph ph-arrows-clockwise"></i> Muat ulang data dari ${state.connected ? 'GitHub' : 'website'}</button>
                </div>
            </div>
        </div>`;

        $('#connForm', root).addEventListener('submit', async (e) => {
            e.preventDefault();
            const f = new FormData(e.target);
            const conn = Object.fromEntries(['owner', 'repo', 'branch', 'token'].map((k) => [k, String(f.get(k)).trim()]));
            if (await connect(conn)) go('works');
        });
        const dc = $('#disconnect', root);
        if (dc) dc.addEventListener('click', () => {
            localStorage.removeItem(CONN_KEY);
            state.conn = null; state.connected = false;
            loadData();
            state.view = 'settings';
            render();
        });
        const lm = $('#localMode', root);
        if (lm) lm.addEventListener('click', () => { state.localMode = true; go('works'); });
        $('#exportAll', root).addEventListener('click', () => {
            const saved = new Set(state.dirty);
            state.dirty = new Set(Object.keys(FILES));
            exportJSON();
            state.dirty = saved;
        });
        $('#reloadData', root).addEventListener('click', async () => {
            if (changeCount() && !confirm('Perubahan yang belum di-publish akan hilang. Lanjut?')) return;
            localStorage.removeItem(DRAFT_KEY);
            await loadData();
            toast('Data dimuat ulang', 'ok');
        });
    }

    // ---------- Boot ----------
    document.addEventListener('DOMContentLoaded', async () => {
        if (state.conn && state.conn.token) {
            const ok = await connect(state.conn, true);
            if (!ok) { state.view = 'settings'; await loadData(); }
        } else {
            await loadData();
        }
    });
})();
