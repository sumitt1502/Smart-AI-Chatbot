// Authentication elements
const authScreen = document.getElementById("auth-screen");
const authForm = document.getElementById("auth-form");
const authUsername = document.getElementById("auth-username");
const authEmail = document.getElementById("auth-email");
const authPassword = document.getElementById("auth-password");
const authSubmit = document.getElementById("auth-submit");
const authSubtitle = document.getElementById("auth-subtitle");
const authMessage = document.getElementById("auth-message");
const authSwitchText = document.getElementById("auth-switch-text");
const authSwitchBtn = document.getElementById("auth-switch-btn");
const usernameField = document.getElementById("username-field");

let authMode = "login";
let authToken = localStorage.getItem("smartAIAuthToken");
let loggedInUser = JSON.parse(
    localStorage.getItem("smartAILoggedInUser") || "null"
);

// Profile and Logout elements
const profileIcon = document.getElementById("profile-icon");
const profileUsername = document.getElementById("profile-username");
const profileEmail = document.getElementById("profile-email");
const logoutBtn = document.getElementById("logout-btn");

const API_BASE_URL = "http://127.0.0.1:8000";

// Common API request helper
async function apiRequest(endpoint, options = {}) {
    const headers = {
        ...(options.headers || {})
    };

    if (authToken) {
        headers["Authorization"] = `Bearer ${authToken}`;
    }

    if (options.body) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(
        `${API_BASE_URL}${endpoint}`,
        {
            ...options,
            headers
        }
    );

    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
        handleSessionExpired();
        throw new Error("Session expired. Please login again.");
    }

    if (!response.ok) {
        throw new Error(data.detail || "API request failed.");
    }

    return data;
}

// Show logged-in user's information
function updateUserProfile() {
    if (loggedInUser) {
        if (profileIcon) {
            profileIcon.textContent = (loggedInUser.username || "U").charAt(0).toUpperCase();
        }
        if (profileUsername) {
            profileUsername.textContent = loggedInUser.username || "User";
        }
        if (profileEmail) {
            profileEmail.textContent = loggedInUser.email || "";
        }
    }
}

// Clear session and present login screen
function handleSessionExpired() {
    localStorage.removeItem("smartAIAuthToken");
    localStorage.removeItem("smartAILoggedInUser");

    authToken = null;
    loggedInUser = null;

    authForm.reset();
    authMode = "login";

    authSubtitle.textContent = "Session expired. Please login again.";
    authSubmit.textContent = "Login";
    authSwitchText.textContent = "Don't have an account?";
    authSwitchBtn.textContent = "Sign up";
    usernameField.style.display = "none";
    authUsername.required = false;
    authMessage.style.color = "#fca5a5";
    authMessage.textContent = "Your session has expired.";

    authScreen.style.display = "flex";
}

// Logout user
logoutBtn.addEventListener("click", () => {
    const confirmLogout = confirm("Are you sure you want to logout?");

    if (!confirmLogout) return;

    localStorage.removeItem("smartAIAuthToken");
    localStorage.removeItem("smartAILoggedInUser");

    authToken = null;
    loggedInUser = null;

    authForm.reset();
    authMode = "login";

    authSubtitle.textContent = "Login to continue";
    authSubmit.textContent = "Login";
    authSwitchText.textContent = "Don't have an account?";
    authSwitchBtn.textContent = "Sign up";
    usernameField.style.display = "none";
    authUsername.required = false;
    authMessage.textContent = "";

    authScreen.style.display = "flex";
});

// Update profile on initial script execution
updateUserProfile();

// Switch between Login and Signup modes
authSwitchBtn.addEventListener("click", () => {
    authMessage.textContent = "";

    if (authMode === "login") {
        authMode = "signup";
        authSubtitle.textContent = "Create your account";
        authSubmit.textContent = "Sign Up";
        authSwitchText.textContent = "Already have an account?";
        authSwitchBtn.textContent = "Login";
        usernameField.style.display = "block";
        authUsername.required = true;
    } else {
        authMode = "login";
        authSubtitle.textContent = "Login to continue";
        authSubmit.textContent = "Login";
        authSwitchText.textContent = "Don't have an account?";
        authSwitchBtn.textContent = "Sign up";
        usernameField.style.display = "none";
        authUsername.required = false;
    }
});

