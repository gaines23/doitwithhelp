import { getCookie } from './ui/theme.jsx';

// One function does the work every call shares: headers, fetch, parsing, and errors.
// method: "GET" | "POST" | ...   path: full path with trailing slash, e.g. "/api/auth/me/"
// body: plain object to send as JSON, or a FormData to send a file (optional)
// signal: AbortSignal (optional)
async function request(method, path, body, signal) {
    const headers = {};
    // A form gets no Content-Type from us: the browser writes it, with the form's boundary in it.
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) {
        headers["Content-Type"] = "application/json";
    }
    if (method !== "GET") {
        // Read on every call: the cookie may not exist yet, and Django rotates it on login.
        headers["X-CSRFToken"] = getCookie("csrftoken");
    }

    const res = await fetch(path, {
        method,
        headers,
        body: body === undefined || isForm ? body : JSON.stringify(body),
        signal,
    });

    const contentType = res.headers.get("content-type") || "";
    const data = contentType.includes("application/json")
        ? await res.json()
        : await res.text();

    if (!res.ok) {
        const error = new Error(res.statusText);
        error.status = res.status;
        error.body = typeof data === "string" ? {} : data;
        throw error;
    }

    return data;
}

export const getMe = (signal) => request("GET", "/api/auth/me/", undefined, signal);
export const login = async (creds) => (await request("POST", "/api/auth/login/", creds)).user;
export const logout = () => request("POST", "/api/auth/logout/");
export const signup = async (creds) => (await request("POST", "/api/auth/signup/", creds)).user;
export const designs = async (signal) => (await request("GET", "/api/designs/", undefined, signal)).designs;
export const getDesign = (id, signal) => request("GET", `/api/designs/${id}/`, undefined, signal);
export const createDesign = (design) => request("POST", "/api/designs/", design);
export const updateDesign = (id, version, changes) => request("PUT", `/api/designs/${id}/${version}/`, changes);
export const deleteDesign = (id) => request("DELETE", `/api/designs/${id}/`);
// A design's photo. photo is a Blob or File; the answer is { url, px_width, px_height,
// created_on }. A design keeps one photo, so an upload replaces the one before it.
export const uploadPhoto = (id, photo) => {
    const form = new FormData();
    form.append("photo", photo, "photo.jpg");
    return request("POST", `/api/designs/${id}/photo/`, form);
};
export const deletePhoto = (id) => request("DELETE", `/api/designs/${id}/photo/`);
export const readPhoto = (id) => request("POST", `/api/designs/${id}/photo/reading/`);
export const snapshots = async (id, signal) => (await request("GET", `/api/designs/${id}/snapshots/`, undefined, signal)).snapshots;
export const createSnapshot = (id, copy) => request("POST", `/api/designs/${id}/snapshots/`, copy);
// The boxes the user has ticked on the instructions of a design, as a list of keys. A change
// is { add, remove }, keys to tick and to untick, or { ticks }, the whole list. Both give
// back the list as the server now has it.
export const getProgress = async (id, signal) => (await request("GET", `/api/designs/${id}/progress/`, undefined, signal)).ticks;
export const updateProgress = async (id, change) => (await request("PUT", `/api/designs/${id}/progress/`, change)).ticks;
export const savePhotoCorners = (id, corners) => request("PUT", `/api/designs/${id}/photo/corners/`, { corners });