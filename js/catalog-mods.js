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
                q = q.limit(8);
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
        let added = 0;

        data.forEach(item => {
            const built = createModCard(item);
            if (!built) return;
            row.appendChild(built.col);
            added++;
            if (typeof window.initReviewCard === "function") {
                window.initReviewCard(built.card);
            }
        });

        if (added > 0 && emptyMsg) {
            emptyMsg.hidden = true;
        }
    } catch (error) {
        console.error("Načítanie komunitných módov:", error);
    }
})();
