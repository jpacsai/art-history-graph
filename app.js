function renderArtistList() {
  updateSortButtons();
  const container = document.getElementById("artistListContainer");
  const countEl = document.getElementById("listCount");

  if (loadError) {
    countEl.textContent = "Hiba";
    container.innerHTML = `
      <div class="artist-row is-error">
        <div class="artist-row-content">
          <div class="artist-row-line1">
            <strong class="text-red-800">Nem sikerült betölteni az artists.json fájlt.</strong>
          </div>
          <div class="artist-row-line2">${escapeAttr(loadError)}</div>
        </div>
      </div>`;
    return;
  }

  const artists = getFilteredAndSortedArtists();
  countEl.textContent = `${artists.length} művész`;

  if (!artists.length) {
    container.innerHTML = `<div class="artist-row"><div class="artist-row-line1">Nincs találat a szűrésre.</div></div>`;
    return;
  }

  container.innerHTML = artists
    .map((artist) => {
      const years = `${artist.born}–${artist.died ?? ""}`;
      const metaParts = [years, artist.movement].filter(Boolean).join(" · ");
      const pronPart = !artist.hungarian && artist.pronunciation
        ? `Kiejtés: ${artist.pronunciation}`
        : "";
      const notePart = artist.note || "";
      const line2 = [notePart, pronPart].filter(Boolean).join(" · ");

      return `
        <div class="artist-row ${artist.id === selectedId ? "is-selected" : ""}">
          <div class="artist-row-content">
            <div class="artist-row-line1">
              <span class="artist-name">${escapeAttr(artist.name)}</span>
              ${artist.hungarian ? '<span class="badge-hu">Magyar</span>' : ""}
              ${metaParts ? `<span class="artist-meta">${escapeAttr(metaParts)}</span>` : ""}
            </div>
            <div class="artist-row-line2">${escapeAttr(line2 || "—")}</div>
          </div>
          <button type="button" class="locate-btn" data-locate-id="${escapeAttr(artist.id)}">
            Megjelenítés a hálózaton
          </button>
        </div>`;
    })
    .join("");
}