// Handle Authentication Form Submit
authForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    authMessage.textContent = "";
    authSubmit.disabled = true;
    authSubmit.textContent = "Please wait...";

    const email = authEmail.value.trim();
    const password = authPassword.value;

    try {
        let response;

        if (authMode === "signup") {
            const username = authUsername.value.trim();

            response = await fetch(`${API_BASE_URL}/signup`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    username: username,
                    email: email,
                    password: password
                })
            });
        } else {
            response = await fetch(`${API_BASE_URL}/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email: email,
                    password: password
                })
            });
        }

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.detail || "Something went wrong. Please try again."
            );
        }

        if (authMode === "signup") {
            authMessage.style.color = "#86efac";
            authMessage.textContent = "Account created! Please login.";

            authMode = "login";
            authSubtitle.textContent = "Login to continue";
            authSubmit.textContent = "Login";
            authSwitchText.textContent = "Don't have an account?";
            authSwitchBtn.textContent = "Sign up";
            usernameField.style.display = "none";
            authUsername.required = false;
            authPassword.value = "";
        } else {
            authToken = data.access_token;
            loggedInUser = data.user;

            localStorage.setItem("smartAIAuthToken", authToken);
            localStorage.setItem(
                "smartAILoggedInUser",
                JSON.stringify(loggedInUser)
            );

            updateUserProfile();

            authMessage.style.color = "#86efac";
            authMessage.textContent = "Login successful!";
            authScreen.style.display = "none";

            // Sync database chat history
            await syncDatabaseHistory();
            // Load SQL learning progress
            await loadSqlProgress();
        }
    } catch (error) {
        authMessage.style.color = "#fca5a5";
        authMessage.textContent =
            error.message === "Failed to fetch"
                ? "Unable to connect to server. Check if FastAPI is running."
                : error.message;
    } finally {
        authSubmit.disabled = false;
        authSubmit.textContent =
            authMode === "signup" ? "Sign Up" : "Login";
    }
});


const chatBox = document.getElementById("chat-box");
const input = document.getElementById("question");
const sendBtn = document.getElementById("send-btn");
const chatForm = document.getElementById("chat-form");
const welcomeScreen = document.getElementById("welcome-screen");
const historyList = document.getElementById("chat-history-list");
const sidebar = document.getElementById("sidebar");

const STORAGE_KEY = "smartAIConversations";
const ACTIVE_CHAT_KEY = "smartAIActiveChat";

// Unique ID generator
function createId() {
    return Date.now().toString() + Math.random().toString(36).slice(2, 7);
}

// Load local conversations
function loadConversations() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (Array.isArray(saved)) {
            return saved;
        }
    } catch (error) {
        console.error("Could not load conversations:", error);
    }

    return [];
}

let conversations = loadConversations();
let activeChatId = localStorage.getItem(ACTIVE_CHAT_KEY);

function getActiveChat() {
    return conversations.find(c => c.id === activeChatId) || null;
}

// Save conversations locally
function saveConversations() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
        if (activeChatId) {
            localStorage.setItem(ACTIVE_CHAT_KEY, activeChatId);
        } else {
            localStorage.removeItem(ACTIVE_CHAT_KEY);
        }
    } catch (error) {
        console.error("Could not save chats:", error);
    }
}

// Sync conversations and messages with backend
async function syncDatabaseHistory() {
    if (!authToken) return;

    try {
        // Fetch all conversations from backend
        const data = await apiRequest("/conversations");

        const serverConversations = await Promise.all(
            (data.conversations || []).map(async (conversation) => {

                // Fetch messages for each conversation
                const historyData = await apiRequest(
                    `/chat/history?conversation_id=${conversation.id}&limit=50`
                );

                const messages = (historyData.history || []).map(message => ({
                    role: message.role,
                    text: message.content
                }));

                return {
                    id: String(conversation.id),
                    serverId: conversation.id,
                    title: conversation.title,
                    messages: messages,
                    updatedAt: Date.parse(conversation.updated_at) || Date.now()
                };
            })
        );

        // Preserve old local-only conversations
        const localOnlyConversations = conversations.filter(
            chat => !chat.serverId
        );

        conversations = [
            ...serverConversations,
            ...localOnlyConversations
        ];

        // Restore active conversation
        const activeExists = conversations.some(
            chat => chat.id === activeChatId
        );

        if (!activeExists) {
            activeChatId = serverConversations.length
                ? serverConversations[0].id
                : null;
        }

        saveConversations();
        renderChat();
        renderHistory();

        console.log("Database conversations synced successfully!");

    } catch (error) {
        console.error("Backend history sync failed:", error);
    }
}

// Create new chat container
function createNewChat() {
    activeChatId = null;
    saveConversations();
    renderChat();
    renderHistory();
    if (input) input.focus();
    if (sidebar) sidebar.classList.remove("open");
}

// Append chat message node to chat container
function addMessage(role, text) {
    const message = document.createElement("div");
    message.className = role === "user" ? "message user" : "message bot"; 

    const messageText = document.createElement("div");
    messageText.className = "message-text";
    messageText.textContent = text;

    message.appendChild(messageText);

    // Copy button for assistant responses
    if (role === "assistant") {
        const copyButton = document.createElement("button");
        copyButton.className = "copy-btn";
        copyButton.textContent = "📋 Copy";
        copyButton.title = "Copy AI response";

        copyButton.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(text);
                copyButton.textContent = "✓ Copied!";

                setTimeout(() => {
                    copyButton.textContent = "📋 Copy";
                }, 2000);
            } catch (error) {
                console.error("Copy failed:", error);
                copyButton.textContent = "Copy failed";
            }
        });

        message.appendChild(copyButton);
    }

    chatBox.appendChild(message);
}

// Render current active conversation
function renderChat() {
    chatBox.replaceChildren();

    const activeChat = getActiveChat();

    if (!activeChat || activeChat.messages.length === 0) {
        if (welcomeScreen) {
            chatBox.appendChild(welcomeScreen);
            welcomeScreen.style.display = "block";
        }
        return;
    }

    if (welcomeScreen) welcomeScreen.style.display = "none";

    activeChat.messages.forEach(message => {
        addMessage(message.role, message.text);
    });

    chatBox.scrollTop = chatBox.scrollHeight;
}

// Render sidebar conversation items
function renderHistory() {
    if (!historyList) return;
    historyList.replaceChildren();

    const sortedChats = [...conversations].sort(
        (a, b) => b.updatedAt - a.updatedAt
    );

    sortedChats.forEach(conversation => {
        if (!conversation.messages.length) return;

        const item = document.createElement("div");
        item.className = "history-item";

        if (conversation.id === activeChatId) {
            item.classList.add("active");
        }

        // Open chat button
        const openButton = document.createElement("button");
        openButton.className = "history-open-btn";
        openButton.textContent = conversation.title || "New Chat";
        openButton.title = conversation.title || "New Chat";

        openButton.addEventListener("click", () => {
            activeChatId = conversation.id;
            saveConversations();
            renderChat();
            renderHistory();
            if (sidebar) sidebar.classList.remove("open");
        });

        // Rename button
        const renameButton = document.createElement("button");
        renameButton.className = "rename-chat-btn";
        renameButton.textContent = "✏️";
        renameButton.title = "Rename chat";

        renameButton.addEventListener("click", event => {
            event.stopPropagation();

            const dialog = document.createElement("div");
            dialog.className = "rename-dialog";

            const title = document.createElement("h3");
            title.textContent = "Rename Chat";

            const nameInput = document.createElement("input");
            nameInput.type = "text";
            nameInput.value = conversation.title || "New Chat";
            nameInput.maxLength = 60;

            const actions = document.createElement("div");
            actions.className = "rename-dialog-actions";

            const cancelButton = document.createElement("button");
            cancelButton.textContent = "Cancel";
            cancelButton.type = "button";

            const saveButton = document.createElement("button");
            saveButton.textContent = "Save";
            saveButton.type = "button";

            actions.append(cancelButton, saveButton);
            dialog.append(title, nameInput, actions);
            document.body.appendChild(dialog);

            nameInput.focus();
            nameInput.select();

            function closeDialog() {
                dialog.remove();
            }

            cancelButton.addEventListener("click", closeDialog);

            saveButton.addEventListener("click", () => {
                const newTitle = nameInput.value.trim();
                if (newTitle) {
                    conversation.title = newTitle;
                    conversation.updatedAt = Date.now();
                    saveConversations();
                    renderHistory();
                }
                closeDialog();
            });

            nameInput.addEventListener("keydown", keyEvent => {
                if (keyEvent.key === "Enter") saveButton.click();
                if (keyEvent.key === "Escape") closeDialog();
            });
        });

        // Delete button
        const deleteButton = document.createElement("button");
        deleteButton.className = "delete-chat-btn";
        deleteButton.textContent = "🗑️";
        deleteButton.title = "Delete chat";

        deleteButton.addEventListener("click", async event => {
            event.stopPropagation();

            if (!confirm("Are you sure you want to delete this chat?")) return;

            try {
                // Delete conversation from backend
                if (conversation.serverId) {
                    await apiRequest(
                        `/conversations/${conversation.serverId}`,
                        {
                           
                           
                        method: "DELETE"
                        }
                    );
                }

                // Remove conversation from local storage
                conversations = conversations.filter(
                    c => c.id !== conversation.id
                );

                if (activeChatId === conversation.id) {
                    activeChatId = null;
                }

                saveConversations();
                renderChat();
                renderHistory();

                console.log("Conversation deleted successfully!");

            } catch (error) {
                alert("Could not delete conversation: " + error.message);
                console.error("Delete Error:", error);
            }
        });

        item.appendChild(openButton);
        item.appendChild(renameButton);
        item.appendChild(deleteButton);

        historyList.appendChild(item);
    });
}

// Send user question with client timeout handling
async function sendQuestion() {
    const question = input.value.trim();

    if (!question || input.disabled) return;

    if (!authToken) {
        authScreen.style.display = "flex";
        authMessage.style.color = "#fca5a5";
        authMessage.textContent = "Please log in to continue.";
        return;
    }

    let activeChat = getActiveChat();

    if (!activeChat) {
        activeChat = {
            id: createId(),
            title: question.slice(0, 40),
            messages: [],
            updatedAt: Date.now()
        };

        conversations.push(activeChat);
        activeChatId = activeChat.id;
    }

    activeChat.messages.push({
        role: "user",
        text: question
    });

    if (activeChat.messages.filter(m => m.role === "user").length === 1) {
        activeChat.title = question.slice(0, 40);
    }

    activeChat.updatedAt = Date.now();

    saveConversations();
    renderChat();
    renderHistory();

    input.value = "";
    input.style.height = "auto";
    input.disabled = true;
    sendBtn.disabled = true;

    const loading = document.createElement("div");
    loading.className = "message bot";
    loading.textContent = "Thinking...";
    chatBox.appendChild(loading);
    chatBox.scrollTop = chatBox.scrollHeight;

    // Client-side 25-second AbortController timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 100000);

    try {
         // Create backend conversation if it does not exist
        if (!activeChat.serverId) {
            const created = await apiRequest("/conversations", {
                method: "POST"
            });

            if (!created.conversation?.id) {
                throw new Error("Could not create conversation.");
            }

            activeChat.serverId = created.conversation.id;

            saveConversations();
        }
        const previousMessages = activeChat.messages.slice(0, -1);

        const response = await fetch(`${API_BASE_URL}/chat`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${authToken}`
            },
           body: JSON.stringify({
                question: question,
                history: previousMessages,
                conversation_id: activeChat.serverId
            }),
            signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (response.status === 401) {
            handleSessionExpired();
            throw new Error("Session expired. Please log in again.");
        }

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Server error occurred.");
        }

        const answer = data.answer || "No response generated.";

        loading.remove();
        addMessage("assistant", answer);

        activeChat.messages.push({
            role: "assistant",
            text: answer
        });

        activeChat.updatedAt = Date.now();
        saveConversations();
        renderHistory();

    } catch (error) {
        clearTimeout(timeoutId);
        loading.remove();

        let errorMessage = error.message;
        if (error.name === "AbortError") {
            errorMessage = "Request timed out. The server took too long to answer.";
        }

        addMessage("assistant", `⚠️ ${errorMessage}`);
        console.error("Chat Error:", error);

    } finally {
        input.disabled = false;
        sendBtn.disabled = false;
        input.focus();
        chatBox.scrollTop = chatBox.scrollHeight;
    }
}

