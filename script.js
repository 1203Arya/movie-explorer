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
let searchTimer;
let fetchGeneration = 0;

/** OMDb returns 10 titles per page; we request more pages until we have every match (up to the cap). */
const RESULTS_PER_PAGE = 10;
const MAX_PAGES = 100;

let apiTotalMatches = 0;
let searchWasTruncated = false;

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

function posterBlock(movie) {
    if (movie.Poster && movie.Poster !== "N/A") {
        return '<img src="' + movie.Poster + '" alt="" loading="lazy">';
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

    const titleSafe = escapeHtml(movie.Title);
    const yearSafe = escapeHtml(movie.Year);

    div.innerHTML =
        '<div class="poster-wrap">' +
        posterBlock(movie) +
        '<span class="type-badge">' +
        typeLabel(movie.Type) +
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
            removeFromFavorites(movie.imdbID);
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
    if (typeof totalLoaded === "number" && totalLoaded > 0 && shown !== totalLoaded) {
        resultsBar.textContent = "Showing " + shown + " of " + totalLoaded + " from this search.";
        return;
    }
    resultsBar.textContent = shown === 1 ? "1 title." : shown + " titles.";
}

function displayMovies(list, totalCount) {
    if (!movieContainer) return;
    movieContainer.innerHTML = "";
    if (!list.length) {
        const empty = document.createElement("p");
        empty.className = "status-msg";
        if (movies.length > 0) {
            empty.textContent = "No titles match this filter. Set type to All or try another.";
        } else {
            empty.textContent = "Nothing matched. Try another word.";
        }
        movieContainer.appendChild(empty);
        updateResultsBar(0, totalCount != null ? totalCount : 0);
        return;
    }
    for (let i = 0; i < list.length; i++) {
        movieContainer.appendChild(createMovieCard(list[i], false));
    }
    updateResultsBar(list.length, totalCount != null ? totalCount : list.length);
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

    displayMovies(result, movies.length);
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

async function fetchMovies(query) {
    if (!movieContainer) return;

    const myGen = ++fetchGeneration;

    let q = (query || "").trim();
    if (!q) q = "adventure";

    movieContainer.innerHTML = "";
    if (resultsBar) {
        resultsBar.hidden = true;
    }

    setSearchLoading(
        true,
        "Fetching movies…",
        "Hang on—we're asking the database for titles that match your search."
    );

    try {
        const first = await fetchSearchPage(q, 1);
        if (myGen !== fetchGeneration) return;

        if (first.Response === "False") {
            setSearchLoading(false);
            movieContainer.innerHTML = "";
            const err = document.createElement("p");
            err.className = "status-msg error";
            err.textContent = first.Error || "Something went wrong.";
            movieContainer.appendChild(err);
            movies = [];
            apiTotalMatches = 0;
            searchWasTruncated = false;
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
        setSearchLoading(false);
        movieContainer.innerHTML = "";
        const net = document.createElement("p");
        net.className = "status-msg error";
        net.textContent = "Could not reach the server. Check your connection.";
        movieContainer.appendChild(net);
        movies = [];
        apiTotalMatches = 0;
        searchWasTruncated = false;
    }
}

if (searchInput) {
    searchInput.oninput = function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
            fetchMovies(searchInput.value);
        }, 450);
    };
}

if (filterType) {
    filterType.onchange = applyAll;
}

if (sortBy) {
    sortBy.onchange = applyAll;
}

function addToFavorites(movie, buttonEl) {
    const raw = localStorage.getItem("favorites");
    let favs = [];
    try {
        favs = raw ? JSON.parse(raw) : [];
    } catch (e) {
        favs = [];
    }
    if (!Array.isArray(favs)) favs = [];

    const exists = favs.some(function (m) {
        return m.imdbID === movie.imdbID;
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

    const raw = localStorage.getItem("favorites");
    let favs = [];
    try {
        favs = raw ? JSON.parse(raw) : [];
    } catch (e) {
        favs = [];
    }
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
    const raw = localStorage.getItem("favorites");
    let favs = [];
    try {
        favs = raw ? JSON.parse(raw) : [];
    } catch (e) {
        favs = [];
    }
    if (!Array.isArray(favs)) favs = [];

    favs = favs.filter(function (m) {
        return m.imdbID !== id;
    });
    localStorage.setItem("favorites", JSON.stringify(favs));
    loadFavorites();
    showToast("Removed");
}

if (clearFavoritesBtn) {
    clearFavoritesBtn.onclick = function () {
        const raw = localStorage.getItem("favorites");
        let favs = [];
        try {
            favs = raw ? JSON.parse(raw) : [];
        } catch (e) {
            favs = [];
        }
        if (!favs.length) {
            showToast("List is already empty");
            return;
        }
        if (!confirm("Remove every saved title?")) return;
        localStorage.setItem("favorites", "[]");
        loadFavorites();
        showToast("Cleared");
    };
}

if (movieContainer) {
    fetchMovies(searchInput ? searchInput.value : "adventure");
}

loadFavorites();
