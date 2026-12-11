
const API_URL = (
    import.meta.env.VITE_API_URL ||
    "http://localhost:8080"
).replace(/\/+$/, "");

function getSessionToken() {
    let token = localStorage.getItem("omnimind_session");

    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
        const bytes = new Uint8Array(32);
        crypto.getRandomValues(bytes);

        token = Array.from(bytes, byte =>
            byte.toString(16).padStart(2, "0")
        ).join("");

        localStorage.setItem("omnimind_session", token);
    }

    return token;
}

export async function apiFetch(path, options = {}) {
    const headers = new Headers(options.headers || {});

    headers.set("X-Session-Token", getSessionToken());

    return fetch(`${API_URL}${path}`, {
        ...options,
        headers
    });
}