// Form Submission Listeners
if (chatForm) {
    chatForm.addEventListener("submit", event => {
        event.preventDefault();
        sendQuestion();
    });
}

if (input) {
    input.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            chatForm.requestSubmit();
        }
    });

    input.addEventListener("input", () => {
        input.style.height = "auto";
        input.style.height = Math.min(input.scrollHeight, 180) + "px";
    });
}

// Controls & Buttons
const newChatBtn = document.getElementById("new-chat-btn");
if (newChatBtn) newChatBtn.addEventListener("click", createNewChat);

const menuBtn = document.getElementById("menu-btn");
if (menuBtn) {
    menuBtn.addEventListener("click", () => sidebar.classList.add("open"));
}

const closeSidebarBtn = document.getElementById("close-sidebar");
if (closeSidebarBtn) {
    closeSidebarBtn.addEventListener("click", () => sidebar.classList.remove("open"));
}

document.querySelectorAll(".suggestion-card").forEach(button => {
    button.addEventListener("click", () => {
        if (input) {
            input.value = button.dataset.prompt || "";
            chatForm.requestSubmit();
        }
    });
});

// Initial startup validation
if (!authToken) {
    authScreen.style.display = "flex";
} else {
    authScreen.style.display = "none";
    syncDatabaseHistory();
}

