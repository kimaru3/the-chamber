/**
 * THE CHAMBER · Privé (v1.7)
 * SillyTavern 1.19.0 Staging UI Extension (Android Chrome Portrait)
 */

const CHAMBER_CLASS = 'the-chamber-active';
const VAULT_OPEN_CLASS = 'chamber-vault-open';
const DRAWER_OPEN_CLASS = 'chamber-drawer-open';
const API_OPEN_CLASS = 'chamber-api-open';
const GENERATING_CLASS = 'chamber-generating';
const KBD_OPEN_CLASS = 'chamber-kbd-open';

const CHAMBER_PLACEHOLDER = '私语，或越界……';
const DISCONNECTED_RE = /未连接|not connected|no connection|disconnected|no api/i;

let isInitialized = false;
let baselineHeight = window.innerHeight;

function getCtx() {
    return window.SillyTavern?.getContext?.() ?? null;
}

let stScriptPromise = null;
function loadStScript() {
    if (!stScriptPromise) {
        const scriptEl = document.querySelector('script[type="module"][src*="script.js"]');
        const url = scriptEl ? scriptEl.src : '/script.js';
        stScriptPromise = import(url).catch(() => null);
    }
    return stScriptPromise;
}

function triggerDrawerToggle(drawerEl) {
    if (!drawerEl) return;
    const icon = drawerEl.querySelector('.drawer-icon');
    const toggle = drawerEl.querySelector('.drawer-toggle');
    if (icon instanceof HTMLElement) {
        icon.click();
    } else if (toggle instanceof HTMLElement) {
        toggle.click();
    }
}

function isApiDrawerCurrentlyOpen() {
    return (
        document.body.classList.contains(API_OPEN_CLASS) ||
        Boolean(document.getElementById('rm_api_block')?.classList.contains('openDrawer'))
    );
}

function syncDrawerState() {
    const hasOpenDrawer = Boolean(
        document.querySelector('#top-settings-holder > .drawer > .drawer-content.openDrawer') ||
        document.getElementById('rm_api_block')?.classList.contains('openDrawer'),
    );
    const isApiOpen = Boolean(
        document.getElementById('rm_api_block')?.classList.contains('openDrawer'),
    );

    document.body.classList.toggle(DRAWER_OPEN_CLASS, hasOpenDrawer);
    document.body.classList.toggle(API_OPEN_CLASS, isApiOpen);

    if (hasOpenDrawer) {
        document.body.classList.remove(VAULT_OPEN_CLASS);
    }

    const toggleBtn = document.getElementById('chamber-vault-toggle');
    if (toggleBtn) {
        const active = document.body.classList.contains(VAULT_OPEN_CLASS) || (hasOpenDrawer && !isApiOpen);
        toggleBtn.setAttribute('aria-expanded', String(active));
    }

    const apiBtn = document.getElementById('chamber-api-shortcut');
    if (apiBtn) {
        apiBtn.setAttribute('aria-expanded', String(isApiOpen));
    }
}

function bindViewportEngine() {
    const root = document.documentElement;
    const chatEl = document.getElementById('chat');
    const textarea = document.getElementById('send_textarea');

    const syncViewport = () => {
        const vv = window.visualViewport;
        const vvh = vv ? vv.height : window.innerHeight;
        const vvo = vv ? vv.offsetTop : 0;

        root.style.setProperty('--ch-vvh', `${Math.round(vvh)}px`);
        root.style.setProperty('--ch-vvo', `${Math.round(vvo)}px`);

        if (vvh > baselineHeight) {
            baselineHeight = vvh;
        }
        const kbdVisible = vvh < baselineHeight * 0.82;
        document.body.classList.toggle(KBD_OPEN_CLASS, kbdVisible);

        if (kbdVisible && chatEl) {
            const distFromBottom = chatEl.scrollHeight - chatEl.scrollTop - chatEl.clientHeight;
            if (distFromBottom < 140) {
                requestAnimationFrame(() => {
                    chatEl.scrollTop = chatEl.scrollHeight;
                });
            }
        }
    };

    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', syncViewport, { passive: true });
        window.visualViewport.addEventListener('scroll', syncViewport, { passive: true });
    }
    window.addEventListener('resize', syncViewport, { passive: true });

    if (textarea) {
        textarea.addEventListener('focus', () => {
            setTimeout(syncViewport, 120);
            setTimeout(syncViewport, 320);
        }, { passive: true });
    }

    syncViewport();
}

