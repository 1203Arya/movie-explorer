const container = document.getElementById("movieContainer");
const favContainer = document.getElementById("favoritesContainer");

const searchInput = document.getElementById("searchInput");
const filterType = document.getElementById("filterType");
const sortBy = document.getElementById("sortBy");

let movies = [];

async function fetchMovies(query = "batman") {
    container.innerHTML = "Loading...";
    const res = await fetch(`https://www.omdbapi.com/?s=${query}&apikey=25d7fb19`);
    const data = await res.json();

    if (data.Response === "False") {
        container.innerHTML = data.Error;
        return;
    }

    movies = data.Search || [];
    applyAll();
}

function createMovieCard(movie, fav = false) {
    const div = document.createElement("div");
    div.className = "card";

    div.innerHTML = `
        <img src="${movie.Poster !== "N/A" ? movie.Poster : 'https://via.placeholder.com/300'}">
        <div class="card-info">
            <h3>${movie.Title}</h3>
            <p>${movie.Year}</p>
            <button>${fav ? "Remove" : "Add"}</button>
        </div>
    `;

    div.querySelector("button").onclick = () => {
        fav ? removeFromFavorites(movie.imdbID) : addToFavorites(movie);
    };

    return div;
}

function displayMovies(list) {
    container.innerHTML = "";
    if (!list.length) {
        container.innerHTML = "No results found";
        return;
    }
    list.forEach(m => container.appendChild(createMovieCard(m)));
}

function applyAll() {
    let result = [...movies];

    if (filterType && filterType.value) {
        result = result.filter(m => m.Type === filterType.value);
    }

    if (sortBy) {
        if (sortBy.value === "year-asc") {
            result.sort((a, b) => parseInt(a.Year) - parseInt(b.Year));
        } else if (sortBy.value === "year-desc") {
            result.sort((a, b) => parseInt(b.Year) - parseInt(a.Year));
        }
    }

    displayMovies(result);
}

let timeout;
if (searchInput) {
    searchInput.oninput = () => {
        clearTimeout(timeout);
        timeout = setTimeout(() => {
            fetchMovies(searchInput.value || "batman");
        }, 400);
    };
}

if (filterType) {
    filterType.onchange = applyAll;
}

if (sortBy) {
    sortBy.onchange = applyAll;
}

function addToFavorites(movie) {
    let favs = JSON.parse(localStorage.getItem("favorites")) || [];
    if (!favs.find(m => m.imdbID === movie.imdbID)) {
        favs.push(movie);
        localStorage.setItem("favorites", JSON.stringify(favs));
    }
}

function loadFavorites() {
    if (!favContainer) return;
    let favs = JSON.parse(localStorage.getItem("favorites")) || [];
    favContainer.innerHTML = "";
    favs.forEach(m => favContainer.appendChild(createMovieCard(m, true)));
}

function removeFromFavorites(id) {
    let favs = JSON.parse(localStorage.getItem("favorites")) || [];
    favs = favs.filter(m => m.imdbID !== id);
    localStorage.setItem("favorites", JSON.stringify(favs));
    loadFavorites();
}

const themeBtn = document.getElementById("themeToggle");

if (themeBtn) {
    themeBtn.onclick = () => {
        document.body.classList.toggle("light");
    };
}

fetchMovies();
loadFavorites();

