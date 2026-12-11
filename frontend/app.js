// ===== SAFE PARSE =====
function safeParse(data, fallback) {
    try {
        return JSON.parse(data) ?? fallback;
    } catch {
        return fallback;
    }
}

// ===== AUTH =====
function logoutUser() {
    localStorage.clear();
    window.location.href = "login.html";
}

function deleteAccount() {
    if (confirm("Delete account permanently?")) {
        localStorage.clear();
        window.location.href = "signup.html";
    }
}

// --- Logout and Delete Account Handlers ---
function logoutUser() {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(LOGGED_IN_KEY);
    window.location.href = "login.html";
}

function deleteAccount() {
    const session = safeParse(localStorage.getItem(SESSION_KEY), null);
    if (!session || !session.email) {
        logoutUser();
        return;
    }
    if (!confirm("Are you sure you want to delete your account? This cannot be undone.")) return;
    const users = readUsers().filter(u => u.email !== session.email);
    saveUsers(users);
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(LOGGED_IN_KEY);
    localStorage.removeItem(CONSENT_KEY);
    localStorage.removeItem(PREDICTION_HISTORY_KEY);
    localStorage.removeItem(LAST_PREDICTION_KEY);
    localStorage.removeItem(MOOD_TRACKER_KEY);
    localStorage.removeItem(QUOTE_KEY);
    localStorage.removeItem(WELCOME_MOOD_KEY);
    alert("Account deleted. Redirecting to signup page.");
    window.location.href = "signup.html";
}

document.addEventListener("DOMContentLoaded", () => {
document.getElementById("logoutBtn")?.addEventListener("click", logoutUser);
    document.getElementById("deleteAccountBtn")?.addEventListener("click", deleteAccount);

    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) logoutBtn.onclick = logoutUser;
    const deleteBtn = document.getElementById("deleteAccountBtn");
    if (deleteBtn) deleteBtn.onclick = deleteAccount;
});
const API_BASE = "http://127.0.0.1:8000";
const USERS_KEY = "mm_users";
const SESSION_KEY = "mm_session";
const LOGGED_IN_KEY = "isLoggedIn";
const CONSENT_KEY = "mm_consent_granted";
const LAST_PREDICTION_KEY = "mm_last_prediction";
const PREDICTION_HISTORY_KEY = "mm_prediction_history";
const MOOD_TRACKER_KEY = "mm_mood_tracker";
const QUOTE_KEY = "mm_daily_quote";
const WELCOME_MOOD_KEY = "mm_welcome_mood";

async function readApiError(response, fallback) {
    const raw = await response.text();
    if (!raw) return fallback;
    try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
            const detail = parsed.detail;
            if (typeof detail === "string" && detail.trim()) return detail.trim();
        }
    } catch {
        // Not JSON; return as-is below.
    }
    return String(raw).trim() || fallback;
}

function prettifyErrorMessage(value, fallback) {
    const text = String(value || "").trim();
    if (!text) return fallback;
    try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed === "object" && typeof parsed.detail === "string" && parsed.detail.trim()) {
            return parsed.detail.trim();
        }
    } catch {
        // Keep original text when not JSON.
    }
    return text;
}

function getApiFailureMessage(error, fallback) {
    const message = error && error.message ? String(error.message).trim() : "";
    if (message.toLowerCase() === "failed to fetch") {
        return `Cannot reach the MindMate backend at ${API_BASE}. Start the FastAPI server on this device. If this page is open on another device, 127.0.0.1 points to that device, not the server computer.`;
    }
    return prettifyErrorMessage(message, fallback);
}

const yearEl = document.getElementById("year");
if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
}

function safeParse(value, fallback) {
    try {
        return JSON.parse(value) ?? fallback;
    } catch {
        return fallback;
    }
}

function readUsers() {
    return safeParse(localStorage.getItem(USERS_KEY), []);
}

function saveUsers(users) {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function setFormMessage(form, text, isError = false) {
    let msg = form.querySelector(".form-message");
    if (!msg) {
        msg = document.createElement("p");
        msg.className = "subtle form-message";
        form.appendChild(msg);
    }
    msg.style.color = isError ? "#ff8e8e" : "#89f5b0";
    msg.textContent = text;
}

function attachHandler(formId, callback) {
    const form = document.getElementById(formId);
    if (!form) return;
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        callback(new FormData(form), form);
    });
}