function closeVault() {
    const openPanels = new Set([
        ...document.querySelectorAll('#top-settings-holder > .drawer > .drawer-content.openDrawer'),
    ]);
    const apiBlock = document.getElementById('rm_api_block');
    if (apiBlock?.classList.contains('openDrawer')) {
        openPanels.add(apiBlock);
    }

    openPanels.forEach((panel) => {
        const drawer = panel.closest('.drawer');
        triggerDrawerToggle(drawer);
        if (panel.classList.contains('openDrawer')) {
            panel.classList.remove('openDrawer');
            panel.classList.add('closedDrawer');
        }
    });

    document.body.classList.remove(VAULT_OPEN_CLASS);
    document.body.classList.remove(DRAWER_OPEN_CLASS);
    document.body.classList.remove(API_OPEN_CLASS);

    document.getElementById('chamber-vault-toggle')?.setAttribute('aria-expanded', 'false');
    document.getElementById('chamber-api-shortcut')?.setAttribute('aria-expanded', 'false');
}

/**
 * 防止酒馆原生 document pointerdown/mousedown 监听在 click 前抢先关闭菜单造成二次重开
 */
function bindGuardedHeaderButton(btn, isCurrentlyOpenFn, onOpenFn, onCloseFn) {
    if (!btn) return;

    const captureLock = (e) => {
        if (!(e.target instanceof Element)) return;
        if (!btn.contains(e.target)) return;

        e.stopPropagation();
        if (!btn.dataset.pressLocked) {
            btn.dataset.pressLocked = '1';
            btn.dataset.wasOpen = isCurrentlyOpenFn() ? '1' : '0';
        }
    };

    ['pointerdown', 'touchstart', 'mousedown'].forEach((evt) => {
        document.addEventListener(evt, captureLock, { capture: true, passive: true });
    });

    btn.addEventListener('pointercancel', () => {
        delete btn.dataset.pressLocked;
        delete btn.dataset.wasOpen;
    });

    btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();

        const wasOpen = btn.dataset.wasOpen === '1' || isCurrentlyOpenFn();
        delete btn.dataset.pressLocked;
        delete btn.dataset.wasOpen;

        if (wasOpen) {
            onCloseFn();
        } else {
            onOpenFn();
        }
    });
}

