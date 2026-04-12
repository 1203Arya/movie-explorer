const OMDB_KEY = "25d7fb19";

const movieContainer = document.getElementById("movieContainer");
const favContainer = document.getElementById("favoritesContainer");
const searchInput = document.getElementById("searchInput");
const filterType = document.getElementById("filterType");
const sortBy = document.getElementById("sortBy");
const resultsBar = document.getElementById("resultsBar");
const searchLoading = document.getElementById("searchLoading");
const searchLoadingTitle = document.getElementById("searchLoadingTitle");
const searchLoadingDetail = document.getElementById("searchLoadingDetail");
const favoritesEmpty = document.getElementById("favoritesEmpty");
const clearFavoritesBtn = document.getElementById("clearFavorites");
const themeBtn = document.getElementById("themeToggle");

let movies = [];
let fetchGeneration = 0;
let filteredMovies = [];
let renderedCount = 0;
let observer = null;
let loadMoreThrottle = null;

/** OMDb returns 10 titles per page; we request more pages until we have every match (up to the cap). */
const RESULTS_PER_PAGE = 10;
const MAX_PAGES = 100;
const UI_PAGE_SIZE = 12;
const SEARCH_SETTINGS_KEY = "movieExplorerSearchState";

let apiTotalMatches = 0;
let searchWasTruncated = false;
let usingFallbackSources = false;

const paginationControls = document.getElementById("paginationControls");
const paginationSummary = document.getElementById("paginationSummary");
const loadMoreBtn = document.getElementById("loadMoreBtn");
const infiniteSentinel = document.getElementById("infiniteSentinel");

function escapeHtml(s) {
    return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/"/g, "&quot;");
}

function firstYear(yearStr) {
    const match = String(yearStr).match(/\d{4}/);
    return match ? parseInt(match[0], 10) : 0;
}

function isOmdbLimitError(payload) {
    if (!payload || typeof payload.Error !== "string") return false;
    const msg = payload.Error.toLowerCase();
    return msg.includes("request limit reached") || msg.includes("too many requests");
}

function debounce(fn, wait) {
    let timeoutId = 0;
    return function () {
        const args = arguments;
        clearTimeout(timeoutId);
        timeoutId = window.setTimeout(function () {
            fn.apply(null, args);
        }, wait);
    };
}

function throttle(fn, wait) {
    let lastCall = 0;
    let timeoutId = 0;
    let trailingArgs = null;

    return function () {
        const now = Date.now();
        const remaining = wait - (now - lastCall);
        trailingArgs = arguments;

        if (remaining <= 0 || remaining > wait) {
            clearTimeout(timeoutId);
            timeoutId = 0;
            lastCall = now;
            fn.apply(null, trailingArgs);
            trailingArgs = null;
            return;
        }

        if (!timeoutId) {
            timeoutId = window.setTimeout(function () {
                lastCall = Date.now();
                timeoutId = 0;
                fn.apply(null, trailingArgs);
                trailingArgs = null;
            }, remaining);
        }
    };
}

function readStoredJson(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return parsed == null ? fallback : parsed;
    } catch (e) {
        return fallback;
    }
}

function writeStoredJson(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
        /* ignore quota / private mode */
    }
}

function getSearchState() {
    return readStoredJson(SEARCH_SETTINGS_KEY, {});
}

function saveSearchState() {
    writeStoredJson(SEARCH_SETTINGS_KEY, {
        query: searchInput ? searchInput.value : "",
        type: filterType ? filterType.value : "",
        sort: sortBy ? sortBy.value : ""
    });
}

function restoreSearchState() {
    const saved = getSearchState();

    if (searchInput) {
        searchInput.value = saved.query || "adventure";
    }
    if (filterType && typeof saved.type === "string") {
        filterType.value = saved.type;
    }
    if (sortBy && typeof saved.sort === "string") {
        sortBy.value = saved.sort;
    }
}

function applyTheme(light) {
    if (light) {
        document.body.classList.add("light");
        if (themeBtn) themeBtn.textContent = "☽";
    } else {
        document.body.classList.remove("light");
        if (themeBtn) themeBtn.textContent = "☀";
    }
    try {
        localStorage.setItem("theme", light ? "light" : "dark");
    } catch (e) {
        /* ignore quota / private mode */
    }
}

(function initTheme() {
    let stored = null;
    try {
        stored = localStorage.getItem("theme");
    } catch (e) {
        stored = null;
    }
    if (stored === "light") applyTheme(true);
    else if (stored === "dark") applyTheme(false);
    else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
        applyTheme(true);
    } else {
        applyTheme(false);
    }
})();