attachHandler("signup-form", (formData, form) => {
    const users = readUsers();
    const email = String(formData.get("signup-email") || "").trim().toLowerCase();
    const existing = users.find((user) => user.email === email);
    if (existing) {
        setFormMessage(form, "Account already exists. Please login.", true);
        return;
    }

    const newUser = {
        fullName: String(formData.get("full-name") || "").trim(),
        email,
        role: String(formData.get("role") || "user"),
        password: String(formData.get("signup-password") || ""),
    };
    users.push(newUser);
    saveUsers(users);
    localStorage.setItem(SESSION_KEY, JSON.stringify(newUser));
    localStorage.setItem(CONSENT_KEY, "pending");
    localStorage.setItem(LOGGED_IN_KEY, "true");
    setFormMessage(form, "Account created. Redirecting...");
    setTimeout(() => {
        window.location.href = "consent.html";
    }, 500);
});

attachHandler("login-form", (formData, form) => {
    const email = String(formData.get("login-email") || "").trim().toLowerCase();
    const password = String(formData.get("login-password") || "");
    const user = readUsers().find((item) => item.email === email && item.password === password);
    if (!user) {
        setFormMessage(form, "Invalid credentials.", true);
        return;
    }

    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    localStorage.setItem(CONSENT_KEY, localStorage.getItem(CONSENT_KEY) || "pending");
    localStorage.setItem(LOGGED_IN_KEY, "true");
    window.location.href = "consent.html";
});

attachHandler("forgot-form", (formData, form) => {
    const email = String(formData.get("forgot-email") || "").trim().toLowerCase();
    const password = String(formData.get("forgot-password") || "");
    const confirm = String(formData.get("forgot-password-confirm") || "");
    if (!email || !password) {
        setFormMessage(form, "Provide an email and new password.", true);
        return;
    }
    if (password !== confirm) {
        setFormMessage(form, "Passwords do not match.", true);
        return;
    }
    const users = readUsers();
    const idx = users.findIndex(u => u.email === email);
    if (idx === -1) {
        setFormMessage(form, "No account found for that email.", true);
        return;
    }
    users[idx].password = password;
    saveUsers(users);
    setFormMessage(form, "Password reset. Redirecting to login...");
    setTimeout(() => { window.location.href = "login.html"; }, 900);
});

function getHistory() {
    return safeParse(localStorage.getItem(PREDICTION_HISTORY_KEY), []);
}

function getRecommendation(label) {
    if (label === "Stress") return "Relaxation tip: Try a 10-minute walk, stretch, and reduce screen time for a while.";
    if (label === "Anxiety") return "Breathing exercise: Inhale for 4 seconds, hold for 4, exhale for 6. Repeat for 5 cycles.";
    if (label === "Depression") return "Talk to someone you trust today and seek professional support if low mood continues.";
    if (label === "Normal") return "Maintain routine: keep healthy sleep, hydration, and regular social connection.";
    return "Run analysis to receive a recommendation.";
}

function getRiskLevel(label, confidence) {
    if (label === "Depression" && confidence >= 0.7) return "High";
    if ((label === "Stress" || label === "Anxiety") && confidence >= 0.75) return "High";
    if (label === "Normal") return "Low";
    return "Medium";
}

function getEmoji(label) {
    if (label === "Normal") return "😊";
    if (label === "Stress") return "😟";
    if (label === "Anxiety") return "😰";
    if (label === "Depression") return "😔";
    return "🙂";
}

function getHumanMoodMessage(moodKey) {
    if (moodKey === "good") return "That's great to hear! Keep taking care of yourself 🌿";
    if (moodKey === "okay") return "It's okay to have neutral days. Let's keep going 💛";
    if (moodKey === "stressed") return "You seem stressed. Let's slow down together 🌿";
    if (moodKey === "sad") return "I'm really sorry you're feeling this way 💙 You're not alone.";
    return "You’re welcome here 💛";
}

function getHumanMessage(label, confidence) {
    const pct = (Number(confidence || 0) * 100).toFixed(0);
    if (label === "Normal") return `You seem emotionally balanced 😊 (confidence ${pct}%)`;
    if (label === "Stress") return `We detected mild stress 💛 (confidence ${pct}%)`;
    if (label === "Anxiety") return `You might be feeling anxious 😟 (confidence ${pct}%)`;
    if (label === "Depression") return `You might be feeling low 😔 (confidence ${pct}%)`;
    return `Thanks for sharing. We’re here with you. (confidence ${pct}%)`;
}

function applyMoodLighting(label) {
    document.body.classList.remove("mood-normal", "mood-stress", "mood-anxiety", "mood-depression");
    if (label === "Normal") document.body.classList.add("mood-normal");
    else if (label === "Stress") document.body.classList.add("mood-stress");
    else if (label === "Anxiety") document.body.classList.add("mood-anxiety");
    else if (label === "Depression") document.body.classList.add("mood-depression");
}