function ensureChamberChrome() {
    const sheld = document.getElementById('sheld');
    if (!sheld) return;

    if (!document.getElementById('chamber-vault-backdrop')) {
        const backdrop = document.createElement('div');
        backdrop.id = 'chamber-vault-backdrop';
        backdrop.addEventListener('click', () => closeVault());
        document.body.appendChild(backdrop);
    }

    if (!document.getElementById('chamber-header')) {
        const header = document.createElement('header');
        header.id = 'chamber-header';
        header.innerHTML = `
            <div class="chamber-id-left">
                <div class="chamber-slit-frame" title="Identity">
                    <img id="chamber-portrait" src="" alt="" />
                </div>
                <div class="chamber-id-meta">
                    <div id="chamber-char-name">THE CHAMBER</div>
                    <div id="chamber-char-sub">PRIVÉ · STANDBY</div>
                </div>
            </div>
            <div class="chamber-header-actions">
                <button id="chamber-api-shortcut" class="chamber-header-btn" type="button" aria-label="API Chamber" aria-expanded="false" title="API Link">
                    <svg viewBox="0 0 18 18" fill="none">
                        <path d="M9 2.2L13.2 6.4L9 10.6L4.8 6.4L9 2.2Z" stroke="currentColor" stroke-width="1.25"/>
                        <path d="M9 7.4L13.2 11.6L9 15.8L4.8 11.6L9 7.4Z" stroke="currentColor" stroke-width="1.25"/>
                        <circle cx="9" cy="9" r="1.2" fill="#8C3348"/>
                    </svg>
                </button>
                <button id="chamber-vault-toggle" class="chamber-header-btn" type="button" aria-label="Toolbar Menu" aria-expanded="false" title="Menu Vault">
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3">
                        <rect x="2" y="2" width="4.5" height="4.5" rx="0.5"/>
                        <rect x="9.5" y="2" width="4.5" height="4.5" rx="0.5"/>
                        <rect x="2" y="9.5" width="4.5" height="4.5" rx="0.5"/>
                        <rect x="9.5" y="9.5" width="4.5" height="4.5" rx="0.5"/>
                    </svg>
                </button>
            </div>
        `;
        sheld.prepend(header);

        // 点击顶部左侧身份区域时，若菜单或图标栏处于打开状态，顺手收回
        const leftIdentity = header.querySelector('.chamber-id-left');
        leftIdentity?.addEventListener('click', () => {
            if (
                document.body.classList.contains(VAULT_OPEN_CLASS) ||
                document.body.classList.contains(DRAWER_OPEN_CLASS)
            ) {
                closeVault();
            }
        });

        // 袖扣按钮：按住即锁状态，再点红底精准收回
        const apiBtn = document.getElementById('chamber-api-shortcut');
        bindGuardedHeaderButton(
            apiBtn,
            isApiDrawerCurrentlyOpen,
            () => {
                const apiDrawer = document.getElementById('rm_api_block')?.closest('.drawer');
                triggerDrawerToggle(apiDrawer);
                requestAnimationFrame(() => syncDrawerState());
            },
            () => closeVault(),
        );

        // 四宫格菜单总入口
        const toggleBtn = document.getElementById('chamber-vault-toggle');
        bindGuardedHeaderButton(
            toggleBtn,
            () =>
                document.body.classList.contains(VAULT_OPEN_CLASS) ||
                document.body.classList.contains(DRAWER_OPEN_CLASS),
            () => {
                document.body.classList.add(VAULT_OPEN_CLASS);
                toggleBtn?.setAttribute('aria-expanded', 'true');
            },
            () => closeVault(),
        );
    }

    const holder = document.getElementById('top-settings-holder');
    if (holder && !holder.dataset.chamberObserved) {
        holder.dataset.chamberObserved = '1';
        const drawerObserver = new MutationObserver((mutations) => {
            for (const m of mutations) {
                if (
                    m.type === 'attributes' &&
                    m.target instanceof Element &&
                    m.target.classList.contains('drawer-content')
                ) {
                    syncDrawerState();
                    break;
                }
            }
        });
        drawerObserver.observe(holder, {
            subtree: true,
            attributes: true,
            attributeFilter: ['class'],
        });
    }
}

function syncCharacterIdentity() {
    const ctx = getCtx();
    const portraitEl = document.getElementById('chamber-portrait');
    const nameEl = document.getElementById('chamber-char-name');
    const subEl = document.getElementById('chamber-char-sub');
    if (!portraitEl || !nameEl || !subEl) return;

    let charName = 'THE CHAMBER';
    let avatarSrc = '';
    let subLabel = 'PRIVÉ · DIRECT';

    if (ctx) {
        if (ctx.groupId && Array.isArray(ctx.groups)) {
            const grp = ctx.groups.find(g => g.id === ctx.groupId);
            if (grp) {
                charName = grp.name || charName;
                subLabel = `PRIVÉ · ENSEMBLE (${grp.members?.length ?? 0})`;
            }
        } else if (ctx.characterId !== undefined && ctx.characters?.[ctx.characterId]) {
            const ch = ctx.characters[ctx.characterId];
            charName = ch.name || charName;
            if (ch.avatar) {
                avatarSrc = `/characters/${encodeURIComponent(ch.avatar)}`;
            }
        }
    }

    if (!avatarSrc) {
        const lastCharAvatar = document.querySelector('#chat .mes[is_user="false"]:last-of-type .avatar img');
        if (lastCharAvatar?.getAttribute('src')) {
            avatarSrc = lastCharAvatar.getAttribute('src');
        }
    }

    nameEl.textContent = charName;
    subEl.textContent = document.body.classList.contains(GENERATING_CLASS)
        ? 'PRIVÉ · COMPOSING'
        : subLabel;

    if (avatarSrc && portraitEl.getAttribute('src') !== avatarSrc) {
        portraitEl.setAttribute('src', avatarSrc);
        portraitEl.style.visibility = 'visible';
    } else if (!avatarSrc) {
        portraitEl.style.visibility = 'hidden';
    }
}

