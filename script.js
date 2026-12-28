const API_BASE_URL =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1"
        ? "http://localhost:5001"
        : "https://moviewatchlist-backend-d1xh.onrender.com";
const TOKEN_KEY = "movieWatchListToken";

const authView = document.querySelector("#auth-view");
const appView = document.querySelector("#app-view");
const authMessage = document.querySelector("#auth-message");
const appMessage = document.querySelector("#app-message");
const welcomeUser = document.querySelector("#welcome-user");
const logoutButton = document.querySelector("#logout-btn");

let movies = [];
let watchlists = [];

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function showMessage(element, message = "", type = "") {
  element.textContent = message;
  element.className = `status-message ${type}`;
}

async function apiRequest(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (options.auth !== false && getToken()) {
    headers.Authorization = `Bearer ${getToken()}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers
  });

  const raw = await response.text();
  let data = {};
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = { message: raw };
  }

  if (!response.ok) {
    throw new Error(data.message || `Request failed (${response.status})`);
  }
  return data;
}

function showAuth() {
  authView.classList.remove("hidden");
  appView.classList.add("hidden");
  logoutButton.classList.add("hidden");
  welcomeUser.textContent = "";
}

function showApp(name = "") {
  authView.classList.add("hidden");
  appView.classList.remove("hidden");
  logoutButton.classList.remove("hidden");
  welcomeUser.textContent = name ? `Hi, ${name}` : "";
}

function setAuthTab(tab) {
  document.querySelectorAll("[data-auth-tab]").forEach(button => {
    button.classList.toggle("active", button.dataset.authTab === tab);
  });
  document.querySelector("#login-form").classList.toggle("hidden", tab !== "login");
  document.querySelector("#register-form").classList.toggle("hidden", tab !== "register");
  showMessage(authMessage);
}

document.querySelectorAll("[data-auth-tab]").forEach(button => {
  button.addEventListener("click", () => setAuthTab(button.dataset.authTab));
});


document.querySelector("#register-form").addEventListener("submit", async event => {
    event.preventDefault();

    // Save the form reference before awaiting.
    const registerForm = event.currentTarget;

    const form = new FormData(registerForm);
    const body = Object.fromEntries(form.entries());

    showMessage(authMessage, "Creating your account…");

    try {
        await apiRequest("/auth/register", {
            method: "POST",
            auth: false,
            body: JSON.stringify(body)
        });

        registerForm.reset();

        setAuthTab("login");

        document.querySelector("#login-email").value = body.email;

        showMessage(
            authMessage,
            "Account created. Please log in.",
            "success"
        );

    } catch (error) {
        showMessage(authMessage, error.message, "error");
    }
});



document.querySelector("#login-form").addEventListener("submit", async event => {
    event.preventDefault();

    // Store a reference to the login form
    const loginForm = event.currentTarget;

    const body = Object.fromEntries(
        new FormData(loginForm).entries()
    );

    showMessage(authMessage, "Logging in…");

    try {
        const data = await apiRequest("/auth/login", {
            method: "POST",
            auth: false,
            body: JSON.stringify(body)
        });

        // Retrieve the JWT token from the backend response
        const token = data.token || data.accessToken || data.jwt;

        if (!token) {
            throw new Error(
                "Login succeeded, but no token was found in the response. Check the login response in Requestly."
            );
        }

        // Save the JWT token
        localStorage.setItem(TOKEN_KEY, token);

        // Clear the login form
        loginForm.reset();

        // Display the dashboard
        const userName = data.user?.name || data.name || "";

        showApp(userName);

        // Load movies and watchlists
        await loadDashboard();

    } catch (error) {
        showMessage(authMessage, error.message, "error");
    }
});


logoutButton.addEventListener("click", () => {
  localStorage.removeItem(TOKEN_KEY);
  movies = [];
  watchlists = [];
  showAuth();
  showMessage(authMessage, "You have logged out.", "success");
});

document.querySelectorAll("[data-view]").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-view]").forEach(tab => tab.classList.toggle("active", tab === button));
    document.querySelector("#movies-panel").classList.toggle("hidden", button.dataset.view !== "movies");
    document.querySelector("#watchlists-panel").classList.toggle("hidden", button.dataset.view !== "watchlists");
    showMessage(appMessage);
  });
});

function toggleForm(formId, visible) {
  document.querySelector(formId).classList.toggle("hidden", !visible);
}

document.querySelector("#show-movie-form").addEventListener("click", () => toggleForm("#movie-form", true));


document.querySelector("#cancel-movie-form").addEventListener("click", () => {
  document.querySelector("#movie-form").reset();
  toggleForm("#movie-form", false);
});
document.querySelector("#show-list-form").addEventListener("click", () => toggleForm("#watchlist-form", true));
document.querySelector("#cancel-list-form").addEventListener("click", () => {
  document.querySelector("#watchlist-form").reset();
  toggleForm("#watchlist-form", false);
});


document.querySelector("#movie-form").addEventListener("submit", async event => {
    event.preventDefault();

    // Store a reference to the movie form
    const movieForm = event.currentTarget;

    const values = Object.fromEntries(
        new FormData(movieForm).entries()
    );

    const body = {
        title: values.title.trim(),
        ...(values.genre.trim() ? { genre: values.genre.trim() } : {}),
        ...(values.releaseYear ? { releaseYear: Number(values.releaseYear) } : {})
    };

    try {
        await apiRequest("/movies", {
            method: "POST",
            body: JSON.stringify(body)
        });

        // Clear the form
        movieForm.reset();

        // Hide the form
        toggleForm("#movie-form", false);

        showMessage(appMessage, "Movie added successfully.", "success");

        // Refresh the movie collection
        await loadMovies();

    } catch (error) {
        showMessage(appMessage, error.message, "error");
    }
});



document.querySelector("#watchlist-form").addEventListener("submit", async event => {
    event.preventDefault();

    // Store a reference to the watchlist form
    const watchlistForm = event.currentTarget;

    // Collect the form data
    const values = Object.fromEntries(
        new FormData(watchlistForm).entries()
    );

    // Prepare the data for the backend
    const body = {
        name: values.name.trim(),
        ...(values.description.trim()
            ? { description: values.description.trim() }
            : {})
    };

    try {
        // Send the request to the backend
        await apiRequest("/watchlists", {
            method: "POST",
            body: JSON.stringify(body)
        });

        // Clear the form
        watchlistForm.reset();

        // Hide the form
        toggleForm("#watchlist-form", false);

        // Display success message
        showMessage(
            appMessage,
            "Watchlist created successfully.",
            "success"
        );

        // Refresh the watchlists
        await loadWatchlists();

    } catch (error) {
        showMessage(appMessage, error.message, "error");
    }
});


function extractArray(data, key) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data[key])) return data[key];
  // Some controllers return a named collection with a different property.
  const possible = Object.values(data).find(value => Array.isArray(value));
  return possible || [];
}

async function loadMovies() {
  const data = await apiRequest("/movies");
  movies = extractArray(data, "movies");
  renderMovies();
}

async function loadWatchlists() {
  const data = await apiRequest("/watchlists");
  watchlists = extractArray(data, "watchlists");
  renderWatchlists();
}

async function loadDashboard() {
  showMessage(appMessage, "Loading your dashboard…");
  try {
    await Promise.all([loadMovies(), loadWatchlists()]);
    showMessage(appMessage);
  } catch (error) {
    showMessage(appMessage, `${error.message} Check that your backend is running.`, "error");
  }
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[character]);
}

function renderMovies() {
  const container = document.querySelector("#movies-list");
  if (!movies.length) {
    container.innerHTML = '<div class="empty-state"><strong>No movies yet</strong>Add your first movie to get started.</div>';
    return;
  }

  container.innerHTML = movies.map(movie => `
    <article class="movie-card">
      <h3>${escapeHtml(movie.title)}</h3>
      <p class="muted">${movie.genre ? escapeHtml(movie.genre) : "Genre not specified"}</p>
      <div class="movie-meta">
        ${movie.releaseYear ? `<span class="pill">${escapeHtml(movie.releaseYear)}</span>` : ""}
        <span class="pill">Movie #${escapeHtml(movie.id)}</span>
      </div>
      <div class="card-actions">
        <button class="button button-outline" type="button" data-delete-movie="${escapeHtml(movie.id)}">Delete</button>
      </div>
    </article>
  `).join("");

  container.querySelectorAll("[data-delete-movie]").forEach(button => {
    button.addEventListener("click", async () => {
      if (!confirm("Delete this movie from the shared movie collection?")) return;
      try {
        await apiRequest(`/movies/${button.dataset.deleteMovie}`, { method: "DELETE" });
        showMessage(appMessage, "Movie deleted.", "success");
        await loadMovies();
      } catch (error) {
        showMessage(appMessage, error.message, "error");
      }
    });
  });
}

function renderWatchlists() {
  const container = document.querySelector("#watchlists-list");
  if (!watchlists.length) {
    container.innerHTML = '<div class="empty-state"><strong>No watchlists yet</strong>Create a list to organise the movies you want to watch.</div>';
    return;
  }

  container.innerHTML = watchlists.map(list => `
    <article class="watchlist-card">
      <h3>${escapeHtml(list.name)}</h3>
      <p class="muted">${escapeHtml(list.description || "No description added.")}</p>
      <div class="movie-meta"><span class="pill">Watchlist #${escapeHtml(list.id)}</span></div>
      <div class="card-actions">
        <button class="button button-outline" type="button" data-delete-list="${escapeHtml(list.id)}">Delete</button>
      </div>
    </article>
  `).join("");

  container.querySelectorAll("[data-delete-list]").forEach(button => {
    button.addEventListener("click", async () => {
      if (!confirm("Delete this watchlist?")) return;
      try {
        await apiRequest(`/watchlists/${button.dataset.deleteList}`, { method: "DELETE" });
        showMessage(appMessage, "Watchlist deleted.", "success");
        await loadWatchlists();
      } catch (error) {
        showMessage(appMessage, error.message, "error");
      }
    });
  });
}

// Restore the signed-in session after a page refresh.
if (getToken()) {
  showApp();
  loadDashboard();
} else {
  showAuth();
}
