/*
   Lazy loading hodnotení, komentárov a postupnej diskusie.
   Supabase a Cloudflare Turnstile sa načítajú až po kliknutí.
*/

(function () {
    "use strict";

    const NICK_STORAGE_KEY = "katalog_comment_nick";
    let turnstilePromise = null;
    const statesByCard = new WeakMap();

    async function getSupabase() {
        return window.getSiteSupabase();
    }

    async function getTurnstile() {
        if (window.turnstile) return window.turnstile;

        if (!turnstilePromise) {
            turnstilePromise = new Promise((resolve, reject) => {
                const script = document.createElement("script");
                script.src =
                    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
                script.async = true;
                script.defer = true;

                script.onload = () => {
                    if (window.turnstile) {
                        resolve(window.turnstile);
                    } else {
                        reject(new Error("Cloudflare CAPTCHA nie je dostupná."));
                    }
                };

                script.onerror = () => {
                    reject(new Error("Cloudflare CAPTCHA sa nepodarilo načítať."));
                };

                document.head.appendChild(script);
            });
        }

        return turnstilePromise;
    }

    async function getCurrentUser() {
        const client = await getSupabase();
        const { data, error } = await client.auth.getUser();
        if (error) {
            return null;
        }
        return data?.user || null;
    }

    async function checkIsAdmin(client, user) {
        if (!user) return false;
        try {
            const { data } = await client
                .from("catalog_admins")
                .select("user_id")
                .eq("user_id", user.id)
                .maybeSingle();
            return Boolean(data);
        } catch {
            return false;
        }
    }

    function itemKey(name) {
        return name.trim()
            .toLocaleLowerCase("sk")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 120);
    }

    function escapeHtml(value) {
        return String(value ?? "").replace(/[&<>"']/g, ch => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[ch]));
    }

    function shortUserTag(userId) {
        const clean = String(userId || "").replace(/-/g, "").slice(0, 4).toUpperCase();
        return clean ? `#${clean}` : "";
    }

    function getSavedNick() {
        try {
            return localStorage.getItem(NICK_STORAGE_KEY) || "";
        } catch {
            return "";
        }
    }

    function saveNick(nick) {
        try {
            if (nick) {
                localStorage.setItem(NICK_STORAGE_KEY, nick);
            }
        } catch {
            // Ignorovať chybu úložiska
        }
    }

    function formatAuthorHtml(userId, nickname, state, isAdminMessage) {
        if (isAdminMessage) {
            return '<strong class="review-author">Správca</strong>';
        }
        const nick = typeof nickname === "string" ? nickname.trim() : "";
        const email = state.isAdmin ? state.emailByUserId[userId] : null;
        const publicLabel = nick || `Používateľ ${shortUserTag(userId)}`.trim();

        if (email) {
            const extra = nick ? ` (${escapeHtml(nick)})` : "";
            return `<span class="review-author">${escapeHtml(publicLabel)}</span><span class="review-admin-email">${escapeHtml(email)}${extra}</span>`;
        }
        return `<span class="review-author">${escapeHtml(publicLabel)}</span>`;
    }

    function stars(value) {
        const n = Math.max(0, Math.min(5, Number(value) || 0));
        return `<span class="review-stars" aria-label="${n} z 5">${"★".repeat(n)}<span class="review-stars-empty">${"★".repeat(5 - n)}</span></span>`;
    }

    function formatCount(count) {
        if (count === 1) return "hodnotenie";
        if (count >= 2 && count <= 4) return "hodnotenia";
        return "hodnotení";
    }

    function formatDateTime(iso) {
        const d = new Date(iso);
        return d.toLocaleDateString("sk-SK") + " " + d.toLocaleTimeString("sk-SK", { hour: "2-digit", minute: "2-digit" });
    }

    async function loadReviews(state) {
        const { name, area } = state;
        area.innerHTML = '<p class="review-loading">Načítavam hodnotenia...</p>';

        try {
            const client = await getSupabase();
            const user = await getCurrentUser();
            const isAdmin = await checkIsAdmin(client, user);
            const key = itemKey(name);

            let { data, error } = await client
                .from("catalog_reviews")
                .select("id,user_id,item_key,item_name,rating,comment,author_name,created_at,admin_reply,admin_reply_at")
                .eq("item_key", key)
                .order("created_at", { ascending: false });

            if (error && String(error.message || "").includes("author_name")) {
                ({ data, error } = await client
                    .from("catalog_reviews")
                    .select("id,user_id,item_key,item_name,rating,comment,created_at,admin_reply,admin_reply_at")
                    .eq("item_key", key)
                    .order("created_at", { ascending: false }));
            }

            if (error) throw error;

            const reviews = data || [];
            const reviewIds = reviews.map(r => r.id);
            let messages = [];
            let hasMessagesTable = true;

            if (reviewIds.length > 0) {
                const msgRes = await client
                    .from("catalog_review_messages")
                    .select("id,review_id,user_id,is_admin,author_name,message,created_at")
                    .in("review_id", reviewIds)
                    .order("created_at", { ascending: true });

                if (msgRes.error) {
                    hasMessagesTable = false;
                } else {
                    messages = msgRes.data || [];
                }
            }

            const emailByUserId = {};
            if (isAdmin) {
                const ids = Array.from(new Set([
                    ...reviews.map(r => r.user_id).filter(Boolean),
                    ...messages.map(m => m.user_id).filter(Boolean)
                ]));
                if (ids.length > 0) {
                    try {
                        const emailRes = await client.rpc("admin_get_user_emails", { p_user_ids: ids });
                        if (!emailRes.error && Array.isArray(emailRes.data)) {
                            emailRes.data.forEach(row => {
                                if (row && row.user_id && row.email) {
                                    emailByUserId[row.user_id] = row.email;
                                }
                            });
                        }
                    } catch {
                        // RPC ešte nemusí byť nasadené
                    }
                }
            }

            const messagesByReview = {};
            messages.forEach(m => {
                if (!messagesByReview[m.review_id]) {
                    messagesByReview[m.review_id] = [];
                }
                messagesByReview[m.review_id].push(m);
            });

            state.data = reviews;
            state.messagesByReview = messagesByReview;
            state.hasMessagesTable = hasMessagesTable;
            state.user = user;
            state.isAdmin = isAdmin;
            state.emailByUserId = emailByUserId;

            renderReviews(state);
            state.loaded = true;
        } catch (error) {
            console.error("Načítanie hodnotení:", error);

            area.innerHTML = `
                <p class="review-error">
                    Hodnotenia sa nepodarilo načítať.
                    Skúste to znova.
                </p>
                <button type="button" class="review-retry">
                    Skúsiť znova
                </button>
            `;

            area.querySelector(".review-retry").addEventListener("click", () => {
                loadReviews(state);
            });
        }
    }

    function renderReviews(state) {
        const { area, data, user, isAdmin, messagesByReview, hasMessagesTable } = state;

        if (state.widgetId !== null && window.turnstile) {
            try {
                window.turnstile.remove(state.widgetId);
            } catch {}
        }

        state.widgetId = null;

        const average = data.length
            ? (
                data.reduce((sum, r) => sum + Number(r.rating), 0) /
                data.length
            ).toFixed(1)
            : "—";

        const savedNick = escapeHtml(getSavedNick());

        const reviewsHtml = data.map(r => {
            const thread = (messagesByReview && messagesByReview[r.id]) || [];
            const threadHtml = thread.map(m => {
                if (m.is_admin) {
                    return `
                        <div class="review-admin-reply">
                            <div class="review-thread-msg-head">
                                <strong>Správca</strong>
                                <time>${formatDateTime(m.created_at)}</time>
                            </div>
                            <p>${escapeHtml(m.message)}</p>
                        </div>
                    `;
                }
                return `
                    <div class="review-thread-msg">
                        <div class="review-thread-msg-head">
                            ${formatAuthorHtml(m.user_id, m.author_name, state, false)}
                            <time>${formatDateTime(m.created_at)}</time>
                        </div>
                        <p>${escapeHtml(m.message)}</p>
                    </div>
                `;
            }).join("");

            return `
            <article class="review-entry" data-review-id="${Number(r.id)}">
                <div class="review-entry-top">
                    ${stars(r.rating)}
                    ${formatAuthorHtml(r.user_id, r.author_name, state, false)}
                    <time>${new Date(r.created_at).toLocaleDateString("sk-SK")}</time>
                </div>
                ${r.comment ? `
                    <p class="review-comment">
                        ${escapeHtml(r.comment)}
                    </p>
                ` : ""}
                ${r.admin_reply ? `
                    <div class="review-admin-reply">
                        <strong>Odpoveď správcu</strong>
                        <p>${escapeHtml(r.admin_reply)}</p>
                    </div>
                ` : ""}
                ${threadHtml ? `<div class="review-thread">${threadHtml}</div>` : ""}
                ${user && hasMessagesTable ? `
                    <button type="button" class="review-reply-toggle" data-reply-open="${Number(r.id)}">
                        Odpovedať
                    </button>
                    <form class="review-reply-form" data-reply-form="${Number(r.id)}" hidden>
                        ${!isAdmin ? `
                            <input type="text"
                                   name="author_name"
                                   maxlength="40"
                                   value="${savedNick}"
                                   placeholder="Prezývka (nepovinné)">
                        ` : ""}
                        <textarea name="message"
                                  rows="2"
                                  maxlength="2000"
                                  placeholder="Napíšte odpoveď do diskusie..."
                                  required></textarea>
                        <div class="review-reply-actions">
                            <button type="submit" class="review-submit">Odoslať odpoveď</button>
                            <button type="button" class="review-reply-cancel">Zrušiť</button>
                            <span class="review-message" role="status"></span>
                        </div>
                    </form>
                ` : ""}
            </article>
            `;
        }).join("");

        let topFormHtml = "";
        if (!user) {
            topFormHtml = `
                <p class="review-login-note">
                    <a href="prihlasenie.html">Prihláste sa</a>,
                    ak chcete hodnotiť alebo komentovať.
                </p>
            `;
        } else if (isAdmin) {
            topFormHtml = `
                <p class="review-login-note">
                    Ste prihlásený ako <strong>správca</strong> – odpovedať môžete priamo pod komentármi nižšie alebo v <a href="admin.html">administrácii</a>.
                </p>
            `;
        } else {
            const myReview = data.find(r => r.user_id === user.id);
            topFormHtml = `
                <form class="review-form">
                    ${myReview && hasMessagesTable ? `
                        <p class="review-login-note m-0">
                            Túto položku si už ohodnotil. Ak chceš pokračovať v debate, použi tlačidlo <strong>Odpovedať</strong> pri komentári nižšie.
                        </p>
                    ` : ""}
                    <label>
                        Vaše hodnotenie
                        <select name="rating" required aria-label="Počet hviezdičiek">
                            <option value="">Vyberte hviezdičky</option>
                            <option value="5" ${myReview && Number(myReview.rating) === 5 ? "selected" : ""}>★★★★★ – výborné</option>
                            <option value="4" ${myReview && Number(myReview.rating) === 4 ? "selected" : ""}>★★★★☆ – veľmi dobré</option>
                            <option value="3" ${myReview && Number(myReview.rating) === 3 ? "selected" : ""}>★★★☆☆ – priemerné</option>
                            <option value="2" ${myReview && Number(myReview.rating) === 2 ? "selected" : ""}>★★☆☆☆ – slabé</option>
                            <option value="1" ${myReview && Number(myReview.rating) === 1 ? "selected" : ""}>★☆☆☆☆ – zlé</option>
                        </select>
                    </label>

                    <label>
                        Prezývka (nepovinné)
                        <input type="text"
                               name="author_name"
                               maxlength="40"
                               value="${savedNick || escapeHtml(myReview && myReview.author_name ? myReview.author_name : "")}"
                               placeholder="napr. MarekSK">
                    </label>

                    <label>
                        Komentár (nepovinné)
                        <textarea name="comment"
                                  rows="3"
                                  maxlength="2000"
                                  placeholder="Napíšte svoj názor...">${myReview && myReview.comment ? escapeHtml(myReview.comment) : ""}</textarea>
                    </label>

                    <div class="review-turnstile"></div>

                    <button type="submit" class="review-submit">
                        ${myReview ? "Aktualizovať hodnotenie" : "Odoslať hodnotenie"}
                    </button>

                    <p class="review-message" role="status"></p>
                </form>
            `;
        }

        area.innerHTML = `
            <div class="review-summary">
                <strong>Hodnotenie:</strong>
                ${average}/5
                <span>(${data.length} ${formatCount(data.length)})</span>
            </div>

            ${topFormHtml}

            <div class="review-list">
                ${reviewsHtml || '<p class="review-empty">Zatiaľ bez hodnotení. Buďte prvý!</p>'}
            </div>
        `;

        if (user && !isAdmin) {
            initializeForm(state);
        }
        if (user && hasMessagesTable) {
            initializeReplyForms(state);
        }
    }

    function initializeReplyForms(state) {
        state.area.querySelectorAll("[data-reply-open]").forEach(btn => {
            btn.addEventListener("click", () => {
                const id = btn.getAttribute("data-reply-open");
                const form = state.area.querySelector(`[data-reply-form="${id}"]`);
                if (!form) return;
                form.hidden = !form.hidden;
                if (!form.hidden) {
                    const ta = form.querySelector("textarea");
                    if (ta) ta.focus();
                }
            });
        });

        state.area.querySelectorAll(".review-reply-cancel").forEach(btn => {
            btn.addEventListener("click", () => {
                const form = btn.closest(".review-reply-form");
                if (form) form.hidden = true;
            });
        });

        state.area.querySelectorAll(".review-reply-form").forEach(form => {
            form.addEventListener("submit", async event => {
                event.preventDefault();
                const reviewId = Number(form.getAttribute("data-reply-form"));
                const msgEl = form.querySelector(".review-message");
                const submitBtn = form.querySelector('button[type="submit"]');
                const text = form.elements.message.value.trim();
                const nickInput = form.elements.author_name;
                const authorName = nickInput ? nickInput.value.trim() : "";

                if (!text) {
                    msgEl.textContent = "Napíšte správu.";
                    return;
                }

                submitBtn.disabled = true;
                msgEl.textContent = "Odosielam...";

                try {
                    const client = await getSupabase();
                    const { data: current, error: userError } = await client.auth.getUser();
                    if (userError || !current?.user) {
                        throw new Error("Prihlásenie vypršalo. Prihláste sa znova.");
                    }

                    const isAdminNow = await checkIsAdmin(client, current.user);
                    const payload = {
                        review_id: reviewId,
                        user_id: current.user.id,
                        is_admin: isAdminNow,
                        message: text
                    };
                    if (!isAdminNow && authorName) {
                        payload.author_name = authorName;
                        saveNick(authorName);
                    }

                    const { error: insertErr } = await client
                        .from("catalog_review_messages")
                        .insert(payload);

                    if (insertErr) throw insertErr;

                    await loadReviews(state);
                } catch (error) {
                    console.error("Odoslanie odpovede:", error);
                    msgEl.textContent = error.message || "Odpoveď sa nepodarilo odoslať.";
                    submitBtn.disabled = false;
                }
            });
        });
    }

    async function saveReviewDirect(client, user, state, rating, comment, authorName) {
        const isAdmin = await checkIsAdmin(client, user);
        if (isAdmin) {
            throw new Error("Správca nemôže pridávať bežné hodnotenia, použite odpoveď v diskusii alebo admin.html.");
        }

        const payload = {
            user_id: user.id,
            item_key: itemKey(state.name),
            item_name: state.name,
            rating,
            comment: comment || null
        };
        if (authorName) {
            payload.author_name = authorName;
        }

        let { error } = await client
            .from("catalog_reviews")
            .upsert(payload, { onConflict: "user_id,item_key" });

        if (error && String(error.message || "").includes("author_name")) {
            delete payload.author_name;
            ({ error } = await client
                .from("catalog_reviews")
                .upsert(payload, { onConflict: "user_id,item_key" }));
        }

        if (error) throw error;
    }

    async function initializeForm(state) {
        const form = state.area.querySelector(".review-form");
        if (!form) return;

        const captchaContainer = form.querySelector(".review-turnstile");
        const button = form.querySelector(".review-submit");
        const message = form.querySelector(".review-message");

        try {
            const turnstile = await getTurnstile();
            if (!form.isConnected) return;

            state.widgetId = turnstile.render(captchaContainer, {
                sitekey: window.SITE_CONFIG.turnstileSiteKey,
                theme: "auto"
            });
        } catch (error) {
            console.error("Turnstile:", error);
            message.textContent = "CAPTCHA sa nepodarilo načítať. Obnovte stránku.";
        }

        form.addEventListener("submit", async event => {
            event.preventDefault();
            message.textContent = "";

            if (!window.turnstile || state.widgetId === null) {
                message.textContent = "CAPTCHA nie je dostupná.";
                return;
            }

            const captchaToken = window.turnstile.getResponse(state.widgetId);
            if (!captchaToken) {
                message.textContent = "Najprv potvrďte CAPTCHA.";
                return;
            }

            const rating = Number(form.elements.rating.value);
            const comment = form.elements.comment.value.trim();
            const authorName = form.elements.author_name ? form.elements.author_name.value.trim() : "";

            if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
                message.textContent = "Vyberte hodnotenie od 1 do 5 hviezdičiek.";
                return;
            }

            if (authorName) {
                saveNick(authorName);
            }

            button.disabled = true;
            message.textContent = "Odosielam...";

            try {
                const client = await getSupabase();
                const { data: current, error: userError } = await client.auth.getUser();

                if (userError || !current?.user) {
                    throw new Error("Prihlásenie vypršalo. Prihláste sa znova.");
                }

                const key = itemKey(state.name);
                const { error: saveError } = await client.functions.invoke("clever-handler", {
                    body: {
                        item_key: key,
                        item_name: state.name,
                        rating,
                        comment: comment || null,
                        captchaToken
                    }
                });

                if (saveError) {
                    const status = saveError?.context?.status;
                    if (status === 404) {
                        await saveReviewDirect(client, current.user, state, rating, comment, authorName);
                    } else {
                        throw saveError;
                    }
                } else if (authorName) {
                    try {
                        await client
                            .from("catalog_reviews")
                            .update({ author_name: authorName })
                            .eq("user_id", current.user.id)
                            .eq("item_key", key);
                    } catch {
                        // Ak stĺpec author_name ešte neexistuje, ignorovať
                    }
                }

                message.textContent = "Hodnotenie bolo uložené.";
                await loadReviews(state);
            } catch (error) {
                console.error("Uloženie hodnotenia:", error);
                message.textContent = error.message || "Nepodarilo sa uložiť hodnotenie.";

                if (window.turnstile && state.widgetId !== null) {
                    window.turnstile.reset(state.widgetId);
                }

                button.disabled = false;
            }
        });
    }

    function initReviewCard(card) {
        if (!card || statesByCard.has(card)) return;

        const nameElement = card.querySelector(".skin-name");
        if (!nameElement) return;

        const name = nameElement.textContent.trim();
        if (!name) return;

        const body = card.querySelector(".card-body") || card;

        const button = document.createElement("button");
        button.type = "button";
        button.className = "review-toggle";
        button.textContent = "Hodnotiť / komentovať";
        button.setAttribute("aria-expanded", "false");

        const area = document.createElement("section");
        area.className = "review-area";
        area.setAttribute("aria-label", `Hodnotenia položky ${name}`);
        area.hidden = true;

        body.appendChild(button);
        body.appendChild(area);

        const state = {
            card,
            name,
            button,
            area,
            loaded: false,
            loading: false,
            data: [],
            messagesByReview: {},
            hasMessagesTable: true,
            user: null,
            isAdmin: false,
            emailByUserId: {},
            widgetId: null
        };

        statesByCard.set(card, state);

        button.addEventListener("click", async () => {
            if (!area.hidden) {
                area.hidden = true;
                button.setAttribute("aria-expanded", "false");
                button.textContent = "Hodnotiť / komentovať";
                return;
            }

            area.hidden = false;
            button.setAttribute("aria-expanded", "true");
            button.textContent = "Skryť hodnotenia";

            if (state.loaded || state.loading) return;

            state.loading = true;
            await loadReviews(state);
            state.loading = false;
        });
    }

    window.initReviewCard = initReviewCard;

    document.querySelectorAll(".skin-card").forEach(initReviewCard);
})();
