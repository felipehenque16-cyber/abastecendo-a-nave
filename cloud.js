import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import * as firestore from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { installCouple } from "./couple.mjs";
const {getFirestore, doc, getDoc, setDoc} = firestore;

const firebaseConfig = {
  apiKey: "AIzaSyBMi1HjmqaEvxv750TWKSPTd5MJoMrQ3ZE",
  authDomain: "cosmo-interior.firebaseapp.com",
  projectId: "cosmo-interior",
  storageBucket: "cosmo-interior.firebasestorage.app",
  messagingSenderId: "301100407853",
  appId: "1:301100407853:web:8f8cb7f822a37db7ba2ca4",
  measurementId: "G-695S16J8NT"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
await setPersistence(auth, browserLocalPersistence);
const db = getFirestore(app);
const couple = installCouple({
  db, sdk:firestore, classify:inferCategoryFromName, suggest:suggestCategoryFromName, categories:CATEGORIES,
  personalItems:()=>state.items, toast:showToast, openModal,
});
window.feireCouple = couple;
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

let currentGoogleUser = null;
let cloudSyncDebounce = null;
let isApplyingCloudData = false;

function getCloudDocRef(uid) {
  const appId = typeof __app_id !== "undefined" ? __app_id : "cosmo-interior";
  return doc(db, "artifacts", appId, "users", uid, "feira_sync", "state");
}

function updateGoogleAuthUI(user) {
  currentGoogleUser = user || null;
  const isLoggedIn = Boolean(user && !user.isAnonymous);

  const headerBtn = document.getElementById("google-auth-header-btn");
  const headerAvatar = document.getElementById("google-header-avatar");
  const headerIcon = document.getElementById("google-header-icon");
  const headerLabel = document.getElementById("google-header-label");

  const settingsTitle = document.getElementById("settings-google-title");
  const settingsDesc = document.getElementById("settings-google-desc");
  const settingsStatus = document.getElementById("settings-google-status");

  const loggedInView = document.getElementById("auth-logged-in-view");
  const photoEl = document.getElementById("auth-profile-photo");
  const nameEl = document.getElementById("auth-profile-name");
  const emailEl = document.getElementById("auth-profile-email");

  if (isLoggedIn) {
    const firstName = (user.displayName || user.email || "Conta").split(" ")[0];
    headerBtn?.classList.add("signed-in");
    if (headerLabel) headerLabel.textContent = firstName;
    if (user.photoURL && headerAvatar) {
      headerAvatar.src = user.photoURL;
      headerAvatar.classList.remove("hidden");
      headerIcon?.classList.add("hidden");
    } else {
      headerAvatar?.classList.add("hidden");
      headerIcon?.classList.remove("hidden");
    }

    if (settingsTitle) settingsTitle.textContent = user.displayName || "Conta Google conectada";
    if (settingsDesc) settingsDesc.textContent = user.email || "Sincronização na nuvem ativa";
    if (settingsStatus) settingsStatus.textContent = "Conectado ›";

    loggedInView?.classList.remove("hidden");
    if (photoEl) photoEl.src = user.photoURL || "assets/icon-192.png";
    if (nameEl) nameEl.textContent = user.displayName || "Usuário Google";
    if (emailEl) emailEl.textContent = user.email || "";

    if (!state.partnerName && user.displayName) {
      state.partnerName = firstName;
      saveSettings();
    }
  } else {
    headerBtn?.classList.remove("signed-in");
    if (headerLabel) headerLabel.textContent = "Entrar";
    headerAvatar?.classList.add("hidden");
    headerIcon?.classList.remove("hidden");

    if (settingsTitle) settingsTitle.textContent = "Entrar com Google";
    if (settingsDesc) settingsDesc.textContent = "Salve suas listas mensais e históricos na nuvem automaticamente.";
    if (settingsStatus) settingsStatus.textContent = "Conectar ›";

    loggedInView?.classList.add("hidden");
  }
}

async function loadOrMergeCloudData(user, opening = false) {
  if (!user || user.isAnonymous) return false;
  clearTimeout(cloudSyncDebounce);
  const statusEl = document.getElementById("auth-cloud-sync-status");
  if (statusEl) statusEl.textContent = "⏳ Sincronizando listas com a nuvem...";

  try {
    const ref = getCloudDocRef(user.uid);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const remote = snap.data();
      if (remote && remote.months && typeof remote.months === "object" && Object.keys(remote.months).length > 0) {
        isApplyingCloudData = true;
        state.months = { ...state.months, ...remote.months };
        if (Array.isArray(remote.purchaseHistory) && remote.purchaseHistory.length > 0) {
          state.purchaseHistory = remote.purchaseHistory;
        }
        if (Array.isArray(remote.customCategories)) state.customCategories = remote.customCategories;
        if (Array.isArray(remote.categoryOrder) && remote.categoryOrder.length > 0) {
          state.categoryOrder = remote.categoryOrder;
        }
        if (remote.activeMonthId && state.months[remote.activeMonthId]) {
          state.activeMonthId = remote.activeMonthId;
        }
        const activeObj = state.months[state.activeMonthId];
        if (activeObj) {
          state.items = Array.isArray(activeObj.items) ? activeObj.items : state.items;
          state.budgetLimit = typeof activeObj.budgetLimit === "number" ? activeObj.budgetLimit : state.budgetLimit;
        }
        persistMonthsStore();
        saveSettings();
        updateMonthSelectorUI();
        renderApp();
        isApplyingCloudData = false;
      }
    }

    // A lista já está aberta; a gravação na nuvem acontece em segundo plano.
    const saving = pushCloudState(user);
    if (!opening) return await saving;
    saving.catch(() => {});
    return true;
  } catch (err) {
    isApplyingCloudData = false;
    if (statusEl) statusEl.textContent = "Nuvem indisponível. Confira sua conexão e tente sincronizar novamente.";
    return false;
  }
}