function highlightDialoguesInFragment(rootNode) {
    const SKIP_TAGS = new Set(['PRE', 'CODE', 'A', 'Q', 'SCRIPT', 'STYLE']);

    const wrapQuotesInBlock = (block) => {
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                let p = node.parentElement;
                while (p && p !== block) {
                    if (SKIP_TAGS.has(p.tagName) || p.classList.contains('chamber-dialogue')) {
                        return NodeFilter.FILTER_REJECT;
                    }
                    p = p.parentElement;
                }
                return node.nodeValue ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
            },
        });

        const textNodes = [];
        while (walker.nextNode()) {
            textNodes.push(walker.currentNode);
        }
        if (textNodes.length === 0) return;

        const fullText = textNodes.map(n => n.nodeValue).join('');
        const straightCount = (fullText.match(/"/g) || []).length;
        const allowStraight = straightCount > 0 && straightCount % 2 === 0;

        let activeCloseChar = null;

        for (const node of textNodes) {
            const str = node.nodeValue;
            const frag = document.createDocumentFragment();
            let cursor = 0;

            for (let i = 0; i < str.length; i++) {
                const ch = str[i];

                if (!activeCloseChar) {
                    if (ch === '“' || ch === '「' || (allowStraight && ch === '"')) {
                        if (i > cursor) {
                            frag.appendChild(document.createTextNode(str.slice(cursor, i)));
                        }
                        cursor = i;
                        activeCloseChar = ch === '“' ? '”' : (ch === '「' ? '」' : '"');
                    }
                } else if (ch === activeCloseChar) {
                    const span = document.createElement('span');
                    span.className = 'chamber-dialogue';
                    span.textContent = str.slice(cursor, i + 1);
                    frag.appendChild(span);
                    cursor = i + 1;
                    activeCloseChar = null;
                }
            }

            if (cursor < str.length) {
                const tail = str.slice(cursor);
                if (activeCloseChar) {
                    const span = document.createElement('span');
                    span.className = 'chamber-dialogue';
                    span.textContent = tail;
                    frag.appendChild(span);
                } else {
                    frag.appendChild(document.createTextNode(tail));
                }
            }

            node.parentNode?.replaceChild(frag, node);
        }
    };

    const blocks = rootNode.querySelectorAll('p, li, blockquote');
    if (blocks.length > 0) {
        blocks.forEach((b) => {
            if (!b.closest('pre, code')) wrapQuotesInBlock(b);
        });
    } else {
        wrapQuotesInBlock(rootNode);
    }
}

function registerMessagePipeline() {
    const ctx = getCtx();
    if (ctx?.messageFormatter?.addHook) {
        ctx.messageFormatter.addHook((html) => {
            if (typeof html !== 'string' || !html) return html;
            const tpl = document.createElement('template');
            tpl.innerHTML = html;
            highlightDialoguesInFragment(tpl.content);
            return tpl.innerHTML;
        }, { stage: 'afterMarkdown' });
    }
}

function ensureGreetingSwipes(ctx, msg0) {
    if (Array.isArray(msg0.swipes) && msg0.swipes.length > 1) return msg0.swipes;
    if (ctx && ctx.characterId !== undefined && ctx.characters?.[ctx.characterId]) {
        const ch = ctx.characters[ctx.characterId];
        const alts = ch?.data?.alternate_greetings;
        if (Array.isArray(alts) && alts.length > 0) {
            const sub = typeof ctx.substituteParams === 'function' ? ctx.substituteParams : (t) => t;
            const first = sub(ch.first_mes || msg0.mes || '');
            msg0.swipes = [first, ...alts.map((g) => sub(String(g ?? '')))];
            if (typeof msg0.swipe_id !== 'number') msg0.swipe_id = 0;
            return msg0.swipes;
        }
    }
    return Array.isArray(msg0.swipes) ? msg0.swipes : [];
}

/**
 * 仅在开场白 (mesid="0" 且为当前唯一消息、且有多条开场白) 时渲染高定切换条
 */
