 console.log("MAIN.JS LOADED");
import { authService } from './services/authService.js'
import { toolsService } from './services/toolsService.js'
import { requestsService } from './services/requestsService.js'
import { loansService } from './services/loansService.js'
import { notificationsService } from './services/notificationsService.js'

// Make services globally available for the existing app.js
window.authService = authService
window.toolsService = toolsService
window.requestsService = requestsService
window.loansService = loansService
window.notificationsService = notificationsService

// Auth state listener - this replaces the mock auth in app.js
let currentUser = null
let currentProfile = null
let authGeneration = 0

async function initAuth() {
  // Get initial session
  const { user, profile } = await authService.getCurrentUser()
  currentUser = user
  currentProfile = profile
  updateUIForAuthState()

  // Listen for auth changes
  authService.onAuthStateChange((event, session) => {
    const isAuth = ['SIGNED_IN', 'INITIAL_SESSION', 'TOKEN_REFRESHED'].includes(event);

    if (isAuth && session?.user) {
      const idChanged = currentUser?.id !== session.user.id;

      // TOKEN_REFRESHED does not change the authenticated user or profile.
      // Avoid calling getCurrentUser() again because getUser() can trigger
      // another refresh when the access token is within the SDK expiry margin.
      if (event === 'TOKEN_REFRESHED' && !idChanged) {
        currentUser = session.user;
        updateUIForAuthState();
        return;
      }

      authGeneration++;
      const thisGeneration = authGeneration;
      currentUser = session.user;
      if (idChanged) currentProfile = null;

      if (idChanged || !currentProfile) {
        setTimeout(() => {
          authService.getCurrentUser().then(({ profile }) => {
            if (authGeneration !== thisGeneration) return;
            currentProfile = profile ?? null;
            updateUIForAuthState();
          }).catch(e => {
            console.error('Failed to load profile during auth change:', e);
            if (authGeneration === thisGeneration) {
              currentProfile = null;
              updateUIForAuthState();
            }
          });
        }, 0);
      } else {
        updateUIForAuthState();
      }
    } else if (event === 'SIGNED_OUT') {
      authGeneration++;
      currentUser = null;
      currentProfile = null;
      updateUIForAuthState();
    } else if (event === 'PASSWORD_RECOVERY' && session?.user) {
      authGeneration++;
      const thisGeneration = authGeneration;
      const idChanged = currentUser?.id !== session.user.id;
      currentUser = session.user;
      if (idChanged) currentProfile = null;
      if (window.go) {
        window.go('resetPassword');
      }
      updateUIForAuthState();
      if (idChanged || !currentProfile) {
        setTimeout(() => {
          authService.getCurrentUser().then(({ profile }) => {
            if (authGeneration !== thisGeneration) return;
            currentProfile = profile ?? null;
            updateUIForAuthState();
          }).catch(e => {
            console.error('Failed to load profile during auth change:', e);
            if (authGeneration === thisGeneration) {
              currentProfile = null;
              updateUIForAuthState();
            }
          });
        }, 0);
      }
    } else if (event === 'USER_UPDATED' && session?.user) {
      const idChanged = currentUser?.id !== session.user.id;
      currentUser = session.user;
      if (idChanged) currentProfile = null;
      updateUIForAuthState();
      // No profile re-fetch needed: password/email update does not change profile row
    } else {
      // Unknown event: dispatch UI without state changes
      updateUIForAuthState();
    }
  })
}

function updateUIForAuthState() {
  // Dispatch custom event for app.js to listen to
  window.dispatchEvent(new CustomEvent('auth:change', {
    detail: { user: currentUser, profile: currentProfile }
  }))
}

// Export for app.js
window.getCurrentUser = () => currentUser
window.getCurrentProfile = () => currentProfile

import('../app.js')
  .then(() => {
    initAuth()
  })
  .catch(error => {
    console.error('Failed to load ToolShare application:', error)
  })
