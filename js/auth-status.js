(async function () {
    "use strict";

    function findLoginLink() {
        const links = Array.from(
            document.querySelectorAll(".navbar a, nav a, .navbar-nav a")
        );

        return links.find(function (link) {
            const text = (link.textContent || "").trim().toLocaleLowerCase("sk");
            const href = (link.getAttribute("href") || "").toLocaleLowerCase("sk");
            return (
                text.includes("prihlásenie") ||
                text.includes("prihlasenie") ||
                href.includes("prihlasenie")
            );
        }) || null;
    }

    function init(client) {
        const loginLink = findLoginLink();

        if (!loginLink) {
            return;
        }

        let indicator = document.querySelector(".auth-indicator");

        if (!indicator) {
            indicator = document.createElement("span");
            indicator.className = "auth-indicator";
            indicator.setAttribute("aria-live", "polite");

            const dot = document.createElement("span");
            dot.className = "auth-dot logged-out";
            dot.setAttribute("aria-hidden", "true");

            const label = document.createElement("span");
            label.className = "auth-status-label";
            label.textContent = "Odhlásený";

            const adminLink = document.createElement("a");
            adminLink.href = "admin.html";
            adminLink.className = "auth-admin-link";
            adminLink.textContent = "Admin";
            adminLink.hidden = true;

            const logout = document.createElement("button");
            logout.type = "button";
            logout.className = "auth-logout";
            logout.textContent = "Odhlásiť sa";
            logout.hidden = true;

            indicator.append(dot, label, adminLink, logout);

            const navList = loginLink.closest(".navbar-nav");
            if (navList) {
                const statusItem = document.createElement("li");
                statusItem.className = "nav-item auth-status-nav-item";
                statusItem.appendChild(indicator);
                navList.appendChild(statusItem);
            } else {
                loginLink.insertAdjacentElement("afterend", indicator);
            }

            logout.addEventListener("click", async function () {
                logout.disabled = true;
                logout.textContent = "Odhlasujem…";

                const { error } = await client.auth.signOut();

                if (error) {
                    console.error(error);
                    label.textContent = "Chyba odhlásenia";
                    logout.disabled = false;
                    logout.textContent = "Odhlásiť sa";
                    return;
                }

                window.location.href = "prihlasenie.html";
            });
        }

        const dot = indicator.querySelector(".auth-dot");
        const label = indicator.querySelector(".auth-status-label");
        const adminLink = indicator.querySelector(".auth-admin-link");
        const logout = indicator.querySelector(".auth-logout");

        async function checkAdmin(session) {
            if (!session || !session.user) {
                adminLink.hidden = true;
                return;
            }
            try {
                const { data } = await client
                    .from("catalog_admins")
                    .select("user_id")
                    .eq("user_id", session.user.id)
                    .maybeSingle();
                adminLink.hidden = !Boolean(data);
            } catch {
                adminLink.hidden = true;
            }
        }

        function render(session) {
            const loggedIn = Boolean(session);

            dot.classList.toggle("logged-in", loggedIn);
            dot.classList.toggle("logged-out", !loggedIn);
            label.textContent = loggedIn ? "Prihlásený" : "Odhlásený";
            logout.hidden = !loggedIn;
            loginLink.hidden = false;

            checkAdmin(session);
        }

        client.auth.getSession()
            .then(function ({ data, error }) {
                if (error) {
                    render(null);
                    return;
                }
                render(data.session);
            })
            .catch(function () {
                render(null);
            });

        client.auth.onAuthStateChange(function (_event, session) {
            render(session);
        });
    }

    try {
        const client = await window.getSiteSupabase();
        init(client);
    } catch (error) {
        console.error("Nepodarilo sa spustiť stav prihlásenia:", error);
    }
})();