if (!conversations.some(c => c.id === activeChatId)) {
    activeChatId = conversations.length
        ? [...conversations].sort((a, b) => b.updatedAt - a.updatedAt)[0].id
        : null;
}

saveConversations();
renderChat();
renderHistory();


// ================= STUDENT PROFILE MODULE =================

// Create Profile Button
const profileBtn = document.createElement("button");

profileBtn.id = "student-profile-btn";
profileBtn.textContent = "👤 Student Profile";
profileBtn.style.cssText = `
    width: 100%;
    padding: 10px;
    margin-top: 12px;
    border: 1px solid #444;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    cursor: pointer;
    text-align: left;
`;

if (profileUsername && profileUsername.parentElement) {
    profileUsername.parentElement.appendChild(profileBtn);
}

// Create Profile Modal
const profileModal = document.createElement("div");

profileModal.id = "student-profile-modal";

profileModal.style.cssText = `
    display: none;
    position: fixed;
    inset: 0;
    background: rgba(0,0,0,0.75);
    z-index: 9999;
    justify-content: center;
    align-items: center;
    padding: 20px;
`;

profileModal.innerHTML = `
    <div style="
        background: #1e293b;
        color: white;
        padding: 25px;
        border-radius: 14px;
        width: 100%;
        max-width: 500px;
        max-height: 85vh;
        overflow-y: auto;
    ">
        <h2>Student Profile</h2>

        <label>Education</label>
        <input id="student-education"
            placeholder="B.Tech CSE, MIET, 3rd Year"
            style="width:100%;padding:10px;margin:8px 0 15px;">

        <label>Career Goal</label>
        <select id="student-career"
            style="width:100%;padding:10px;margin:8px 0 15px;">
            <option value="">Select Career</option>
        </select>

        <label>Experience Level</label>
        <select id="student-experience"
            style="width:100%;padding:10px;margin:8px 0 15px;">
            <option>Beginner</option>
            <option>Intermediate</option>
            <option>Advanced</option>
        </select>

        <h3>Skills</h3>
        <div id="student-skills"></div>

        <p id="profile-message"></p>

        <button id="save-student-profile">Save Profile</button>
        <button id="close-student-profile">Close</button>
    </div>
`;

document.body.appendChild(profileModal);

// Open Profile
profileBtn.addEventListener("click", async () => {
    if (!authToken) {
        alert("Please login first.");
        return;
    }

    profileModal.style.display = "flex";

    await loadStudentProfile();
});

// Close Profile
document.getElementById("close-student-profile")
    .addEventListener("click", () => {
        profileModal.style.display = "none";
    });

// Load Careers and Skills
async function loadStudentProfile() {
    try {
        const headers = {
            "Authorization": `Bearer ${authToken}`
        };

        const [careerResponse, skillResponse, profileResponse] =
            await Promise.all([
                fetch(`${API_BASE_URL}/careers`, { headers }),
                fetch(`${API_BASE_URL}/skills`, { headers }),
                fetch(`${API_BASE_URL}/profile`, { headers })
            ]);

        if (!careerResponse.ok || !skillResponse.ok || !profileResponse.ok) {
            throw new Error("Unable to load profile data.");
        }

        const careerData = await careerResponse.json();
        const skillData = await skillResponse.json();
        const profileData = await profileResponse.json();

        const careerSelect = document.getElementById("student-career");

        careerSelect.innerHTML =
            '<option value="">Select Career</option>';

        careerData.careers.forEach(career => {
            const option = document.createElement("option");
            option.value = career.id;
            option.textContent = career.career_name;
            careerSelect.appendChild(option);
        });

        const skillContainer = document.getElementById("student-skills");

        skillContainer.replaceChildren();

        skillData.skills.forEach(skill => {
            const label = document.createElement("label");
            label.style.display = "block";
            label.style.margin = "8px 0";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.value = skill.id;

            label.append(checkbox, " " + skill.skill_name);
            skillContainer.appendChild(label);
        });

        const profile = profileData.profile;

        // Load previously saved skills
const savedSkillsResponse = await fetch(
    `${API_BASE_URL}/profile/skills`,
    { headers }
);

if (!savedSkillsResponse.ok) {
    throw new Error("Unable to load saved skills.");
}

const savedSkillsData = await savedSkillsResponse.json();

const savedSkillIds = savedSkillsData.skills.map(
    skill => skill.id
);

document.querySelectorAll(
    "#student-skills input"
).forEach(checkbox => {
    checkbox.checked = savedSkillIds.includes(
        Number(checkbox.value)
    );
});

        if (profile) {
            document.getElementById("student-education").value =
                profile.education || "";

            careerSelect.value = profile.career_id || "";

            document.getElementById("student-experience").value =
                profile.experience_level || "";
        }

    } catch (error) {
        console.error("Profile loading error:", error);
        document.getElementById("profile-message").textContent =
            error.message;
    }
}