function applyWelcomeMood(moodKey) {
    document.body.classList.remove("mood-good", "mood-okay", "mood-stressed", "mood-sad");
    if (moodKey === "good") document.body.classList.add("mood-good");
    else if (moodKey === "okay") document.body.classList.add("mood-okay");
    else if (moodKey === "stressed") document.body.classList.add("mood-stressed");
    else if (moodKey === "sad") document.body.classList.add("mood-sad");
}

function handleLandingMoodSelection(moodKey) {
    localStorage.setItem(WELCOME_MOOD_KEY, moodKey);
    applyWelcomeMood(moodKey);

    const card = document.getElementById("welcomeMessageCard");
const text = document.getElementById("welcomeMessageText");

if (card && text) {
    card.style.display = "block";
    text.textContent = getHumanMoodMessage(moodKey);
}
    // Gentle next steps
    if (moodKey === "good") {
        getDailyQuote();
    }
    if (moodKey === "stressed" || moodKey === "sad") {
        const w = document.getElementById("mmChatWidget");
        if (w) w.classList.add("open");
    }
}

async function analyze() {

    const actions = document.getElementById("whatYouCanDo");
if (actions) actions.style.display = "block";

    const textEl = document.getElementById("inputText");
    const fileInputEl = document.getElementById("jsonFileInput");
    const resultEl = document.getElementById("result");
    const resultCard = document.getElementById("resultCard");
    const loadingRow = document.getElementById("loadingRow");
    if (!textEl || !resultEl || !fileInputEl || !resultCard || !loadingRow) return;

    const text = textEl.value.trim();
    const file = fileInputEl.files && fileInputEl.files[0] ? fileInputEl.files[0] : null;
    if (!text && !file) {
        resultCard.style.display = "block";
        loadingRow.style.display = "none";
        resultEl.textContent = "Please provide text or upload a JSON file.";
        return;
    }

    resultCard.style.display = "block";
    loadingRow.style.display = "inline-flex";
    resultEl.textContent = "";
    try {
        let data;
        let sourceLabel = "Typed text";
        let itemsAnalyzed = 1;
        if (file) {
            const formData = new FormData();
            formData.append("file", file);
            const uploadResponse = await fetch(`${API_BASE}/upload-data`, {
                method: "POST",
                body: formData,
            });
            if (!uploadResponse.ok) {
                const details = await readApiError(uploadResponse, "File upload failed");
                throw new Error(details || "File upload failed");
            }
            const uploadData = await uploadResponse.json();
            data = uploadData.prediction;
            sourceLabel = "Uploaded JSON";
            itemsAnalyzed = Number(uploadData.extracted_text_count || 1);
        } else {
            const response = await fetch(`${API_BASE}/analyze`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text }),
            });
            if (!response.ok) {
                const details = await readApiError(response, "Prediction failed");
                throw new Error(details || "Prediction failed");
            }
            data = await response.json();
        }

        const prediction = buildPrediction(data, sourceLabel, itemsAnalyzed);
        loadingRow.style.display = "none";
        renderPrediction(resultEl, prediction, sourceLabel, itemsAnalyzed);
        storePrediction(prediction);
    } catch (error) {
        loadingRow.style.display = "none";
        resultEl.textContent = `Unable to analyze data. ${getApiFailureMessage(error, "Please try again.")}`;
    }
}

window.analyze = analyze;

function buildPrediction(data, sourceLabel, itemCount) {
    const confidence = Number(data.confidence || 0);
    return {
        label: data.label,
        confidence,
        risk: getRiskLevel(data.label, confidence),
        timestamp: new Date().toISOString(),
        recommendation: getRecommendation(data.label),
        source: sourceLabel,
        itemsAnalyzed: itemCount,
    };
}

function storePrediction(prediction) {
    localStorage.setItem(LAST_PREDICTION_KEY, JSON.stringify(prediction));
    applyMoodLighting(prediction.label);
    const history = getHistory();
    history.push(prediction);
    localStorage.setItem(PREDICTION_HISTORY_KEY, JSON.stringify(history.slice(-14)));
}

function renderPrediction(resultEl, prediction, sourceLabel, itemCount) {
    const sourceText = sourceLabel
        ? `\nSource: ${sourceLabel}${itemCount != null ? ` (${itemCount} item${itemCount === 1 ? "" : "s"})` : ""}`
        : "";
    resultEl.textContent =
        `${getEmoji(prediction.label)} ${prediction.label} Detected\n` +
        `Confidence: ${(prediction.confidence * 100).toFixed(1)}%\n\n` +
        `Suggestion:\n${prediction.recommendation}${sourceText}`;
}

