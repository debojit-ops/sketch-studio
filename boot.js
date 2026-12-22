// Runs before anything is drawn, so the right opening shows at once: the bulb on a first visit, an outline of the page after that, nothing before sign-in.
try { document.documentElement.classList.add(!localStorage.getItem('studio-key') ? 'signed-out' : localStorage.getItem('studio-seen') ? 'returning' : 'first'); } catch { document.documentElement.classList.add('first'); }
