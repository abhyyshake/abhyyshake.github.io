document.addEventListener("DOMContentLoaded", () => {
  // Highlight current page in the navigation bar
  const normalizePath = (p) => {
    if (!p || p === "/") return "/index.html";
    return p.endsWith("/") ? `${p}index.html` : p;
  };

  const currentPath = normalizePath(window.location.pathname);
  document.querySelectorAll(".site-nav a").forEach((link) => {
    const href = link.getAttribute("href");
    if (!href || href.startsWith("#")) return;
    try {
      const url = new URL(href, window.location.href);
      if (!url.hash && normalizePath(url.pathname) === currentPath) {
        link.classList.add("is-active");
        link.setAttribute("aria-current", "page");
      }
    } catch {
      // Ignore invalid URLs
    }
  });

  // Native <dialog> lightbox for project figures and About photos
  const triggers = document.querySelectorAll("[data-lightbox]");
  if (triggers.length > 0) {
    const dialog = document.createElement("dialog");
    dialog.className = "lightbox";
    dialog.setAttribute("aria-label", "Expanded image preview");
    dialog.innerHTML = `
      <div class="lightbox-inner">
        <button type="button" class="lightbox-close" aria-label="Close preview">Close</button>
        <img class="lightbox-img" src="" alt="">
        <p class="lightbox-caption"></p>
      </div>
    `;
    document.body.appendChild(dialog);

    const imgEl = dialog.querySelector(".lightbox-img");
    const capEl = dialog.querySelector(".lightbox-caption");
    const closeBtn = dialog.querySelector(".lightbox-close");

    triggers.forEach((btn) => {
      btn.addEventListener("click", () => {
        const img = btn.querySelector("img");
        if (!img) return;
        imgEl.src = img.currentSrc || img.src;
        imgEl.alt = img.alt || "";
        const caption = btn.getAttribute("data-caption") || img.alt || "";
        capEl.textContent = caption;
        capEl.hidden = !caption;
        dialog.showModal();
      });
    });

    closeBtn.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });
  }

  // Copy email button on Contact page
  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const value = btn.getAttribute("data-copy");
      if (!value || !navigator.clipboard) return;
      try {
        await navigator.clipboard.writeText(value);
        const original = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(() => {
          btn.textContent = original;
        }, 1800);
      } catch {
        // Clipboard permission denied
      }
    });
  });
});