if (themeBtn) {
    themeBtn.onclick = function () {
        applyTheme(!document.body.classList.contains("light"));
    };
}

function setSearchLoading(show, title, detail) {
    if (!searchLoading) return;
    searchLoading.hidden = !show;
    searchLoading.setAttribute("aria-busy", show ? "true" : "false");
    if (movieContainer) {
        movieContainer.setAttribute("aria-busy", show ? "true" : "false");
    }
    if (show) {
        if (title && searchLoadingTitle) {
            searchLoadingTitle.textContent = title;
        }
        if (detail !== undefined && searchLoadingDetail) {
            searchLoadingDetail.textContent = detail;
        }
    }
}

function showToast(message) {
    let el = document.getElementById("toast");
    if (!el) {
        el = document.createElement("div");
        el.id = "toast";
        el.className = "toast";
        document.body.appendChild(el);
    }
    el.textContent = message;
    el.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(function () {
        el.hidden = true;
    }, 1800);
}

function getMovieId(movie) {
    return movie.imdbID || movie.id || "";
}

function getMovieTitle(movie) {
    return movie.Title || movie.title || "Untitled";
}

function getMovieYear(movie) {
    return movie.Year || movie.year || "N/A";
}

function getMovieType(movie) {
    return movie.Type || movie.type || "movie";
}

function getMoviePoster(movie) {
    return movie.Poster || movie.poster || "N/A";
}

function posterBlock(movie) {
    const poster = getMoviePoster(movie);
    if (poster && poster !== "N/A") {
        return '<img src="' + poster + '" alt="" loading="lazy">';
    }
    return (
        '<div class="poster-fallback" role="img" aria-label="No poster">No poster for this title</div>'
    );
}

function typeLabel(t) {
    if (t === "series") return "Series";
    if (t === "movie") return "Movie";
    return t || "—";
}

function createMovieCard(movie, isFav) {
    const div = document.createElement("article");
    div.className = "card";
    div.setAttribute("role", "listitem");

    const titleSafe = escapeHtml(getMovieTitle(movie));
    const yearSafe = escapeHtml(getMovieYear(movie));
    const typeSafe = getMovieType(movie);

    div.innerHTML =
        '<div class="poster-wrap">' +
        posterBlock(movie) +
        '<span class="type-badge">' +
        typeLabel(typeSafe) +
        "</span></div>" +
        '<div class="card-info">' +
        "<h2>" +
        titleSafe +
        "</h2>" +
        '<p class="meta-line">' +
        yearSafe +
        "</p>" +
        (isFav
            ? '<button type="button" class="btn-remove">Remove</button>'
            : '<button type="button">Add to favorites</button>') +
        "</div>";

    const btn = div.querySelector("button");
    btn.onclick = function () {
        if (isFav) {
            removeFromFavorites(getMovieId(movie));
        } else {
            addToFavorites(movie, btn);
        }
    };

    return div;
}

function updateResultsBar(shown, totalLoaded) {
    if (!resultsBar) return;
    if (!totalLoaded && !shown) {
        resultsBar.hidden = true;
        return;
    }
    resultsBar.hidden = false;
    if (searchWasTruncated && apiTotalMatches > totalLoaded) {
        let line =
            "Loaded " +
            totalLoaded +
            " of " +
            apiTotalMatches +
            " matches (max " +
            MAX_PAGES * RESULTS_PER_PAGE +
            " per search). Narrow your search to see more.";
        if (shown !== totalLoaded) {
            line += " Showing " + shown + " with your filters.";
        }
        resultsBar.textContent = line;
        return;
    }
    if (usingFallbackSources) {
        if (shown === 0) {
            resultsBar.textContent = "No backup-source matches found.";
        } else {
            resultsBar.textContent =
                "Showing " + shown + " result" + (shown === 1 ? "" : "s") + " from backup sources.";
        }
        return;
    }
    if (typeof totalLoaded === "number" && totalLoaded > 0 && shown !== totalLoaded) {
        resultsBar.textContent = "Showing " + shown + " of " + totalLoaded + " from this search.";
        return;
    }
    resultsBar.textContent = shown === 1 ? "1 title." : shown + " titles.";
}

