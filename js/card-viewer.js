(function () {
    "use strict";

    const CATEGORY_LABELS = {
        "motorove-rusne.html": "Motorové rušne",
        "elektricke-rusne.html": "Elektrické rušne",
        "motorove-vozne.html": "Motorové vozne",
        "vozne.html": "Vozne",
        "kabiny-zvuky.html": "Kabíny a zvuky",
        "aktivity.html": "Aktivity"
    };

    let backdrop = null;

    function closeModal() {
        if (!backdrop) return;
        backdrop.hidden = true;
        document.body.style.overflow = "";
    }

    function ensureModal() {
        if (backdrop) return backdrop;

        backdrop = document.createElement("div");
        backdrop.className = "skin-modal-backdrop";
        backdrop.hidden = true;
        backdrop.setAttribute("role", "dialog");
        backdrop.setAttribute("aria-modal", "true");

        backdrop.innerHTML = `
            <div class="skin-modal">
                <button type="button" class="skin-modal-close" aria-label="Zavrieť">&times;</button>
                <div class="skin-modal-img-wrap">
                    <img class="skin-modal-img" src="" alt="">
                </div>
                <div class="skin-modal-body">
                    <span class="type-badge skin-modal-badge"></span>
                    <h3 class="skin-modal-title"></h3>
                    <p class="skin-modal-author" hidden></p>
                    <p class="skin-modal-desc"></p>
                    <div class="skin-modal-actions">
                        <a class="skin-modal-download" href="#" target="_blank" rel="noopener noreferrer">Stiahnuť</a>
                        <a class="skin-modal-category" href="#" hidden>Prejsť do kategórie</a>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);

        backdrop.addEventListener("click", function (event) {
            if (event.target === backdrop) closeModal();
        });

        backdrop.querySelector(".skin-modal-close").addEventListener("click", closeModal);

        document.addEventListener("keydown", function (event) {
            if (event.key === "Escape" && !backdrop.hidden) {
                closeModal();
            }
        });

        return backdrop;
    }

    function isSafeExternalHttps(rawUrl) {
        try {
            const parsed = new URL(String(rawUrl || ""), window.location.href);
            return parsed.protocol === "https:";
        } catch {
            return false;
        }
    }

    function isSafeImageSrc(rawUrl) {
        try {
            const parsed = new URL(String(rawUrl || ""), window.location.href);
            return parsed.protocol === "https:" || parsed.origin === window.location.origin;
        } catch {
            return false;
        }
    }

    function showPreview({ imgSrc, title, authorText, desc, badgeClass, badgeText, downloadHref, categoryPage }) {
        const modal = ensureModal();
        const modalImg = modal.querySelector(".skin-modal-img");
        const modalBadge = modal.querySelector(".skin-modal-badge");
        const modalTitle = modal.querySelector(".skin-modal-title");
        const modalAuthor = modal.querySelector(".skin-modal-author");
        const modalDesc = modal.querySelector(".skin-modal-desc");
        const modalDownload = modal.querySelector(".skin-modal-download");
        const modalCat = modal.querySelector(".skin-modal-category");

        modalImg.src = isSafeImageSrc(imgSrc) ? imgSrc : "";
        modalImg.alt = title;
        modalTitle.textContent = title;
        if (authorText) {
            modalAuthor.textContent = authorText;
            modalAuthor.hidden = false;
        } else {
            modalAuthor.textContent = "";
            modalAuthor.hidden = true;
        }
        modalDesc.textContent = desc;

        if (badgeText) {
            modalBadge.className = (badgeClass || "type-badge badge-skin") + " skin-modal-badge";
            modalBadge.textContent = badgeText;
            modalBadge.hidden = false;
        } else {
            modalBadge.hidden = true;
        }

        if (downloadHref && isSafeExternalHttps(downloadHref)) {
            modalDownload.href = downloadHref;
            modalDownload.hidden = false;
        } else {
            modalDownload.hidden = true;
        }

        const currentPage = window.location.pathname.split("/").pop() || "index.html";
        if (categoryPage && categoryPage !== currentPage && CATEGORY_LABELS[categoryPage]) {
            modalCat.href = categoryPage;
            modalCat.textContent = "Kategória: " + CATEGORY_LABELS[categoryPage];
            modalCat.hidden = false;
        } else {
            modalCat.hidden = true;
        }

        modal.hidden = false;
        document.body.style.overflow = "hidden";
    }

    function openCardModal(card) {
        const imgEl = card.querySelector(".skin-img-wrap img");
        const nameEl = card.querySelector(".skin-name");
        const authorEl = card.querySelector(".skin-author");
        const descEl = card.querySelector(".skin-desc");
        const badgeEl = card.querySelector(".type-badge");
        const btnEl = card.querySelector(".card-body a.btn");

        if (!imgEl || !nameEl) return;

        showPreview({
            imgSrc: imgEl.src,
            title: nameEl.textContent.trim(),
            authorText: authorEl ? authorEl.textContent.trim() : "",
            desc: descEl ? descEl.textContent.trim() : "",
            badgeClass: badgeEl ? badgeEl.className : "",
            badgeText: badgeEl ? badgeEl.textContent.trim() : "",
            downloadHref: btnEl ? btnEl.getAttribute("href") : "",
            categoryPage: card.getAttribute("data-category")
        });
    }

    function openSlideModal(slide) {
        const imgEl = slide.querySelector(".latest-image img");
        const titleEl = slide.querySelector(".latest-info h3");
        const authorEl = slide.querySelector(".latest-info .skin-author");
        const descEl = slide.querySelector(".latest-info p:not(.skin-author)");
        const badgeEl = slide.querySelector(".latest-info .type-badge");
        const btnEl = slide.querySelector(".latest-info a.latest-button");

        if (!imgEl || !titleEl) return;

        showPreview({
            imgSrc: imgEl.src,
            title: titleEl.textContent.trim(),
            authorText: authorEl ? authorEl.textContent.trim() : "",
            desc: descEl ? descEl.textContent.trim() : "",
            badgeClass: badgeEl ? badgeEl.className : "",
            badgeText: badgeEl ? badgeEl.textContent.trim() : "",
            downloadHref: btnEl ? btnEl.getAttribute("href") : "",
            categoryPage: slide.getAttribute("data-category")
        });
    }

    document.addEventListener("click", function (event) {
        const cardTrigger = event.target.closest(".skin-img-wrap, .skin-name");
        if (cardTrigger) {
            const card = cardTrigger.closest(".skin-card");
            if (card) {
                openCardModal(card);
                return;
            }
        }

        const slideTrigger = event.target.closest(".latest-image img, .latest-info h3");
        if (slideTrigger) {
            const slide = slideTrigger.closest(".latest-slide");
            if (slide) {
                openSlideModal(slide);
            }
        }
    });
})();