async function pushCloudState(user = currentGoogleUser) {
  if (!user || user.isAnonymous || isApplyingCloudData) return;
  try {
    const ref = getCloudDocRef(user.uid);
    await setDoc(ref, {
      activeMonthId: state.activeMonthId,
      months: state.months,
      purchaseHistory: state.purchaseHistory,
      customCategories: state.customCategories,
      categoryOrder: state.categoryOrder,
      updatedAt: Date.now(),
      userEmail: user.email || ""
    }, { merge: true });
    const statusEl = document.getElementById("auth-cloud-sync-status");
    if (statusEl) statusEl.textContent = "Sincronizado com sua conta Google";
    return true;
  } catch {
    const statusEl = document.getElementById("auth-cloud-sync-status");
    if (statusEl) statusEl.textContent = "Não foi possível salvar na nuvem.";
    return false;
  }
}

window.scheduleCloudSync = function () {
  if (!currentGoogleUser || currentGoogleUser.isAnonymous || isApplyingCloudData) return;
  clearTimeout(cloudSyncDebounce);
  cloudSyncDebounce = setTimeout(() => {
    cloudSyncDebounce = null;
    pushCloudState(currentGoogleUser);
  }, 900);
};

window.syncUserCloudData = async function (notify = false) {
  if (!currentGoogleUser) return;
  const ok = await loadOrMergeCloudData(currentGoogleUser);
  if (notify) showToast(ok ? "Listas sincronizadas com sua conta Google!" : "Falha ao sincronizar. Tente novamente.");
};

window.openAuthModal = function () {
  updateGoogleAuthUI(currentGoogleUser);
  openModal("auth-modal");
};

window.closeAuthModal = function () {
  if (!currentGoogleUser || currentGoogleUser.isAnonymous) return;
  closeModal("auth-modal");
};

window.signInWithGoogleAccount = async function () {
  const btn = document.getElementById("google-signin-btn");
  if (btn) btn.disabled = true;
  try {
    const result = await signInWithPopup(auth, googleProvider);
    if (result && result.user) {
      closeAuthModal();
      showToast(`Bem-vindo(a), ${result.user.displayName || result.user.email}!`);
    }
  } catch (err) {
    if (err && (err.code === "auth/popup-blocked" || err.code === "auth/operation-not-supported-in-this-environment")) {
      try {
        await signInWithRedirect(auth, googleProvider);
        return;
      } catch (redirErr) {}
    }
    if (err && err.code !== "auth/popup-closed-by-user") {
      showToast("Não foi possível concluir o login Google agora.");
    }
  } finally {
    if (btn && !auth.currentUser) btn.disabled = false;
  }
};

window.signOutGoogleAccount = async function () {
  try {
    if (cloudSyncDebounce) {
      clearTimeout(cloudSyncDebounce);
      cloudSyncDebounce = null;
      pushCloudState(currentGoogleUser);
    }
    await signOut(auth);
    closeAuthModal();
    showToast("Você saiu da conta Google.");
  } catch (err) {
    showToast("Erro ao sair da conta.");
  }
};

getRedirectResult(auth).catch(() => {});

onAuthStateChanged(auth, async (user) => {
  if (!user || user.isAnonymous) {
    couple.authenticate(null);
    if (currentGoogleUser) location.reload();
    return;
  }

  const button = document.getElementById("google-signin-btn");
  if (button) {
    button.disabled = true;
    button.lastChild.textContent = "Abrindo sua lista…";
  }

  loadSettings();
  updateGoogleAuthUI(user);

  // Não mantenha o usuário preso na tela de entrada esperando o Firestore.
  // A sessão Google já foi restaurada pelo browserLocalPersistence.
  if (auth.currentUser?.uid === user.uid) {
    while (modalStack.length) closeModal(modalStack.at(-1).id);
    showWorkspace();
  }

  couple.authenticate(user);

  // Recupera os dados da nuvem depois que a interface principal já abriu.
  await loadOrMergeCloudData(user, true);
  couple.refresh();
});
