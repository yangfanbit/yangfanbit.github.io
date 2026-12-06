(() => {
  "use strict";

  const scriptUrl = document.querySelector('script[src*="/douban/app.js"]')?.src || location.href;
  const assetBase = new URL(".", scriptUrl);
  const dataNode = document.querySelector("#douban-data");
  const grid = document.querySelector("#douban-grid");
  const moreButton = document.querySelector("#load-more");
  const search = document.querySelector("#douban-search");
  const statusFilter = document.querySelector("#status-filter");
  const ratingFilter = document.querySelector("#rating-filter");
  const yearFilter = document.querySelector("#year-filter");
  const kindFilter = document.querySelector("#kind-filter");
  const sortOrder = document.querySelector("#sort-order");
  const resetButton = document.querySelector("#reset-filters");
  const PAGE_SIZE = 24;
  const STATUS_LABELS = {
    books: { all: "全部状态", done: "读过", doing: "在读", wish: "想读" },
    movies: { all: "全部状态", done: "看过", doing: "在看", wish: "想看" }
  };

  let data;
  try {
    data = JSON.parse(dataNode.textContent);
  } catch (error) {
    document.querySelector("#result-count").textContent = "收藏数据读取失败，请重新同步后再发布。";
    return;
  }

  const state = {
    section: location.hash === "#movies" ? "movies" : "books",
    status: "all",
    rating: "all",
    year: "all",
    kind: "all",
    query: "",
    sort: "date-desc",
    visible: PAGE_SIZE
  };

  const escapeHTML = (value = "") => String(value).replace(/[&<>'"]/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
  })[char]);
  const normalize = (value = "") => String(value).toLocaleLowerCase("zh-CN").trim();
  const displayDate = (date) => date ? String(date).slice(0, 10).replaceAll("-", ".") : "日期未记";
  const stars = (rating) => rating > 0
    ? `<span class="d-stars" aria-label="个人评分 ${rating} 星">${"★".repeat(rating)}${"☆".repeat(5 - rating)}</span>`
    : '<span class="d-unrated">尚未评分</span>';

  function currentItems() {
    return Array.isArray(data[state.section]) ? data[state.section] : [];
  }

  function populateFilters() {
    const labels = STATUS_LABELS[state.section];
    statusFilter.innerHTML = Object.entries(labels).map(([value, label]) =>
      `<option value="${value}">${label}</option>`).join("");
    statusFilter.value = state.status;

    const years = [...new Set(currentItems().map((item) => String(item.year || "")).filter(Boolean))]
      .sort((a, b) => Number(b) - Number(a));
    yearFilter.innerHTML = '<option value="all">全部年份</option>' + years.map((year) =>
      `<option value="${escapeHTML(year)}">${escapeHTML(year)} 年</option>`).join("");
    yearFilter.value = years.includes(state.year) ? state.year : "all";
    state.year = yearFilter.value;

    document.querySelector("#kind-filter-wrap").hidden = state.section !== "movies";
    search.placeholder = state.section === "books" ? "搜索书名、作者或短评…" : "搜索片名、导演或短评…";
    document.querySelectorAll("[data-section]").forEach((button) => {
      const active = button.dataset.section === state.section;
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function filteredItems() {
    const query = normalize(state.query);
    const items = currentItems().filter((item) => {
      if (state.status !== "all" && item.status !== state.status) return false;
      if (state.rating !== "all" && Number(item.rating || 0) !== Number(state.rating)) return false;
      if (state.year !== "all" && String(item.year || "") !== state.year) return false;
      if (state.section === "movies" && state.kind !== "all" && item.kind !== state.kind) return false;
      if (!query) return true;
      return normalize(`${item.title} ${item.author || ""} ${item.meta || ""} ${item.comment || ""} ${(item.genres || []).join(" ")}`).includes(query);
    });

    return items.sort((a, b) => {
      if (state.sort === "date-asc") return String(a.date || "9999").localeCompare(String(b.date || "9999"));
      if (state.sort === "rating-desc") return Number(b.rating || 0) - Number(a.rating || 0) || String(b.date || "").localeCompare(String(a.date || ""));
      if (state.sort === "title") return String(a.title).localeCompare(String(b.title), "zh-CN");
      return String(b.date || "").localeCompare(String(a.date || ""));
    });
  }

  function cardHTML(item, index) {
    const title = escapeHTML(item.title);
    const url = escapeHTML(item.url);
    const cover = item.cover ? new URL(item.cover, assetBase).href : "";
    const status = STATUS_LABELS[state.section][item.status] || "已标记";
    const comment = item.comment ? `<blockquote>${escapeHTML(item.comment)}</blockquote>` : "";
    const author = state.section === "books" && item.author ? `<p class="d-author">${escapeHTML(item.author)}</p>` : "";
    return `<article class="d-card" style="--delay:${(index % 12) * 28}ms">
      <a class="d-cover" href="${url}" target="_blank" rel="noopener noreferrer" aria-label="在豆瓣查看${title}">
        <span class="d-cover-fallback" aria-hidden="true">${title.slice(0, 1)}</span>
        ${cover ? `<img src="${escapeHTML(cover)}" alt="${title}封面" width="240" height="360" loading="lazy" decoding="async">` : ""}
        <span class="d-status">${status}</span>
      </a>
      <div class="d-card-body">
        <h2><a href="${url}" target="_blank" rel="noopener noreferrer">${title}</a></h2>
        ${author}
        <p class="d-meta">${escapeHTML(item.meta || item.year || "")}</p>
        ${comment}
        <div class="d-card-foot">${stars(Number(item.rating || 0))}<time datetime="${escapeHTML(item.date || "")}">${displayDate(item.date)}</time></div>
      </div>
    </article>`;
  }

  function isFiltered() {
    return state.status !== "all" || state.rating !== "all" || state.year !== "all" ||
      state.kind !== "all" || Boolean(state.query) || state.sort !== "date-desc";
  }

  function render() {
    const items = filteredItems();
    const visible = items.slice(0, state.visible);
    grid.innerHTML = visible.map(cardHTML).join("");
    grid.hidden = items.length === 0;
    document.querySelector("#douban-empty").hidden = items.length > 0;
    document.querySelector("#result-count").textContent = items.length
      ? `共寻得 ${items.length} ${state.section === "books" ? "本" : "部"} · 当前呈出 ${visible.length} ${state.section === "books" ? "本" : "部"}`
      : "没有相符的收藏";
    resetButton.hidden = !isFiltered();
    const remaining = Math.max(0, items.length - visible.length);
    moreButton.hidden = remaining === 0;
    moreButton.textContent = `再显示 ${Math.min(PAGE_SIZE, remaining)} 项 · 尚余 ${remaining} 项`;
  }

  function resetFilters() {
    Object.assign(state, { status: "all", rating: "all", year: "all", kind: "all", query: "", sort: "date-desc", visible: PAGE_SIZE });
    search.value = "";
    ratingFilter.value = "all";
    kindFilter.value = "all";
    sortOrder.value = "date-desc";
    populateFilters();
    render();
  }

  document.querySelectorAll("[data-section]").forEach((button) => {
    button.addEventListener("click", () => {
      state.section = button.dataset.section;
      state.visible = PAGE_SIZE;
      state.status = "all";
      state.year = "all";
      history.replaceState(null, "", state.section === "movies" ? "#movies" : "#books");
      populateFilters();
      render();
    });
  });

  search.addEventListener("input", () => { state.query = search.value; state.visible = PAGE_SIZE; render(); });
  statusFilter.addEventListener("change", () => { state.status = statusFilter.value; state.visible = PAGE_SIZE; render(); });
  ratingFilter.addEventListener("change", () => { state.rating = ratingFilter.value; state.visible = PAGE_SIZE; render(); });
  yearFilter.addEventListener("change", () => { state.year = yearFilter.value; state.visible = PAGE_SIZE; render(); });
  kindFilter.addEventListener("change", () => { state.kind = kindFilter.value; state.visible = PAGE_SIZE; render(); });
  sortOrder.addEventListener("change", () => { state.sort = sortOrder.value; state.visible = PAGE_SIZE; render(); });
  moreButton.addEventListener("click", () => { state.visible += PAGE_SIZE; render(); });
  resetButton.addEventListener("click", resetFilters);
  document.querySelector("[data-reset]").addEventListener("click", resetFilters);

  grid.addEventListener("error", (event) => {
    if (event.target instanceof HTMLImageElement) event.target.remove();
  }, true);

  const books = Array.isArray(data.books) ? data.books : [];
  const movies = Array.isArray(data.movies) ? data.movies : [];
  document.querySelector("#books-total").textContent = books.length;
  document.querySelector("#movies-total").textContent = movies.length;
  document.querySelector("#books-tab-count").textContent = books.length;
  document.querySelector("#movies-tab-count").textContent = movies.length;
  document.querySelector("#comments-total").textContent = [...books, ...movies].filter((item) => item.comment).length;
  const updated = new Date(data.updatedAt);
  document.querySelector("#updated-at").textContent = Number.isNaN(updated.getTime()) ? "未知" : updated.toLocaleDateString("zh-CN");
  document.querySelector("#updated-at").dateTime = data.updatedAt || "";

  populateFilters();
  render();
})();
