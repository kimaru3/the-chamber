/**
 * THE CHAMBER · Privé (v1.3)
 * SillyTavern 1.19.0 Staging UI Extension (Android Chrome Portrait)
 */

const CHAMBER_CLASS = 'the-chamber-active';
const VAULT_OPEN_CLASS = 'chamber-vault-open';
const DRAWER_OPEN_CLASS = 'chamber-drawer-open';
const GENERATING_CLASS = 'chamber-generating';
const KBD_OPEN_CLASS = 'chamber-kbd-open';

let isInitialized = false;
let baselineHeight = window.innerHeight;

function getCtx() {
    return window.SillyTavern?.getContext?.() ?? null;
}

/**
 * 同步顶层菜单面板显隐状态：
 * 一旦任意原生顶栏面板 (.openDrawer) 打开，自动退场图标条 (chamber-vault-open -> false)，
 * 保持 chamber-drawer-open，避免图标栏滞留挡在菜单上方。
 */
function syncDrawerState() {
    const hasOpenDrawer = Boolean(
        document.querySelector('#top-settings-holder > .drawer > .drawer-content.openDrawer'),
    );
    document.body.classList.toggle(DRAWER_OPEN_CLASS, hasOpenDrawer);
    if (hasOpenDrawer) {
        document.body.classList.remove(VAULT_OPEN_CLASS);
    }

    const toggleBtn = document.getElementById('chamber-vault-toggle');
    if (toggleBtn) {
        const active = document.body.classList.contains(VAULT_OPEN_CLASS) || hasOpenDrawer;
        toggleBtn.setAttribute('aria-expanded', String(active));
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
    document.querySelectorAll('#top-settings-holder > .drawer > .drawer-content.openDrawer').forEach((panel) => {
        const toggle = panel.closest('.drawer')?.querySelector('.drawer-toggle');
        if (toggle instanceof HTMLElement) {
            toggle.click();
        } else {
            panel.classList.remove('openDrawer');
            panel.classList.add('closedDrawer');
        }
    });

    document.body.classList.remove(VAULT_OPEN_CLASS);
    document.body.classList.remove(DRAWER_OPEN_CLASS);
    const toggleBtn = document.getElementById('chamber-vault-toggle');
    toggleBtn?.setAttribute('aria-expanded', 'false');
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
            <button id="chamber-vault-toggle" type="button" aria-label="Toolbar Menu" aria-expanded="false" title="Menu Vault">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3">
                    <rect x="2" y="2" width="4.5" height="4.5" rx="0.5"/>
                    <rect x="9.5" y="2" width="4.5" height="4.5" rx="0.5"/>
                    <rect x="2" y="9.5" width="4.5" height="4.5" rx="0.5"/>
                    <rect x="9.5" y="9.5" width="4.5" height="4.5" rx="0.5"/>
                </svg>
            </button>
        `;
        sheld.prepend(header);

        const toggleBtn = document.getElementById('chamber-vault-toggle');
        toggleBtn?.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();

            const isVaultOpen = document.body.classList.contains(VAULT_OPEN_CLASS);
            const isDrawerOpen = document.body.classList.contains(DRAWER_OPEN_CLASS);

            if (isVaultOpen || isDrawerOpen) {
                closeVault();
            } else {
                document.body.classList.add(VAULT_OPEN_CLASS);
                toggleBtn.setAttribute('aria-expanded', 'true');
            }
        });
    }

    // 监听顶栏抽屉 class 变化，面板展开时自动退场图标条
    const holder = document.getElementById('top-settings-holder');
    if (holder && !holder.dataset.chamberObserved) {
        holder.dataset.chamberObserved = '1';
        const drawerObserver = new MutationObserver((mutations) => {
            for (const m of mutations) {
                if (
                    m.type === 'attributes' &&
                    m.target instanceof Element &&
                    m.target.classList.contains('drawer-content') &&
                    m.target.parentElement?.parentElement === holder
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

    const mesBlock = mesEl.querySelector('.mes_block');
    if (mesBlock && !mesBlock.querySelector('.chamber-swipe-bar')) {
        const leftBtn = mesEl.querySelector('.swipe_left');
        const counter = mesEl.querySelector('.swipes-counter');
        const rightBtn = mesEl.querySelector('.swipe_right');
        if (leftBtn || counter || rightBtn) {
            const bar = document.createElement('div');
            bar.className = 'chamber-swipe-bar';
            if (leftBtn) bar.appendChild(leftBtn);
            if (counter) bar.appendChild(counter);
            if (rightBtn) bar.appendChild(rightBtn);
            mesBlock.appendChild(bar);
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

    textarea.placeholder = 'Speak softly...';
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
            });
        });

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