function renderGreetingSwitcher() {
    document.querySelectorAll('#chat .chamber-greeting-bar').forEach((el) => el.remove());

    const ctx = getCtx();
    const chat = ctx?.chat;
    if (!Array.isArray(chat) || chat.length !== 1) return;

    const msg0 = chat[0];
    if (!msg0 || msg0.is_user) return;

    const mes0El = document.querySelector('#chat .mes[mesid="0"]');
    const mesBlock = mes0El?.querySelector('.mes_block');
    if (!mes0El || !mesBlock) return;

    const swipes = ensureGreetingSwipes(ctx, msg0);
    const total = swipes.length;
    if (total <= 1) return;

    const current = Math.max(0, Math.min(total - 1, Number(msg0.swipe_id ?? 0)));

    const bar = document.createElement('div');
    bar.className = 'chamber-greeting-bar';
    bar.setAttribute('data-swipe-ignore', 'true');
    bar.innerHTML = `
        <button type="button" class="chamber-greet-btn chamber-greet-prev" aria-label="Previous greeting" ${current <= 0 ? 'disabled' : ''}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square">
                <path d="M10 3.5L5.5 8L10 12.5"/>
            </svg>
        </button>
        <span class="chamber-greet-counter">${current + 1} / ${total}</span>
        <button type="button" class="chamber-greet-btn chamber-greet-next" aria-label="Next greeting" ${current >= total - 1 ? 'disabled' : ''}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square">
                <path d="M6 3.5L10.5 8L6 12.5"/>
            </svg>
        </button>
    `;

    const switchGreeting = async (dir) => {
        const c = getCtx();
        const m = c?.chat?.[0];
        if (!m) return;

        const list = ensureGreetingSwipes(c, m);
        if (list.length <= 1) return;

        const beforeId = Math.max(0, Math.min(list.length - 1, Number(m.swipe_id ?? 0)));
        const targetIdx = Math.max(0, Math.min(list.length - 1, beforeId + dir));
        if (targetIdx === beforeId) return;

        m.swipe_id = targetIdx;
        m.mes = list[targetIdx];
        if (m.swipe_info?.[targetIdx]) {
            if (m.swipe_info[targetIdx].extra) {
                m.extra = structuredClone(m.swipe_info[targetIdx].extra);
            }
            if (m.swipe_info[targetIdx].send_date) {
                m.send_date = m.swipe_info[targetIdx].send_date;
            }
        }

        const stMod = await loadStScript();
        if (typeof stMod?.updateMessageBlock === 'function') {
            stMod.updateMessageBlock(0, m);
        } else if (typeof c.updateMessageBlock === 'function') {
            c.updateMessageBlock(0, m);
        } else if (typeof c.messageFormatting === 'function') {
            const mesTextEl = mes0El.querySelector('.mes_text');
            if (mesTextEl) {
                mesTextEl.innerHTML = c.messageFormatting(m.mes, m.name, m.is_system, m.is_user, 0);
            }
        }

        const nativeCounter = mes0El.querySelector('.swipes-counter');
        if (nativeCounter) {
            nativeCounter.textContent = `${targetIdx + 1}/${list.length}`;
        }

        const mesTextEl = mes0El.querySelector('.mes_text');
        if (mesTextEl) {
            delete mesTextEl.dataset.chamberFormatted;
        }

        enhanceMessageElement(mes0El);
        renderGreetingSwitcher();

        c.eventSource?.emit?.(c.event_types?.MESSAGE_SWIPED, 0);
        if (typeof stMod?.saveChatConditional === 'function') {
            await stMod.saveChatConditional();
        } else if (typeof c.saveChat === 'function') {
            await c.saveChat();
        }
    };

    bar.querySelector('.chamber-greet-prev')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        switchGreeting(-1);
    });
    bar.querySelector('.chamber-greet-next')?.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        switchGreeting(1);
    });

    mesBlock.appendChild(bar);
}

    if (total <= 1) return;

    const bar = document.createElement('div');
    bar.className = 'chamber-greeting-bar';
    bar.innerHTML = `
        <button type="button" class="chamber-greet-btn chamber-greet-prev" aria-label="Previous greeting" ${current <= 0 ? 'disabled' : ''}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square">
                <path d="M10 3.5L5.5 8L10 12.5"/>
            </svg>
        </button>
        <span class="chamber-greet-counter">${current + 1} / ${total}</span>
        <button type="button" class="chamber-greet-btn chamber-greet-next" aria-label="Next greeting" ${current >= total - 1 ? 'disabled' : ''}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="square">
                <path d="M6 3.5L10.5 8L6 12.5"/>
            </svg>
        </button>
    `;

    const switchGreeting = (dir) => {
        const c = getCtx();
        const m = c?.chat?.[0];
        if (!m) return;

        const beforeId = Number(m.swipe_id ?? 0);
        const targetIdx = Math.max(0, Math.min(total - 1, beforeId + dir));
        if (targetIdx === beforeId) return;

        // 1. 优先触发原生按钮
        const nativeBtn = mes0El.querySelector(dir < 0 ? '.swipe_left' : '.swipe_right');
        if (nativeBtn instanceof HTMLElement) {
            nativeBtn.click();
        }

        // 2. 若原生因隐藏态未响应，直接通过上下文 API 或开场白数组切换并保存
        setTimeout(() => {
            const afterId = Number(c?.chat?.[0]?.swipe_id ?? 0);
            if (afterId !== beforeId) {
                renderGreetingSwitcher();
                return;
            }

            if (dir < 0 && typeof c?.swipe?.left === 'function') {
                c.swipe.left();
            } else if (dir > 0 && typeof c?.swipe?.right === 'function') {
                c.swipe.right();
            } else if (Array.isArray(m.swipes) && m.swipes[targetIdx] !== undefined) {
                m.swipe_id = targetIdx;
                m.mes = m.swipes[targetIdx];
                if (m.swipe_info?.[targetIdx]) {
                    if (m.swipe_info[targetIdx].extra) {
                        m.extra = structuredClone(m.swipe_info[targetIdx].extra);
                    }
                    if (m.swipe_info[targetIdx].send_date) {
                        m.send_date = m.swipe_info[targetIdx].send_date;
                    }
                }
                c.updateMessageBlock?.(0, m);
                c.eventSource?.emit?.(c.event_types?.MESSAGE_SWIPED, 0);
                c.saveChat?.();
            }
            requestAnimationFrame(() => renderGreetingSwitcher());
        }, 40);
    };

    bar.querySelector('.chamber-greet-prev')?.addEventListener('click', (e) => {
        e.stopPropagation();
        switchGreeting(-1);
    });
    bar.querySelector('.chamber-greet-next')?.addEventListener('click', (e) => {
        e.stopPropagation();
        switchGreeting(1);
    });

    mesBlock.appendChild(bar);
}