async function analyzeSocialAccount() {
    const platformEl = document.getElementById("socialPlatform");
    const handleEl = document.getElementById("socialHandle");
    const tokenEl = document.getElementById("socialToken");
    const limitEl = document.getElementById("socialLimit");
    const statusEl = document.getElementById("socialStatus");
    const resultEl = document.getElementById("result");
    const resultCard = document.getElementById("resultCard");
    const loadingRow = document.getElementById("loadingRow");
    // `socialLimit` and `socialToken` are optional in the UI; don't abort if missing.
    if (!platformEl || !handleEl || !statusEl || !resultEl || !resultCard || !loadingRow) return;

    const platform = String(platformEl.value || "reddit").trim().toLowerCase();
    const username = String(handleEl.value || "").trim().replace(/^@+/, "");
    const accessToken = String(tokenEl.value || "").trim();
    const limit = limitEl ? Math.max(1, Math.min(100, Number(limitEl.value || 20))) : 20;

    if (!username) {
        statusEl.textContent = "Enter a Reddit username or X handle first.";
        return;
    }
    if (platform === "x" && !accessToken) {
        statusEl.textContent = "X analysis needs a bearer token. Paste one in or switch to Reddit.";
        return;
    }

    resultCard.style.display = "block";
    loadingRow.style.display = "inline-flex";
    resultEl.textContent = "";
    statusEl.textContent = `Fetching ${platform === "reddit" ? "Reddit" : "X"} activity...`;

    try {
        const response = await fetch(`${API_BASE}/social/analyze-account`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                platform,
                username,
                access_token: accessToken || null,
                limit,
            }),
        });

        if (!response.ok) {
            const details = await readApiError(response, "Social analysis failed");
            throw new Error(details || "Social analysis failed");
        }

        const payload = await response.json();
        const predictionData = payload.prediction || payload;
        const sourceLabel = `${payload.platform === "reddit" ? "Reddit" : "X"} account @${payload.username}`;
        const prediction = buildPrediction(predictionData, sourceLabel, payload.items_analyzed || limit);

        loadingRow.style.display = "none";
        renderPrediction(resultEl, prediction, sourceLabel, payload.items_analyzed || limit);
        storePrediction(prediction);
        statusEl.textContent = `Fetched ${payload.items_analyzed || 0} ${payload.platform === "reddit" ? "Reddit posts/comments" : "X posts"} and scored the emotional tone.`;
    } catch (error) {
        loadingRow.style.display = "none";
        const friendlyMessage = getApiFailureMessage(error, "Please try again.");
        statusEl.textContent = `Unable to fetch account activity. ${friendlyMessage}`;
        resultEl.textContent = statusEl.textContent;
    }
}

window.analyzeSocialAccount = analyzeSocialAccount;

