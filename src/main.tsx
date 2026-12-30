import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import {AdminPage} from './components/AdminPage.tsx';
import {AssessmentPage} from './components/AssessmentPage.tsx';
import { ClientSimPage } from './components/ClientSimPage.tsx';
import './index.css';
import { setUpHireHost, signInCheck } from './lib/hireHost';
import { auth, firebaseEnabled } from './lib/firebase';
import { captureRef } from './lib/affiliates';
import { AffiliatePage } from './components/AffiliatePage.tsx';
import { AFFILIATES_OPEN } from './lib/features';
import { setUpPressEffect } from './lib/pressEffect';
import { setUpBackdropPress } from './lib/backdropPress';

// Big buttons shrink a little and spring back when pressed (src/lib/pressEffect.ts)
setUpPressEffect();
// Dragging out of a pop-up, as when highlighting text, doesn't close it (src/lib/backdropPress.ts)
setUpBackdropPress();

// /admin is the Corprax team's own page, separate from the app
const isAdminPath = /^\/admin\/?$/.test(window.location.pathname);

// /assess/<link> is a candidate's job simulation from a company's map: standalone, no account, nothing else of the app
const assessToken = window.location.pathname.match(/^\/assess\/([A-Za-z0-9_-]{24,})\/?$/)?.[1];

// /sim/<link> is a job simulation sent to a client with their own name on it: standalone, no account (src/lib/clientSims.ts)
const clientSimId = window.location.pathname.match(/^\/sim\/([a-z0-9]{16,40})\/?$/)?.[1];

// An affiliate's ?ref= link: remembered for 45 days (src/lib/affiliates.ts); off while AFFILIATES_OPEN is false
if (AFFILIATES_OPEN) captureRef();

// /affiliates: the affiliate programme, its own page on either site (hidden while AFFILIATES_OPEN is false)
const isAffiliatePath = AFFILIATES_OPEN && /^\/affiliates\/?$/.test(window.location.pathname);

// hire.corprax.app is the candidate site, corprax.app the company site; each sends the other's pages across (src/lib/hireHost.ts)
const leaving = setUpHireHost();

// A shared link looking in from the candidate site: stays here when signed in here, otherwise goes back (hireHost.ts)
const checking = leaving
  ? Promise.resolve(true)
  : signInCheck(async () => {
      if (!firebaseEnabled) return false;
      // Not for ever: a phone on a poor connection would never leave the first screen
      await Promise.race([auth().authStateReady(), new Promise((r) => setTimeout(r, 8000))]);
      return !!auth().currentUser;
    });

checking.then((away) => {
  if (away) return;
  createRoot(document.getElementById('root')!).render(<ErrorBoundary>{assessToken ? <AssessmentPage token={assessToken} /> : clientSimId ? <ClientSimPage id={clientSimId} /> : isAdminPath ? <AdminPage /> : isAffiliatePath ? <AffiliatePage /> : <App />}</ErrorBoundary>);
  hideBoot();
});



// The boot screen (index.html) fades once the app has drawn: by then it shows the same loader, or the page itself
function hideBoot() {
  const boot = document.getElementById('boot');
  if (boot)
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        boot.classList.add('gone');
        setTimeout(() => boot.remove(), 250);
      })
    );
}