function enhanceMessageElement(mesEl) {
    if (!mesEl || !(mesEl instanceof Element)) return;

    const headerRow = mesEl.querySelector('.ch_name');
    if (headerRow && !headerRow.querySelector('.chamber-mes-trigger')) {
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'chamber-mes-trigger';
        trigger.setAttribute('aria-label', 'Message Actions');
        trigger.textContent = '···';

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            const isOpen = mesEl.classList.toggle('chamber-actions-open');
            if (isOpen) {
                document.querySelectorAll('#chat .mes.chamber-actions-open').forEach((other) => {
                    if (other !== mesEl) other.classList.remove('chamber-actions-open');
                });
            }
        });

        const ts = headerRow.querySelector('.timestamp');
        if (ts) {
            ts.after(trigger);
        } else {
            headerRow.appendChild(trigger);
        }
    }

    const mesText = mesEl.querySelector('.mes_text');
    if (mesText && !mesText.dataset.chamberFormatted) {
        if (!mesText.querySelector('.chamber-dialogue')) {
            highlightDialoguesInFragment(mesText);
        }
        mesText.dataset.chamberFormatted = '1';
    }
}

function scanExistingMessages() {
    document.querySelectorAll('#chat .mes').forEach(enhanceMessageElement);
    renderGreetingSwitcher();
}

function syncComposerPlaceholder(textarea) {
    if (!textarea) return;
    const current = textarea.getAttribute('placeholder') || '';
    const ctx = getCtx();
    const isDisconnected = ctx?.onlineStatus === 'no_connection' || DISCONNECTED_RE.test(current);
    if (!isDisconnected && current !== CHAMBER_PLACEHOLDER) {
        textarea.setAttribute('placeholder', CHAMBER_PLACEHOLDER);
    }
}