function initDashboard() {
    const status = document.getElementById("statusValue");
    const confidence = document.getElementById("confidenceValue");
    const risk = document.getElementById("riskValue");
    const updated = document.getElementById("updatedValue");
    const recommendation = document.getElementById("recommendationValue");
    const summaryStatus = document.getElementById("summaryStatus");
    const summaryConfidence = document.getElementById("summaryConfidence");
    const summaryRisk = document.getElementById("summaryRisk");
    const insightSentiment = document.getElementById("insightSentiment");
    const insightActivity = document.getElementById("insightActivity");
    const insightSleep = document.getElementById("insightSleep");
    const moodCanvas = document.getElementById("dashboardMoodChart");
    const sentimentCanvas = document.getElementById("dashboardSentimentChart");
    const quoteEl = document.getElementById("dailyQuote");
    if (!status || !confidence || !risk || !updated) return;

    const latest = safeParse(localStorage.getItem(LAST_PREDICTION_KEY), null);
    if (!latest) {
        status.textContent = "No recent analysis";
        confidence.textContent = "--";
        risk.textContent = "Unknown";
        updated.textContent = "Run detection first";
        if (recommendation) recommendation.textContent = "Run an analysis to receive personalized guidance.";
        if (summaryStatus) summaryStatus.textContent = "--";
        if (summaryConfidence) summaryConfidence.textContent = "--";
        if (summaryRisk) summaryRisk.textContent = "--";
        return;
    }

    applyMoodLighting(latest.label);
    status.textContent = latest.label;
    confidence.textContent = `${(Number(latest.confidence || 0) * 100).toFixed(1)}%`;
    risk.textContent = latest.risk || getRiskLevel(latest.label, Number(latest.confidence || 0));
    updated.textContent = new Date(latest.timestamp).toLocaleString();
    if (recommendation) recommendation.textContent = latest.recommendation || getRecommendation(latest.label);

    if (summaryStatus) summaryStatus.textContent = getHumanMessage(latest.label, latest.confidence);
    if (summaryConfidence) summaryConfidence.textContent = `${(Number(latest.confidence || 0) * 100).toFixed(1)}%`;
    if (summaryRisk) summaryRisk.textContent = latest.risk;

    const history = getHistory().slice(-7);
    const moodLabels = history.length ? history.map((_, i) => `Day ${i + 1}`) : ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "Day 7"];
    const moodScores = history.length ? history.map((item) => moodScore(item.label)) : [72, 70, 68, 66, 64, 63, 62];

    const counts = { Normal: 0, Stress: 0, Anxiety: 0, Depression: 0 };
    history.forEach((item) => {
        if (counts[item.label] !== undefined) counts[item.label] += 1;
    });

    if (insightSentiment) insightSentiment.textContent = history.length ? (moodScores[moodScores.length - 1] >= moodScores[0] ? "Improving" : "Declining") : "Stable";
    if (insightActivity) insightActivity.textContent = "Balanced";
    if (insightSleep) insightSleep.textContent = latest.risk === "High" ? "Needs attention" : "Healthy";

    if (window.Chart && moodCanvas) {
        new Chart(moodCanvas, {
            type: "line",
            data: {
                labels: moodLabels,
                datasets: [
                    {
                        label: "Mood Trend",
                        data: moodScores,
                        borderColor: "#6ec6c4",
                        backgroundColor: "rgba(110, 198, 196, 0.18)",
                        tension: 0.35,
                        fill: true,
                    },
                ],
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { display: false },
                },
                scales: {
                    y: { min: 0, max: 100, grid: { color: "rgba(44, 62, 80, 0.08)" }, ticks: { color: "#6c7a89" } },
                    x: { grid: { color: "rgba(44, 62, 80, 0.06)" }, ticks: { color: "#6c7a89" } },
                },
            },
        });
    }

    if (window.Chart && sentimentCanvas) {
        new Chart(sentimentCanvas, {
            type: "bar",
            data: {
                labels: ["Normal", "Stress", "Anxiety", "Depression"],
                datasets: [
                    {
                        label: "Count",
                        data: [counts.Normal, counts.Stress, counts.Anxiety, counts.Depression],
                        backgroundColor: [
                            "rgba(65, 184, 131, 0.35)",
                            "rgba(240, 197, 107, 0.45)",
                            "rgba(184, 164, 255, 0.45)",
                            "rgba(224, 122, 146, 0.45)",
                        ],
                        borderColor: [
                            "rgba(65, 184, 131, 0.65)",
                            "rgba(240, 197, 107, 0.65)",
                            "rgba(184, 164, 255, 0.65)",
                            "rgba(224, 122, 146, 0.65)",
                        ],
                        borderWidth: 1,
                        borderRadius: 10,
                    },
                ],
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { display: false },
                },
                scales: {
                    y: { beginAtZero: true, grid: { color: "rgba(44, 62, 80, 0.08)" }, ticks: { color: "#6c7a89" } },
                    x: { grid: { display: false }, ticks: { color: "#6c7a89" } },
                },
            },
        });
    }

    if (quoteEl) {
        quoteEl.textContent = getDailyQuote();
    }
}

function moodScore(label) {
    if (label === "Depression") return 20;
    if (label === "Anxiety") return 45;
    if (label === "Stress") return 60;
    return 85;
}