function updatePaginationUi() {
    if (!paginationControls || !paginationSummary || !loadMoreBtn) return;

    const total = filteredMovies.length;
    const hasResults = total > 0;
    const hasMore = renderedCount < total;

    paginationControls.hidden = !hasResults;
    if (!hasResults) {
        paginationSummary.textContent = "";
        return;
    }

    paginationSummary.textContent =
        "Showing " + renderedCount + " of " + total + " matching titles.";
    loadMoreBtn.hidden = !hasMore;
    loadMoreBtn.disabled = !hasMore;
}

function teardownInfiniteScroll() {
    if (observer) {
        observer.disconnect();
        observer = null;
    }
}

function setupInfiniteScroll() {
    teardownInfiniteScroll();
    if (!infiniteSentinel || !movieContainer || renderedCount >= filteredMovies.length) return;

    observer = new IntersectionObserver(
        function (entries) {
            const firstEntry = entries[0];
            if (firstEntry && firstEntry.isIntersecting && loadMoreThrottle) {
                loadMoreThrottle();
            }
        },
        {
            rootMargin: "240px 0px"
        }
    );

    observer.observe(infiniteSentinel);
}

function renderVisibleMovies(totalCount) {
    if (!movieContainer) return;
    movieContainer.innerHTML = "";
    if (!filteredMovies.length) {
        const empty = document.createElement("p");
        empty.className = "status-msg";
        if (movies.length > 0) {
            empty.textContent = "No titles match this filter. Set type to All or try another.";
        } else {
            empty.textContent = "Nothing matched. Try another word.";
        }
        movieContainer.appendChild(empty);
        updateResultsBar(0, totalCount != null ? totalCount : 0);
        updatePaginationUi();
        teardownInfiniteScroll();
        return;
    }

    const visibleMovies = filteredMovies.slice(0, renderedCount);
    for (let i = 0; i < visibleMovies.length; i++) {
        movieContainer.appendChild(createMovieCard(visibleMovies[i], false));
    }

    updateResultsBar(visibleMovies.length, totalCount != null ? totalCount : visibleMovies.length);
    updatePaginationUi();
    setupInfiniteScroll();
}

function loadMoreResults() {
    if (!filteredMovies.length || renderedCount >= filteredMovies.length) {
        updatePaginationUi();
        teardownInfiniteScroll();
        return;
    }

    renderedCount = Math.min(renderedCount + UI_PAGE_SIZE, filteredMovies.length);
    renderVisibleMovies(movies.length);
}

function applyAll() {
    let result = movies.slice();

    if (filterType && filterType.value) {
        result = result.filter(function (m) {
            return m.Type === filterType.value;
        });
    }

    if (sortBy && sortBy.value) {
        if (sortBy.value === "year-asc") {
            result.sort(function (a, b) {
                return firstYear(a.Year) - firstYear(b.Year);
            });
        } else if (sortBy.value === "year-desc") {
            result.sort(function (a, b) {
                return firstYear(b.Year) - firstYear(a.Year);
            });
        } else if (sortBy.value === "title-asc") {
            result.sort(function (a, b) {
                return a.Title.localeCompare(b.Title, undefined, { sensitivity: "base" });
            });
        } else if (sortBy.value === "title-desc") {
            result.sort(function (a, b) {
                return b.Title.localeCompare(a.Title, undefined, { sensitivity: "base" });
            });
        }
    }

    filteredMovies = result;
    renderedCount = Math.min(UI_PAGE_SIZE, filteredMovies.length);
    saveSearchState();
    renderVisibleMovies(movies.length);
}

async function fetchSearchPage(query, page) {
    const url =
        "https://www.omdbapi.com/?s=" +
        encodeURIComponent(query) +
        "&page=" +
        page +
        "&apikey=" +
        OMDB_KEY;
    const res = await fetch(url);
    return res.json();
}

function makeFallbackMovie(obj) {
    return {
        Title: obj.title,
        Year: obj.year || "—",
        Type: obj.type || "movie",
        Poster: obj.poster || "N/A",
        imdbID: obj.id
    };
}

async function fetchItunesMovies(query) {
    const url =
        "https://itunes.apple.com/search?term=" +
        encodeURIComponent(query) +
        "&media=movie&entity=movie&limit=200";
    const res = await fetch(url);
    const data = await res.json();
    if (!data || !Array.isArray(data.results)) return [];

    return data.results
        .filter(function (item) {
            return item && item.trackId && item.trackName;
        })
        .map(function (item) {
            const poster = item.artworkUrl100
                ? item.artworkUrl100.replace("100x100bb", "600x600bb")
                : "N/A";
            const year = item.releaseDate ? String(item.releaseDate).slice(0, 4) : "—";
            return makeFallbackMovie({
                title: item.trackName,
                year: year,
                type: "movie",
                poster: poster,
                id: "itunes-" + item.trackId
            });
        });
}