// ================= SAVE STUDENT PROFILE =================

document.getElementById("save-student-profile")
    .addEventListener("click", async () => {

        const education = document
            .getElementById("student-education").value.trim();

        const careerId = document
            .getElementById("student-career").value;

        const experienceLevel = document
            .getElementById("student-experience").value;

        const selectedSkills = [
            ...document.querySelectorAll(
                "#student-skills input:checked"
            )
        ].map(skill => Number(skill.value));

        const message = document.getElementById("profile-message");
        const saveButton = document.getElementById("save-student-profile");

        if (!education || !careerId) {
            message.textContent = "Please fill all required fields.";
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {
            // First: Save basic profile
            const profileResponse = await fetch(
                `${API_BASE_URL}/profile`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${authToken}`
                    },
                    body: JSON.stringify({
                        education: education,
                        career_id: Number(careerId),
                        experience_level: experienceLevel
                    })
                }
            );

            const profileData = await profileResponse.json();

            if (!profileResponse.ok) {
                throw new Error(
                    profileData.detail || "Profile save failed."
                );
            }

            // Second: Save selected skills
            const skillsResponse = await fetch(
                `${API_BASE_URL}/profile/skills`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${authToken}`
                    },
                    body: JSON.stringify({
                        skill_ids: selectedSkills
                    })
                }
            );

            const skillsData = await skillsResponse.json();

            if (!skillsResponse.ok) {
                throw new Error(
                    skillsData.detail || "Skills save failed."
                );
            }

            message.style.color = "#86efac";
            message.textContent = "Profile saved successfully!";

        } catch (error) {
            message.style.color = "#fca5a5";
            message.textContent = error.message;
            console.error("Profile save error:", error);

        } finally {
            saveButton.disabled = false;
            saveButton.textContent = "Save Profile";
        }
    });

    // ================= CAREER SKILL GAP ANALYSIS =================

const skillGapBtn = document.getElementById("skill-gap-btn");
const skillGapDashboard = document.getElementById("skill-gap-dashboard");
const closeSkillGapBtn = document.getElementById("close-skill-gap");
const refreshSkillGapBtn = document.getElementById("refresh-skill-gap");

const skillGapCareer = document.getElementById("skill-gap-career");
const skillProgressText = document.getElementById("skill-progress-text");
const skillProgressFill = document.getElementById("skill-progress-fill");

const learnedSkillsContainer = document.getElementById("learned-skills");
const missingSkillsContainer = document.getElementById("missing-skills");

// Open Career Analysis Dashboard
skillGapBtn.addEventListener("click", async () => {

    if (!authToken) {
        alert("Please login first.");
        return;
    }

    skillGapDashboard.style.display = "block";
    chatBox.style.display = "none";
    document.querySelector(".composer-wrapper").style.display = "none";

    await loadSkillGapAnalysis();
});

// Close Dashboard
closeSkillGapBtn.addEventListener("click", () => {

    skillGapDashboard.style.display = "none";
    chatBox.style.display = "";
    document.querySelector(".composer-wrapper").style.display = "";
});