function initInsights() {
    const trendSummary = document.getElementById("trendSummary");
    const riskTrend = document.getElementById("riskTrend");
    const accuracyValue = document.getElementById("accuracyValue");
    const weeklyAnalysis = document.getElementById("weeklyAnalysis");
    const chartCanvas = document.getElementById("weeklyChart");
    if (!trendSummary || !riskTrend || !accuracyValue || !chartCanvas) return;

    const history = getHistory().slice(-7);
    const labels = history.length ? history.map((_, index) => `Day ${index + 1}`) : ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "Day 7"];
    const scores = history.length ? history.map((item) => moodScore(item.label)) : [72, 70, 68, 66, 64, 63, 62];
    const latest = history[history.length - 1];

    if (latest) {
        trendSummary.textContent = `Weekly Mood: ${latest.label}`;
        riskTrend.textContent = `Risk Trend: ${latest.risk}`;
    }
    if (weeklyAnalysis) {
        const riskCount = history.filter((item) => item.risk === "High").length;
        weeklyAnalysis.textContent = riskCount > 2 ? "Needs attention" : "Mostly stable";
    }

    fetch(`${API_BASE}/model-info`)
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error("No response"))))
        .then((data) => {
            if (typeof data.accuracy === "number") {
                accuracyValue.textContent = `${(data.accuracy * 100).toFixed(1)}%`;
            } else {
                accuracyValue.textContent = "N/A";
            }
        })
        .catch(() => {
            accuracyValue.textContent = "N/A";
        });

    if (window.Chart) {
        new Chart(chartCanvas, {
            type: "line",
            data: {
                labels,
                datasets: [{
                    label: "Mood Score",
                    data: scores,
                    borderColor: "#8f7dff",
                    backgroundColor: "rgba(143,125,255,0.2)",
                    tension: 0.35,
                    fill: true,
                }],
            },
            options: {
                responsive: true,
                scales: {
                    y: {
                        min: 0,
                        max: 100,
                    },
                },
            },
        });
    }
}

function initConsent() {
    const acceptBtn = document.getElementById("consentAcceptBtn");
    const statusEl = document.getElementById("consentStatus");
    if (!acceptBtn || !statusEl) return;
    acceptBtn.addEventListener("click", () => {
        localStorage.setItem(CONSENT_KEY, "accepted");
        localStorage.setItem(LOGGED_IN_KEY, "true");
        statusEl.textContent = "Consent saved. Redirecting to dashboard...";
        setTimeout(() => {
            window.location.href = "dashboard.html";
        }, 500);
    });
}

function initSupport() {
    const recommendationEl = document.getElementById("supportRecommendation");

    const latest = safeParse(localStorage.getItem(LAST_PREDICTION_KEY), null);
    if (recommendationEl) {
        recommendationEl.textContent = latest ? (latest.recommendation || getRecommendation(latest.label)) : "Run analysis to view recommendation.";
    }
}

function initUserInfo() {
    const nameEl = document.getElementById("userInfoName");
    const emailEl = document.getElementById("userInfoEmail");
    const roleEl = document.getElementById("userInfoRole");
    if (!nameEl || !emailEl || !roleEl) return;

    const session = safeParse(localStorage.getItem(SESSION_KEY), null);
    if (!session) {
        nameEl.textContent = "Not logged in";
        emailEl.textContent = "--";
        roleEl.textContent = "--";
        return;
    }

    nameEl.textContent = String(session.fullName || "User");
    emailEl.textContent = String(session.email || "--");
    roleEl.textContent = String(session.role || "user");
}

function initMoodTracker() {
    const moodBtnHappy = document.getElementById("moodBtnHappy");
    const moodBtnNeutral = document.getElementById("moodBtnNeutral");
    const moodBtnStress = document.getElementById("moodBtnStress");
    const moodBtnSad = document.getElementById("moodBtnSad");
    const saveBtn = document.getElementById("saveMoodBtn");
    const moodStatus = document.getElementById("moodStatus");
    const moodChart = document.getElementById("moodTrackerChart");
    if (!saveBtn || !moodStatus) return;

    const moods = safeParse(localStorage.getItem(MOOD_TRACKER_KEY), []);
    let selectedMood = null;
    if (moods.length) {
        const latest = moods[moods.length - 1];
        moodStatus.textContent = `Last mood: ${latest.value} (${new Date(latest.date).toLocaleDateString()})`;
    }

    const selectMood = (value) => {
        selectedMood = value;
        moodStatus.textContent = `Selected mood: ${value}`;
    };

    if (moodBtnHappy) moodBtnHappy.addEventListener("click", () => selectMood("😊"));
    if (moodBtnNeutral) moodBtnNeutral.addEventListener("click", () => selectMood("😐"));
    if (moodBtnStress) moodBtnStress.addEventListener("click", () => selectMood("😟"));
    if (moodBtnSad) moodBtnSad.addEventListener("click", () => selectMood("😔"));

saveBtn.addEventListener("click", () => {
    if (!selectedMood) {
        moodStatus.textContent = "Please select a mood.";
        return;
    }

    const today = new Date().toISOString().split("T")[0];

    let moods = safeParse(localStorage.getItem(MOOD_TRACKER_KEY), []);

    // remove today's entry
    moods = moods.filter(m => m.date.split("T")[0] !== today);

    moods.push({
        value: selectedMood,
        date: new Date().toISOString()
    });

    localStorage.setItem(MOOD_TRACKER_KEY, JSON.stringify(moods.slice(-14)));

    moodStatus.textContent = "Mood saved ✅";

    renderMoodTrackerChart();
});

    function renderMoodTrackerChart() {
        if (!window.Chart || !moodChart) return;
        const last7 = moods.slice(-7);
        const labels = last7.map((_, idx) => `Day ${idx + 1}`);
        const map = { "😊": 90, "😐": 70, "😟": 45, "😔": 25 };
        const values = last7.map((m) => map[m.value] ?? 60);
        if (window.moodChartInstance) {
    window.moodChartInstance.destroy();
}
        window.moodChartInstance = new Chart(moodChart, {
            type: "line",
            data: {
                labels: labels.length ? labels : ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "Day 7"],
                datasets: [
                    {
                        label: "Mood",
                        data: values.length ? values : [80, 75, 70, 72, 68, 74, 76],
                        borderColor: "#6ec6c4",
                        backgroundColor: "rgba(110, 198, 196, 0.16)",
                        tension: 0.35,
                        fill: true,
                    },
                ],
            },
            options: {
                responsive: true,
                plugins: { legend: { display: false } },
                scales: {
                    y: { min: 0, max: 100, grid: { color: "rgba(44, 62, 80, 0.08)" }, ticks: { color: "#6c7a89" } },
                    x: { grid: { display: false }, ticks: { color: "#6c7a89" } },
                },
            },
        });
    }

    renderMoodTrackerChart();
}