async function fetchTvMazeShows(query) {
    const url = "https://api.tvmaze.com/search/shows?q=" + encodeURIComponent(query);
    const res = await fetch(url);
    const data = await res.json();
    if (!Array.isArray(data)) return [];

    return data
        .filter(function (item) {
            return item && item.show && item.show.id && item.show.name;
        })
        .map(function (item) {
            const show = item.show;
            const year = show.premiered ? String(show.premiered).slice(0, 4) : "—";
            const poster = show.image ? show.image.original || show.image.medium : "N/A";
            return makeFallbackMovie({
                title: show.name,
                year: year,
                type: "series",
                poster: poster || "N/A",
                id: "tvmaze-" + show.id
            });
        });
}

function dedupeFallback(list) {
    const seen = new Set();
    const out = [];
    for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const key =
            String(item.Title).toLowerCase() +
            "|" +
            String(item.Year) +
            "|" +
            String(item.Type).toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(item);
    }
    return out;
}

async function fetchFromFallbackSources(query) {
    const settled = await Promise.allSettled([fetchItunesMovies(query), fetchTvMazeShows(query)]);
    let combined = [];
    for (let i = 0; i < settled.length; i++) {
        if (settled[i].status === "fulfilled" && Array.isArray(settled[i].value)) {
            combined = combined.concat(settled[i].value);
        }
    }
    return dedupeFallback(combined);
}

async function fetchMovies(query) {
    if (!movieContainer) return;

    const myGen = ++fetchGeneration;

    let q = (query || "").trim();
    if (!q) q = "adventure";
    saveSearchState();

    movieContainer.innerHTML = "";
    filteredMovies = [];
    renderedCount = 0;
    updatePaginationUi();
    teardownInfiniteScroll();
    if (resultsBar) {
        resultsBar.hidden = true;
    }

    setSearchLoading(
        true,
        "Fetching movies…",
        "Hang on—we're asking the database for titles that match your search."
    );

    usingFallbackSources = false;

    try {
        const first = await fetchSearchPage(q, 1);
        if (myGen !== fetchGeneration) return;

        if (first.Response === "False") {
            if (isOmdbLimitError(first)) {
                setSearchLoading(
                    true,
                    "OMDb limit reached",
                    "Switching to backup sources so your search still works."
                );
                const fallbackList = await fetchFromFallbackSources(q);
                if (myGen !== fetchGeneration) return;
                setSearchLoading(false);
                usingFallbackSources = true;
                movies = fallbackList;
                apiTotalMatches = fallbackList.length;
                searchWasTruncated = false;
                if (!fallbackList.length) {
                    movieContainer.innerHTML = "";
                    const msg = document.createElement("p");
                    msg.className = "status-msg error";
                    msg.textContent = "OMDb daily limit reached and no backup matches were found.";
                    movieContainer.appendChild(msg);
                    if (resultsBar) {
                        resultsBar.hidden = false;
                        resultsBar.textContent = "Try a different search term.";
                    }
                    return;
                }
                applyAll();
                return;
            }
            setSearchLoading(false);
            movieContainer.innerHTML = "";
            const err = document.createElement("p");
            err.className = "status-msg error";
            err.textContent = first.Error || "Something went wrong.";
            movieContainer.appendChild(err);
            movies = [];
            apiTotalMatches = 0;
            searchWasTruncated = false;
            filteredMovies = [];
            renderedCount = 0;
            updatePaginationUi();
            return;
        }

        const totalFromApi = parseInt(first.totalResults, 10) || 0;
        const pagesNeeded = Math.min(Math.ceil(totalFromApi / RESULTS_PER_PAGE), MAX_PAGES);
        let all = first.Search ? first.Search.slice() : [];

        if (pagesNeeded > 1) {
            setSearchLoading(
                true,
                "Gathering all pages…",
                "Page 1 of " + pagesNeeded + " — large searches take a bit longer."
            );
        }

        for (let page = 2; page <= pagesNeeded; page++) {
            const data = await fetchSearchPage(q, page);
            if (myGen !== fetchGeneration) return;
            if (data.Response === "False" || !data.Search || !data.Search.length) break;
            all = all.concat(data.Search);
            setSearchLoading(
                true,
                "Gathering all pages…",
                "Page " + page + " of " + pagesNeeded + " — thanks for waiting."
            );
        }

        if (myGen !== fetchGeneration) return;

        movies = all;
        apiTotalMatches = totalFromApi;
        searchWasTruncated = movies.length < apiTotalMatches;
        setSearchLoading(false);
        applyAll();
    } catch (err) {
        if (myGen !== fetchGeneration) return;
        try {
            setSearchLoading(
                true,
                "Primary source unavailable",
                "Trying backup sources to keep search available."
            );
            const fallbackList = await fetchFromFallbackSources(q);
            if (myGen !== fetchGeneration) return;
            setSearchLoading(false);
            usingFallbackSources = true;
            movies = fallbackList;
            apiTotalMatches = fallbackList.length;
            searchWasTruncated = false;
            if (!fallbackList.length) {
                movieContainer.innerHTML = "";
                const net = document.createElement("p");
                net.className = "status-msg error";
                net.textContent =
                    "Could not reach OMDb, and backup sources also returned no matches.";
                movieContainer.appendChild(net);
                filteredMovies = [];
                renderedCount = 0;
                updatePaginationUi();
                return;
            }
            applyAll();
        } catch (fallbackErr) {
            setSearchLoading(false);
            movieContainer.innerHTML = "";
            const net = document.createElement("p");
            net.className = "status-msg error";
            net.textContent = "Could not reach the server. Check your connection.";
            movieContainer.appendChild(net);
            movies = [];
            apiTotalMatches = 0;
            searchWasTruncated = false;
            filteredMovies = [];
            renderedCount = 0;
            updatePaginationUi();
        }
    }
}