// Load Skill Gap Analysis
async function loadSkillGapAnalysis() {

    refreshSkillGapBtn.disabled = true;
    refreshSkillGapBtn.textContent = "Loading...";

    try {

        const data = await apiRequest("/career/skill-gap");

        // Career Name
        skillGapCareer.textContent =
            `Career Goal: ${data.career_name}`;

        // Progress Percentage
        skillProgressText.textContent =
            `${data.progress_percentage}%`;

        skillProgressFill.style.width =
            `${data.progress_percentage}%`;

        // Clear previous skills
        learnedSkillsContainer.replaceChildren();
        missingSkillsContainer.replaceChildren();

        // Display skills
        data.required_skills.forEach(skill =>{

            const skillItem = document.createElement("div");

            skillItem.className = skill.is_learned
                ? "skill-item learned"
                : "skill-item missing";

            const skillName = document.createElement("span");
            skillName.textContent = skill.skill_name;

            const skillStatus = document.createElement("span");

            skillStatus.className = "skill-status";

           if (skill.is_learned) {

            skillStatus.textContent = "✓ Learned";

            const unlearnButton = document.createElement("button");

            unlearnButton.textContent = "Mark as Not Learned";
            unlearnButton.className = "unlearn-button";

            unlearnButton.addEventListener("click", async () => {

                if (!confirm(`Mark ${skill.skill_name} as Not Learned?`)) {
                    return;
                }

                try {
                    unlearnButton.disabled = true;
                    unlearnButton.textContent = "Saving...";

                    await apiRequest("/profile/skills/learn", {
                        method: "DELETE",
                        body: JSON.stringify({
                            skill_id: skill.skill_id
                        })
                    });

                    await loadSkillGapAnalysis();

                } catch (error) {
                    alert(error.message);
                    unlearnButton.disabled = false;
                    unlearnButton.textContent = "Mark as Not Learned";
                }
            });

            skillItem.append(skillName, skillStatus, unlearnButton);

            learnedSkillsContainer.appendChild(skillItem);


            } else {

             skillStatus.textContent = "Not Learned";

                const startButton = document.createElement("button");

                startButton.textContent = "Start Learning";

                startButton.className = "start-learning-btn";

                startButton.addEventListener("click", () => {
                    
                const skillPrompt = `I want to learn ${skill.skill_name} from beginner level.

                    Act as my personal ${skill.skill_name} tutor.

                    Follow these instructions:
                    1. Start with basic concepts.
                    2. Explain in simple English.
                    3. Give practical examples.
                    4. Explain code step by step wherever required.
                    5. Ask me small questions to test my understanding.
                    6. Teach one topic at a time.

                    Start my first lesson now.`;

                        // Close Career Analysis Dashboard
                        skillGapDashboard.style.display = "none";

                        // Show Chat Interface
                        chatBox.style.display = "";
                        document.querySelector(".composer-wrapper").style.display = "";

                        // Send learning prompt to existing chatbot
                        input.value = skillPrompt;

                        chatForm.requestSubmit();

                    });

        
              // Mark as Learned Button
                const learnedButton = document.createElement("button");

                learnedButton.textContent = "Mark as Learned";
                learnedButton.className = "mark-learned-btn";

learnedButton.addEventListener("click", async () => {

    const isLearned = skill.is_learned;

    const confirmation = confirm(
        isLearned
            ? `Are you sure you want to mark ${skill.skill_name} as Not Learned?`
            : `Are you sure you have completed learning ${skill.skill_name}?`
    );

    if (!confirmation) {
        return;
    }

    try {

        learnedButton.disabled = true;
        learnedButton.textContent = "Saving...";

        await apiRequest("/profile/skills/learn", {
            method: isLearned ? "DELETE" : "POST",
            body: JSON.stringify({
                skill_id: skill.skill_id
            })
        });

        alert(
            isLearned
                ? `${skill.skill_name} marked as Not Learned!`
                : `${skill.skill_name} marked as Learned!`
        );

        await loadSkillGapAnalysis();

    } catch (error) {

        alert(error.message);

        learnedButton.disabled = false;
        learnedButton.textContent = isLearned
            ? "Mark as Not Learned"
            : "Mark as Learned";

    }

});
                // Buttons display
                skillItem.append(
                    skillName,
                    skillStatus,
                    startButton,
                    learnedButton
                );

                missingSkillsContainer.appendChild(skillItem);

                
            }
        });

        // Empty state messages
        if (learnedSkillsContainer.children.length === 0) {
            learnedSkillsContainer.textContent = "No skills learned yet.";
        }

        if (missingSkillsContainer.children.length === 0) {
            missingSkillsContainer.textContent = "All required skills completed!";
        }

    } catch (error) {

        console.error("Skill Gap Error:", error);

        alert("Unable to load Career Analysis: " + error.message);

    } finally {

        refreshSkillGapBtn.disabled = false;
        refreshSkillGapBtn.textContent = "↻ Refresh Analysis";
    }
}

// Refresh Analysis
refreshSkillGapBtn.addEventListener("click", loadSkillGapAnalysis);

// ================= SQL LEARNING MODULE =================

const sqlLearningSection = document.getElementById("sql-learning-section");
const openSqlLearningBtn = document.getElementById("open-sql-learning");
const closeSqlLearningBtn = document.getElementById("close-sql-learning");
const sqlLessonContent = document.getElementById("sql-lesson-content");

// SQL Practice Editor Elements

const sqlQueryInput = document.getElementById("sql-query-input");
const runSqlQueryBtn = document.getElementById("run-sql-query");
const sqlQueryResult = document.getElementById("sql-query-result");

const checkSqlAnswerBtn = document.getElementById("check-sql-answer");
let currentExerciseId = null;

// SQL Progress Dashboard Elements

const totalExercises = document.getElementById("total-exercises");
const completedExercises = document.getElementById("completed-exercises");
const pendingExercises = document.getElementById("pending-exercises");

const sqlProgressFill = document.getElementById("sql-progress-fill");
const sqlProgressPercentage = document.getElementById("sql-progress-percentage");

// Load SQL Learning Progress

async function loadSqlProgress() {

    try {

        const data = await apiRequest("/sql-practice/progress");

        if (data.success) {

            const total = document.querySelectorAll(".load-exercise").length;

            const completed = data.completed_exercises.filter(
                exercise => exercise.is_completed === 1
            ).length;

            const pending = total - completed;

            const percentage = total > 0
                ? Math.round((completed / total) * 100)
                : 0;

            totalExercises.textContent = total;
            completedExercises.textContent = completed;
            pendingExercises.textContent = pending;

            sqlProgressFill.style.width = percentage + "%";

            sqlProgressPercentage.textContent =
                percentage + "% Completed";
        }

    } catch (error) {

        console.error("SQL Progress Error:", error);

    }
}
// Check SQL Exercise Answer