function getDailyQuote() {
    const quotes = [
        "You are stronger than you think.",
        "Small steps still move you forward.",
        "Your feelings are valid. Take a gentle breath.",
        "Progress, not perfection.",
        "You deserve support and kindness—especially from yourself.",
        "This moment will pass. Stay present and breathe.",
        "Rest is productive. Give yourself permission to pause.",
        "You are not alone. Reach out if you need to.",
    ];
    const todayKey = new Date().toISOString().slice(0, 10);
    const cached = safeParse(localStorage.getItem(QUOTE_KEY), null);
    if (cached && cached.date === todayKey && cached.text) return cached.text;
    const idx = Math.abs(Number(String(todayKey).replaceAll("-", ""))) % quotes.length;
    const pick = quotes[idx];
    localStorage.setItem(QUOTE_KEY, JSON.stringify({ date: todayKey, text: pick }));
    return pick;
}

function initChatWidget() {
    if (document.getElementById("mmChatWidget")) return;
    const widget = document.createElement("div");
    widget.className = "chat-widget";
    widget.id = "mmChatWidget";
    widget.innerHTML = `
        <button class="chat-toggle" type="button" id="mmChatToggle">
            <span>MindMate Chat</span>
            <span style="color: var(--muted); font-weight: 600;">Help</span>
        </button>
        <div class="chat-panel" id="mmChatPanel">
            <div class="chat-header">
                <strong>Support Chat</strong>
                <span>Simple tips based on keywords (sad/stress/anxiety)</span>
            </div>
            <div class="chat-messages" id="mmChatMessages">
                <div class="chat-bubble bot">Hi. Tell me how you're feeling (e.g., sad, stress, anxiety).</div>
            </div>
            <div style="padding: 0 1rem 0.6rem; display:flex; gap:0.5rem; flex-wrap:wrap;">
                <button class="pill ghost" type="button" id="mmQuickSad">I feel sad</button>
                <button class="pill ghost" type="button" id="mmQuickHelp">I need help</button>
                <button class="pill ghost" type="button" id="mmQuickStress">I'm stressed</button>
            </div>
            <div class="chat-input-row">
                <input id="mmChatInput" type="text" placeholder="Type here..." />
                <button class="pill primary chat-send" id="mmChatSend" type="button">Send</button>
            </div>
        </div>
    `;
    document.body.appendChild(widget);

    const toggle = document.getElementById("mmChatToggle");
    const panel = document.getElementById("mmChatPanel");
    const input = document.getElementById("mmChatInput");
    const send = document.getElementById("mmChatSend");
    const messages = document.getElementById("mmChatMessages");
    const quickSad = document.getElementById("mmQuickSad");
    const quickHelp = document.getElementById("mmQuickHelp");
    const quickStress = document.getElementById("mmQuickStress");

    const respond = (text) => {
        const t = text.toLowerCase();
        if (t.includes("sad") || t.includes("down") || t.includes("hopeless")) {
            return "I'm here for you. If you can, reach out to someone you trust. Try one small step: drink water, sit comfortably, and take 3 slow breaths.";
        }
        if (t.includes("stress") || t.includes("overwhelm")) {
            return "Stress tip: inhale 4s, hold 4s, exhale 6s. Repeat 5 times. Then list 1 task you can do in 5 minutes.";
        }
        if (t.includes("anxiety") || t.includes("panic") || t.includes("worry")) {
            return "Anxiety tip: try grounding—name 5 things you see, 4 you feel, 3 you hear, 2 you smell, 1 you taste. You're safe in this moment.";
        }
        return "Thank you for sharing. Try a gentle reset: stretch your shoulders, unclench your jaw, and take a slow breath. If you want, type: sad / stress / anxiety.";
    };

    const pushBubble = (content, who) => {
        const div = document.createElement("div");
        div.className = `chat-bubble ${who}`;
        div.textContent = content;
        messages.appendChild(div);
        messages.scrollTop = messages.scrollHeight;
    };

    toggle.addEventListener("click", () => {
        widget.classList.toggle("open");
        if (widget.classList.contains("open")) input.focus();
    });

    const onSend = () => {
        const text = String(input.value || "").trim();
        if (!text) return;
        pushBubble(text, "user");
        pushBubble(respond(text), "bot");
        input.value = "";
    };

    send.addEventListener("click", onSend);
    input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") onSend();
    });

    if (quickSad) quickSad.addEventListener("click", () => { input.value = "I feel sad"; onSend(); });
    if (quickHelp) quickHelp.addEventListener("click", () => { input.value = "I need help"; onSend(); });
    if (quickStress) quickStress.addEventListener("click", () => { input.value = "I'm stressed"; onSend(); });
}