const debouncedSearch = debounce(function (value) {
    fetchMovies(value);
}, 450);

if (searchInput) {
    searchInput.oninput = function () {
        saveSearchState();
        debouncedSearch(searchInput.value);
    };
}

if (filterType) {
    filterType.onchange = function () {
        saveSearchState();
        applyAll();
    };
}

if (sortBy) {
    sortBy.onchange = function () {
        saveSearchState();
        applyAll();
    };
}

function addToFavorites(movie, buttonEl) {
    let favs = readStoredJson("favorites", []);
    if (!Array.isArray(favs)) favs = [];

    const movieId = getMovieId(movie);
    const exists = favs.some(function (m) {
        return getMovieId(m) === movieId;
    });
    if (exists) {
        showToast("Already on your list");
        return;
    }

    favs.push(movie);
    try {
        localStorage.setItem("favorites", JSON.stringify(favs));
    } catch (e) {
        showToast("Could not save (storage full?)");
        return;
    }

    if (buttonEl) {
        const oldText = buttonEl.textContent;
        buttonEl.textContent = "Saved";
        buttonEl.disabled = true;
        setTimeout(function () {
            buttonEl.textContent = oldText;
            buttonEl.disabled = false;
        }, 1400);
    }
    showToast("Added to favorites");
}

function loadFavorites() {
    if (!favContainer) return;

    let favs = readStoredJson("favorites", []);
    if (!Array.isArray(favs)) favs = [];

    favContainer.innerHTML = "";

    if (!favs.length) {
        if (favoritesEmpty) favoritesEmpty.hidden = false;
        return;
    }

    if (favoritesEmpty) favoritesEmpty.hidden = true;

    for (let i = 0; i < favs.length; i++) {
        favContainer.appendChild(createMovieCard(favs[i], true));
    }
}

function removeFromFavorites(id) {
    let favs = readStoredJson("favorites", []);
    if (!Array.isArray(favs)) favs = [];

    favs = favs.filter(function (m) {
        return getMovieId(m) !== id;
    });
    writeStoredJson("favorites", favs);
    loadFavorites();
    showToast("Removed");
}

if (clearFavoritesBtn) {
    clearFavoritesBtn.onclick = function () {
        let favs = readStoredJson("favorites", []);
        if (!favs.length) {
            showToast("List is already empty");
            return;
        }
        if (!confirm("Remove every saved title?")) return;
        writeStoredJson("favorites", []);
        loadFavorites();
        showToast("Cleared");
    };
}

if (loadMoreBtn) {
    loadMoreThrottle = throttle(loadMoreResults, 500);
    loadMoreBtn.onclick = function () {
        loadMoreThrottle();
    };
}

restoreSearchState();

if (movieContainer) {
    fetchMovies(searchInput ? searchInput.value : "adventure");
}

if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
        navigator.serviceWorker.register("sw.js").catch(function () {
            /* keep the app usable even if registration fails */
        });
    });
}

loadFavorites();
