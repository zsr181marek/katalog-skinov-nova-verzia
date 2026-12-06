(function () {
    "use strict";

    // Verejné klientské údaje (bez tajných/admin kľúčov)
    const CONFIG = {
        supabaseUrl: "https://dhqnvsseamfbzbdwerut.supabase.co",
        supabaseKey: "sb_publishable_i0ewGk_1lebSVchuqkJbog_XbchvjxD",
        turnstileSiteKey: "0x4AAAAAAF595nZNCcL4_iSk"
    };

    let supabaseLoadPromise = null;

    window.SITE_CONFIG = CONFIG;

    window.isSafeHttpsUrl = function (rawUrl) {
        try {
            const parsed = new URL(String(rawUrl || "").trim());
            return parsed.protocol === "https:";
        } catch {
            return false;
        }
    };

    window.getSiteSupabase = async function () {
        if (window.siteSupabase) {
            return window.siteSupabase;
        }

        if (!(window.supabase && window.supabase.createClient)) {
            if (!supabaseLoadPromise) {
                supabaseLoadPromise = new Promise(function (resolve, reject) {
                    const script = document.createElement("script");
                    script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
                    script.onload = resolve;
                    script.onerror = function () {
                        reject(new Error("Supabase knižnicu sa nepodarilo načítať."));
                    };
                    document.head.appendChild(script);
                });
            }
            await supabaseLoadPromise;
        }

        window.siteSupabase = window.siteSupabase ||
            window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseKey);

        return window.siteSupabase;
    };
})();
