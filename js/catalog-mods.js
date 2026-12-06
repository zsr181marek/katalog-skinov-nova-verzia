(async function () {
    "use strict";

    const container = document.querySelector("[data-catalog-category]");
    if (!container) return;

    const category = container.getAttribute("data-catalog-category");
    const row = container.querySelector(".row");
    if (!row) return;

    const TYPE_META = {
        skin: { label: "Skin", cls: "badge-skin" },
        model: { label: "Model", cls: "badge-model" },
        cabin: { label: "Kabína", cls: "badge-cabin" },
        aktivity: { label: "Aktivita", cls: "badge-aktivity" }
    };

    const CATEGORY_PAGE = {
        "motorove-rusne": "motorove-rusne.html",
        "elektricke-rusne": "elektricke-rusne.html",
        "motorove-vozne": "motorove-vozne.html",
        "vozne": "vozne.html",
        "kabiny-zvuky": "kabiny-zvuky.html",
        "aktivity": "aktivity.html"
    };

    function createModCard(item) {
        if (!window.isSafeHttpsUrl(item.image_url) || !window.isSafeHttpsUrl(item.download_url)) {
            return null;
        }

        const typeInfo = TYPE_META[item.mod_type] || TYPE_META.skin;

        const col = document.createElement("div");
        col.className = "col";

        const card = document.createElement("div");
        card.className = "skin-card";
        if (CATEGORY_PAGE[item.category]) {
            card.setAttribute("data-category", CATEGORY_PAGE[item.category]);
        }

        const imgWrap = document.createElement("div");
        imgWrap.className = "skin-img-wrap";

        const img = document.createElement("img");
        img.src = item.image_url;
        img.alt = item.title;
        img.loading = "lazy";

        const badge = document.createElement("span");
        badge.className = "type-badge " + typeInfo.cls;
        badge.textContent = typeInfo.label;

        imgWrap.append(img, badge);

        const body = document.createElement("div");
        body.className = "card-body";

        const name = document.createElement("p");
        name.className = "skin-name";
        name.textContent = item.title;

        const desc = document.createElement("p");
        desc.className = "skin-desc";
        desc.textContent = item.description;

        const btn = document.createElement("a");
        btn.href = item.download_url;
        btn.className = "btn";
        btn.target = "_blank";
        btn.rel = "noopener noreferrer";
        btn.textContent = "Stiahnuť";

        const authorText = typeof item.author_name === "string" ? item.author_name.trim() : "";
        if (authorText) {
            const author = document.createElement("p");
            author.className = "skin-author";
            author.textContent = "Autor: " + authorText;
            body.append(name, author, desc, btn);
        } else {
            body.append(name, desc, btn);
        }

        card.append(imgWrap, body);
        col.appendChild(card);

        return { col, card };
    }

    try {
        const client = await window.getSiteSupabase();
        const buildQuery = function (selectCols) {
            let q = client
                .from("catalog_submissions")
                .select(selectCols)
                .eq("status", "approved")
                .order("created_at", { ascending: false });

            if (category === "home") {
                q = q.limit(13);
            } else {
                q = q.eq("category", category);
            }
            return q;
        };

        let { data, error } = await buildQuery("id,title,category,mod_type,description,image_url,download_url,author_name,created_at");
        if (error && String(error.message || "").includes("author_name")) {
            ({ data, error } = await buildQuery("id,title,category,mod_type,description,image_url,download_url,created_at"));
        }
        if (error || !data || !data.length) return;

        const emptyMsg = container.querySelector(".info-big");

        if (category === "home") {
            const carousel = document.getElementById("latestCarousel");
            const inner = carousel ? carousel.querySelector(".carousel-inner") : null;
            const indicators = carousel ? carousel.querySelector(".carousel-indicators") : null;
            const MAX_CAROUSEL_SLIDES = 5;

            function buildCarouselSlide(item) {
                if (!window.isSafeHttpsUrl(item.image_url) || !window.isSafeHttpsUrl(item.download_url)) {
                    return null;
                }
                const typeInfo = TYPE_META[item.mod_type] || TYPE_META.skin;

                const slideItem = document.createElement("div");
                slideItem.className = "carousel-item";

                const slide = document.createElement("div");
                slide.className = "latest-slide";
                if (CATEGORY_PAGE[item.category]) {
                    slide.setAttribute("data-category", CATEGORY_PAGE[item.category]);
                }

                const imgBox = document.createElement("div");
                imgBox.className = "latest-image";

                const img = document.createElement("img");
                img.src = item.image_url;
                img.alt = item.title;
                imgBox.appendChild(img);

                const info = document.createElement("div");
                info.className = "latest-info";

                const meta = document.createElement("div");
                meta.className = "latest-meta";

                const badge = document.createElement("span");
                badge.className = "type-badge " + typeInfo.cls;
                badge.textContent = typeInfo.label;

                const dateSpan = document.createElement("span");
                dateSpan.className = "latest-date";
                dateSpan.textContent = item.created_at
                    ? new Date(item.created_at).toLocaleDateString("sk-SK")
                    : "";

                meta.append(badge, dateSpan);

                const heading = document.createElement("h3");
                heading.textContent = item.title;

                info.append(meta, heading);

                const authorText = typeof item.author_name === "string" ? item.author_name.trim() : "";
                if (authorText) {
                    const author = document.createElement("p");
                    author.className = "skin-author";
                    author.textContent = "Autor: " + authorText;
                    info.appendChild(author);
                }

                const desc = document.createElement("p");
                desc.textContent = item.description;

                const btn = document.createElement("a");
                btn.href = item.download_url;
                btn.className = "latest-button";
                btn.target = "_blank";
                btn.rel = "noopener noreferrer";

                const dlIcon = document.createElement("i");
                dlIcon.className = "bi bi-download";
                btn.append(dlIcon, document.createTextNode("Stiahnuť"));

                info.append(desc, btn);
                slide.append(imgBox, info);
                slideItem.appendChild(slide);

                return slideItem;
            }

            function slideToGridCol(carouselItemEl) {
                const slide = carouselItemEl.querySelector(".latest-slide");
                if (!slide) return null;
                const imgEl = slide.querySelector(".latest-image img");
                const titleEl = slide.querySelector(".latest-info h3");
                const descEl = slide.querySelector(".latest-info p:not(.skin-author)");
                const authorEl = slide.querySelector(".latest-info .skin-author");
                const badgeEl = slide.querySelector(".latest-info .type-badge");
                const btnEl = slide.querySelector(".latest-info a.latest-button");
                if (!imgEl || !titleEl || !btnEl) return null;

                const col = document.createElement("div");
                col.className = "col";

                const card = document.createElement("div");
                card.className = "skin-card";
                const catAttr = slide.getAttribute("data-category");
                if (catAttr) card.setAttribute("data-category", catAttr);

                const imgWrap = document.createElement("div");
                imgWrap.className = "skin-img-wrap";

                const img = document.createElement("img");
                img.src = imgEl.getAttribute("src") || imgEl.src;
                img.alt = titleEl.textContent.trim();
                img.loading = "lazy";

                const badge = document.createElement("span");
                badge.className = badgeEl ? badgeEl.className : "type-badge badge-skin";
                badge.textContent = badgeEl ? badgeEl.textContent.trim() : "Skin";

                imgWrap.append(img, badge);

                const body = document.createElement("div");
                body.className = "card-body";

                const name = document.createElement("p");
                name.className = "skin-name";
                name.textContent = titleEl.textContent.trim();
                body.appendChild(name);

                if (authorEl && authorEl.textContent.trim()) {
                    const author = document.createElement("p");
                    author.className = "skin-author";
                    author.textContent = authorEl.textContent.trim();
                    body.appendChild(author);
                }

                const desc = document.createElement("p");
                desc.className = "skin-desc";
                desc.textContent = descEl ? descEl.textContent.trim() : "";

                const btn = document.createElement("a");
                btn.href = btnEl.getAttribute("href") || "#";
                btn.className = "btn";
                btn.target = "_blank";
                btn.rel = "noopener noreferrer";
                btn.textContent = "Stiahnuť";

                body.append(desc, btn);
                card.append(imgWrap, body);
                col.appendChild(card);
                return { col, card };
            }

            if (inner) {
                const carouselItems = data.slice(0, MAX_CAROUSEL_SLIDES);
                const extraItems = data.slice(MAX_CAROUSEL_SLIDES);
                const newSlideNodes = [];

                carouselItems.forEach(item => {
                    const slideNode = buildCarouselSlide(item);
                    if (slideNode) newSlideNodes.push(slideNode);
                });

                if (newSlideNodes.length > 0) {
                    Array.from(inner.children).forEach(el => el.classList.remove("active"));

                    const slideFrag = document.createDocumentFragment();
                    newSlideNodes.forEach(node => slideFrag.appendChild(node));
                    inner.prepend(slideFrag);

                    const allSlides = Array.from(inner.children);
                    const overflowSlides = allSlides.slice(MAX_CAROUSEL_SLIDES);
                    const rowFrag = document.createDocumentFragment();

                    extraItems.forEach(item => {
                        const built = createModCard(item);
                        if (!built) return;
                        rowFrag.appendChild(built.col);
                        if (typeof window.initReviewCard === "function") {
                            window.initReviewCard(built.card);
                        }
                    });

                    overflowSlides.forEach(oldSlide => {
                        const converted = slideToGridCol(oldSlide);
                        if (converted) {
                            rowFrag.appendChild(converted.col);
                            if (typeof window.initReviewCard === "function") {
                                window.initReviewCard(converted.card);
                            }
                        }
                        oldSlide.remove();
                    });

                    if (rowFrag.childNodes.length > 0) {
                        row.prepend(rowFrag);
                    }

                    if (inner.firstElementChild) {
                        inner.firstElementChild.classList.add("active");
                    }

                    if (indicators) {
                        const finalSlides = inner.children.length;
                        indicators.innerHTML = "";
                        for (let i = 0; i < finalSlides; i++) {
                            const ind = document.createElement("button");
                            ind.type = "button";
                            ind.setAttribute("data-bs-target", "#latestCarousel");
                            ind.setAttribute("data-bs-slide-to", String(i));
                            ind.setAttribute("aria-label", "Položka " + (i + 1));
                            if (i === 0) {
                                ind.className = "active";
                                ind.setAttribute("aria-current", "true");
                            }
                            indicators.appendChild(ind);
                        }
                    }

                    if (window.bootstrap && window.bootstrap.Carousel && carousel) {
                        const instance = window.bootstrap.Carousel.getInstance(carousel);
                        if (instance) {
                            instance.to(0);
                        }
                    }
                }
                return;
            }
        }

        const frag = document.createDocumentFragment();
        let added = 0;

        data.forEach(item => {
            const built = createModCard(item);
            if (!built) return;
            frag.appendChild(built.col);
            added++;
            if (typeof window.initReviewCard === "function") {
                window.initReviewCard(built.card);
            }
        });

        if (added > 0) {
            row.prepend(frag);
            if (emptyMsg) {
                emptyMsg.hidden = true;
            }
        }
    } catch (error) {
        console.error("Načítanie komunitných módov:", error);
    }
})();