function initHelpFab() {
    if (document.getElementById("mmHelpFab")) return;
    const wrap = document.createElement("div");
    wrap.className = "help-fab";
    wrap.id = "mmHelpFab";
    wrap.innerHTML = `
        <button type="button" id="mmHelpToggle">💬 Need help?</button>
        <div class="help-menu" id="mmHelpMenu">
            <button type="button" id="mmHelpChat">Talk to chatbot</button>
            <a href="support.html">View support tips</a>
            <button type="button" id="mmHelpEmergency">Emergency help</button>
        </div>
    `;
    document.body.appendChild(wrap);
    const toggle = document.getElementById("mmHelpToggle");
    const chat = document.getElementById("mmHelpChat");
    const emergency = document.getElementById("mmHelpEmergency");
    toggle.addEventListener("click", () => wrap.classList.toggle("open"));
    chat.addEventListener("click", () => {
        wrap.classList.remove("open");
        const w = document.getElementById("mmChatWidget");
        if (w) w.classList.add("open");
    });
    emergency.addEventListener("click", () => {
        wrap.classList.remove("open");
        alert("If you are in immediate danger, call your local emergency number now. You can also open the Support page for more options.");
    });
}

function enforceConsentGuard() {
    const needsGuard = ["dashboard.html", "detect.html", "insights.html", "support.html"];
    const currentPage = window.location.pathname.split("/").pop() || "";
    if (!needsGuard.includes(currentPage)) return;

    const isLoggedIn = localStorage.getItem(LOGGED_IN_KEY) === "true";
    const session = safeParse(localStorage.getItem(SESSION_KEY), null);
    const consent = localStorage.getItem(CONSENT_KEY);
    const users = readUsers();
    const isKnownUser = !!(session && session.email && users.some((u) => u.email === session.email));
    if (!isLoggedIn || !session || !isKnownUser) {
        window.location.href = "login.html";
        return;
    }
    if (consent !== "accepted") {
        window.location.href = "consent.html";
    }
}

enforceConsentGuard();
initConsent();
initDashboard();
initInsights();
initSupport();
initUserInfo();
initMoodTracker();
initChatWidget();
initHelpFab();

// Landing mood behavior (index page)
window.setWelcomeMood = (raw) => {
    const v = String(raw || "");
    if (v.includes("Good")) handleLandingMoodSelection("good");
    else if (v.includes("Okay")) handleLandingMoodSelection("okay");
    else if (v.includes("Stressed")) handleLandingMoodSelection("stressed");
    else if (v.includes("Sad")) handleLandingMoodSelection("sad");
};

const storedWelcome = localStorage.getItem(WELCOME_MOOD_KEY);
if (storedWelcome) applyWelcomeMood(storedWelcome);







function initRoleUI() {
    const session = safeParse(localStorage.getItem(SESSION_KEY), null);
    if (!session) return;

    if (session.role === "care_provider") {
        const el = document.createElement("div");
        el.className = "card";
        el.innerHTML = `
            <h2>Care Provider Panel</h2>
            <p>View user trends and risk insights.</p>
        `;
        document.querySelector("main")?.prepend(el);
    }
}

initRoleUI();



