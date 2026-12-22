const searchInput = document.getElementById("searchInput");
const clearSearchBtn = document.getElementById("clearSearchBtn");
const searchDropdown = document.getElementById("searchDropdown");

function syncSearchClearButton() {
  if (!clearSearchBtn || !searchInput) return;
  clearSearchBtn.classList.toggle("is-empty", searchInput.value.length === 0);
}

function closeSearchDropdown() {
  if (!searchDropdown || !searchInput) return;
  searchDropdown.hidden = true;
  searchDropdown.style.display = "none";
  activeSearchIndex = -1;
  searchInput.setAttribute("aria-expanded", "false");
}

function getSearchMatches() {
  const q = searchQuery.trim().toLowerCase();
  if (!q) return [];

  return graphData.nodes
    .filter((d) =>
      d.name.toLowerCase().includes(q) ||
      (d.movement || "").toLowerCase().includes(q) ||
      (d.note || "").toLowerCase().includes(q)
    )
    .sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
      return aStarts - bStarts || a.born - b.born || a.name.localeCompare(b.name, "hu");
    })
    .slice(0, 8);
}

function renderSearchDropdown() {
  if (!searchDropdown || !searchInput) return;

  const q = searchQuery.trim();
  if (!q) {
    searchMatches = [];
    closeSearchDropdown();
    return;
  }

  searchMatches = getSearchMatches();
  if (activeSearchIndex < 0 || activeSearchIndex >= searchMatches.length) {
    activeSearchIndex = searchMatches.length ? 0 : -1;
  }

  if (!searchMatches.length) {
    searchDropdown.innerHTML = `<li class="search-dropdown-empty">Nincs találat erre: „${escapeAttr(q)}”</li>`;
  } else {
    searchDropdown.innerHTML = searchMatches
      .map((artist, idx) => {
        const years = `${artist.born}–${artist.died ?? ""}`;
        const meta = [years, artist.movement].filter(Boolean).join(" · ");
        return `
          <li role="option" aria-selected="${idx === activeSearchIndex}">
            <button
              type="button"
              class="search-dropdown-item ${idx === activeSearchIndex ? "is-active" : ""}"
              data-search-id="${escapeAttr(artist.id)}"
            >
              <span class="search-dropdown-main">
                <span class="search-dropdown-name">${escapeAttr(artist.name)}</span>
                ${meta ? `<span class="search-dropdown-meta">${escapeAttr(meta)}</span>` : ""}
              </span>
              ${artist.hungarian ? '<span class="badge-hu">Magyar</span>' : ""}
            </button>
          </li>`;
      })
      .join("");
  }

  searchDropdown.hidden = false;
  searchDropdown.style.display = "block";
  searchInput.setAttribute("aria-expanded", "true");
}

function selectArtistFromSearch(artistId) {
  const artist = graphData.nodes.find((n) => n.id === artistId);
  if (!artist) return;

  selectedId = artist.id;
  if (searchInput) searchInput.value = artist.name;
  searchQuery = artist.name;
  syncSearchClearButton();
  closeSearchDropdown();
  updateSelection();

  if (currentView === "canvas") {
    requestAnimationFrame(() => focusNode(artist.id, { center: true }));
  }
}

function initSearchEvents() {
  searchInput?.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    activeSearchIndex = 0;
    syncSearchClearButton();
    updateSelection();
    renderSearchDropdown();
  });

  searchInput?.addEventListener("focus", () => {
    if (searchQuery.trim()) {
      renderSearchDropdown();
    }
  });

  searchInput?.addEventListener("keydown", (event) => {
    if (searchDropdown?.hidden) {
      if (event.key === "Escape") {
        searchInput.value = "";
        searchQuery = "";
        syncSearchClearButton();
        updateSelection();
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!searchMatches.length) return;
      activeSearchIndex = (activeSearchIndex + 1) % searchMatches.length;
      renderSearchDropdown();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!searchMatches.length) return;
      activeSearchIndex = (activeSearchIndex - 1 + searchMatches.length) % searchMatches.length;
      renderSearchDropdown();
    } else if (event.key === "Enter") {
      if (activeSearchIndex >= 0 && searchMatches[activeSearchIndex]) {
        event.preventDefault();
        selectArtistFromSearch(searchMatches[activeSearchIndex].id);
      }
    } else if (event.key === "Escape") {
      closeSearchDropdown();
    }
  });

  searchDropdown?.addEventListener("click", (event) => {
    const btn = event.target.closest(".search-dropdown-item[data-search-id]");
    if (!btn) return;
    const targetId = btn.getAttribute("data-search-id");
    if (targetId) selectArtistFromSearch(targetId);
  });

  clearSearchBtn?.addEventListener("click", () => {
    if (!searchInput) return;
    searchInput.value = "";
    searchQuery = "";
    syncSearchClearButton();
    closeSearchDropdown();
    updateSelection();
    searchInput.focus();
  });

  syncSearchClearButton();
}
