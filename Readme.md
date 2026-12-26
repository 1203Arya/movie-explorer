# movie-explorer
Movie Explorer Web App
# Movie Explorer App

## 📌 Project Overview

The Movie Explorer App is a web application that allows users to search and explore movies using a public API. It demonstrates the use of JavaScript, API integration, and interactive UI design.

Users can search for movies, filter and sort results, save favorites, and keep browsing with pagination, infinite scroll, and offline-ready app support.

---

## 🎯 Objective

The goal of this project is to:

* Integrate a public API using JavaScript (`fetch`)
* Use array higher-order functions like `map`, `filter`, and `sort`
* Build a responsive and user-friendly interface
* Implement interactive features such as search, filtering, and sorting

---

## 🌐 API Used

**OMDb API**
Website: http://www.omdbapi.com/

The API is used to fetch movie data such as:

* Movie title
* Release year
* Poster
* IMDb rating
* Type (movie/series)

---

## ✨ Features

### Search

* Debounced real-time search to reduce unnecessary API calls
* Search preferences are restored from Local Storage

### Filtering

* Filter movies based on type

### Sorting

* Sort movies by:
* Year (ascending/descending)
* Title (A-Z / Z-A)

### Pagination and Infinite Scroll

* Results are rendered in smaller batches for better performance
* Infinite scroll automatically loads more titles as you reach the bottom
* A manual "Load more" button remains available as a fallback

### Favorites

* Mark/unmark movies as favorites
* Stored using Local Storage

### Dark Mode

* Toggle between light and dark themes

### Loading Indicator

* Displays a loading spinner while fetching data
* Shows progress messaging for large multi-page searches

### PWA Support

* Includes a web app manifest
* Registers a service worker for installability and offline app-shell caching
* Gracefully handles offline API requests

---

## 🛠️ Technologies Used

* HTML
* CSS
* JavaScript (ES6)
* Fetch API
* Local Storage
* Service Worker API
* Web App Manifest

---

## 📁 Project Structure

```
Movie-Explorer/
│── index.html
│── style.css
│── script.js
│── README.md
```

---

## 🚀 How to Run the Project

1. Clone the repository:

```
git clone https://github.com/your-username/movie-explorer.git
```

2. Navigate to the project folder:

```
cd movie-explorer
```

3. Copy `.env.example` to `.env` and add your own OMDb API key as `OMDB_API_KEY`. Never commit `.env`.

4. Run it with the Vercel CLI, which serves the page and the `/api/search` function:

```
npx vercel dev
```

When deploying, set `OMDB_API_KEY` in the Vercel project's environment variables.

---

## 📅 Milestones

### ✅ Milestone 1

* Project idea selection
* API selection
* README creation

### 🔄 Milestone 2

* API integration using fetch
* Display movie data dynamically

### ⚙️ Milestone 3

* Implement search, filter, and sort
* Add interactive features

### 🚀 Milestone 4

* Final improvements
* Deployment

---

## Implementation Notes

* Search input uses debouncing
* Repeated "Load more" actions are throttled
* Favorites, theme, and search controls persist in Local Storage
* API errors and offline states are handled with user-friendly fallback messages

---

## 🙌 Conclusion

This project helps in understanding core web development concepts including API handling, DOM manipulation, and building interactive applications using JavaScript.

---

## 📅 Submission Deadline

10th April
