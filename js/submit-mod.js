(async function () {
    "use strict";

    const gateBox = document.getElementById("submitGate");
    const form = document.getElementById("modSubmitForm");
    const button = document.getElementById("submitModBtn");
    const message = document.getElementById("message");
    const myList = document.getElementById("mySubmissionsList");
    const imageFileInput = document.getElementById("modImageFile");
    const imageUrlInput = document.getElementById("modImageUrl");
    const previewWrap = document.getElementById("modImagePreviewWrap");
    const previewImg = document.getElementById("modImagePreview");

    const CATEGORY_LABELS = {
        "motorove-rusne": "Motorové rušne",
        "elektricke-rusne": "Elektrické rušne",
        "motorove-vozne": "Motorové vozne",
        "vozne": "Vozne",
        "kabiny-zvuky": "Kabíny a zvuky",
        "aktivity": "Aktivity"
    };

    const STATUS_LABELS = {
        pending: { text: "Čaká na schválenie", cls: "mod-status-pending" },
        approved: { text: "Schválené", cls: "mod-status-approved" },
        rejected: { text: "Zamietnuté", cls: "mod-status-rejected" }
    };

    const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
    const MAX_FILE_BYTES = 5 * 1024 * 1024;

    function showMessage(text, isError) {
        message.className = "mt-3 mb-0 " + (isError ? "text-danger" : "text-success");
        message.textContent = text;
    }

    let lastObjectUrl = null;

    if (imageFileInput) {
        imageFileInput.addEventListener("change", function () {
            if (lastObjectUrl) {
                URL.revokeObjectURL(lastObjectUrl);
                lastObjectUrl = null;
            }
            const file = imageFileInput.files && imageFileInput.files[0];
            if (!file) {
                previewWrap.hidden = true;
                previewImg.src = "";
                return;
            }
            if (!ALLOWED_TYPES.has(file.type)) {
                showMessage("Povolené sú iba obrázky JPG, PNG alebo WebP.", true);
                imageFileInput.value = "";
                previewWrap.hidden = true;
                return;
            }
            if (file.size > MAX_FILE_BYTES) {
                showMessage("Obrázok môže mať maximálne 5 MB.", true);
                imageFileInput.value = "";
                previewWrap.hidden = true;
                return;
            }
            lastObjectUrl = URL.createObjectURL(file);
            previewImg.src = lastObjectUrl;
            previewWrap.hidden = false;
            message.textContent = "";
        });
    }

    async function loadMySubmissions(client, user) {
        if (!myList) return;
        myList.textContent = "Načítavam tvoje odoslané módy…";

        let { data, error } = await client
            .from("catalog_submissions")
            .select("id,title,category,status,admin_note,author_name,created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false });

        if (error && String(error.message || "").includes("author_name")) {
            ({ data, error } = await client
                .from("catalog_submissions")
                .select("id,title,category,status,admin_note,created_at")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false }));
        }

        if (error) {
            myList.textContent = "Nepodarilo sa načítať tvoje požiadavky.";
            return;
        }

        if (!data || !data.length) {
            myList.textContent = "Zatiaľ si nepridal žiadny mód.";
            return;
        }

        myList.innerHTML = "";
        data.forEach(item => {
            const st = STATUS_LABELS[item.status] || STATUS_LABELS.pending;
            const entry = document.createElement("div");
            entry.className = "review-entry mb-2";

            const top = document.createElement("div");
            top.className = "d-flex justify-content-between align-items-center gap-2 flex-wrap";

            const title = document.createElement("strong");
            title.textContent = item.title;

            const badge = document.createElement("span");
            badge.className = "mod-status-badge " + st.cls;
            badge.textContent = st.text;

            top.append(title, badge);

            const meta = document.createElement("small");
            meta.className = "text-muted d-block mt-1";
            const authorPart = item.author_name ? " • Autor: " + item.author_name : "";
            meta.textContent =
                (CATEGORY_LABELS[item.category] || item.category) +
                authorPart +
                " • " +
                new Date(item.created_at).toLocaleDateString("sk-SK");

            entry.append(top, meta);

            if (item.admin_note) {
                const note = document.createElement("p");
                note.className = "mb-0 mt-1 small";
                note.textContent = "Poznámka správcu: " + item.admin_note;
                entry.appendChild(note);
            }

            myList.appendChild(entry);
        });
    }

    try {
        const client = await window.getSiteSupabase();
        const { data: { user } } = await client.auth.getUser();

        if (!user) {
            gateBox.hidden = false;
            form.hidden = true;
            return;
        }

        gateBox.hidden = true;
        form.hidden = false;
        loadMySubmissions(client, user);

        form.addEventListener("submit", async function (event) {
            event.preventDefault();
            message.textContent = "";

            const title = document.getElementById("modTitle").value.trim();
            const authorInput = document.getElementById("modAuthor");
            const authorName = authorInput ? authorInput.value.trim() : "";
            const category = document.getElementById("modCategory").value;
            const modType = document.getElementById("modType").value;
            const description = document.getElementById("modDescription").value.trim();
            const downloadUrl = document.getElementById("modDownloadUrl").value.trim();
            const imageUrlText = imageUrlInput ? imageUrlInput.value.trim() : "";
            const file = imageFileInput && imageFileInput.files ? imageFileInput.files[0] : null;

            if (title.length < 2 || title.length > 100) {
                showMessage("Názov musí mať 2 až 100 znakov.", true);
                return;
            }
            if (authorName.length > 40) {
                showMessage("Nickname autora môže mať maximálne 40 znakov.", true);
                return;
            }
            if (description.length < 5 || description.length > 500) {
                showMessage("Popis musí mať 5 až 500 znakov.", true);
                return;
            }
            if (!window.isSafeHttpsUrl(downloadUrl)) {
                showMessage("Odkaz na stiahnutie musí byť platná HTTPS adresa (https://...).", true);
                return;
            }
            if (!file && !window.isSafeHttpsUrl(imageUrlText)) {
                showMessage("Nahraj obrázok alebo zadaj platný HTTPS odkaz na obrázok.", true);
                return;
            }

            button.disabled = true;
            button.textContent = "Odosielam…";

            try {
                let finalImageUrl = imageUrlText;

                if (file) {
                    const extMap = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
                    const ext = extMap[file.type] || "jpg";
                    const filePath = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

                    const { error: uploadError } = await client.storage
                        .from("mod-images")
                        .upload(filePath, file, { contentType: file.type, upsert: false });

                    if (uploadError) throw uploadError;

                    const { data: pub } = client.storage
                        .from("mod-images")
                        .getPublicUrl(filePath);

                    finalImageUrl = pub.publicUrl;
                }

                const insertPayload = {
                    user_id: user.id,
                    title,
                    category,
                    mod_type: modType,
                    description,
                    image_url: finalImageUrl,
                    download_url: downloadUrl
                };
                if (authorName) {
                    insertPayload.author_name = authorName;
                }

                const { error: insertError } = await client
                    .from("catalog_submissions")
                    .insert(insertPayload);

                if (insertError) throw insertError;

                form.reset();
                previewWrap.hidden = true;
                showMessage("Požiadavka bola odoslaná na schválenie správcovi.", false);
                await loadMySubmissions(client, user);
            } catch (error) {
                console.error("Odoslanie módu:", error);
                const msgText = String((error && error.message) || "");
                if (msgText.includes("author_name")) {
                    showMessage("V Supabase ešte chýba stĺpec author_name. Spusť SQL príkaz zo supabase_setup.sql v Supabase SQL Editore.", true);
                } else {
                    showMessage("Nepodarilo sa odoslať mód: " + (msgText || "Skús to znova."), true);
                }
            } finally {
                button.disabled = false;
                button.textContent = "Odoslať na schválenie";
            }
        });
    } catch (error) {
        console.error(error);
        gateBox.hidden = false;
        form.hidden = true;
    }
})();