function bindComposerState() {
    const sendForm = document.getElementById('send_form');
    const textarea = document.getElementById('send_textarea');
    if (!sendForm || !textarea) return;

    const updateState = () => {
        const hasText = textarea.value.trim().length > 0;
        sendForm.classList.toggle('chamber-has-text', hasText);
    };

    textarea.addEventListener('input', updateState, { passive: true });
    textarea.addEventListener('change', updateState, { passive: true });

    const sendBtn = document.getElementById('send_but');
    sendBtn?.addEventListener('click', () => {
        setTimeout(updateState, 60);
    });

    const phObserver = new MutationObserver(() => syncComposerPlaceholder(textarea));
    phObserver.observe(textarea, { attributes: true, attributeFilter: ['placeholder'] });

    syncComposerPlaceholder(textarea);
    updateState();
}

function initChamber() {
    if (isInitialized) return;
    isInitialized = true;

    document.body.classList.add(CHAMBER_CLASS);

    ensureChamberChrome();
    bindViewportEngine();
    bindComposerState();
    registerMessagePipeline();
    syncCharacterIdentity();
    scanExistingMessages();

    const ctx = getCtx();
    const eventSource = ctx?.eventSource;
    const eventTypes = ctx?.event_types;

    if (eventSource && eventTypes) {
        const onMessageUpdated = (mesId) => {
            requestAnimationFrame(() => {
                if (mesId !== undefined) {
                    const target = document.querySelector(`#chat .mes[mesid="${mesId}"]`);
                    if (target) enhanceMessageElement(target);
                    renderGreetingSwitcher();
                } else {
                    scanExistingMessages();
                }
                syncCharacterIdentity();
            });
        };

        eventSource.on(eventTypes.CHAT_CHANGED, () => {
            closeVault();
            document.body.classList.remove(GENERATING_CLASS);
            requestAnimationFrame(() => {
                syncCharacterIdentity();
                scanExistingMessages();
                syncComposerPlaceholder(document.getElementById('send_textarea'));
            });
        });

        if (eventTypes.ONLINE_STATUS_CHANGED) {
            eventSource.on(eventTypes.ONLINE_STATUS_CHANGED, () => {
                setTimeout(() => syncComposerPlaceholder(document.getElementById('send_textarea')), 30);
            });
        }

        eventSource.on(eventTypes.CHARACTER_MESSAGE_RENDERED, onMessageUpdated);
        if (eventTypes.USER_MESSAGE_RENDERED) {
            eventSource.on(eventTypes.USER_MESSAGE_RENDERED, onMessageUpdated);
        }
        if (eventTypes.MESSAGE_UPDATED) {
            eventSource.on(eventTypes.MESSAGE_UPDATED, onMessageUpdated);
        }
        if (eventTypes.MESSAGE_SWIPED) {
            eventSource.on(eventTypes.MESSAGE_SWIPED, onMessageUpdated);
        }
        if (eventTypes.MESSAGE_EDITED) {
            eventSource.on(eventTypes.MESSAGE_EDITED, onMessageUpdated);
        }

        eventSource.on(eventTypes.GENERATION_STARTED, () => {
            document.body.classList.add(GENERATING_CLASS);
            syncCharacterIdentity();
        });

        const endGen = () => {
            document.body.classList.remove(GENERATING_CLASS);
            syncCharacterIdentity();
        };
        eventSource.on(eventTypes.GENERATION_ENDED, endGen);
        eventSource.on(eventTypes.GENERATION_STOPPED, endGen);
    }

    const chatEl = document.getElementById('chat');
    if (chatEl) {
        const observer = new MutationObserver((mutations) => {
            for (const m of mutations) {
                for (const node of m.addedNodes) {
                    if (node instanceof Element && node.classList.contains('mes')) {
                        enhanceMessageElement(node);
                    }
                }
            }
        });
        observer.observe(chatEl, { childList: true });
    }
}

export async function onActivate() {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initChamber, { once: true });
    } else {
        initChamber();
    }
}

jQuery(() => {
    const ctx = getCtx();
    if (ctx?.eventSource && ctx?.event_types?.APP_INITIALIZED) {
        ctx.eventSource.on(ctx.event_types.APP_INITIALIZED, initChamber);
    }
    initChamber();
});