checkSqlAnswerBtn.addEventListener("click", async () => {

    if (currentExerciseId === null) {
        sqlQueryResult.textContent = "Please select an exercise first.";
        return;
    }

    const query = sqlQueryInput.value.trim();

    if (!query) {
        sqlQueryResult.textContent = "Please write your SQL query.";
        return;
    }

    sqlQueryResult.textContent = "Checking your answer...";

    try {

        console.log("Current Exercise ID:", currentExerciseId);
        console.log("SQL Query:", query);

        const data = await apiRequest(
            "/sql-practice/check",
            {
                method: "POST",
                body: JSON.stringify({
                    exercise_id: currentExerciseId,
                    query: query
                })
            }
        );

        if (data.success) {

            sqlQueryResult.textContent = data.message;

            sqlQueryResult.className = data.correct
                ? "sql-correct"
                : "sql-incorrect";

                if (data.correct) {
                    await loadSqlProgress();
                }

        } else {

            sqlQueryResult.textContent = "SQL Error: " + data.error;

        }
    } catch (error) {

        sqlQueryResult.textContent = "Error: " + error.message;

    }

});
// Load SQL Exercise into Editor
document.querySelectorAll(".load-exercise").forEach(button => {

    button.addEventListener("click", () => {

        currentExerciseId = Number(button.dataset.exerciseId);

        const query = button.dataset.query;

        sqlQueryInput.value = query;

        sqlQueryInput.focus();

        sqlQueryInput.scrollIntoView({
            behavior: "smooth",
            block: "center"
        });

        console.log("Exercise ID:", currentExerciseId);

    });

});
// Execute SQL Query

runSqlQueryBtn.addEventListener("click", async () => {

    const query = sqlQueryInput.value.trim();

    if (!query) {
        sqlQueryResult.textContent = "Please enter a SQL query.";
        return;
    }

    sqlQueryResult.textContent = "Executing query...";

    try {

        const data = await apiRequest(
            "/sql-practice/execute",
            {
                method: "POST",
                body: JSON.stringify({ query })
            }
        );

        if (!data.success) {
            sqlQueryResult.textContent = "SQL Error: " + data.error;
            return;
        }

                // Clear previous result
        sqlQueryResult.replaceChildren();

        // Show success message
        const message = document.createElement("p");
        message.textContent = data.message;
        sqlQueryResult.appendChild(message);

        // Create table
        const table = document.createElement("table");

        // Create table headings
        const thead = document.createElement("thead");
        const headerRow = document.createElement("tr");

        data.columns.forEach(column => {
            const th = document.createElement("th");
            th.textContent = column;
            headerRow.appendChild(th);
        });

        thead.appendChild(headerRow);
        table.appendChild(thead);

        // Create table body
        const tbody = document.createElement("tbody");

        data.rows.forEach(row => {
            const tr = document.createElement("tr");

            data.columns.forEach(column => {
                const td = document.createElement("td");
                td.textContent = row[column];
                tr.appendChild(td);
            });

            tbody.appendChild(tr);
        });

        table.appendChild(tbody);
        sqlQueryResult.appendChild(table);

    } catch (error) {

        sqlQueryResult.textContent = "Error: " + error.message;

    }

});


// Open SQL Learning

openSqlLearningBtn.addEventListener("click", () => {

    document.getElementById("skill-gap-dashboard").style.display = "none";
    document.getElementById("sql-quiz-section").style.display = "none";

    document.getElementById("chat-box").style.display = "none";
    document.querySelector(".composer-wrapper").style.display = "none";

    sqlLearningSection.style.display = "block";

    openSqlLearningBtn.style.display = "none";

});


// Close SQL Learning

closeSqlLearningBtn.addEventListener("click", () => {

    sqlLearningSection.style.display = "none";

    document.getElementById("chat-box").style.display = "";

    document.querySelector(".composer-wrapper").style.display = "";

    openSqlLearningBtn.style.display = "";

});

// SQL Lesson Data

const sqlLessons = {

    select: {
        title: "SQL SELECT",

        content: `
            <h4>What is SELECT?</h4>
            <p>SELECT command is used to retrieve data from a database table.</p>

            <h4>Syntax:</h4>
            <pre>SELECT column_name FROM table_name;</pre>

            <h4>Example:</h4>
            <pre>SELECT * FROM Employees;</pre>

            <h4>Explanation:</h4>
            <p>* means all columns.</p>
            <p>Employees is the table name.</p>
        `
   },
    where: {
        title: "SQL WHERE",

        content: `
            <h4>What is WHERE?</h4>
            <p>WHERE clause is used to filter records based on a specific condition.</p>

            <h4>Syntax:</h4>
            <pre>SELECT column_name
    FROM table_name
    WHERE condition;</pre>

            <h4>Example:</h4>
            <pre>SELECT * FROM Employees
    WHERE salary > 30000;</pre>

            <h4>Explanation:</h4>
            <p>This query displays employees whose salary is greater than 30000.</p>
        `
    }, 
    orderby: {
        title: "SQL ORDER BY",

        content: `
            <h4>What is ORDER BY?</h4>
            <p>ORDER BY is used to sort records in ascending or descending order.</p>

            <h4>Syntax:</h4>
            <pre>
    SELECT column_name
    FROM table_name
    ORDER BY column_name ASC;
            </pre>

            <h4>Example:</h4>
            <pre>
    SELECT * FROM Employees
    ORDER BY salary DESC;
            </pre>

            <h4>Explanation:</h4>
            <p>DESC sorts salary from highest to lowest.</p>
            <p>ASC sorts salary from lowest to highest.</p>
        `
    },

    groupby: {
        title: "SQL GROUP BY",

        content: `
            <h4>What is GROUP BY?</h4>
            <p>GROUP BY is used to group rows that have the same values in a column.</p>

            <h4>Syntax:</h4>
            <pre>
    SELECT column_name, COUNT(*)
    FROM table_name
    GROUP BY column_name;
            </pre>

            <h4>Example:</h4>
            <pre>
    SELECT department, COUNT(*)
    FROM Employees
    GROUP BY department;
            </pre>

            <h4>Explanation:</h4>
            <p>This query groups employees by department.</p>
            <p>COUNT(*) counts the employees in each department.</p>
        `
    },

    join: {
        title: "SQL JOIN",

        content: `
            <h4>What is JOIN?</h4>
            <p>JOIN is used to combine data from two or more tables based on a related column.</p>

            <h4>Syntax:</h4>
            <pre>
    SELECT column_name
    FROM table1
    INNER JOIN table2
    ON table1.id = table2.id;
            </pre>

            <h4>Example:</h4>
            <pre>
    SELECT Employees.name, Departments.department_name
    FROM Employees
    INNER JOIN Departments
    ON Employees.department_id = Departments.id;
            </pre>

            <h4>Explanation:</h4>
            <p>INNER JOIN returns only matching records from both tables.</p>
        `
    }

};

// Handle SQL Lesson Button Clicks

document.querySelectorAll(".sql-lesson-btn").forEach(button => {

    button.addEventListener("click", () => {

        const lessonName = button.dataset.lesson;

        const lesson = sqlLessons[lessonName];

        if (lesson) {

            sqlLessonContent.innerHTML = `
                <h3>${lesson.title}</h3>
                <p>${lesson.content}</p>
            `;

        }

    });

});
// ================= SQL QUIZ MODULE =================

let sqlQuizQuestions = [];
let currentQuizIndex = 0;
let selectedQuizAnswers = {};

const quizSection = document.getElementById("sql-quiz-section");
const quizStartBtn = document.getElementById("start-sql-quiz");

const quizPreviousBtn = document.getElementById("quiz-previous");
const quizNextBtn = document.getElementById("quiz-next");
const quizSubmitBtn = document.getElementById("quiz-submit");

const quizOptions = document.getElementById("quiz-options");
const quizResult = document.getElementById("quiz-result");


// Create Close Quiz Button

const closeQuizBtn = document.createElement("button");

closeQuizBtn.textContent = "✕ Close Quiz";
closeQuizBtn.type = "button";

quizSection.insertBefore(closeQuizBtn, quizSection.firstChild);


// Start Quiz

quizStartBtn.addEventListener("click", async () => {

    try {

        const data = await apiRequest("/quiz/sql/questions");

        sqlQuizQuestions = data.questions;
        currentQuizIndex = 0;
        selectedQuizAnswers = {};

        quizResult.replaceChildren();

        document.getElementById("skill-gap-dashboard").style.display = "none";

        quizSection.style.display = "block";

        displayQuizQuestion();

    } catch (error) {

        alert(error.message);

    }

});


// Close Quiz

closeQuizBtn.addEventListener("click", () => {

    quizSection.style.display = "none";

    document.getElementById("skill-gap-dashboard").style.display = "block";

});


// Display Question

function displayQuizQuestion() {

    const question = sqlQuizQuestions[currentQuizIndex];

    document.getElementById("quiz-question-number").textContent =
        `Question ${currentQuizIndex + 1} of ${sqlQuizQuestions.length}`;

    document.getElementById("quiz-question").textContent =
        question.question;

    quizOptions.replaceChildren();

    ["A", "B", "C", "D"].forEach(option => {

        const optionDiv = document.createElement("div");

        optionDiv.className = "quiz-option";

        optionDiv.textContent =
            `${option}. ${question["option_" + option.toLowerCase()]}`;

        if (selectedQuizAnswers[question.id] === option) {

            optionDiv.classList.add("selected");

        }

        optionDiv.addEventListener("click", () => {

            selectedQuizAnswers[question.id] = option;

            displayQuizQuestion();

        });

        quizOptions.appendChild(optionDiv);

    });

    quizPreviousBtn.disabled = currentQuizIndex === 0;

    quizNextBtn.disabled =
        currentQuizIndex === sqlQuizQuestions.length - 1;

}


// Previous Button

quizPreviousBtn.addEventListener("click", () => {

    if (currentQuizIndex > 0) {

        currentQuizIndex--;

        displayQuizQuestion();

    }

});


// Next Button

quizNextBtn.addEventListener("click", () => {

    if (currentQuizIndex < sqlQuizQuestions.length - 1) {

        currentQuizIndex++;

        displayQuizQuestion();

    }

});


// Submit Quiz

quizSubmitBtn.addEventListener("click", async () => {

    if (Object.keys(selectedQuizAnswers).length !== sqlQuizQuestions.length) {

        alert("Please answer all questions before submitting.");

        return;

    }

    const answers = sqlQuizQuestions.map(question => ({

        question_id: question.id,

        selected_option: selectedQuizAnswers[question.id]

    }));

    try {

        quizSubmitBtn.disabled = true;
        quizSubmitBtn.textContent = "Submitting...";

        const result = await apiRequest("/quiz/sql/submit", {

            method: "POST",

            body: JSON.stringify({ answers })

        });

        quizResult.replaceChildren();

        const heading = document.createElement("h2");
        heading.textContent = "Quiz Completed!";

        const score = document.createElement("h3");
        score.textContent =
            `Score: ${result.score}/${result.total_questions}`;

        const percentage = document.createElement("h3");
        percentage.textContent =
            `Percentage: ${result.percentage}%`;

        quizResult.append(heading, score, percentage);

        result.results.forEach(item => {

            const resultItem = document.createElement("p");

            resultItem.textContent =
                `Question ${item.question_id}: ${
                    item.is_correct ? "Correct" : "Incorrect"
                } | Correct Answer: ${item.correct_option} | ${item.explanation}`;

            quizResult.appendChild(resultItem);

        });

    } catch (error) {

        alert(error.message);

    } finally {

        quizSubmitBtn.disabled = false;
        quizSubmitBtn.textContent = "Submit Quiz";

    }

});